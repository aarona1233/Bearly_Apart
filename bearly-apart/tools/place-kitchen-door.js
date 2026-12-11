// Places the cookie kitchen's door in the shipped doors.dat, by the agreed rule (advent.pickKitchenDay): the first
// ornament door at least 3 days after the release that isn't the fight's door, a pinned door, a door moved by hand
// (found by comparing doors.dat with the default doors) or Christmas Eve / Christmas Day. It prints ONLY the ornament
// that door holds, never the day, so the surprise stays one.
//
// At release:
//   1. node tools/place-kitchen-door.js --release YYYY-MM-DD           prints the ornament
//   2. put it in KITCHEN_DOOR.instead (src/main/advent.js)
//   3. node tools/place-kitchen-door.js --release YYYY-MM-DD --write   re-encodes assets/advent/doors.dat
//   4. npm test
// Without --release it uses today (New York time). If no door fits before Christmas Eve it stops and says so.
const fs = require('fs');
const path = require('path');
const A = require('../src/main/advent');
const T = require('../src/main/tree');

const TZ = 'America/New_York';
const PEOPLE = ['aaron', 'yimei'];
const FILE = path.join(__dirname, '..', 'assets', 'advent', 'doors.dat');

function fail(text, code = 1) {
  console.error(text);
  process.exit(code);
}

const args = process.argv.slice(2);
const write = args.includes('--write');
const at = args.indexOf('--release');
const date = at >= 0 ? args[at + 1] : '';
if (at >= 0 && !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) fail('Give the release date as --release YYYY-MM-DD.');
const releaseMs = date ? Date.parse(`${date}T17:00:00Z`) : Date.now(); // noon in New York
const release = T.seasonDay(releaseMs, TZ);
if (!release) fail('That date isn’t in the advent season (November 27 to December 25).');
const year = T.seasonYear(releaseMs, TZ);

const kinds = Object.keys(T.KINDS).concat('heart-half');
const seed = A.seedFor(PEOPLE, year);
const shipped = A.cleanContents(A.decode(fs.readFileSync(FILE, 'utf8')), kinds);
const byDay = A.order(shipped, seed);

const placed = A.kitchenDay(shipped, byDay);
if (placed) {
  const item = shipped[byDay[placed]].more?.[0];
  if (A.KITCHEN_DOOR.instead === item) fail('doors.dat already has the kitchen door, and KITCHEN_DOOR.instead matches it. Nothing to do.', 0);
  fail(`doors.dat already has the kitchen door. Set KITCHEN_DOOR.instead to '${item}' so the default doors match it.`);
}

// The doors moved by hand (0.13.1's yard swap): where doors.dat differs from the default doors, leaving out the
// kitchen door itself, which the defaults hold as soon as KITCHEN_DOOR.instead is set.
const plain = A.DEFAULT_CONTENTS.map((c) => (c.kind === 'kitchen' ? { kind: 'ornament', item: c.more[0], more: c.more.slice(1) } : c));
const defaults = A.cleanContents(plain, kinds);
const defaultDays = A.order(defaults, seed);
const moved = [];
for (let d = 1; d <= A.DOORS; d++) if (JSON.stringify(shipped[byDay[d]]) !== JSON.stringify(defaults[defaultDays[d]])) moved.push(d);

const day = A.pickKitchenDay(shipped, byDay, release, moved);
if (!day) fail('No ornament door fits between 3 days after the release and Christmas Eve. Nothing changed.', 2);

const index = byDay[day];
const item = shipped[index].item;
const next = A.cleanContents(A.withKitchenDoor(shipped, index), kinds);
// Checks, without saying the day: only that one door changed, no door moved, it's still to come, and its ornament
// comes with it from Santa.
for (let i = 0; i < shipped.length; i++) if (i !== index && JSON.stringify(next[i]) !== JSON.stringify(shipped[i])) fail('Another door changed. Nothing written.');
if (JSON.stringify(A.order(next, seed)) !== JSON.stringify(byDay)) fail('The order of the doors changed. Nothing written.');
if (A.kitchenDay(next, byDay) < release + A.KITCHEN_GAP) fail('The kitchen door would not be in the future. Nothing written.');
if (A.fightDay(next, byDay) !== A.fightDay(shipped, byDay)) fail('The fight door moved. Nothing written.');
if (next[index].more?.[0] !== item) fail('The ornament would be lost from its door. Nothing written.');

console.log(`KITCHEN_DOOR.instead = '${item}'  (Santa's extras on that door after: ${next[index].more.length})`);
if (!write) {
  console.log('Put that in src/main/advent.js, then run this again with --write.');
  process.exit(0);
}
if (A.KITCHEN_DOOR.instead !== item) fail(`Set KITCHEN_DOOR.instead in src/main/advent.js to '${item}' first, so the default doors match doors.dat.`);
const withDoor = A.cleanContents(A.DEFAULT_CONTENTS, kinds);
if (A.kitchenDay(withDoor, A.order(withDoor, seed)) !== A.kitchenDay(next, byDay)) fail('The default doors put the kitchen on another door. Nothing written.');
fs.writeFileSync(FILE, A.encode(next));
console.log('doors.dat written. Now run npm test.');
