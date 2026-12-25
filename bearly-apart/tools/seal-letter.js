// Seals the Christmas video for door 25: node tools/seal-letter.js <video.mp4> [settings folder]
// Uses the pairing code in that folder's config.json (this computer's own by default) and never prints it.
const fs = require('fs');
const path = require('path');
const { seal, open } = require('../src/main/letter');

const [video, dir = path.join(process.env.APPDATA || '', 'Bearly Apart')] = process.argv.slice(2);
const { topic } = JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8')).relay;
const plain = fs.readFileSync(video);
const file = seal(plain, topic);
if (!open(file, topic)?.equals(plain)) throw new Error('the sealed letter did not open again');
const out = path.join(__dirname, '..', 'assets', 'advent', 'letter.dat');
fs.writeFileSync(out, file);
console.log(`✓ sealed ${(file.length / 1e6).toFixed(1)} MB → ${path.relative(process.cwd(), out)}`);
