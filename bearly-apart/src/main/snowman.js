// The snowman yard: unlocked by its calendar door (Dec 9), a backyard where you roll snowballs, stack them and dress
// the snowman from a box of parts (the physics and drawing live in the window: snow-physics.js, snow-art.js, yard.js).
// This file has the parts in the box and the snowmen you send each other. No Electron here.
//
// A finished snowman goes to the other app as a "yard" message ({ op: 'snowman', at, recipe }); that app answers
// { op: 'got', at }. Until the answer comes back, it's sent again when the relay reconnects or they come back
// (ntfy only keeps messages for about 12 hours).

// Every part in the box: its name, its emoji and its shelf. "bonus" ones aren't in the box on the day; Santa brings
// them on later doors (their door extras are "sm-<id>").
// How a part behaves comes from its shelf: sticks push into the snow, hats sit on top, scarves wrap round, and the
// rest stick on where you put them (as: overrides that).
const SHELVES = {
  stick: '🪵 Sticks',
  coal: '⚫ Coal & buttons',
  eyes: '👀 Eyes',
  nose: '🥕 Noses',
  mouth: '😊 Mouths',
  hat: '🎩 Hats',
  scarf: '🧣 Scarves',
  glasses: '🕶️ Glasses',
  extra: '🧤 Extras',
};
const PARTS = {
  stick: { name: 'stick', emoji: '🪵', shelf: 'stick' },
  'stick-fork': { name: 'forked stick', emoji: '🪵', shelf: 'stick' },
  'stick-crooked': { name: 'crooked stick', emoji: '🪵', shelf: 'stick' },
  'stick-twig': { name: 'twiggy stick', emoji: '🌿', shelf: 'stick' },
  'stick-birch': { name: 'birch stick', emoji: '🪵', shelf: 'stick' },
  'stick-long': { name: 'long curvy stick', emoji: '🪵', shelf: 'stick' },
  broom: { name: 'broom', emoji: '🧹', shelf: 'stick' },

  coal: { name: 'piece of coal', emoji: '⚫', shelf: 'coal' },
  'coal-big': { name: 'big lump of coal', emoji: '⚫', shelf: 'coal' },
  pebble: { name: 'pebble', emoji: '🪨', shelf: 'coal' },
  'button-red': { name: 'red button', emoji: '🔴', shelf: 'coal' },
  'button-gold': { name: 'gold button', emoji: '🟡', shelf: 'coal' },
  'button-green': { name: 'green button', emoji: '🟢', shelf: 'coal' },
  'button-blue': { name: 'blue button', emoji: '🔵', shelf: 'coal' },

  'eye-coal': { name: 'coal eye', emoji: '👁️', shelf: 'eyes' },
  'eye-googly': { name: 'googly eye', emoji: '👀', shelf: 'eyes' },
  'eye-sleepy': { name: 'sleepy eye', emoji: '😌', shelf: 'eyes' },
  'eye-heart': { name: 'heart eye', emoji: '😍', shelf: 'eyes' },
  'eye-sparkle': { name: 'sparkly eye', emoji: '✨', shelf: 'eyes' },
  'brow-twig': { name: 'twig eyebrow', emoji: '🤨', shelf: 'eyes' },

  carrot: { name: 'carrot nose', emoji: '🥕', shelf: 'nose' },
  'carrot-crooked': { name: 'crooked carrot', emoji: '🥕', shelf: 'nose' },
  'carrot-tiny': { name: 'tiny carrot', emoji: '🥕', shelf: 'nose' },
  'bear-snout': { name: 'bear snout', emoji: '🐻', shelf: 'nose' },
  'red-nose': { name: 'red Rudolph nose', emoji: '🔴', shelf: 'nose', bonus: true },

  'mouth-pebbles': { name: 'pebble smile', emoji: '🙂', shelf: 'mouth' },
  'mouth-w': { name: 'bear mouth', emoji: '🐻', shelf: 'mouth' },
  'mouth-open': { name: 'happy mouth', emoji: '😃', shelf: 'mouth' },
  'mouth-cane': { name: 'candy-cane smile', emoji: '🍭', shelf: 'mouth' },
  blush: { name: 'pair of rosy cheeks', emoji: '😊', shelf: 'mouth' },

  'top-hat': { name: 'top hat', emoji: '🎩', shelf: 'hat' },
  'beanie-red': { name: 'red beanie', emoji: '🧶', shelf: 'hat' },
  'beanie-green': { name: 'green beanie', emoji: '🧶', shelf: 'hat' },
  bucket: { name: 'bucket', emoji: '🪣', shelf: 'hat' },
  flowerpot: { name: 'flower pot', emoji: '🪴', shelf: 'hat' },
  earmuffs: { name: 'pair of earmuffs', emoji: '🎧', shelf: 'hat' },
  bow: { name: 'big bow', emoji: '🎀', shelf: 'hat' },
  'santa-hat': { name: 'Santa hat', emoji: '🎅', shelf: 'hat', bonus: true },
  'bubu-ears': { name: 'pair of Bubu ears', emoji: '🐻‍❄️', shelf: 'hat', bonus: true },
  'dudu-ears': { name: 'pair of Dudu ears', emoji: '🐻', shelf: 'hat', bonus: true },
  crown: { name: 'crown', emoji: '👑', shelf: 'hat', bonus: true },

  'scarf-red': { name: 'striped scarf', emoji: '🧣', shelf: 'scarf' },
  'scarf-green': { name: 'green knit scarf', emoji: '🧣', shelf: 'scarf' },
  'scarf-rainbow': { name: 'rainbow scarf', emoji: '🌈', shelf: 'scarf' },
  lights: { name: 'string of lights', emoji: '💡', shelf: 'scarf', bonus: true },

  glasses: { name: 'pair of round glasses', emoji: '👓', shelf: 'glasses' },
  sunglasses: { name: 'pair of sunglasses', emoji: '🕶️', shelf: 'glasses' },
  'heart-glasses': { name: 'pair of heart sunglasses', emoji: '💗', shelf: 'glasses' },
  'star-glasses': { name: 'pair of star glasses', emoji: '⭐', shelf: 'glasses' },
  monocle: { name: 'monocle', emoji: '🧐', shelf: 'glasses' },
  goggles: { name: 'pair of ski goggles', emoji: '🥽', shelf: 'glasses' },

  'mitten-red': { name: 'red mitten', emoji: '🧤', shelf: 'extra' },
  'mitten-blue': { name: 'blue mitten', emoji: '🧤', shelf: 'extra' },
  bowtie: { name: 'bow tie', emoji: '🎀', shelf: 'extra' },
  boba: { name: 'boba tea', emoji: '🧋', shelf: 'extra' },
  cocoa: { name: 'mug of cocoa', emoji: '☕', shelf: 'extra' },
  'candy-cane': { name: 'candy cane', emoji: '🍬', shelf: 'extra' },
  heart: { name: 'little heart', emoji: '💗', shelf: 'extra' },
  bird: { name: 'little robin', emoji: '🐦', shelf: 'extra', as: 'rest' },
};
const AS = { stick: 'insert', hat: 'rest', scarf: 'wrap' };
const behaviour = (id) => PARTS[id]?.as || AS[PARTS[id]?.shelf] || 'face';

// Door extras for snowman parts are "sm-<id>" (so they never clash with ornament names).
const PREFIX = 'sm-';
const isPartGift = (item) => typeof item === 'string' && item.startsWith(PREFIX) && !!PARTS[item.slice(PREFIX.length)];
const partOf = (item) => (isPartGift(item) ? item.slice(PREFIX.length) : null);
const BONUS = Object.keys(PARTS).filter((id) => PARTS[id].bonus);
const BONUS_GIFTS = BONUS.map((id) => PREFIX + id);

// The parts in this person's box: everything but the bonus ones, plus the bonus ones their opened doors brought.
function boxFor(bonusOwned) {
  const have = new Set(bonusOwned || []);
  return Object.keys(PARTS).filter((id) => !PARTS[id].bonus || have.has(id));
}

// ---------- a finished snowman ----------
//
// recipe: { balls: [[x, y, r, flat]], parts: [[id, x, y, angle, scale, on]] } in the yard's units, the base's bottom
// centre at (0, 0), y down; "on" is the ball a part sits on (an index into balls) or -1.
const MAX_BALLS = 10;
const MAX_PARTS = 70;
const num = (v, lo, hi) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : null);

function cleanRecipe(r) {
  if (!r || !Array.isArray(r.balls)) return null;
  const balls = [];
  for (const b of r.balls.slice(0, MAX_BALLS)) {
    if (!Array.isArray(b)) continue;
    const x = num(b[0], -600, 600);
    const y = num(b[1], -1400, 40);
    const rr = num(b[2], 6, 200);
    if (x === null || y === null || rr === null) continue;
    balls.push([Math.round(x), Math.round(y), Math.round(rr), b[3] ? 1 : 0]);
  }
  if (!balls.length) return null;
  const parts = [];
  for (const p of Array.isArray(r.parts) ? r.parts.slice(0, MAX_PARTS) : []) {
    if (!Array.isArray(p) || !PARTS[p[0]]) continue;
    const x = num(p[1], -800, 800);
    const y = num(p[2], -1600, 60);
    const a = num(p[3], -10, 10);
    const s = num(p[4], 0.3, 3);
    const on = num(p[5], -1, balls.length - 1);
    if ([x, y, a, s, on].includes(null)) continue;
    parts.push([p[0], Math.round(x), Math.round(y), Math.round(a * 100) / 100, Math.round(s * 100) / 100, Math.round(on)]);
  }
  return { balls, parts };
}

// ---------- the session: my snowman, theirs, and the work in progress ----------

const RESEND_MS = 10 * 60_000;
const MAX_DRAFT = 400_000;

class YardSession {
  constructor({ config, publish, load, save, onChange = () => {}, onGift = () => {}, now = () => Date.now(), log = () => {} }) {
    Object.assign(this, { config, publish, save, onChange, onGift, now, log });
    const s = load() || {};
    this.data = { draft: s.draft || null, mine: s.mine || null, theirs: s.theirs || null, seen: !!s.seen, theirsSeen: s.theirsSeen || 0, lastSendAt: 0 };
  }

  persist() {
    const { draft, mine, theirs, seen, theirsSeen } = this.data;
    this.save({ draft, mine, theirs, seen, theirsSeen });
  }

  // Their snowman came and the yard hasn't been opened since (the tab's dot).
  unseen() {
    return !!this.data.theirs && this.data.theirsSeen < this.data.theirs.at;
  }

  view() {
    const { draft, mine, theirs, seen } = this.data;
    return { draft, mine: mine ? { recipe: mine.recipe, at: mine.at, got: !!mine.got } : null, theirs, seen, unseen: this.unseen() };
  }

  // The work in progress (the window's whole yard, opaque here), kept so leaving the tab doesn't lose it.
  saveDraft(draft) {
    const text = JSON.stringify(draft ?? null);
    if (text.length > MAX_DRAFT) return { ok: false, error: 'That yard is too big to keep.' };
    this.data.draft = draft ?? null;
    this.persist();
    return { ok: true };
  }

  // The first visit's welcome (the bears coming out) only plays once; looking at the yard also sees their snowman.
  markSeen() {
    const theirs = this.data.theirs?.at || 0;
    if (this.data.seen && this.data.theirsSeen >= theirs) return { ok: true };
    this.data.seen = true;
    this.data.theirsSeen = theirs;
    this.persist();
    this.onChange();
    return { ok: true };
  }

  // "He's done!": keep this one as mine and send it over.
  async finish(recipe) {
    const r = cleanRecipe(recipe);
    if (!r) return { ok: false, error: 'There’s no snowman to send yet.' };
    this.data.mine = { recipe: r, at: this.now(), got: false };
    this.persist();
    this.onChange();
    await this.send();
    return { ok: true };
  }

  async send() {
    const m = this.data.mine;
    if (!m || m.got) return;
    this.data.lastSendAt = this.now();
    const text = JSON.stringify({ v: 1, op: 'snowman', at: m.at, recipe: m.recipe });
    try {
      await this.publish(text);
    } catch (err) {
      this.log(`[yard] couldn’t send the snowman (${err.message}); trying again later`);
    }
  }

  // The relay came back, or they did: if they never said they got my snowman, send it again (not too often).
  resend() {
    const m = this.data.mine;
    if (!m || m.got || this.now() - this.data.lastSendAt < RESEND_MS) return;
    this.send();
  }

  // A "yard" message from their app.
  receive(text) {
    let msg;
    try {
      msg = JSON.parse(text);
    } catch {
      return;
    }
    if (msg?.v !== 1) return;
    if (msg.op === 'got') {
      if (this.data.mine && msg.at === this.data.mine.at && !this.data.mine.got) {
        this.data.mine.got = true;
        this.persist();
        this.onChange();
      }
      return;
    }
    if (msg.op !== 'snowman') return;
    const recipe = cleanRecipe(msg.recipe);
    const at = Number(msg.at) || 0;
    if (!recipe || !at) return;
    this.publish(JSON.stringify({ v: 1, op: 'got', at })).catch(() => {});
    if (this.data.theirs && this.data.theirs.at >= at) return; // seen this one (or a newer one) already
    this.data.theirs = { recipe, at };
    this.persist();
    this.onChange();
    this.onGift(this.data.theirs);
  }

  // The demo's pretend partner: their snowman turns up here without going anywhere.
  pretendTheirs(recipe) {
    const r = cleanRecipe(recipe);
    if (!r) return;
    this.data.theirs = { recipe: r, at: this.now() };
    this.persist();
    this.onChange();
    this.onGift(this.data.theirs);
  }
}

module.exports = { SHELVES, PARTS, PREFIX, BONUS, BONUS_GIFTS, behaviour, isPartGift, partOf, boxFor, cleanRecipe, YardSession, MAX_BALLS, MAX_PARTS };
