const test = require('node:test');
const assert = require('node:assert');
const { fitBounds } = require('../src/main/window-bounds');

const KITCHEN = { width: 1280, height: 860, minWidth: 900, minHeight: 620 };
const laptop = { x: 0, y: 0, width: 1440, height: 875 };
const second = { x: 1440, y: 0, width: 2560, height: 1400 };

test('no saved place: the default size, centred (no position), shrunk to fit a small screen', () => {
  assert.deepStrictEqual(fitBounds(null, [second], KITCHEN), { width: 1280, height: 860 });
  assert.deepStrictEqual(fitBounds(undefined, [{ x: 0, y: 0, width: 1024, height: 700 }], KITCHEN), { width: 1024, height: 700 });
  assert.deepStrictEqual(fitBounds(null, [], KITCHEN), { width: 1280, height: 860 });
});

test('a saved place on a screen comes back as it was', () => {
  const saved = { x: 1600, y: 80, width: 1500, height: 1000 };
  assert.deepStrictEqual(fitBounds(saved, [laptop, second], KITCHEN), saved);
});

test('a saved place is kept at least the minimum size and inside its screen', () => {
  assert.deepStrictEqual(fitBounds({ x: 100, y: 50, width: 400, height: 300 }, [laptop], KITCHEN), { x: 100, y: 50, width: 900, height: 620 });
  // hanging off the right and bottom edges: pulled back in
  assert.deepStrictEqual(fitBounds({ x: 1000, y: 500, width: 1280, height: 860 }, [laptop], KITCHEN), { x: 160, y: 15, width: 1280, height: 860 });
  // bigger than the screen now: as big as the screen
  assert.deepStrictEqual(fitBounds({ x: 0, y: 0, width: 3000, height: 2000 }, [laptop], KITCHEN), { x: 0, y: 0, width: 1440, height: 875 });
});

test('a saved place on a screen that is gone opens at the default size instead', () => {
  const onGone = { x: 1600, y: 80, width: 1280, height: 860 };
  assert.deepStrictEqual(fitBounds(onGone, [laptop], KITCHEN), { width: 1280, height: 860 });
  // only a sliver of its title bar would show: as good as gone
  assert.deepStrictEqual(fitBounds({ x: 1420, y: 100, width: 1280, height: 860 }, [laptop], KITCHEN), { width: 1280, height: 860 });
  assert.deepStrictEqual(fitBounds({ x: 'a', y: 0, width: 10, height: 10 }, [laptop], KITCHEN), { width: 1280, height: 860 });
});
