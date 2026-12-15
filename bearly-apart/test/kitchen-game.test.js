// The kitchen game's controls, headless: KitchenGame runs in a small fake window (just enough DOM for the controls), so
// the tests can count how often the controls are rebuilt. A rebuild under the pointer eats a click, so moves that
// don't change the controls' layout (the other baker's moves, my own scooting) must only update its words.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
globalThis.CookieShapes = require('../src/app/cookie-shapes.js');
globalThis.KitchenRules = require('../src/app/kitchen-rules.js');
const KitchenMatch = require('../src/app/kitchen-match.js');

function fakeEl(tag, props = {}, ...kids) {
  const e = { tag, ...props, kids, classList: { add() {} }, style: { setProperty() {} }, prepend() {}, getContext: () => ({ scale() {} }) };
  if (!('textContent' in props)) e.textContent = '';
  return e;
}

function game(match) {
  const ctx = vm.createContext({
    el: fakeEl,
    toast: () => {},
    document: { createElement: (t) => fakeEl(t) },
    window: { addEventListener() {}, removeEventListener() {} },
    Image: class {},
    performance,
    KitchenRules: globalThis.KitchenRules,
    CookieShapes: globalThis.CookieShapes,
    CookieArt: { STICKER_K: 1.7, drawSticker() {} },
    KitchenScene: { chime() {} },
    setTimeout,
  });
  vm.runInContext(`${fs.readFileSync(path.join(__dirname, '../src/app/kitchen-game.js'), 'utf8')}\nthis.KitchenGame = KitchenGame;`, ctx);
  let rebuilds = 0;
  const controls = { replaceChildren: () => rebuilds++ };
  const canvas = { getContext: () => ({}), addEventListener() {}, removeEventListener() {}, style: {} };
  const g = new ctx.KitchenGame({ canvas, controls, match, names: { me: 'Dudu', them: 'Bubu' } });
  return { g, rebuilds: () => rebuilds };
}

const clock = () => (performance.timeOrigin + performance.now()) / 1000;

test('the other baker’s moves don’t rebuild my controls', () => {
  const m = new KitchenMatch({ seed: 'G1', players: ['dudu', 'bubu'], me: 'dudu', referee: true, month: 11 });
  m.begin(clock() - 100);
  const { g, rebuilds } = game(m);
  g.renderControls();
  const before = rebuilds();
  g.receive({ t: 'op', who: 'bubu', n: 1, op: { k: 'dough', dough: 'sugar' } });
  assert.strictEqual(m.counters.bubu.dough, 'sugar');
  assert.strictEqual(rebuilds(), before);
});

test('my own scooting doesn’t rebuild my controls', () => {
  const now = clock();
  const m = new KitchenMatch({ seed: 'G2', players: ['dudu'], me: 'dudu', referee: true, month: 11 });
  m.begin(now - 100);
  m.mine({ k: 'dough', dough: m.order.dough }, now - 100);
  for (let i = 0; i < 6; i++) m.mine({ k: 'cut', shape: 'star', x: 100, y: 200 }, now - 100);
  m.ovenAsk('in', 0, now - 20);
  m.ovenAsk('out', 0, now - 4);
  const { g, rebuilds } = game(m);
  g.station = 'shape';
  g.held = 'star';
  g.renderControls();
  const before = rebuilds();
  assert.ok(g.scoot(0, 0.05));
  assert.strictEqual(rebuilds(), before);
});
