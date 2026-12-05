// The fight's direct link: only the pure clock helpers run in node (the WebRTC parts need a window).
const test = require('node:test');
const assert = require('node:assert');
const L = require('../src/app/fight-link.js');

test('the clock offset is the median, so one slow answer doesn\u2019t move it', () => {
  // their clock reads 250 ms ahead of ours; the midpoint of a round trip is (t0 + t1) / 2
  const samples = [];
  for (let i = 0; i < 9; i++) samples.push({ t0: i * 100, t1: i * 100 + 10, their: i * 100 + 5 + 250 });
  samples.push({ t0: 1000, t1: 1000 + 1590, their: 1000 + 795 + 900 }); // slow, lopsided answer: offset reads 900
  assert.strictEqual(L.offsetFrom(samples), 250);
});

test('round trip is the median', () => {
  const s = [5, 6, 7, 300, 6].map((d, i) => ({ t0: i * 10, t1: i * 10 + d, their: 0 }));
  assert.strictEqual(L.rttFrom(s), 6);
});
