// The Christmas letter: the video behind December 25 (assets/advent/letter.dat). It's personal and the repo is public,
// so the file is sealed with a key made from the pairing code, which only these two computers have. Any other copy of
// the app (or anyone who downloads the file) can't open it, and their door 25 just works without it.
// The file: 'BAL1', a 16-byte key check, a 12-byte iv, a 16-byte tag, then the video (AES-256-GCM).
const crypto = require('crypto');

const MAGIC = Buffer.from('BAL1');
const HEAD = 4 + 16 + 12 + 16;

function keysFor(topic) {
  const k = Buffer.from(crypto.hkdfSync('sha256', Buffer.from(String(topic || '')), Buffer.from('bearly-apart-letter'), Buffer.from('christmas-2026'), 48));
  return { key: k.subarray(0, 32), check: k.subarray(32) };
}

function seal(video, topic) {
  if (!topic) throw new Error('no pairing code to seal with');
  const { key, check } = keysFor(topic);
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update(video), c.final()]);
  return Buffer.concat([MAGIC, check, iv, c.getAuthTag(), body]);
}

// Can this pairing code open the file that starts with these bytes? Needs only the first HEAD bytes.
function fits(head, topic) {
  if (!topic || !head || head.length < HEAD || !head.subarray(0, 4).equals(MAGIC)) return false;
  return crypto.timingSafeEqual(head.subarray(4, 20), keysFor(topic).check);
}

// The video, or null when it isn't ours or was damaged.
function open(file, topic) {
  if (!fits(file, topic)) return null;
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', keysFor(topic).key, file.subarray(20, 32));
    d.setAuthTag(file.subarray(32, 48));
    return Buffer.concat([d.update(file.subarray(HEAD)), d.final()]);
  } catch {
    return null;
  }
}

// What to answer a <video> asking for `range` ("bytes=0-", "bytes=500-999", or nothing): jumping around in the video
// and playing it again both need partial answers.
function answer(size, range) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(range || '');
  const headers = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' };
  if (!m || (!m[1] && !m[2])) return { status: 200, start: 0, end: size - 1, headers: { ...headers, 'Content-Length': String(size) } };
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start >= size || start > end) return { status: 416, headers: { 'Content-Range': `bytes */${size}` } };
  return { status: 206, start, end, headers: { ...headers, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${size}` } };
}

module.exports = { HEAD, seal, fits, open, answer };
