const test = require('node:test');
const assert = require('node:assert');
globalThis.CookieShapes = require('../src/app/cookie-shapes.js');
const K = require('../src/app/kitchen-rules.js');

const ring = (r, n = 60) => Array.from({ length: n + 1 }, (_, i) => [256 + Math.cos((i / n) * Math.PI * 2) * r, 256 + Math.sin((i / n) * Math.PI * 2) * r].map(Math.round));
const cookie = (over = {}) => ({ dough: 'red-velvet', shape: 'round', seed: 's', bake: 1, spread: 0, icing: [], flood: null, toppings: [], ...over });

test('orderFor is the same for the same seed', () => {
  assert.deepStrictEqual(K.orderFor('ABC', 5), K.orderFor('ABC', 5));
  const o = K.orderFor('ABC', 5);
  assert.strictEqual(o.count, 6);
  assert.ok(K.DOUGHS.some((d) => d.id === o.dough));
  assert.ok(K.REQUESTS.some((r) => r.id === o.request));
  assert.ok(o.line.length > 10);
});

test('December orders are holiday or winter', () => {
  for (let i = 0; i < 40; i++) assert.ok(['holiday', 'winter'].includes(K.orderFor(`s${i}`, 11).theme));
});

test('bake levels follow the thresholds', () => {
  assert.deepStrictEqual([0.3, 0.7, 1.0, 1.3, 1.6].map(K.bakeLevel), ['raw', 'under', 'golden', 'dark', 'burnt']);
  assert.deepStrictEqual([0.3, 0.7, 1.0, 1.3, 1.6].map(K.bakeScore), [1, 3, 5, 3, 1]);
});

test('a tray turns golden after about a minute and stays golden about a minute more', () => {
  const at = (sec) => K.bakeLevel(K.bakeAfter(0, sec));
  assert.deepStrictEqual([at(40), at(58), at(61), at(118), at(125), at(160), at(165)], ['raw', 'under', 'golden', 'golden', 'dark', 'dark', 'burnt']);
  // a tray taken out and put back bakes the same as one left in
  assert.ok(Math.abs(K.bakeAfter(K.bakeAfter(0, 40), 50) - K.bakeAfter(0, 90)) < 1e-12);
  assert.strictEqual(K.bakeAfter(0.5, 0), 0.5);
});

test('icing inside the cookie is neat', () => {
  const n = K.neatness(cookie({ icing: [{ color: 'white', width: 's', pts: ring(150) }] }));
  assert.ok(n.onCookie > 0.99);
  assert.ok(n.neat > 0.9, `neat ${n.neat}`);
});

test('icing all over the counter is not', () => {
  const pts = Array.from({ length: 52 }, (_, i) => [i * 10, 20]);
  const n = K.neatness(cookie({ icing: [{ color: 'white', width: 'm', pts }] }));
  assert.ok(n.onCookie < 0.3);
  assert.ok(n.neat < 0.3);
});

test('a blob of icing in one spot is not neat', () => {
  const blob = Array.from({ length: 120 }, (_, i) => [250 + (i % 5), 250 + ((i * 3) % 5)]);
  const n = K.neatness(cookie({ icing: [{ color: 'white', width: 'm', pts: ring(150) }, { color: 'red', width: 'm', pts: blob }] }));
  assert.ok(n.blobs > 0);
  assert.ok(n.neat < K.neatness(cookie({ icing: [{ color: 'white', width: 's', pts: ring(150) }] })).neat);
});

test('no icing has no neatness, flood alone is neat', () => {
  assert.strictEqual(K.neatness(cookie()), null);
  assert.strictEqual(K.neatness(cookie({ flood: 'pink' })).neat, 1);
});

// Icing piped just inside a cookie's own edge: its outline shrunk toward its middle.
function edgeLine(shape, k = 0.82) {
  const pts = CookieShapes.SHAPES[shape].pts;
  const [cx, cy] = pts.reduce(([a, b], [x, y]) => [a + x / pts.length, b + y / pts.length], [0, 0]);
  return [...pts, pts[0]].map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
}

function perfectBox() {
  return Array.from({ length: 6 }, (_, i) =>
    cookie({
      shape: i % 2 ? 'star' : 'round',
      icing: [{ color: ['white', 'red', 'green'][i % 3], width: 's', pts: edgeLine(i % 2 ? 'star' : 'round') }],
      toppings: [{ kind: 'holly', x: 256, y: 200, rot: 0 }, { kind: 'sprinkles', x: 256, y: 300, rot: 0 }, { kind: 'star', x: 200, y: 256, rot: 0 }],
    }),
  );
}

test('a perfect box scores well', () => {
  const order = { dough: 'red-velvet', count: 6, theme: 'holiday', request: 'sprinkles' };
  const f = K.facts(perfectBox(), order, 300);
  assert.strictEqual(f.request, true);
  const s = K.score(f, order);
  for (const c of ['bake', 'icing', 'presentation', 'inventive', 'order']) assert.ok(s[c] >= 4, `${c} ${s[c]}`);
  assert.strictEqual(s.late, 0);
  assert.strictEqual(s.total, s.bake + s.icing + s.presentation + s.inventive + s.order);
});

// Two wrong doughs, a burnt one, a raw one, icing off the edges, one plain, and the wish (faces) not met.
function messyBox() {
  const across = Array.from({ length: 52 }, (_, i) => [i * 10, 200]);
  const zig = Array.from({ length: 9 }, (_, i) => [20 + i * 59, i % 2 ? 420 : 100]);
  return [
    cookie({ dough: 'chocolate-chip', icing: [{ color: 'pink', width: 'm', pts: across }], toppings: [{ kind: 'sprinkles', x: 256, y: 256, rot: 0 }] }),
    cookie({ dough: 'chocolate-chip', shape: 'star', bake: 1.6, toppings: [{ kind: 'candy', x: 256, y: 256, rot: 0, color: 'gold' }] }),
    cookie({ shape: 'heart', bake: 0.3, icing: [{ color: 'white', width: 'm', pts: zig }] }),
    cookie(),
    cookie({ shape: 'tree', bake: 1.3, icing: [{ color: 'green', width: 'm', pts: zig.map(([x, y]) => [x, y + 40]) }] }),
    cookie({ shape: 'person', toppings: [{ kind: 'eye', x: 236, y: 110, rot: 0 }, { kind: 'eye', x: 300, y: 96, rot: 0 }] }),
  ];
}

test('a messy box scores low on everything it got wrong', () => {
  const order = { dough: 'red-velvet', count: 6, theme: 'holiday', request: 'faces' };
  const s = K.score(K.facts(messyBox(), order, 300), order);
  for (const c of ['icing', 'presentation', 'inventive', 'order']) assert.ok(s[c] <= 2, `${c} ${s[c]}`);
  assert.ok(s.total <= 13, `total ${s.total}`);
});

test('a neat box beats a messy one by a wide margin', () => {
  const order = { dough: 'red-velvet', count: 6, theme: 'holiday', request: 'sprinkles' };
  const neat = K.score(K.facts(perfectBox(), order, 300), order);
  const messy = K.score(K.facts(messyBox(), order, 300), order);
  assert.ok(neat.total - messy.total >= 8, `neat ${neat.total}, messy ${messy.total}`);
});

test('icing that is mostly on the cookie but wanders still loses points', () => {
  const order = { dough: 'red-velvet', count: 6, theme: 'holiday', request: 'sprinkles' };
  const wander = [...ring(150), [470, 256], [500, 256], [510, 300], [505, 360]];
  const box = Array.from({ length: 6 }, () => cookie({ icing: [{ color: 'white', width: 's', pts: wander }] }));
  const n = K.neatness(box[0]).neat;
  assert.ok(n > 0.8 && n < 0.95, `neat ${n}`);
  assert.ok(K.score(K.facts(box, order, 300), order).icing <= 4);
});

test('a short raw box still scores', () => {
  const order = { dough: 'red-velvet', count: 6, theme: 'holiday', request: 'faces' };
  const s = K.score(K.facts([cookie({ bake: 0.2 }), cookie({ bake: 0.2 })], order, 100), order);
  assert.ok(s.order <= 2);
  assert.strictEqual(s.bake, 1);
  assert.strictEqual(s.icing, 2);
});

test('an empty box scores the minimum without throwing', () => {
  const order = { dough: 'sugar', count: 6, theme: 'winter', request: 'soft' };
  const f = K.facts([], order, 100);
  assert.strictEqual(f.request, false);
  const s = K.score(f, order);
  for (const c of ['bake', 'icing', 'presentation', 'inventive', 'order']) assert.ok(s[c] >= 1 && s[c] <= 2, `${c} ${s[c]}`);
});

test('late serving costs points', () => {
  const order = { dough: 'sugar', count: 6, theme: 'winter', request: 'soft' };
  const late = (sec) => K.score(K.facts([cookie()], order, sec), order).late;
  assert.deepStrictEqual([late(480), late(600), late(2000)], [0, 2, 3]);
});

test('winnerOf breaks ties by icing, then the AI, then the coin', () => {
  const s = (total, icing) => ({ total, icing });
  assert.strictEqual(K.winnerOf({ dudu: s(20, 3), bubu: s(18, 5) }, 'x'), 'dudu');
  assert.strictEqual(K.winnerOf({ dudu: s(20, 3), bubu: s(20, 5) }, 'x'), 'bubu');
  assert.strictEqual(K.winnerOf({ dudu: s(20, 4), bubu: s(20, 4) }, 'x', 'dudu'), 'dudu');
  const coin = K.winnerOf({ dudu: s(20, 4), bubu: s(20, 4) }, 'x');
  assert.ok(['dudu', 'bubu'].includes(coin));
  assert.strictEqual(K.winnerOf({ dudu: s(20, 4), bubu: s(20, 4) }, 'x'), coin);
});

test('the fallback line depends on the score', () => {
  const hi = K.line({ total: 24 }, 'a');
  const lo = K.line({ total: 6 }, 'a');
  assert.ok(hi && lo && hi !== lo);
});

test('blend takes bake and order from the game, presentation and inventive from the model', () => {
  const game = { bake: 5, icing: 3, presentation: 2, inventive: 2, order: 4, late: 1, total: 15 };
  const ai = { bake: 1, icing: 4, presentation: 5, inventive: 4, order: 1 };
  assert.deepStrictEqual(K.blend(game, ai), { bake: 5, icing: 4, presentation: 5, inventive: 4, order: 4, late: 1, total: 21 });
  assert.strictEqual(K.blend(game, null), game);
});

// ---------- dressing the box ----------

test('cleanStyle fills in the defaults and drops anything unknown', () => {
  assert.deepStrictEqual(K.cleanStyle(null), K.DEFAULT_STYLE);
  assert.deepStrictEqual(K.DEFAULT_STYLE, { color: 'kraft', pattern: 'plain', ribbon: 'red', bow: 'bow', liner: 'white', note: null, stickers: [] });
  const s = K.cleanStyle({ color: 'navy', pattern: 'tartan', ribbon: null, bow: 'rosette', liner: 'purple', note: 'merry-christmas', extra: 1, stickers: [{ kind: 'holly', x: 0.05, y: 0.5 }, { kind: 'rock', x: 0.5, y: 0.02 }, { kind: 'star', x: 1.4, y: 0.5 }, { kind: 'dudu', x: 0.95, y: 0.123456 }, { kind: 'bubu', x: 0.5, y: 0.97 }, { kind: 'cane', x: 0.02, y: 0.02 }] });
  assert.deepStrictEqual(s, { color: 'navy', pattern: 'plain', ribbon: null, bow: 'rosette', liner: 'white', note: 'merry-christmas', stickers: [{ kind: 'holly', x: 0.05, y: 0.5 }, { kind: 'dudu', x: 0.95, y: 0.123 }, { kind: 'bubu', x: 0.5, y: 0.97 }] });
  assert.strictEqual(K.cleanStyle({ note: 'anything I like' }).note, null, 'no free text');
  assert.strictEqual(K.cleanStyle({ ribbon: 'plaid' }).ribbon, 'red');
  assert.strictEqual(K.BOX.notes['seasons-eatings'], 'Season’s eatings!');
});

test('stickers go on the rim, outside the cups', () => {
  assert.ok(K.onRim(0.03, 0.5));
  assert.ok(K.onRim(0.5, 0.97));
  assert.ok(!K.onRim(0.5, 0.5));
  assert.ok(!K.onRim(1.2, 0.5));
});

test('facts carry the box', () => {
  const order = { dough: 'red-velvet', count: 6, theme: 'holiday', request: 'sprinkles' };
  const style = K.cleanStyle({ color: 'red', pattern: 'dots', ribbon: 'gold', bow: 'bow', liner: 'white', note: 'happy-holidays', stickers: [{ kind: 'holly', x: 0.03, y: 0.4 }, { kind: 'star', x: 0.97, y: 0.4 }] });
  const f = K.facts([cookie()], order, 100, style);
  assert.deepStrictEqual(f.box, { color: 'red', pattern: 'dots', ribbon: 'gold', bow: 'bow', liner: 'white', note: 'Happy Holidays!', stickers: ['holly', 'star'], themePieces: 3 });
  assert.deepStrictEqual(K.facts([cookie()], order, 100).box, { ...K.DEFAULT_STYLE, stickers: [], themePieces: 0 });
  // other themes don't take holiday stickers or notes
  assert.strictEqual(K.facts([cookie()], { ...order, theme: 'sweetheart' }, 100, style).box.themePieces, 0);
  assert.strictEqual(K.facts([cookie()], { ...order, theme: 'winter' }, 100, style).box.themePieces, 2, 'the star and the note');
});

test('a holiday box helps the order a little, never more than one cookie’s worth', () => {
  const order = { dough: 'red-velvet', count: 6, theme: 'holiday', request: 'faces' };
  const plainCookies = Array.from({ length: 6 }, () => cookie({ icing: [{ color: 'white', width: 's', pts: ring(150) }] }));
  const undressed = K.facts(plainCookies, order, 100, K.cleanStyle({ ribbon: null }));
  const dressed = K.facts(plainCookies, order, 100, K.cleanStyle({ note: 'merry-christmas', stickers: [{ kind: 'holly', x: 0.03, y: 0.3 }, { kind: 'cane', x: 0.03, y: 0.6 }, { kind: 'star', x: 0.97, y: 0.5 }] }));
  const a = K.score(undressed, order);
  const b = K.score(dressed, order);
  assert.ok(b.order >= a.order && b.order - a.order <= 1);
});

test('dressing the box lifts presentation by at most 1', () => {
  const order = { dough: 'red-velvet', count: 6, theme: 'garden', request: 'faces' };
  const box = Array.from({ length: 6 }, () => cookie({ bake: 1, icing: [{ color: 'white', width: 's', pts: ring(150) }] }));
  const bare = K.score(K.facts(box, order, 100, K.cleanStyle({ ribbon: null, bow: 'none' })), order).presentation;
  const full = K.score(K.facts(box, order, 100, K.cleanStyle({ pattern: 'hearts', ribbon: 'pink', note: 'made-with-love', stickers: [{ kind: 'heart', x: 0.03, y: 0.5 }] })), order).presentation;
  assert.ok(full >= bare && full - bare <= 1, `${bare} → ${full}`);
  const half = Array.from({ length: 6 }, (_, i) => cookie({ bake: i < 3 ? 1 : 0.7 }));
  const halfBare = K.score(K.facts(half, order, 100, K.cleanStyle({ ribbon: null })), order).presentation;
  const halfFull = K.score(K.facts(half, order, 100, K.cleanStyle({ pattern: 'stars', note: 'xoxo', stickers: [{ kind: 'star', x: 0.03, y: 0.5 }] })), order).presentation;
  assert.strictEqual(halfFull - halfBare, 1, 'a box can tip a middling set up a grade');
  assert.ok(full <= 5);
});

test('sweep measures circling around the centre', () => {
  const at = (a, r = 150) => [256 + Math.cos(a) * r, 256 + Math.sin(a) * r];
  assert.ok(Math.abs(K.sweep(...at(0), ...at(Math.PI / 2)) - Math.PI / 2) < 1e-9, 'a quarter turn');
  assert.ok(Math.abs(K.sweep(...at(3), ...at(-3)) - (2 * Math.PI - 6)) < 1e-9, 'wraps past half a turn');
  assert.strictEqual(K.sweep(...at(0, 20), ...at(1)), 0, 'too close to the middle');
  assert.strictEqual(K.sweep(...at(0), ...at(1, 400)), 0, 'too far out');
});

test('stickers fit on the wider rim', () => {
  assert.ok(K.onRim(0.1, 0.5));
  assert.ok(K.onRim(0.5, 0.15));
  assert.ok(!K.onRim(0.2, 0.5));
});
