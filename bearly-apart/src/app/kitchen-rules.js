// The cookie kitchen's rules: the orders, baking, the icing neatness measure, the facts the judge gets, and the
// game's own scorer for when no vision model is around. Pure functions over plain objects, so the window and the node
// tests share them. Cookie coordinates are CookieShapes' 512 x 512 box.
const KitchenRules = (() => {
  const SH = typeof CookieShapes !== 'undefined' ? CookieShapes : require('./cookie-shapes.js');

  const COUNT = 6;
  const PER_TRAY = 3;
  const TRAYS = 2;
  const OVEN_SLOTS = 2;
  // bake: 0 is raw dough, UNDER and up is golden. It rises by 1 every BAKE.SEC seconds until golden (about a minute
  // in), then slows to 1 every AFTER_SEC, so a tray stays golden for about another minute before it starts to darken.
  const BAKE = { SEC: 70, AFTER_SEC: 172, RAW: 0.6, UNDER: 0.85, GOLDEN_HI: 1.2, BURNT: 1.45 };
  const SPREAD_PER_SEC = 1 / 90;
  const PATIENCE_SEC = 480;
  const LATE_STEP_SEC = 60;
  const LATE_MAX = 3;
  // A tray out of the oven stays warm (and soft enough to scoot back into shape) this long.
  const WARM_SEC = 30;
  // Scooting: swirling the matching cutter around a cookie. Each full turn pulls its edge in by PER_TURN of a full
  // spread; one move carries at most STEP; only circling between R_MIN and R_MAX (512 box, around its centre) counts.
  const SCOOT = { PER_TURN: 1 / 3, STEP: 0.05, R_MIN: 40, R_MAX: 360 };
  // The kitchen's version on the link: both windows of a bake must have the same one.
  const VERSION = 2;
  const SAMPLE_PX = 6;
  const CELL_PX = 24;

  const DOUGHS = [
    { id: 'sugar', name: 'Sugar', emoji: '🍬' },
    { id: 'gingerbread', name: 'Gingerbread', emoji: '🫚' },
    { id: 'chocolate-chip', name: 'Chocolate chip', emoji: '🍫' },
    { id: 'red-velvet', name: 'Red velvet', emoji: '❤️' },
    { id: 'double-chocolate', name: 'Double chocolate', emoji: '🟫' },
    { id: 'matcha', name: 'Matcha', emoji: '🍵' },
  ];
  // The tree's palette (tree-art.js), so the kitchen matches the ornaments.
  const ICING = { white: '#FFFFFF', red: '#D9534F', green: '#3F7D5C', pink: '#F6B5C1', gold: '#F2C14E', sky: '#7FB2E5', cocoa: '#8A5A3B', lavender: '#B9A7E8' };
  const TOPPINGS = {
    sprinkles: { name: 'Sprinkles', emoji: '🌈' },
    nonpareils: { name: 'Nonpareils', emoji: '⚪' },
    pearl: { name: 'Sugar pearl', emoji: '🫧' },
    candy: { name: 'Candy', emoji: '🍬', colors: ['red', 'green', 'gold', 'sky', 'pink'] },
    chip: { name: 'Chocolate chip', emoji: '🍫' },
    holly: { name: 'Holly', emoji: '🌿' },
    cane: { name: 'Candy cane', emoji: '🍭' },
    snowflake: { name: 'Snowflake', emoji: '❄️' },
    star: { name: 'Star', emoji: '⭐' },
    heart: { name: 'Heart', emoji: '❤️' },
    eye: { name: 'Candy eye', emoji: '👀' },
    blush: { name: 'Blush', emoji: '🌸' },
    leaf: { name: 'Mint leaf', emoji: '🍃' },
  };
  const THEMES = [
    { id: 'holiday', name: 'Holiday', colors: ['red', 'green', 'white', 'gold'], pieces: ['holly', 'cane', 'snowflake', 'star'] },
    { id: 'winter', name: 'Winter wonderland', colors: ['white', 'sky', 'lavender'], pieces: ['snowflake', 'pearl', 'nonpareils', 'star'] },
    { id: 'sweetheart', name: 'Sweetheart', colors: ['pink', 'red', 'white'], pieces: ['heart', 'blush', 'pearl'] },
    { id: 'birthday', name: 'Birthday party', colors: ['pink', 'sky', 'gold', 'lavender'], pieces: ['sprinkles', 'candy', 'star'] },
    { id: 'garden', name: 'Spring garden', colors: ['green', 'pink', 'lavender'], pieces: ['leaf', 'heart', 'pearl'] },
  ];
  const REQUESTS = [
    { id: 'sprinkles', text: 'Lots of sprinkles, please!' },
    { id: 'faces', text: 'Give them little faces!' },
    { id: 'star', text: 'At least one star, please!' },
    { id: 'soft', text: 'I like them soft. Nothing too dark!' },
    { id: 'colourful', text: 'As colourful as you can make them!' },
    { id: 'neat', text: 'Neat icing, please. I’m picky!' },
  ];
  // The tree's little animals come in as customers (their pictures are in assets/tree/items).
  const CUSTOMERS = ['polar-bear', 'penguin', 'snow-buddy', 'teddy-gift', 'rudolph', 'goose'];
  // Dressing the box before serving (ids only: the art owns the colours). Stickers sit on the rim, outside the cups:
  // x, y are 0..1 of the box, and the cups fill BOX.CUPS.
  const BOX = {
    colors: ['kraft', 'red', 'green', 'pink', 'white', 'navy', 'sky', 'lavender', 'gold'],
    patterns: ['plain', 'stripes', 'dots', 'snowflakes', 'plaid', 'hearts', 'stars'],
    ribbons: ['red', 'green', 'gold', 'pink', 'white', 'sky', 'navy', 'lavender'],
    bows: ['bow', 'rosette', 'none'],
    liners: ['white', 'red', 'green', 'pink', 'gold'],
    notes: {
      'happy-holidays': 'Happy Holidays!',
      'merry-christmas': 'Merry Christmas!',
      'made-with-love': 'Made with love ♥',
      'ho-ho-ho': 'Ho ho ho!',
      'seasons-eatings': 'Season’s eatings!',
      'for-you': 'Baked just for you',
      'warm-wishes': 'Warm wishes',
      'sweet-treats': 'Sweet treats!',
      xoxo: 'xoxo',
    },
    stickers: ['heart', 'star', 'snowflake', 'holly', 'cane', 'dudu', 'bubu', 'gingerbread'],
    MAX_STICKERS: 3,
    CUPS: { x0: 0.15, y0: 0.22, x1: 0.85, y1: 0.86 },
    // what counts toward the holiday and winter themes on the box itself
    HOLIDAY_NOTES: ['happy-holidays', 'merry-christmas', 'ho-ho-ho', 'seasons-eatings', 'warm-wishes'],
    THEMED: ['holiday', 'winter'],
  };
  const DEFAULT_STYLE = { color: 'kraft', pattern: 'plain', ribbon: 'red', bow: 'bow', liner: 'white', note: null, stickers: [] };
  // Each of ribbon, pattern, note and stickers adds this much to presentation, at most 1 in all.
  const DRESS_STEP = 0.4;
  const LEVEL_SCORE = { raw: 1, under: 3, golden: 5, dark: 3, burnt: 1 };
  const LINES = [
    [22, ['These are perfect! I’m not sharing a single one.', 'Wow. I’m framing one and eating the other five.', 'Bakery quality! Can I come back tomorrow?']],
    [17, ['Lovely! A couple of wobbles, but I’d buy these again.', 'Very nice! My tummy says thank you.', 'Pretty good! A little more care and they’d be perfect.']],
    [12, ['Not bad! I’ll eat them in the car.', 'Hmm, they taste better than they look.', 'Okay! Some of these were brave.']],
    [0, ['Are these cookies or a science project?', 'I… will be kind and say “interesting”.', 'My grandma would cry. Not happy tears.']],
  ];

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);

  function rng(seed) {
    let h = 2166136261;
    const str = String(seed);
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    let a = h >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pickOf = (r, list) => list[Math.floor(r() * list.length)];

  // Whether (x, y), as 0..1 of the box, is on its rim: in the box, outside the cups.
  function onRim(x, y) {
    const c = BOX.CUPS;
    if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return false;
    return x < c.x0 || x > c.x1 || y < c.y0 || y > c.y1;
  }

  // A box style with only known ids (anything else falls back to the default); at most 3 stickers, on the rim.
  function cleanStyle(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const pick = (v, list, dflt) => (list.includes(v) ? v : dflt);
    const stickers = (Array.isArray(r.stickers) ? r.stickers : [])
      .filter((t) => t && BOX.stickers.includes(t.kind) && onRim(Number(t.x), Number(t.y)))
      .slice(0, BOX.MAX_STICKERS)
      .map((t) => ({ kind: t.kind, x: Math.round(Number(t.x) * 1000) / 1000, y: Math.round(Number(t.y) * 1000) / 1000 }));
    return {
      color: pick(r.color, BOX.colors, DEFAULT_STYLE.color),
      pattern: pick(r.pattern, BOX.patterns, DEFAULT_STYLE.pattern),
      ribbon: r.ribbon === null ? null : pick(r.ribbon, BOX.ribbons, DEFAULT_STYLE.ribbon),
      bow: pick(r.bow, BOX.bows, DEFAULT_STYLE.bow),
      liner: pick(r.liner, BOX.liners, DEFAULT_STYLE.liner),
      note: Object.prototype.hasOwnProperty.call(BOX.notes, r.note) ? r.note : null,
      stickers,
    };
  }

  // How many things on the box count toward the order's theme (holiday and winter only).
  function boxThemePieces(style, themeId) {
    if (!BOX.THEMED.includes(themeId)) return 0;
    const theme = themeOf(themeId);
    return style.stickers.filter((t) => theme.pieces.includes(t.kind)).length + (BOX.HOLIDAY_NOTES.includes(style.note) ? 1 : 0);
  }

  // One order for both bakers. month: 0..11 (December is 11 and only takes holiday and winter); omit for any theme.
  function orderFor(seed, month) {
    const r = rng(`order:${seed}`);
    const dough = pickOf(r, DOUGHS);
    const themes = month === 11 ? THEMES.filter((t) => t.id === 'holiday' || t.id === 'winter') : THEMES;
    const theme = pickOf(r, themes);
    const request = pickOf(r, REQUESTS);
    const customer = pickOf(r, CUSTOMERS);
    const line = `${COUNT} ${dough.name.toLowerCase()} cookies, ${theme.name.toLowerCase()} style! ${request.text}`;
    return { dough: dough.id, count: COUNT, theme: theme.id, request: request.id, customer, line };
  }

  function bakeLevel(bake) {
    if (bake < BAKE.RAW) return 'raw';
    if (bake < BAKE.UNDER) return 'under';
    if (bake < BAKE.GOLDEN_HI) return 'golden';
    if (bake < BAKE.BURNT) return 'dark';
    return 'burnt';
  }
  const bakeScore = (bake) => LEVEL_SCORE[bakeLevel(bake)];

  // A tray's bake after `sec` more seconds in the oven: quick until golden, slow after.
  function bakeAfter(bake, sec) {
    const dt = Math.max(0, sec);
    if (bake >= BAKE.UNDER) return bake + dt / BAKE.AFTER_SEC;
    const toGolden = (BAKE.UNDER - bake) * BAKE.SEC;
    if (dt <= toGolden) return bake + dt / BAKE.SEC;
    return BAKE.UNDER + (dt - toGolden) / BAKE.AFTER_SEC;
  }

  // A stroke's points every SAMPLE_PX along it, so a slow stroke and a fast one weigh the same.
  function samples(pts) {
    if (!pts || !pts.length) return [];
    const out = [pts[0]];
    let carry = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1];
      const [bx, by] = pts[i];
      const len = Math.hypot(bx - ax, by - ay);
      if (!len) continue;
      let d = SAMPLE_PX - carry;
      while (d <= len) {
        out.push([ax + ((bx - ax) * d) / len, ay + ((by - ay) * d) / len]);
        d += SAMPLE_PX;
      }
      carry = len - (d - SAMPLE_PX);
    }
    return out;
  }

  // How clean a cookie's icing is: onCookie, the share of the icing that's on the cookie; blobs, the share piled up
  // in one spot (in a 24 px cell holding more than 3x the usual); neat = onCookie x (1 - blobs, at most half off).
  // null with no icing. A flood alone is always neat (it stays inside the edge).
  function neatness(c) {
    const pts = (c.icing || []).flatMap((s) => samples(s.pts));
    if (!pts.length) return c.flood ? { onCookie: 1, blobs: 0, neat: 1 } : null;
    const on = pts.filter(([x, y]) => SH.inside(c.shape, x, y, c.spread || 0)).length;
    const cells = new Map();
    for (const [x, y] of pts) {
      const key = `${Math.floor(x / CELL_PX)},${Math.floor(y / CELL_PX)}`;
      cells.set(key, (cells.get(key) || 0) + 1);
    }
    const counts = [...cells.values()].sort((a, b) => a - b);
    const median = counts[counts.length >> 1];
    const piled = counts.filter((n) => n > 3 * median).reduce((s, n) => s + n, 0);
    const onCookie = on / pts.length;
    const blobs = piled / pts.length;
    return { onCookie, blobs, neat: onCookie * (1 - Math.min(0.5, blobs)) };
  }

  // How far the pointer went around the cookie's centre (256, 256) going from a to b, in radians (never negative);
  // 0 when either point is outside the ring where swirling counts.
  function sweep(ax, ay, bx, by) {
    const ra = Math.hypot(ax - 256, ay - 256);
    const rb = Math.hypot(bx - 256, by - 256);
    if (ra < SCOOT.R_MIN || ra > SCOOT.R_MAX || rb < SCOOT.R_MIN || rb > SCOOT.R_MAX) return 0;
    let d = Math.atan2(by - 256, bx - 256) - Math.atan2(ay - 256, ax - 256);
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d <= -Math.PI) d += 2 * Math.PI;
    return Math.abs(d);
  }

  const themeOf = (id) => THEMES.find((t) => t.id === id) || THEMES[0];
  const coloursOf = (c) => [...(c.icing || []).map((s) => s.color), ...(c.flood ? [c.flood] : [])];
  const decorated = (c) => !!((c.icing && c.icing.length) || c.flood || (c.toppings && c.toppings.length));
  // what's on one cookie: each kind of topping, plus one for piped icing and one for flood
  const elementsOf = (c) => new Set((c.toppings || []).map((t) => t.kind)).size + (c.icing && c.icing.length ? 1 : 0) + (c.flood ? 1 : 0);

  function requestMet(id, cookies, neats) {
    if (!cookies.length) return false;
    const has = (c, kinds) => (c.toppings || []).some((t) => kinds.includes(t.kind));
    switch (id) {
      case 'sprinkles':
        return cookies.filter((c) => has(c, ['sprinkles', 'nonpareils'])).length >= 4;
      case 'faces':
        return cookies.filter((c) => (c.toppings || []).filter((t) => t.kind === 'eye').length >= 2).length >= 3;
      case 'star':
        return cookies.some((c) => c.shape === 'star');
      case 'soft':
        return cookies.every((c) => ['under', 'golden'].includes(bakeLevel(c.bake)));
      case 'colourful':
        return new Set(cookies.flatMap(coloursOf)).size >= 4;
      case 'neat': {
        const iced = neats.filter((n) => n);
        return iced.length >= 3 && mean(iced.map((n) => n.neat)) >= 0.85;
      }
      default:
        return false;
    }
  }

  // What the game measures about one box, for the judge and for its own scorer. style: how the box is dressed.
  function facts(cookies, order, servedSec, style) {
    const list = (cookies || []).slice(0, COUNT);
    const theme = themeOf(order.theme);
    const neats = list.map(neatness);
    const st = cleanStyle(style);
    return {
      count: list.length,
      doughs: list.filter((c) => c.dough === order.dough).length,
      bakes: list.map((c) => bakeLevel(c.bake)),
      spread: list.map((c) => Math.round((c.spread || 0) * 100) / 100),
      neat: neats.map((n) => (n ? Math.round(n.neat * 100) / 100 : null)),
      toppingKinds: [...new Set(list.flatMap((c) => (c.toppings || []).map((t) => t.kind)))],
      colours: [...new Set(list.flatMap(coloursOf))],
      shapes: [...new Set(list.map((c) => c.shape))],
      decorated: list.filter(decorated).length,
      elements: list.map(elementsOf),
      themePieces: list.filter((c) => (c.toppings || []).some((t) => theme.pieces.includes(t.kind)) || coloursOf(c).some((k) => k !== 'white' && theme.colors.includes(k))).length,
      request: requestMet(order.request, list, neats),
      waitedSec: Math.round(servedSec || 0),
      box: { color: st.color, pattern: st.pattern, ribbon: st.ribbon, bow: st.bow, liner: st.liner, note: st.note ? BOX.notes[st.note] : null, stickers: st.stickers.map((t) => t.kind), themePieces: boxThemePieces(st, order.theme) },
    };
  }

  // How dressed a box is: a ribbon, a pattern, a note and stickers, DRESS_STEP each, at most 1.
  function dressLift(box) {
    if (!box) return 0;
    const n = (box.ribbon ? 1 : 0) + (box.pattern && box.pattern !== 'plain' ? 1 : 0) + (box.note ? 1 : 0) + (box.stickers && box.stickers.length ? 1 : 0);
    return Math.min(1, n * DRESS_STEP);
  }

  // A cookie's icing neatness (0..1) as a grade: only clean lines score high.
  const neatGrade = (x) => (x >= 0.95 ? 5 : x >= 0.85 ? 4 : x >= 0.7 ? 3 : x >= 0.5 ? 2 : 1);

  // The game's own grades (each 1..5) from the facts, and points off for keeping the customer waiting.
  function score(f, order) {
    const n = f.count;
    const want = order.count || COUNT;
    const bake = n ? clamp(Math.round(mean(f.bakes.map((l) => LEVEL_SCORE[l]))), 1, 5) : 1;
    // every cookie counts: an iced one by how neat it is, one with no icing as plain (2)
    const icing = n ? clamp(Math.round(mean(f.neat.map((x) => (x === null ? 2 : neatGrade(x))))), 1, 5) : 1;
    // golden, unspread, decorated and neatly iced cookies; each raw or burnt one (up to two) and a short box spoil it
    const golden = f.bakes.filter((l) => l === 'golden').length / COUNT;
    const tidy = f.spread.filter((s) => s < 0.5).length / COUNT;
    const neatAll = f.neat.reduce((s, x) => s + (x === null ? 0.5 : x), 0) / COUNT;
    const spoiled = Math.min(2, f.bakes.filter((l) => l === 'raw' || l === 'burnt').length);
    const look = 0.3 * golden + 0.2 * tidy + 0.2 * (f.decorated / COUNT) + 0.3 * neatAll;
    // a dressed box (ribbon, pattern, note, stickers) lifts it by at most 1
    const presentation = clamp(Math.round(1 + 4 * look + dressLift(f.box)) - spoiled - (n < want ? 1 : 0), 1, 5);
    // how much is on each cookie, plus how many different toppings, colours and (at half weight) shapes the box uses
    const rich = (f.elements || []).reduce((s, e) => s + e, 0) / COUNT;
    const variety = f.toppingKinds.length + Math.max(0, f.colours.length - 1) + Math.floor(Math.max(0, f.shapes.length - 1) / 2);
    const inventive = clamp(Math.round(0.8 * rich + 0.2 * Math.min(10, variety)), 1, 5);
    // start from 5 and take one off for each wrong or missing cookie, a weak theme (two for none) and a missed wish
    // the box's own holiday or winter pieces count as one cookie's worth at most
    const themed = f.themePieces + Math.min(1, f.box ? f.box.themePieces : 0);
    const theme = themed >= 3 ? 0 : themed >= 1 ? 1 : 2;
    const orderScore = clamp(5 - (n - f.doughs) - Math.max(0, want - n) - theme - (f.request ? 0 : 1), 1, 5);
    const late = f.waitedSec <= PATIENCE_SEC ? 0 : Math.min(LATE_MAX, Math.ceil((f.waitedSec - PATIENCE_SEC) / LATE_STEP_SEC));
    return { bake, icing, presentation, inventive, order: orderScore, late, total: bake + icing + presentation + inventive + orderScore - late };
  }

  // The final grades with a model's verdict: bake and the order come from the game's measurements, presentation and
  // inventive from the model, clean icing halfway between. Without a verdict, the game's own.
  function blend(game, ai) {
    if (!ai) return game;
    const out = { bake: game.bake, icing: Math.round((game.icing + ai.icing) / 2), presentation: ai.presentation, inventive: ai.inventive, order: game.order, late: game.late };
    out.total = out.bake + out.icing + out.presentation + out.inventive + out.order - out.late;
    return out;
  }

  // The higher total wins; a tie goes to the cleaner icing, then to the AI's pick, then to a coin from the seed.
  function winnerOf(scores, seed, aiWinner) {
    const { dudu, bubu } = scores;
    if (dudu.total !== bubu.total) return dudu.total > bubu.total ? 'dudu' : 'bubu';
    if (dudu.icing !== bubu.icing) return dudu.icing > bubu.icing ? 'dudu' : 'bubu';
    if (aiWinner === 'dudu' || aiWinner === 'bubu') return aiWinner;
    return rng(`${seed}:coin`)() < 0.5 ? 'dudu' : 'bubu';
  }

  // A customer line for one box when no AI wrote one.
  function line(s, seed) {
    const [, lines] = LINES.find(([min]) => s.total >= min);
    return pickOf(rng(`${seed}:line:${s.total}`), lines);
  }

  return { BOX, DEFAULT_STYLE, COUNT, PER_TRAY, TRAYS, OVEN_SLOTS, BAKE, SPREAD_PER_SEC, PATIENCE_SEC, LATE_STEP_SEC, LATE_MAX, WARM_SEC, SCOOT, VERSION, DOUGHS, ICING, TOPPINGS, THEMES, REQUESTS, CUSTOMERS, rng, orderFor, bakeLevel, bakeScore, bakeAfter, samples, sweep, neatness, themeOf, onRim, cleanStyle, facts, dressLift, score, blend, winnerOf, line };
})();

if (typeof module !== 'undefined') module.exports = KitchenRules;
