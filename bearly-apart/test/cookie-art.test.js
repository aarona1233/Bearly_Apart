// The cookie art's colour names come from KitchenRules.ICING. The kitchen window used to load the art before the rules,
// so every named colour fell back to white: the art has to look the names up when it draws, and the window loads the
// rules first anyway.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

globalThis.CookieShapes = require('../src/app/cookie-shapes.js');

test('named colours resolve even when the art loads before the rules', () => {
  delete globalThis.KitchenRules;
  delete require.cache[require.resolve('../src/app/cookie-art.js')];
  const CookieArt = require('../src/app/cookie-art.js');
  globalThis.KitchenRules = require('../src/app/kitchen-rules.js');
  assert.strictEqual(CookieArt.colorOf('red', '#FFFFFF'), '#D9534F');
  assert.strictEqual(CookieArt.colorOf('#123456', 'x'), '#123456');
  assert.strictEqual(CookieArt.colorOf('plaid', '#FFFFFF'), '#FFFFFF');
});

test('kitchen.html loads the rules before the art', () => {
  const html = fs.readFileSync(path.join(__dirname, '../src/app/kitchen.html'), 'utf8');
  assert.ok(html.indexOf('kitchen-rules.js') < html.indexOf('cookie-art.js'));
});
