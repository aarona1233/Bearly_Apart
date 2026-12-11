// The cutters' contract only (the art replaces the point lists): every shape is a closed outline in the 512 box,
// inside() agrees with it, a spread cookie is bigger, and each has an area.
const test = require('node:test');
const assert = require('node:assert');
const S = require('../src/app/cookie-shapes.js');

const NEEDED = ['round', 'star', 'heart', 'tree', 'person', 'bear', 'snowflake', 'mitten'];

test('every shape is a closed outline inside the 512 box', () => {
  for (const n of NEEDED) assert.ok(S.SHAPES[n], `missing ${n}`);
  assert.deepStrictEqual(S.NAMES.slice().sort(), Object.keys(S.SHAPES).sort());
  for (const [n, s] of Object.entries(S.SHAPES)) {
    assert.ok(s.pts.length >= 12, `${n} has too few points`);
    for (const [x, y] of s.pts) assert.ok(x >= 0 && x <= 512 && y >= 0 && y <= 512, `${n} point ${x},${y} is outside the box`);
  }
});

test('the centre is inside every shape and a corner is outside', () => {
  for (const n of S.NAMES) {
    assert.ok(S.inside(n, 256, 256), `${n} centre`);
    assert.ok(!S.inside(n, 4, 4), `${n} corner`);
  }
});

test('a spread cookie is bigger: the first point past the edge is on it once spread', () => {
  for (const n of S.NAMES) {
    let x = 256;
    while (x < 512 && S.inside(n, x, 256)) x++;
    assert.ok(x < 512, `${n} has an edge to the right of the centre`);
    assert.ok(!S.inside(n, x + 1, 256, 0) && S.inside(n, x + 1, 256, 1), `${n} at spread 1`);
  }
});

test('every shape has an area', () => {
  for (const n of S.NAMES) assert.ok(S.area(n) > 10000, `${n} area`);
});
