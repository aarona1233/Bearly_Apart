// Both counters and the shared oven, headless. The lockstep tests run two KitchenMatch objects, the host's (it
// referees the oven) and the guest's, joined by a fake ordered link with latency, and check that both end up holding
// exactly the same kitchen.
const test = require('node:test');
const assert = require('node:assert');
globalThis.CookieShapes = require('../src/app/cookie-shapes.js');
globalThis.KitchenRules = require('../src/app/kitchen-rules.js');
const KitchenMatch = require('../src/app/kitchen-match.js');
const K = globalThis.KitchenRules;

const ring = (r, n = 40) => Array.from({ length: n + 1 }, (_, i) => [256 + Math.cos((i / n) * Math.PI * 2) * r, 256 + Math.sin((i / n) * Math.PI * 2) * r].map(Math.round));

function cutSix(m, at, shape = 'round') {
  const out = [m.mine({ k: 'dough', dough: m.order.dough }, at)];
  for (let i = 0; i < 6; i++) out.push(m.mine({ k: 'cut', shape, x: 100 + i * 60, y: 200 }, at));
  return out;
}

// Two windows over an ordered link: lat seconds each way. Whatever a match returns from receive() goes back out.
function pair(seed = 'SEEDSEEDSEED', lat = 0.03) {
  const host = new KitchenMatch({ seed, players: ['dudu', 'bubu'], me: 'dudu', referee: true, month: 11 });
  const guest = new KitchenMatch({ seed, players: ['dudu', 'bubu'], me: 'bubu', referee: false, month: 11 });
  const p = { host, guest, wire: [], cut: false, oven: [], no: [] };
  p.send = (from, msg, at) => {
    if (!msg || p.cut) return;
    p.wire.push({ to: from === host ? guest : host, msg, at: at + lat });
  };
  p.runTo = (t) => {
    for (;;) {
      p.wire.sort((a, b) => a.at - b.at);
      const next = p.wire[0];
      if (!next || next.at > t) return;
      p.wire.shift();
      if (next.msg.t === 'oven') p.oven.push(next.msg);
      if (next.msg.t === 'oven-no') p.no.push(next.msg);
      const reply = next.to.receive(next.msg, next.at);
      p.send(next.to, reply, next.at);
    }
  };
  p.do = (m, msgs, at) => [].concat(msgs).forEach((msg) => p.send(m, msg, at));
  host.begin(0);
  guest.begin(0);
  return p;
}

test('a practice match bakes and serves', () => {
  const m = new KitchenMatch({ seed: 'P', players: ['dudu'], me: 'dudu', referee: true, month: 11 });
  m.begin(0);
  for (const msg of cutSix(m, 0)) assert.ok(msg);
  assert.strictEqual(m.counters.dudu.cookies.length, 6);
  assert.strictEqual(m.mine({ k: 'cut', shape: 'round', x: 0, y: 0 }, 0), null, 'a seventh cookie');
  assert.ok(m.ovenAsk('in', 0, 0));
  assert.ok(m.ovenAsk('in', 1, 0));
  assert.strictEqual(m.mine({ k: 'serve', at: 10 }, 10), null, 'no serving with trays in the oven');
  assert.ok(m.ovenAsk('out', 0, 45));
  assert.ok(m.ovenAsk('out', 1, 45));
  const cs = m.cookiesOf('dudu', 45);
  assert.ok(cs.every((c) => c.bake === 1 && K.bakeLevel(c.bake) === 'golden'));
  assert.ok(cs.every((c) => c.spread > 0.7 && c.spread <= 1));
  assert.ok(m.mine({ k: 'ice', i: 0, stroke: { color: 'white', width: 's', pts: ring(150) } }, 50));
  assert.ok(m.mine({ k: 'top', i: 0, top: { kind: 'holly', x: 256, y: 200, rot: 0 } }, 50));
  assert.ok(m.mine({ k: 'serve', at: 60 }, 60));
  assert.strictEqual(m.counters.dudu.served, 60);
  assert.ok(m.allServed());
  assert.strictEqual(m.mine({ k: 'top', i: 0, top: { kind: 'holly', x: 256, y: 200, rot: 0 } }, 61), null, 'nothing after serving');
  assert.strictEqual(m.factsOf('dudu').count, 6);
});

test('reshaping undoes the spread, only out of the oven and before it is baked', () => {
  const m = new KitchenMatch({ seed: 'R', players: ['dudu'], me: 'dudu', referee: true });
  m.begin(0);
  cutSix(m, 0);
  m.ovenAsk('in', 0, 0);
  assert.strictEqual(m.mine({ k: 'reshape', tray: 0 }, 20), null, 'in the oven');
  m.ovenAsk('out', 0, 30);
  assert.ok(m.cookiesOf('dudu', 30)[0].spread > 0.4);
  assert.ok(m.mine({ k: 'reshape', tray: 0 }, 31));
  assert.strictEqual(m.cookiesOf('dudu', 31)[0].spread, 0);
  m.ovenAsk('in', 0, 32);
  m.ovenAsk('out', 0, 60);
  assert.strictEqual(m.mine({ k: 'reshape', tray: 0 }, 61), null, 'baked past the reshape limit');
});

test('undo and clear take decorations off', () => {
  const m = new KitchenMatch({ seed: 'U', players: ['dudu'], me: 'dudu', referee: true });
  m.begin(0);
  cutSix(m, 0);
  m.mine({ k: 'flood', i: 1, color: 'pink' }, 1);
  m.mine({ k: 'ice', i: 1, stroke: { color: 'red', width: 'm', pts: ring(100) } }, 1);
  m.mine({ k: 'top', i: 1, top: { kind: 'star', x: 256, y: 256, rot: 1 } }, 1);
  m.mine({ k: 'undo', i: 1 }, 2);
  assert.strictEqual(m.cookiesOf('dudu', 2)[1].toppings.length, 0);
  m.mine({ k: 'undo', i: 1 }, 2);
  assert.strictEqual(m.cookiesOf('dudu', 2)[1].icing.length, 0);
  m.mine({ k: 'undo', i: 1 }, 2);
  assert.strictEqual(m.cookiesOf('dudu', 2)[1].flood, null);
  m.mine({ k: 'ice', i: 1, stroke: { color: 'red', width: 'm', pts: ring(100) } }, 3);
  m.mine({ k: 'clear', i: 1 }, 3);
  assert.strictEqual(m.cookiesOf('dudu', 3)[1].icing.length, 0);
});

test('long strokes are thinned to 400 points and bad ones are refused', () => {
  const m = new KitchenMatch({ seed: 'S', players: ['dudu'], me: 'dudu', referee: true });
  m.begin(0);
  cutSix(m, 0);
  const pts = Array.from({ length: 1000 }, (_, i) => [100 + (i % 300), 200 + (i % 7)]);
  const msg = m.mine({ k: 'ice', i: 0, stroke: { color: 'white', width: 's', pts } }, 1);
  assert.ok(msg.op.stroke.pts.length <= 400);
  assert.strictEqual(m.mine({ k: 'ice', i: 0, stroke: { color: 'plaid', width: 's', pts: ring(10) } }, 1), null);
  assert.strictEqual(m.mine({ k: 'ice', i: 9, stroke: { color: 'white', width: 's', pts: ring(10) } }, 1), null);
  assert.strictEqual(m.mine({ k: 'top', i: 0, top: { kind: 'rock', x: 1, y: 1, rot: 0 } }, 1), null);
});

test('lockstep: both counters match on both sides', () => {
  const p = pair();
  const { host, guest } = p;
  p.do(host, cutSix(host, 0.1, 'star'), 0.1);
  p.do(guest, cutSix(guest, 0.1, 'heart'), 0.1);
  p.runTo(0.5);
  // both ask for both trays at once: the host's go in, the guest is told no
  p.do(host, [host.ovenAsk('in', 0, 1), host.ovenAsk('in', 1, 1)], 1);
  p.do(guest, [guest.ovenAsk('in', 0, 1), guest.ovenAsk('in', 1, 1)], 1);
  p.runTo(2);
  assert.strictEqual(p.no.length, 2);
  assert.deepStrictEqual(guest.oven, [{ who: 'dudu', tray: 0 }, { who: 'dudu', tray: 1 }]);
  assert.ok(guest.counters.bubu.trays.every((t) => t.slot === -1 && !t.pending));
  p.do(host, [host.ovenAsk('out', 0, 46), host.ovenAsk('out', 1, 46)], 46);
  p.runTo(46.05);
  p.do(guest, [guest.ovenAsk('in', 0, 46.05), guest.ovenAsk('in', 1, 46.05)], 46.05);
  p.runTo(47);
  assert.deepStrictEqual(host.oven, [{ who: 'bubu', tray: 0 }, { who: 'bubu', tray: 1 }]);
  p.do(guest, [guest.ovenAsk('out', 0, 91), guest.ovenAsk('out', 1, 91)], 91);
  p.runTo(92);
  for (const m of [host, guest]) {
    const me = m === host ? 'dudu' : 'bubu';
    p.do(m, m.mine({ k: 'ice', i: 0, stroke: { color: 'red', width: 's', pts: ring(120) } }, 95), 95);
    p.do(m, m.mine({ k: 'top', i: 2, top: { kind: 'eye', x: 230, y: 240, rot: 0 } }, 95), 95);
    p.do(m, m.mine({ k: 'flood', i: 3, color: 'sky' }, 95), 95);
    p.do(m, m.mine({ k: 'serve', at: 100 }, 100), 100);
    assert.strictEqual(m.counters[me].served, 100);
  }
  p.runTo(200);
  assert.ok(host.allServed() && guest.allServed());
  assert.deepStrictEqual(host.snapshot(200), guest.snapshot(200));
  assert.deepStrictEqual(host.factsOf('bubu'), guest.factsOf('bubu'));
  assert.ok(host.cookiesOf('bubu', 200).every((c) => K.bakeLevel(c.bake) === 'golden'));
});

test('the last slot goes to one of them', () => {
  const p = pair('LASTSLOTSEED');
  const { host, guest } = p;
  p.do(host, cutSix(host, 0), 0);
  p.do(guest, cutSix(guest, 0), 0);
  p.runTo(1);
  p.do(host, host.ovenAsk('in', 0, 2), 2);
  p.runTo(3);
  p.oven.length = 0;
  p.do(host, host.ovenAsk('in', 1, 5), 5);
  p.do(guest, guest.ovenAsk('in', 0, 5), 5);
  p.runTo(6);
  assert.strictEqual(p.oven.length, 1);
  assert.strictEqual(p.no.length, 1);
  assert.deepStrictEqual(host.snapshot(6), guest.snapshot(6));
  // with the oven full, the referee says no to anyone else
  assert.strictEqual(host.receive({ t: 'oven?', k: 'in', who: 'bubu', tray: 1, q: 9 }, 7).t, 'oven-no');
});

test('a cut link leaves the match unfinished', () => {
  const p = pair('CUTLINKSEEDS');
  const { host, guest } = p;
  p.do(host, cutSix(host, 0), 0);
  p.do(guest, cutSix(guest, 0), 0);
  p.runTo(1);
  p.cut = true;
  p.do(host, host.mine({ k: 'serve', at: 2 }, 2), 2);
  p.do(guest, guest.mine({ k: 'serve', at: 2 }, 2), 2);
  p.runTo(10);
  assert.ok(!host.allServed());
  assert.ok(!guest.allServed());
});

test('ops from the wrong bear or out of order are ignored', () => {
  const p = pair('ORDERSEEDSSS');
  const { host } = p;
  assert.strictEqual(host.receive({ t: 'op', who: 'dudu', n: 1, op: { k: 'dough', dough: 'sugar' } }, 1), null);
  assert.strictEqual(host.counters.dudu.dough, null);
  host.receive({ t: 'op', who: 'bubu', n: 2, op: { k: 'dough', dough: 'sugar' } }, 1);
  assert.strictEqual(host.counters.bubu.dough, null);
  host.receive({ t: 'op', who: 'bubu', n: 1, op: { k: 'dough', dough: 'sugar' } }, 1);
  assert.strictEqual(host.counters.bubu.dough, 'sugar');
});

test('the box style travels with the counter and stops changing once served', () => {
  const p = pair('BOXSTYLESEED');
  const { host, guest } = p;
  p.do(guest, cutSix(guest, 0), 0);
  const style = { color: 'navy', pattern: 'snowflakes', ribbon: 'white', bow: 'rosette', liner: 'gold', note: 'warm-wishes', stickers: [{ kind: 'snowflake', x: 0.04, y: 0.5 }] };
  p.do(guest, guest.mine({ k: 'box', style }, 1), 1);
  p.runTo(2);
  assert.deepStrictEqual(host.counters.bubu.style, K.cleanStyle(style));
  assert.deepStrictEqual(host.snapshot(2), guest.snapshot(2));
  assert.strictEqual(guest.factsOf('bubu', 2).box.note, 'Warm wishes');
  assert.strictEqual(guest.mine({ k: 'box', style: { stickers: [{ kind: 'star', x: 0.5, y: 0.5 }] } }, 3), null, 'a sticker over the cups');
  p.do(guest, guest.mine({ k: 'serve', at: 4 }, 4), 4);
  assert.strictEqual(guest.mine({ k: 'box', style: { color: 'red' } }, 5), null);
  assert.strictEqual(host.counters.dudu.style.color, 'kraft', 'a fresh counter has the default box');
});
