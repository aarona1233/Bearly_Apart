// The snowball fight's rules: bears, snowballs, forts and aiming.
const test = require('node:test');
const assert = require('node:assert');
const R = require('../src/app/fight-rules.js');

// A ball from a bear's hand that reaches (tx, ty) after T seconds.
function throwAt(bear, tx, ty, T) {
  const h = R.hand(bear);
  return { x: h.x, y: h.y, vx: (tx - h.x) / T, vy: (ty - h.y - 0.5 * R.GRAV * T * T) / T, from: bear.name, minD: Infinity };
}

function fly(ball, target, forts) {
  for (let i = 0; i < 2400; i++) {
    const ev = R.stepBall(ball, 1 / 240, target, forts);
    if (ev) return ev;
  }
  return null;
}

test('a hop goes about as high as the demo’s and lands', () => {
  const b = R.newBear('dudu');
  R.stepBear(b, { hop: true }, 1 / 120);
  let peak = b.y;
  for (let i = 0; i < 120; i++) {
    R.stepBear(b, {}, 1 / 120);
    peak = Math.max(peak, b.y);
  }
  const want = R.HOP_V ** 2 / (2 * R.BGRAV);
  assert.ok(Math.abs(peak - want) <= 5, `peak ${peak} vs ${want}`);
  assert.strictEqual(b.y, 0);
});

test('bears stay in their own half and can’t move while ducking', () => {
  const d = { ...R.newBear('dudu'), x: 330 };
  const b = { ...R.newBear('bubu'), x: 670 };
  for (let i = 0; i < 120; i++) {
    R.stepBear(d, { dir: 1 }, 1 / 120);
    R.stepBear(b, { dir: -1 }, 1 / 120);
  }
  assert.strictEqual(d.x, 336);
  assert.strictEqual(b.x, 664);
  const c = R.newBear('dudu');
  R.stepBear(c, { dir: 1, duck: true }, 1 / 120);
  assert.strictEqual(c.x, 200);
  assert.strictEqual(c.duck, true);
  const a = R.newBear('dudu');
  R.stepBear(a, { hop: true }, 1 / 120);
  R.stepBear(a, { duck: true }, 1 / 120);
  assert.strictEqual(a.duck, false);
});

test('a flat ball at a standing bear hits, at a ducking bear behind its fort it hits the fort, over everything it lands', () => {
  const dudu = R.newBear('dudu');
  const forts = R.newForts();

  const bubu = R.newBear('bubu');
  assert.strictEqual(fly(throwAt(dudu, bubu.x, R.G - 60, 0.5), bubu, forts), 'hit');

  const hiding = { ...R.newBear('bubu'), x: 664 };
  R.stepBear(hiding, { duck: true }, 1 / 120);
  assert.strictEqual(hiding.duck, true);
  assert.strictEqual(fly(throwAt(dudu, hiding.x, R.G - 30, 0.5), hiding, forts), 'fort');

  assert.strictEqual(fly(throwAt(dudu, 500, R.G, 0.6), bubu, forts), 'ground');
});

test('aiming mirrors for Bubu', () => {
  assert.ok(R.aimVel({ x0: 500, y0: 300, x: 400, y: 350 }, 'dudu').vx > 0);
  assert.ok(R.aimVel({ x0: 500, y0: 300, x: 600, y: 350 }, 'bubu').vx < 0);
  assert.strictEqual(R.aimVel({ x0: 500, y0: 300, x: 400, y: 350 }, 'bubu'), null);
  assert.strictEqual(R.aimVel({ x0: 500, y0: 300, x: 490, y: 300 }, 'dudu'), null);
  const v = R.aimVel({ x0: 1500, y0: 300, x: 500, y: 300 }, 'dudu');
  assert.ok(Math.abs(Math.hypot(v.vx, v.vy) - R.MAX_V) < 1e-6);
});

test('a fort shrinks 7 per block and never below 38', () => {
  const f = R.newForts().dudu;
  const heights = [];
  for (let i = 0; i < 10; i++) heights.push(R.chip(f));
  assert.deepStrictEqual(heights, [79, 72, 65, 58, 51, 44, 38, 38, 38, 38]);
  assert.strictEqual(f.h, 38);
});

// Plays a match to the end, feeding each ball's result from a script; returns the step kinds.
function play(m, outs, stopAfter) {
  const kinds = [];
  let i = 0;
  for (let guard = 0; guard < 200; guard++) {
    if (m.await === 'ball') {
      R.apply(m, { k: 'ball', id: i, out: outs[i++] });
      kinds.push('ball');
      continue;
    }
    const n = R.next(m);
    if (!n) break;
    R.apply(m, n.step);
    kinds.push(n.step.k);
    if (n.step.k === stopAfter) break;
  }
  return kinds;
}

test('a 3-ball fight: one half each, then the most hits wins', () => {
  let seed = 't1';
  for (let i = 2; R.cheatRoll(seed, false); i++) seed = 't' + i;
  assert.strictEqual(R.cheatRoll(seed, false), false);
  const m = R.newMatch({ count: 3, seed });
  R.apply(m, { k: 'start', first: 'dudu' });
  const kinds = play(m, ['hit', 'ground', 'fort', 'hit', 'hit', 'ground']);
  assert.deepStrictEqual(kinds, ['turn', 'ball', 'turn', 'ball', 'turn', 'ball', 'switch', 'turn', 'ball', 'turn', 'ball', 'turn', 'ball', 'end']);
  assert.strictEqual(m.winner, 'bubu');
  assert.deepStrictEqual(m.score, { dudu: 1, bubu: 2 });
});

test('Bubu’s cheat: once, only when she runs out, never in sudden death', () => {
  let seed = 'c0';
  for (let i = 1; !R.cheatRoll(seed, true); i++) seed = 'c' + i;
  const m = R.newMatch({ count: 3, seed });
  R.apply(m, { k: 'start', first: 'bubu' });
  const kinds = play(m, ['ground', 'ground', 'ground'], 'cheat');
  assert.deepStrictEqual(kinds, ['turn', 'ball', 'turn', 'ball', 'turn', 'ball', 'cheat']);
  assert.strictEqual(m.balls.bubu, 1);
  assert.strictEqual(m.cheated, true);
  assert.strictEqual(R.next(m).step.k, 'turn');
  R.apply(m, R.next(m).step);
  R.apply(m, { k: 'ball', id: 3, out: 'ground' });
  assert.strictEqual(R.next(m).step.k, 'switch');

  // Never in sudden death: a seed whose roll sits between 30% and 80% (no cheat while she's ahead, a cheat whenever
  // she's behind or tied), with Bubu ahead when she first runs out and tied when she runs out in sudden death.
  let s2 = 'd0';
  for (let i = 1; !(R.cheatRoll(s2, true) && !R.cheatRoll(s2, false)); i++) s2 = 'd' + i;
  const m2 = R.newMatch({ count: 1, seed: s2 });
  R.apply(m2, { k: 'start', first: 'bubu' });
  const k2 = play(m2, ['hit', 'hit'], 'sd');
  assert.deepStrictEqual(k2, ['turn', 'ball', 'switch', 'turn', 'ball', 'sd'], 'ahead at 1 : 0 she rolled and didn’t cheat');
  assert.deepStrictEqual(m2.score, { dudu: 1, bubu: 1 });
  R.apply(m2, R.next(m2).step);
  R.apply(m2, { k: 'ball', id: 3, out: 'ground' });
  assert.strictEqual(m2.thrower, 'bubu');
  assert.strictEqual(m2.balls.bubu, 0);
  assert.strictEqual(m2.score.bubu, m2.score.dudu, 'out of snowballs and tied, where the roll would give her one');
  assert.strictEqual(R.next(m2).step.k, 'sdnext');
  const k3 = play(m2, ['ground', 'hit', 'ground']);
  assert.ok(!k3.includes('cheat'));
  assert.strictEqual(m2.cheated, false);
  assert.strictEqual(m2.winner, 'bubu');
});

test('sudden death: one each until one gets the edge', () => {
  let seed = 'e0';
  for (let i = 1; R.cheatRoll(seed, true); i++) seed = 'e' + i;
  assert.strictEqual(R.cheatRoll(seed, true), false);
  const m = R.newMatch({ count: 1, seed });
  R.apply(m, { k: 'start', first: 'dudu' });
  const kinds = play(m, ['ground', 'ground', 'ground', 'ground', 'hit', 'ground']);
  assert.deepStrictEqual(kinds, ['turn', 'ball', 'switch', 'turn', 'ball', 'sd', 'turn', 'ball', 'sdnext', 'turn', 'ball', 'sdnext', 'turn', 'ball', 'sdnext', 'turn', 'ball', 'end']);
  assert.strictEqual(m.winner, 'dudu');
});

test('the cheat roll is 80% behind and 30% ahead', () => {
  let b = 0;
  let a = 0;
  for (let i = 0; i < 2000; i++) {
    if (R.cheatRoll('s' + i, true)) b++;
    if (R.cheatRoll('s' + i, false)) a++;
  }
  assert.ok(Math.abs(b / 2000 - 0.8) < 0.04);
  assert.ok(Math.abs(a / 2000 - 0.3) < 0.04);
});

test('the coin is fair and the same on both computers', () => {
  assert.strictEqual(R.coin('x1'), R.coin('x1'));
  let d = 0;
  for (let i = 0; i < 2000; i++) if (R.coin('k' + i) === 'dudu') d++;
  assert.ok(Math.abs(d / 2000 - 0.5) < 0.04);
  const run = (seed) => {
    const r = R.rng(seed);
    return Array.from({ length: 8 }, () => r());
  };
  assert.deepStrictEqual(run('a'), run('a'), 'the same seed gives the same numbers');
  assert.strictEqual(new Set(run('a')).size, 8);
  assert.ok(run('a').every((x) => x >= 0 && x < 1));
  assert.notDeepStrictEqual(run('a'), run('b'), 'another seed gives others');
  assert.notDeepStrictEqual(run('ABCDEFGHIJKL'), run('ABCDEFGHIJKL:r1'), 'a rematch’s seed too');
});
