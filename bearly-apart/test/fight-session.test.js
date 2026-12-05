const test = require('node:test');
const assert = require('node:assert');
const { FightSession } = require('../src/main/fight-session');
const { fromNtfy, toTags, TYPES } = require('../src/main/relay');

TYPES.add('fight'); // relay.js learns the type in a later task; the tests only need the event to parse

// Three computers on a fake relay: aaron/desk, aaron/laptop and yimei/mac. Messages go out in order to everyone,
// the sender included, like the real relay.
function world() {
  let t = Date.parse('2026-12-20T18:00:00Z');
  const w = {
    now: () => t,
    advance: (ms) => (t += ms),
    queue: [],
    computers: [],
    bodies: [],
    messages: 0,
    async settle() {
      for (let round = 0; round < 10; round++) {
        await new Promise((r) => setImmediate(r));
        while (w.queue.length) {
          const ev = w.queue.shift();
          for (const c of w.computers) if (c.online) c.fight.onEvent(ev);
        }
      }
    },
    computer(id, device, partner) {
      const names = { aaron: 'Aaron', yimei: 'Yimei' };
      const c = { online: true, notes: [], signals: [], probes: [], sent: [], saved: null, doors: { mine: true, theirs: true } };
      const make = (load) =>
        new FightSession({
          config: () => ({ me: { id, name: names[id], character: id === 'aaron' ? 'brown' : 'cream' }, partner: { id: partner, name: names[partner], character: id === 'aaron' ? 'cream' : 'brown' } }),
          publish: async (status, text) => {
            if (!c.online) throw new Error('offline');
            c.sent.push(status);
            w.bodies.push(text);
            w.messages++;
            const msg = { event: 'message', id: String(w.messages), time: Math.floor(w.now() / 1000), message: text, tags: toTags({ type: 'fight', from: id, device, status }) };
            w.queue.push(fromNtfy(msg));
            return { id: msg.id, time: msg.time };
          },
          device,
          now: w.now,
          load: () => load || null,
          // merged into what was saved before, the way main's JsonFile does it
          save: (d) => (c.saved = { ...c.saved, ...JSON.parse(JSON.stringify(d)) }),
          notify: (text, opts) => c.notes.push(text),
          onSignal: (s) => c.signals.push(s),
          onProbe: (p) => c.probes.push(p),
          doors: () => c.doors,
          log: () => {},
        });
      c.fight = make();
      c.restart = () => (c.fight = make(c.saved));
      w.computers.push(c);
      return c;
    },
  };
  return w;
}

function trio() {
  const w = world();
  const A = w.computer('aaron', 'desk', 'yimei');
  const L = w.computer('aaron', 'laptop', 'yimei');
  const Y = w.computer('yimei', 'mac', 'aaron');
  return { w, A, L, Y };
}

test('invite and join: one guest computer, the other sees elsewhere, offer and answer reach only the right computer', async () => {
  const { w, A, L, Y } = trio();
  assert.deepStrictEqual(await Y.fight.invite(3), { ok: true });
  await w.settle();
  assert.strictEqual(Y.fight.view().status, 'inviting');
  assert.strictEqual(Y.fight.view().role, 'host');
  for (const c of [A, L]) {
    assert.strictEqual(c.fight.view().status, 'invited');
    assert.strictEqual(c.fight.view().needsMe, true);
    assert.strictEqual(c.fight.view().invite.count, 3);
    assert.strictEqual(c.notes.at(-1), 'Yimei wants a snowball fight! 3 snowballs each ❄️');
  }
  assert.match(Y.fight.view().fid, /^[A-Z2-7]{12}$/);
  assert.match(Y.fight.view().seed, /^[A-Z2-7]{12}$/);
  assert.strictEqual(Y.fight.view().me, 'bubu');
  assert.strictEqual(Y.fight.view().them, 'dudu');

  await A.fight.join();
  await w.settle();
  const fid = Y.fight.view().fid;
  assert.strictEqual(A.fight.view().status, 'joined');
  assert.strictEqual(A.fight.view().role, 'guest');
  assert.strictEqual(Y.fight.view().status, 'joined');
  assert.strictEqual(L.fight.view().status, 'elsewhere');
  assert.strictEqual(L.fight.view().needsMe, false);
  assert.strictEqual(L.fight.view().invite, null);

  assert.deepStrictEqual(await Y.fight.signal({ fid, kind: 'offer', sdp: 'OFFER' }), { ok: true });
  await w.settle();
  assert.deepStrictEqual(A.signals, [{ fid, kind: 'offer', sdp: 'OFFER' }]);
  assert.deepStrictEqual(L.signals, []);
  assert.deepStrictEqual(Y.signals, []);

  await A.fight.signal({ fid, kind: 'answer', sdp: 'ANSWER' });
  await w.settle();
  assert.deepStrictEqual(Y.signals, [{ fid, kind: 'answer', sdp: 'ANSWER' }]);
  assert.deepStrictEqual(L.signals, []);
  assert.strictEqual(A.signals.length, 1);
});

test('decline tells the host, cancel tells the guest', async () => {
  const { w, A, Y } = trio();
  await A.fight.invite(6);
  await w.settle();
  await Y.fight.decline();
  await w.settle();
  assert.strictEqual(Y.fight.view().status, 'declined');
  assert.strictEqual(A.fight.view().status, 'declined');
  assert.strictEqual(A.notes.at(-1), 'Yimei can’t fight right now');
  assert.strictEqual(A.fight.view().canInvite, true);

  await A.fight.invite(8);
  await w.settle();
  await A.fight.cancel();
  await w.settle();
  assert.strictEqual(Y.fight.view().status, 'cancelled');
  assert.strictEqual(Y.fight.view().needsMe, false);
});

test('crossing invites end in one fight', async () => {
  const { w, A, L, Y } = trio();
  await A.fight.invite(3);
  await Y.fight.invite(6);
  await w.settle();
  const [va, vy] = [A.fight.view(), Y.fight.view()];
  assert.strictEqual(va.status, 'joined');
  assert.strictEqual(vy.status, 'joined');
  assert.strictEqual(va.fid, vy.fid);
  assert.deepStrictEqual([va.role, vy.role].sort(), ['guest', 'host']);
  assert.strictEqual(va.count, vy.count);
  assert.strictEqual(va.seed, vy.seed);
  for (const c of [A, Y]) assert.strictEqual(c.fight.view().needsMe, false);
  // No "wants a snowball fight" anywhere; the winner's computer hears that the other joined.
  const winnerIsDesk = va.role === 'host';
  assert.deepStrictEqual(winnerIsDesk ? A.notes : Y.notes, [`${winnerIsDesk ? 'Yimei' : 'Aaron'} joined! Come press Ready ❄️`]);
  assert.deepStrictEqual(winnerIsDesk ? Y.notes : A.notes, []);
  // The laptop took Yimei's invite before it knew; the loser's withdrawal clears it (or the desk's join does), in the
  // same batch, so it never tells Aaron about it.
  assert.strictEqual(L.fight.view().status, winnerIsDesk ? 'cancelled' : 'elsewhere');
  assert.strictEqual(L.fight.view().canInvite, true);
  assert.deepStrictEqual(L.notes, []);
  // Offers still go to the right place.
  const host = va.role === 'host' ? A : Y;
  const guest = host === A ? Y : A;
  await host.fight.signal({ fid: va.fid, kind: 'offer', sdp: 'O' });
  await w.settle();
  assert.strictEqual(guest.signals.length, 1);
  assert.strictEqual(host.signals.length, 0);
});

test('two computers joining at the same moment: the one that came first in relay order keeps it', async () => {
  const { w, A, L, Y } = trio();
  await Y.fight.invite(3);
  await w.settle();
  await Promise.all([A.fight.join(), L.fight.join()]);
  await w.settle();
  const joined = [A, L].filter((c) => c.fight.view().status === 'joined');
  const other = [A, L].filter((c) => c.fight.view().status === 'elsewhere');
  assert.strictEqual(joined.length, 1);
  assert.strictEqual(other.length, 1);
  assert.strictEqual(Y.fight.view().status, 'joined');
  const fid = Y.fight.view().fid;
  await Y.fight.signal({ fid, kind: 'offer', sdp: 'O' });
  await w.settle();
  assert.strictEqual(joined[0].signals.length, 1);
  assert.strictEqual(other[0].signals.length, 0);
  w.advance(20_000);
  other[0].fight.tick();
  assert.strictEqual(other[0].fight.view().status, 'elsewhere');
});

test('stale invites are ignored', async () => {
  const { w, A } = trio();
  const body = JSON.stringify({ v: 1, fid: 'ABCDEFGHIJKL', count: 3, seed: 'ABCDEFGHIJKL', d: 'mac' });
  const old = { id: '1', at: w.now() - 11 * 60_000, type: 'fight', from: 'yimei', device: 'mac', status: 'invite', text: body };
  A.fight.onEvent(old);
  assert.deepStrictEqual(A.notes, []);
  assert.strictEqual(A.fight.view().needsMe, false);
  assert.strictEqual(A.fight.view().status, 'idle');
  A.fight.onEvent({ ...old, at: w.now() - 9 * 60_000 });
  assert.strictEqual(A.fight.view().needsMe, true);
  w.advance(2 * 60_000);
  A.fight.tick();
  assert.strictEqual(A.fight.view().status, 'expired');
  assert.strictEqual(A.fight.view().needsMe, false);
});

test('joining an invite nobody answers runs out', async () => {
  const { w, Y } = trio();
  const A = w.computers[0];
  await A.fight.invite(3);
  await w.settle();
  A.online = false;
  await Y.fight.join();
  await w.settle();
  assert.strictEqual(Y.fight.view().status, 'joined');
  w.advance(14_000);
  Y.fight.tick();
  assert.strictEqual(Y.fight.view().status, 'joined');
  w.advance(1_000);
  Y.fight.tick();
  assert.strictEqual(Y.fight.view().status, 'expired');
});

test('leaving returns to idle', async () => {
  const { w, A, Y } = trio();
  await A.fight.invite(3);
  await w.settle();
  await Y.fight.join();
  await w.settle();
  const fid = A.fight.view().fid;
  assert.deepStrictEqual(A.fight.leave(fid), { ok: true });
  assert.deepStrictEqual(Y.fight.leave(fid), { ok: true });
  for (const c of [A, Y]) {
    assert.strictEqual(c.fight.view().status, 'idle');
    assert.strictEqual(c.fight.view().fid, null);
  }
  assert.deepStrictEqual(await Y.fight.invite(8), { ok: true });
  await w.settle();
  assert.strictEqual(A.fight.view().status, 'invited');
});

test('the tally counts each result once on every computer, a replayed result doesn’t count twice', async () => {
  const { w, A, L, Y } = trio();
  await Y.fight.invite(3);
  await w.settle();
  await A.fight.join();
  await w.settle();
  const fid = Y.fight.view().fid;
  assert.deepStrictEqual(await A.fight.result({ fid, winner: 'bubu', score: [1, 2] }), { ok: false, error: 'Only the host reports the result.' });
  await Y.fight.result({ fid, winner: 'bubu', score: [1, 2], cheated: true, sd: false });
  await w.settle();
  const replay = fromNtfy({ event: 'message', id: '99', time: 1, message: w.bodies.at(-1), tags: toTags({ type: 'fight', from: 'yimei', device: 'mac', status: 'result' }) });
  for (const c of w.computers) c.fight.onEvent(replay);
  await Y.fight.result({ fid, winner: 'bubu', score: [1, 2] });
  await w.settle();
  for (const c of [A, L, Y]) assert.deepStrictEqual(c.fight.view().tally, { dudu: 0, bubu: 1 });
  assert.deepStrictEqual(A.saved, { tally: { dudu: 0, bubu: 1 }, counted: [fid], unsent: [] });
  A.restart();
  assert.strictEqual(A.fight.view().tally.bubu, 1);
});

test('a rematch over the same link costs one relay message and counts once more on every computer', async () => {
  const { w, A, L, Y } = trio();
  await Y.fight.invite(3);
  await w.settle();
  await A.fight.join();
  await w.settle();
  const fid = Y.fight.view().fid;
  await Y.fight.result({ fid, r: 0, winner: 'bubu', score: { dudu: 1, bubu: 2 } });
  await w.settle();
  const before = w.messages;
  await Y.fight.result({ fid, r: 1, winner: 'dudu', score: { dudu: 3, bubu: 0 } });
  await w.settle();
  assert.strictEqual(w.messages - before, 1);
  assert.strictEqual(JSON.parse(w.bodies.at(-1)).r, 1);
  // the rematch's result replayed, and the first one again: neither counts twice
  for (const body of [w.bodies.at(-1), w.bodies.at(-2)]) {
    const replay = fromNtfy({ event: 'message', id: '98', time: 1, message: body, tags: toTags({ type: 'fight', from: 'yimei', device: 'mac', status: 'result' }) });
    for (const c of w.computers) c.fight.onEvent(replay);
  }
  for (const c of [A, L, Y]) assert.deepStrictEqual(c.fight.view().tally, { dudu: 1, bubu: 1 });
  assert.deepStrictEqual(A.saved.counted, [fid, `${fid}:1`]);
});

test('only the last 50 counted fights are remembered', async () => {
  const { w, A } = trio();
  for (let i = 0; i < 55; i++) {
    const fid = `AAAAAAAAA${String(i).padStart(3, 'A').replace(/\d/g, (d) => 'ABCDEFGHIJ'[d])}`;
    A.fight.onEvent({ id: String(i), at: w.now(), type: 'fight', from: 'yimei', device: 'mac', status: 'result', text: JSON.stringify({ v: 1, fid, winner: 'dudu', d: 'mac' }) });
  }
  assert.strictEqual(A.fight.view().tally.dudu, 55);
  assert.strictEqual(A.saved.counted.length, 50);
});

test('no invite until both doors are open, and the reason doesn’t give the day away', async () => {
  const { w, A } = trio();
  A.doors.theirs = false;
  const r = await A.fight.invite(3);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(A.fight.view().canInvite, false);
  assert.match(A.fight.view().why, /Yimei/);
  assert.doesNotMatch(A.fight.view().why, /\d/);
  assert.strictEqual(w.messages, 0);
  A.doors.theirs = true;
  A.doors.mine = false;
  assert.strictEqual((await A.fight.invite(3)).ok, false);
  A.doors.mine = true;
  assert.strictEqual((await A.fight.invite(0)).ok, false);
  assert.strictEqual((await A.fight.invite(31)).ok, false);
  assert.strictEqual((await A.fight.invite(30)).ok, true);
});

test('every message stays under 3800 bytes', async () => {
  const { w, A, Y } = trio();
  await A.fight.invite(3);
  await w.settle();
  await Y.fight.join();
  await w.settle();
  const fid = A.fight.view().fid;
  const big = await A.fight.signal({ fid, kind: 'offer', sdp: 'x'.repeat(3900) });
  assert.strictEqual(big.ok, false);
  assert.strictEqual(w.bodies.length, 2, 'the refused one never went out');
  assert.deepStrictEqual(await A.fight.signal({ fid, kind: 'offer', sdp: 'x'.repeat(3000) }), { ok: true });
  await A.fight.result({ fid, winner: 'dudu', score: [3, 2] });
  await A.fight.probe({ pid: 'p1', sdp: 'y' });
  for (const b of w.bodies) assert.ok(Buffer.byteLength(b) < 3800);
});

test('the link test messages: a probe reaches her app, the answer reaches only the asking computer', async () => {
  const { w, A, L, Y } = trio();
  await A.fight.probe({ pid: 'p1', sdp: 'PROBE' });
  await w.settle();
  assert.deepStrictEqual(Y.probes, [{ kind: 'probe', pid: 'p1', sdp: 'PROBE' }]);
  assert.deepStrictEqual([A.probes, L.probes], [[], []]);
  await Y.fight.probeAnswer({ pid: 'p1', sdp: 'ANSWER' });
  await w.settle();
  assert.deepStrictEqual(A.probes, [{ kind: 'probe-answer', pid: 'p1', sdp: 'ANSWER' }]);
  assert.deepStrictEqual(L.probes, []);
  assert.strictEqual(Y.probes.length, 1);
  assert.strictEqual((await Y.fight.probeAnswer({ pid: 'nobody', sdp: 'x' })).ok, false);
});

test('the inviter hears when their invite is taken up (their window may be minimized), but not from a replayed join', async () => {
  const { w, A, Y } = trio();
  await Y.fight.invite(3);
  await w.settle();
  assert.deepStrictEqual(Y.notes, []);
  await A.fight.join();
  await w.settle();
  assert.strictEqual(Y.fight.view().status, 'joined');
  assert.deepStrictEqual(Y.notes, ['Aaron joined! Come press Ready ❄️']);
  assert.deepStrictEqual(A.notes.filter((n) => /joined/.test(n)), [], 'the joiner isn’t told');

  // Her app slept through a join: he gave up long ago, so the replay doesn't start a fight or ring.
  Y.fight.leave();
  await Y.fight.invite(3);
  await w.settle();
  const fid = Y.fight.view().fid;
  const join = { id: '50', at: w.now() - 2 * 60_000, type: 'fight', from: 'aaron', device: 'desk', status: 'join', text: JSON.stringify({ v: 1, fid, d: 'desk' }) };
  Y.fight.onEvent(join);
  assert.strictEqual(Y.fight.view().status, 'inviting');
  assert.strictEqual(Y.notes.length, 1);
  Y.fight.onEvent({ ...join, at: w.now() - 1_000 });
  assert.strictEqual(Y.fight.view().status, 'joined');
  assert.strictEqual(Y.notes.length, 2);
});

test('leaving before the link opens calls it off on the other side, from either end, and nobody stays joined', async () => {
  for (const quitter of ['guest', 'host']) {
    const { w, A, L, Y } = trio();
    await Y.fight.invite(3);
    await w.settle();
    await A.fight.join();
    await w.settle();
    const fid = Y.fight.view().fid;
    const [q, other] = quitter === 'guest' ? [A, Y] : [Y, A];
    const before = w.messages;
    assert.deepStrictEqual(await q.fight.cancel(), { ok: true });
    await w.settle();
    assert.strictEqual(w.messages - before, 1, 'one relay message');
    assert.deepStrictEqual(JSON.parse(w.bodies.at(-1)).fid, fid);
    assert.strictEqual(q.fight.view().status, 'cancelled');
    assert.strictEqual(q.fight.view().by, 'me');
    assert.strictEqual(other.fight.view().status, 'cancelled', `${quitter} left: the other side stops waiting`);
    assert.strictEqual(other.fight.view().by, 'them');
    assert.strictEqual(other.fight.view().canInvite, true);
    assert.strictEqual(L.fight.view().status, 'elsewhere');
    for (const c of [A, L, Y]) assert.notStrictEqual(c.fight.view().status, 'joined');
    // an offer or answer that was already on its way finds nobody
    assert.strictEqual((await other.fight.signal({ fid, kind: quitter === 'guest' ? 'offer' : 'answer', sdp: 'x' })).ok, false);
  }
});

test('a result the relay didn’t take counts nowhere, then tick() sends it and it counts once on every computer', async () => {
  const { w, A, L, Y } = trio();
  await Y.fight.invite(3);
  await w.settle();
  await A.fight.join();
  await w.settle();
  const fid = Y.fight.view().fid;
  const zero = { dudu: 0, bubu: 0 };
  Y.online = false;
  const r = await Y.fight.result({ fid, winner: 'bubu', score: { dudu: 1, bubu: 2 }, cheated: true });
  assert.strictEqual(r.ok, false);
  await w.settle();
  for (const c of [A, L, Y]) assert.deepStrictEqual(c.fight.view().tally, zero, 'the tallies stay the same on both');
  assert.strictEqual(Y.saved.unsent.length, 1, 'kept for later, across a restart too');
  Y.fight.tick(); // still offline
  await w.settle();
  assert.deepStrictEqual(Y.fight.view().tally, zero);

  Y.online = true;
  Y.restart();
  const before = w.messages;
  Y.fight.tick();
  await w.settle();
  assert.strictEqual(w.messages - before, 1);
  for (const c of [A, L, Y]) assert.deepStrictEqual(c.fight.view().tally, { dudu: 0, bubu: 1 });
  assert.deepStrictEqual(Y.saved, { tally: { dudu: 0, bubu: 1 }, counted: [fid], unsent: [] }, 'the sent one is gone from the file too');
  Y.fight.tick();
  await w.settle();
  assert.strictEqual(w.messages - before, 1, 'nothing left to send');
  const replay = fromNtfy({ event: 'message', id: '97', time: 1, message: w.bodies.at(-1), tags: toTags({ type: 'fight', from: 'yimei', device: 'mac', status: 'result' }) });
  for (const c of w.computers) c.fight.onEvent(replay);
  for (const c of [A, L, Y]) assert.deepStrictEqual(c.fight.view().tally, { dudu: 0, bubu: 1 });
});

test('a result whose send looked like it failed but reached the relay counts once, from its echo', async () => {
  const { w, A, L, Y } = trio();
  await Y.fight.invite(3);
  await w.settle();
  await A.fight.join();
  await w.settle();
  const fid = Y.fight.view().fid;
  const publish = Y.fight.publish;
  Y.fight.publish = async (status, text) => {
    await publish(status, text);
    throw new Error('the relay did not answer in time');
  };
  assert.strictEqual((await Y.fight.result({ fid, winner: 'dudu', score: { dudu: 2, bubu: 0 } })).ok, false);
  assert.deepStrictEqual(Y.fight.view().tally, { dudu: 0, bubu: 0 });
  await w.settle();
  for (const c of [A, L, Y]) assert.deepStrictEqual(c.fight.view().tally, { dudu: 1, bubu: 0 });
  assert.deepStrictEqual(Y.saved.unsent, []);
  const before = w.messages;
  Y.fight.tick();
  await w.settle();
  assert.strictEqual(w.messages, before, 'not sent again');
});

test('a link test request that’s more than a minute old is ignored (her app woke up to it)', async () => {
  const { w, Y } = trio();
  const probe = { id: '60', at: w.now() - 2 * 60_000, type: 'fight', from: 'aaron', device: 'desk', status: 'probe', text: JSON.stringify({ v: 1, pid: 'old', sdp: 'PROBE', d: 'desk' }) };
  Y.fight.onEvent(probe);
  assert.deepStrictEqual(Y.probes, []);
  assert.strictEqual((await Y.fight.probeAnswer({ pid: 'old', sdp: 'x' })).ok, false, 'no answer goes out for it');
  Y.fight.onEvent({ ...probe, at: w.now() - 5_000, text: JSON.stringify({ v: 1, pid: 'new', sdp: 'PROBE', d: 'desk' }) });
  assert.deepStrictEqual(Y.probes, [{ kind: 'probe', pid: 'new', sdp: 'PROBE' }]);
});

test('an invite and its cancel read together (a replay after a wake-up) never ring', async () => {
  const { w, A } = trio();
  const ev = (status, fid, extra = {}) => ({ id: `${status}${fid}`, at: w.now() - 30_000, type: 'fight', from: 'yimei', device: 'mac', status, text: JSON.stringify({ v: 1, fid, ...extra, d: 'mac' }) });
  A.fight.onEvent(ev('invite', 'AAAAAAAAAAAA', { count: 3, seed: 'BBBBBBBBBBBB' }));
  A.fight.onEvent(ev('cancel', 'AAAAAAAAAAAA'));
  await new Promise((r) => setImmediate(r));
  assert.deepStrictEqual(A.notes, []);
  assert.strictEqual(A.fight.view().status, 'cancelled');
  assert.strictEqual(A.fight.view().by, 'them');
  A.fight.onEvent(ev('invite', 'CCCCCCCCCCCC', { count: 1, seed: 'BBBBBBBBBBBB' }));
  assert.deepStrictEqual(A.notes, [], 'not before the rest of the batch is read');
  await new Promise((r) => setImmediate(r));
  assert.deepStrictEqual(A.notes, ['Yimei wants a snowball fight! 1 snowball each ❄️']);
});
