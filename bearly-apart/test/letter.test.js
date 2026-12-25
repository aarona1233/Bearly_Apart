const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const L = require('../src/main/letter');

const video = Buffer.from('not really a video, but the same bytes should come back');

test('the letter opens with the pairing code that sealed it', () => {
  const file = L.seal(video, 'bears-aaaa');
  assert.ok(L.fits(file.subarray(0, L.HEAD), 'bears-aaaa'));
  assert.deepEqual(L.open(file, 'bears-aaaa'), video);
  assert.ok(!file.includes(video.subarray(0, 12)), 'nothing readable in the file');
});

test('another pairing code, no code, or a damaged file gets nothing', () => {
  const file = L.seal(video, 'bears-aaaa');
  for (const topic of ['bears-bbbb', '', undefined]) {
    assert.equal(L.fits(file, topic), false);
    assert.equal(L.open(file, topic), null);
  }
  const bad = Buffer.from(file);
  bad[bad.length - 1] ^= 1;
  assert.equal(L.open(bad, 'bears-aaaa'), null);
  assert.equal(L.open(Buffer.from('hello'), 'bears-aaaa'), null);
  assert.throws(() => L.seal(video, ''));
});

test('the player can ask for part of the video', () => {
  assert.deepEqual([L.answer(100).status, L.answer(100).end], [200, 99]);
  const from = (r) => (({ status, start, end }) => [status, start, end])(L.answer(100, r));
  assert.deepEqual(from('bytes=0-'), [206, 0, 99]);
  assert.deepEqual(from('bytes=10-19'), [206, 10, 19]);
  assert.deepEqual(from('bytes=90-500'), [206, 90, 99]);
  assert.deepEqual(from('bytes=-10'), [206, 90, 99]);
  assert.equal(L.answer(100, 'bytes=100-').status, 416);
  assert.equal(L.answer(100, 'bytes=10-19').headers['Content-Range'], 'bytes 10-19/100');
});

test('the shipped letter is sealed, never a plain video', () => {
  const head = fs.readFileSync(path.join(__dirname, '..', 'assets', 'advent', 'letter.dat')).subarray(0, 64);
  assert.equal(head.subarray(0, 4).toString(), 'BAL1');
  assert.ok(!head.includes('ftyp'));
});
