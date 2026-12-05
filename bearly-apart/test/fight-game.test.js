// Fighting each other, headless: the real fight-link.js and fight-game.js run twice, as two windows (the host's game
// referees, the guest's follows), joined by a fake WebRTC connection: latency on both channels, a 'pos' channel that
// drops and reorders, and the guest's clock well off the host's until the link sets it. Time is virtual and every
// roll is seeded, so each run is exactly the same.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const R = require('../src/app/fight-rules.js');

const APP = path.join(__dirname, '..', 'src', 'app');
const SCRIPTS = ['fight-rules.js', 'fight-bot.js', 'fight-link.js', 'fight-game.js'].map((f) => new vm.Script(fs.readFileSync(path.join(APP, f), 'utf8'), { filename: f }));
const ORIGIN = 1_765_000_000_000; // the host's performance.timeOrigin
const FRAME = 1000 / 60;
const settle = () => new Promise((r) => setImmediate(r));
const plain = (o) => JSON.parse(JSON.stringify(o)); // out of a window's realm, to compare

// ---------- the world: virtual time and a fake WebRTC connection ----------

function world(seed, { lat = 20, skew = 1234.5, blocked = false } = {}) {
  const rnd = R.rng(`world:${seed}`);
  const w = { ms: 0, timers: [], id: 0, lat, skew, blocked, cut: false, pcs: new Map(), errors: [], rnd };
  w.later = (ms, fn, every = 0) => {
    const id = ++w.id;
    w.timers.push({ id, at: w.ms + Math.max(0, Number(ms) || 0), fn, every });
    return id;
  };
  w.cancel = (id) => (w.timers = w.timers.filter((t) => t.id !== id));
  // every timer due by `to`, in order; promises settle after each one, as they would in a window
  w.runTo = async (to) => {
    for (;;) {
      let next = null;
      for (const t of w.timers) if (t.at <= to && (!next || t.at < next.at || (t.at === next.at && t.id < next.id))) next = t;
      if (!next) break;
      w.ms = next.at;
      if (next.every) next.at += next.every;
      else w.timers.splice(w.timers.indexOf(next), 1);
      next.fn();
      await settle();
    }
    w.ms = to;
  };

  // A data channel end. Sends arrive after the latency (in order on 'ctl'; on 'pos' 5% are lost and the rest come in
  // any order). Once the world is cut, nothing more arrives and nothing closes: the other app has just gone quiet.
  w.channel = (label, { ordered = true, maxRetransmits } = {}) => ({
    label,
    ordered,
    lossy: maxRetransmits === 0,
    readyState: 'connecting',
    peer: null,
    last: 0,
    onmessage: null,
    onopen: null,
    onclose: null,
    send(data) {
      if (this.readyState !== 'open') throw new Error('InvalidStateError');
      const peer = this.peer;
      if (w.cut || (this.lossy && rnd() < 0.05)) return;
      let at = w.ms + w.lat * (this.lossy ? 0.5 + rnd() : 0.8 + 0.4 * rnd());
      if (this.ordered) at = this.last = Math.max(at, this.last);
      w.later(at - w.ms, () => {
        if (!w.cut && peer.readyState === 'open') peer.onmessage?.({ data });
      });
    },
    shut() {
      if (this.readyState === 'closed') return;
      this.readyState = 'closed';
      const peer = this.peer;
      if (peer)
        w.later(w.lat, () => {
          if (w.cut || peer.readyState === 'closed') return;
          peer.readyState = 'closed';
          peer.onclose?.();
        });
    },
  });

  // The SDP is just which connection it came from. Gathering is instant; once the host has the answer, the guest gets
  // the host's two channels and both ends open.
  w.RTCPeerConnection = class {
    constructor() {
      this.n = w.pcs.size + 1;
      w.pcs.set(this.n, this);
      this.channels = [];
      this.iceGatheringState = 'new';
      this.connectionState = 'new';
      this.localDescription = null;
      this.ondatachannel = null;
    }
    addEventListener() {}
    removeEventListener() {}
    createDataChannel(label, opts) {
      const ch = w.channel(label, opts);
      this.channels.push(ch);
      return ch;
    }
    async createOffer() {
      return { type: 'offer', sdp: `fake ${this.n}` };
    }
    async createAnswer() {
      return { type: 'answer', sdp: `fake ${this.n}` };
    }
    async setLocalDescription(d) {
      this.localDescription = d;
      this.iceGatheringState = 'complete';
    }
    async setRemoteDescription(d) {
      const other = w.pcs.get(Number(String(d.sdp).split(' ')[1]));
      if (!other) throw new Error('not an SDP from this world');
      if (d.type === 'answer' && !w.blocked) w.later(3 * w.lat, () => w.connect(this, other));
    }
    close() {
      this.connectionState = 'closed';
      for (const ch of this.channels) ch.shut();
    }
  };
  w.connect = (host, guest) => {
    if (host.connectionState === 'closed' || guest.connectionState === 'closed') return;
    for (const ch of host.channels) {
      const twin = w.channel(ch.label, { ordered: ch.ordered, maxRetransmits: ch.lossy ? 0 : undefined });
      Object.assign(ch, { peer: twin, readyState: 'open' });
      Object.assign(twin, { peer: ch, readyState: 'open' });
      guest.channels.push(twin);
      guest.ondatachannel?.({ channel: twin });
    }
    for (const ch of host.channels) ch.onopen?.();
  };
  return w;
}

// One app window: its own globals, clock and seeded Math.random, the scripts the Fight tab loads, and stubs for what
// a window draws with (frames are driven by the test, one update a frame).
function windowFor(w, name, origin) {
  const ctx = vm.createContext({
    console: { log() {}, warn() {}, error: (...a) => w.errors.push(`${name}: ${a.map(String).join(' ')}`) },
    performance: { timeOrigin: origin, now: () => w.ms },
    setTimeout: (fn, ms) => w.later(ms, fn),
    clearTimeout: (id) => w.cancel(id),
    setInterval: (fn, ms) => w.later(ms, fn, Math.max(1, ms)),
    clearInterval: (id) => w.cancel(id),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    window: { addEventListener() {}, removeEventListener() {} },
    document: { activeElement: null },
    FightDraw: { fit: () => true, frame: () => {} },
    RTCPeerConnection: w.RTCPeerConnection,
    __rnd: R.rng(`${name}:${w.rnd()}`),
  });
  vm.runInContext('Math.random = __rnd;', ctx);
  for (const s of SCRIPTS) s.runInContext(ctx);
  return vm.runInContext('({ FightLink, FightGame })', ctx);
}

const canvas = () => ({ getContext: () => ({}), addEventListener() {}, removeEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 700 }), setPointerCapture() {} });

// ---------- two apps, linked the way fight.js links them ----------

// The host's offer, the guest's answer, the link opens, the guest sets its clock by the host's. Each side keeps what
// fight.js would see: messages for its game (kept until the game exists), positions, and why the link closed.
async function linkUp(w) {
  const host = { role: 'host', win: windowFor(w, 'host', ORIGIN), sent: {}, pos: 0 };
  const guest = { role: 'guest', win: windowFor(w, 'guest', ORIGIN + w.skew), sent: {}, pos: 0 };
  const offer = await host.win.FightLink.host();
  const answer = await guest.win.FightLink.guest(offer.sdp);
  await offer.link.finish(answer.sdp);
  host.link = offer.link;
  guest.link = answer.link;
  for (const s of [host, guest]) {
    s.early = [];
    s.opened = false;
    s.closed = null;
    s.link.on('open', () => (s.opened = true));
    s.link.on('msg', (m) => (s.game ? s.game.receive(m) : s.early.push(m)));
    s.link.on('pos', (p) => s.game?.receivePos(p));
    s.link.on('close', (reason) => {
      s.closed = { reason, at: w.ms };
      s.game?.quit(reason); // fight.js: a close before the end leaves the fight unfinished
    });
    // count what goes out
    const send = s.link.send.bind(s.link);
    s.link.send = (o) => {
      s.sent[o.t] = (s.sent[o.t] || 0) + 1;
      send(o);
    };
    const sendPos = s.link.sendPos.bind(s.link);
    s.link.sendPos = (o) => {
      s.pos++;
      sendPos(o);
    };
  }
  return { host, guest };
}

// Advances one frame (a little uneven, like a real one), then updates each running game the way its rAF loop does.
async function frame(w, sides, each = () => {}) {
  await w.runTo(w.ms + FRAME * (0.88 + 0.24 * w.rnd()));
  for (const s of sides) {
    const g = s.game;
    if (!g?.running) continue;
    const t = g.clock();
    const dt = Math.min(0.033, Math.max(0, t - g.now));
    g.now = t;
    each(s, g);
    g.update(dt);
    s.track?.push([g.now, g.bears.dudu.x, g.bears.bubu.x]); // where each bear is drawn this frame
  }
}

async function until(w, sides, cond, maxMs, each) {
  const end = w.ms + maxMs;
  while (!cond() && w.ms < end) await frame(w, sides, each);
  return cond();
}

// Both games, as fight.js starts them once both have pressed Ready: the host's referees with the invite's seed, the
// guest's follows (its seed is a placeholder until the start step brings the real one). Every step either applies is
// logged with the match after it.
function startGames(link, { seed, count, hostMe }) {
  const sides = [link.host, link.guest];
  for (const s of sides) {
    s.me = s.role === 'host' ? hostMe : R.OTHER[hostMe];
    s.log = [];
    s.over = null;
    s.ended = null;
    s.quit = [];
    s.track = [];
    s.applied = []; // [the step's moment, this computer's shared clock when it applied it]
    s.game = new s.win.FightGame({
      canvas: canvas(),
      me: s.me,
      names: { dudu: 'Aaron', bubu: 'Yimei' },
      count,
      seed: s.role === 'host' ? seed : 'not-the-seed',
      mode: 'net',
      link: s.link,
      referee: s.role === 'host',
      onOver: (r) => (s.over = r),
      onEnd: (r) => (s.ended = r),
      onQuit: (reason) => s.quit.push(reason),
    });
    const apply = s.game.applyStep.bind(s.game);
    s.game.applyStep = (step, at) => {
      const thrower = s.game.m.thrower;
      apply(step, at);
      const m = s.game.m;
      s.applied.push([at, s.game.now]);
      s.log.push(JSON.stringify({ k: step.k, id: step.id, out: step.out, winner: step.winner, thrower: step.k === 'ball' ? thrower : undefined, at, score: m.score, balls: m.balls, forts: [m.forts.dudu.h, m.forts.bubu.h] }));
    };
  }
  for (const s of sides) s.game.start();
  for (const s of sides) for (const m of s.early.splice(0)) s.game.receive(m);
  return sides;
}

// Each side throws on its turns at the other bear as it sees it, sometimes at the fort or short; the dodger sometimes
// runs or ducks as the ball goes. Returns the per-frame hook for frame().
function players(w, sides) {
  let throws = 0;
  const plan = {};
  return (s, g) => {
    g.keys.clear();
    const p = plan[s.role];
    if (p && w.ms < p.until) for (const k of p.keys) g.keys.add(k);
    if (!g.canAim() || g.now - g.turnStart < 0.8 + (throws % 3) * 0.3) return;
    const tgt = g.bears[g.them];
    const h = s.win.FightGame.handAfter(g.bears[g.me], R.WINDUP);
    const mode = throws % 4;
    const tx = mode === 3 ? g.m.forts[g.them].x : mode === 2 ? (h.x + tgt.x) / 2 : tgt.x;
    const ty = mode === 3 ? R.G - 50 : mode === 2 ? R.G : R.G - tgt.y - 60;
    const T = 0.75;
    g.commitThrow(g.me, (tx - h.x) / T, (ty - h.y - 0.5 * R.GRAV * T * T) / T);
    throws++;
    const other = sides.find((o) => o !== s);
    if (throws % 5 === 1) plan[other.role] = { until: w.ms + 1200, keys: [other.me === 'dudu' ? 'ArrowLeft' : 'ArrowRight'] };
    if (throws % 5 === 3) plan[other.role] = { until: w.ms + 1200, keys: ['ArrowDown'] };
  };
}

async function openAndSync(w, link) {
  const { host, guest } = link;
  assert.ok(await until(w, [], () => host.opened && guest.opened, 2000), 'the link opens');
  let synced = false;
  guest.link.syncClock().then(() => (synced = true));
  assert.ok(await until(w, [], () => synced, 5000), 'the guest’s clock is set');
}

const balls = (s) => s.log.filter((l) => JSON.parse(l).k === 'ball').length;

// ---------- the tests ----------

for (const c of [
  { name: 'Dudu hosts 3 each', seed: 'NETAAAAAAAAA', count: 3, hostMe: 'dudu', lat: 20, skew: 1234.5 },
  { name: 'Bubu (the guest) pulls something, 1 each', seed: 'cheat', count: 1, hostMe: 'dudu', lat: 45, skew: -2500 },
  { name: 'Bubu hosts 6 each on a slow link', seed: 'NETCCCCCCCCC', count: 6, hostMe: 'bubu', lat: 60, skew: 37.25 },
]) {
  test(`the referee and the follower stay in step through a whole fight: ${c.name}`, async () => {
    let seed = c.seed;
    if (seed === 'cheat') {
      // a roll under 30%: she gets one more snowball whether she's ahead or behind when she runs out
      for (let i = 0; !R.cheatRoll(seed, false); i++) seed = `CHEAT${i}`;
    }
    const w = world(seed, c);
    const link = await linkUp(w);
    await openAndSync(w, link);
    // the guest's clock reads the host's now, to within the latency's wobble
    assert.ok(Math.abs(link.guest.link.offset + c.skew) < 0.25 * c.lat, `offset ${link.guest.link.offset} vs ${-c.skew}`);
    const sides = startGames(link, { seed, count: c.count, hostMe: c.hostMe });
    const [host, guest] = sides;
    const t0 = w.ms;
    const pos0 = [host.pos, guest.pos];
    assert.ok(await until(w, sides, () => host.ended && guest.ended, 400_000, players(w, sides)), 'both reach the result card');
    const secs = (w.ms - t0) / 1000;

    assert.strictEqual(guest.game.seed, seed, 'the follower took the referee’s seed');
    assert.ok(host.log.length > 3 * c.count);
    assert.deepStrictEqual(guest.log, host.log, 'the same steps, in the same order, at the same moments, with the same match after each');
    assert.strictEqual(JSON.parse(host.log.at(-1)).k, 'end');
    assert.deepStrictEqual(plain(guest.over), plain(host.over));
    assert.deepStrictEqual(plain(guest.ended), plain(host.ended));
    assert.deepStrictEqual(plain(host.ended.score), JSON.parse(host.log.at(-1)).score);
    assert.strictEqual(host.ended.winner, host.ended.score.dudu > host.ended.score.bubu ? 'dudu' : 'bubu');
    assert.strictEqual(host.ended.cheated, host.log.some((l) => JSON.parse(l).k === 'cheat'));
    if (c.seed === 'cheat') assert.ok(host.ended.cheated, 'Bubu pulled something on both screens');

    // every ball was decided on the computer it was thrown at: the guest reported each one thrown at its bear
    const atGuest = host.log.filter((l) => JSON.parse(l).k === 'ball' && JSON.parse(l).thrower === host.me).length;
    assert.strictEqual(guest.sent.ball || 0, atGuest);
    assert.strictEqual(host.sent.ball || 0, 0, 'the referee never sends ball reports');
    assert.strictEqual(guest.sent.step || 0, 0, 'the follower never sends steps');

    // the follower applies each step at its moment on the shared clock: never early, and late only by the trip a
    // step with no delay (a ball's outcome) takes, plus a frame
    const late = guest.applied.map(([at, now]) => now - at);
    assert.ok(Math.min(...late) >= 0, 'never early');
    assert.ok(Math.max(...late) <= (1.2 * c.lat + 2 * FRAME) / 1000, `at most ${Math.round(Math.max(...late) * 1000)} ms late`);

    // positions about 30 times a second each way
    for (const [i, s] of sides.entries()) {
      const hz = (s.pos - pos0[i]) / secs;
      assert.ok(hz > 29 && hz < 31, `${s.role} sent ${hz.toFixed(1)} a second`);
    }
    // the host draws the guest's bear 100 ms behind where it really was, between two samples
    const theirs = host.me === 'dudu' ? 2 : 1;
    const real = (t) => {
      const tr = guest.track;
      const i = tr.findIndex((p) => p[0] >= t);
      if (i <= 0) return null;
      const [p, q] = [tr[i - 1], tr[i]];
      return p[theirs] + ((q[theirs] - p[theirs]) * (t - p[0])) / Math.max(1e-6, q[0] - p[0]);
    };
    let err = 0;
    let n = 0;
    for (const p of host.track) {
      const x = real(p[0] - 0.1);
      if (x === null) continue;
      err += Math.abs(p[theirs] - x);
      n++;
    }
    const moved = guest.track.filter((p, i) => i && Math.abs(p[theirs] - guest.track[i - 1][theirs]) > 0.5).length;
    assert.ok(moved > 10, `the guest’s bear moved (${moved} frames)`);
    assert.ok(err / n < 2, `drawn 100 ms behind, mean error ${(err / n).toFixed(2)} units`);
    assert.deepStrictEqual(w.errors, []);
  });
}

test('a lost link ends the fight on both sides as unfinished: no result, nothing to count', async () => {
  const w = world('lost', { lat: 30 });
  const link = await linkUp(w);
  await openAndSync(w, link);
  const sides = startGames(link, { seed: 'LOSTLOSTLOST', count: 3, hostMe: 'dudu' });
  const [host, guest] = sides;
  const play = players(w, sides);
  assert.ok(await until(w, sides, () => balls(host) >= 2 && balls(guest) >= 2, 60_000, play));
  // the other computer goes quiet: no more messages either way, and nothing says the link closed
  w.cut = true;
  const cut = w.ms;
  assert.ok(await until(w, sides, () => host.closed && guest.closed, 10_000, play), 'both notice');
  for (const s of sides) {
    assert.strictEqual(s.closed.reason, 'silent');
    const after = s.closed.at - cut;
    assert.ok(after >= 5000 && after <= 6100, `${s.role} gave up ${after} ms after the last message`);
    assert.deepStrictEqual(s.quit, ['silent']);
    assert.strictEqual(s.game.running, false);
    assert.strictEqual(s.game.m.winner, null);
    assert.strictEqual(s.over, null, 'no result to report');
    assert.strictEqual(s.ended, null);
  }
  // and nothing moves on afterwards
  const logs = sides.map((s) => s.log.length);
  await until(w, sides, () => false, 20_000);
  assert.deepStrictEqual(sides.map((s) => s.log.length), logs);
  assert.deepStrictEqual(w.errors, []);
});

test('leaving mid-fight: the other side hears it at once over the link, and neither has a result', async () => {
  const w = world('leave', { lat: 25 });
  const link = await linkUp(w);
  await openAndSync(w, link);
  const sides = startGames(link, { seed: 'LEAVELEAVELE', count: 3, hostMe: 'bubu' });
  const [host, guest] = sides;
  assert.ok(await until(w, sides, () => balls(host) >= 1 && balls(guest) >= 1, 60_000, players(w, sides)));
  const at = w.ms;
  guest.game.quit('left'); // what fight.js does on Back, a hide or leaving the tab
  guest.link.close('left');
  assert.ok(await until(w, sides, () => host.closed, 1000));
  assert.strictEqual(host.closed.reason, 'left');
  assert.ok(host.closed.at - at < 100, `${host.closed.at - at} ms`);
  assert.deepStrictEqual(host.quit, ['left']);
  for (const s of sides) {
    assert.strictEqual(s.game.running, false);
    assert.strictEqual(s.over, null);
    assert.strictEqual(s.ended, null);
  }
  assert.deepStrictEqual(w.errors, []);
});

test('a link that never opens gives up after 15 s on both sides', async () => {
  const w = world('blocked', { blocked: true });
  const { host, guest } = await linkUp(w);
  await until(w, [], () => host.closed && guest.closed, 30_000);
  for (const s of [host, guest]) {
    assert.strictEqual(s.closed?.reason, 'timeout');
    assert.strictEqual(s.link.isOpen, false);
    assert.ok(Math.abs(s.closed.at - 15_000) < 20, `${s.role} at ${s.closed.at} ms`);
  }
});
