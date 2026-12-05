// The Snowman tab (Rooms → ⛄ Snowman): a backyard where snow falls, Bubu and Dudu come out, and you roll snowballs,
// stack them and dress the snowman from a box of parts. It opens once its calendar door (Dec 5) is open.
//
// The physics is snow-physics.js and the drawings snow-art.js; this file is the game: rolling picks up snow, a ball
// resting still on another packs on (cozy: it's nudged to the middle first), a ball resting on the ground gets a
// flat bottom, hats settle onto heads, and "He's done!" freezes him and sends him to the other app (main keeps
// a copy and resends until it hears back). The work in progress is saved in main, so leaving the tab keeps it.
//
// Units are the yard's (1000 x 700, y down, the ground at SnowArt.GROUND). Window globals: $, el, toast, data, live.

let yd = null; // the yard's view from main: { open, demo, names, box, parts, shelves, lit, draft, mine, theirs, seen }
let Y = null; // the running yard (world, snow, bears…), made the first time the tab shows
let ydShown = false;
let ydShelf = 'stick';
let ydStartOver = 0;

const YG = SnowArt.GROUND;
const YCOL = 8;
const YNCOL = Math.ceil(SnowArt.W / YCOL) + 1;
const YSNOW = 18; // full snow depth
const YMAX_BALLS = 9;
const YBEARS = { idle: [36, 136, 6, 6], walkR: [223, 177, 8, 10], walkL: [431, 177, 8, 10], wave: [667, 121, 4, 6], bounce: [869, 134, 5, 8], sad: [1062, 164, 8, 6], happy: [1284, 136, 6, 8], hop: [1488, 143, 6, 8], talk: [1699, 137, 6, 7] };
const YBEAR_H = 112;
// Where both heads are in each frame of the sheet ([middle x, top y, width] in the cell; Dudu, then Bubu), for
// their Santa hats. Made by tools/find-yard-heads.py.
const YHEADS = {"idle":[[[53,10,79],[140,14,73]],[[52,7,75],[139,10,76]],[[53,7,75],[138,13,75]],[[52,7,77],[139,11,75]],[[52,8,69],[135,14,80]],[[53,9,77],[140,14,74]]],"walkR":[[[67,15,89],[146,26,54]],[[60,12,91],[143,22,57]],[[63,13,91],[145,28,54]],[[60,11,90],[143,23,56]],[[60,10,90],[143,22,56]],[[61,10,91],[144,22,56]],[[61,9,90],[144,22,56]],[[61,7,89],[143,20,56]]],"walkL":[[[130,7,89],[48,20,56]],[[130,9,90],[47,22,56]],[[130,10,91],[47,22,56]],[[131,10,90],[48,22,56]],[[131,11,90],[48,23,56]],[[128,13,91],[46,28,54]],[[131,12,91],[48,22,57]],[[124,15,89],[45,26,54]]],"wave":[[[51,4,75],[139,7,77]],[[51,3,75],[138,6,77]],[[51,3,75],[139,6,77]],[[52,3,76],[139,6,77]]],"bounce":[[[54,9,77],[140,15,71]],[[52,9,75],[139,6,74]],[[53,5,77],[140,12,75]],[[53,6,75],[139,12,76]],[[54,10,76],[139,17,73]]],"sad":[[[51,21,75],[137,26,77]],[[53,18,76],[136,35,78]],[[54,15,74],[131,37,77]],[[64,46,67],[135,49,51]],[[54,20,74],[137,29,76]],[[67,4,103],[150,31,45]],[[54,14,73],[131,36,82]],[[50,21,64],[131,27,84]]],"happy":[[[52,13,78],[141,18,73]],[[54,12,77],[141,15,73]],[[59,14,76],[142,16,67]],[[54,10,77],[141,16,72]],[[55,9,80],[141,15,66]],[[53,8,78],[140,12,73]]],"hop":[[[54,8,80],[140,13,72]],[[54,8,80],[140,12,72]],[[53,7,79],[140,14,72]],[[55,8,80],[141,11,71]],[[55,6,82],[141,12,70]],[[56,9,82],[141,14,69]]],"talk":[[[53,11,77],[141,20,74]],[[54,14,76],[139,26,69]],[[52,11,76],[139,18,75]],[[59,17,72],[141,23,71]],[[53,11,76],[139,20,73]],[[53,8,77],[140,17,74]]]};
const YHOME = 330; // where the bears stand

const ydBearsImg = new Image();
ydBearsImg.src = 'ba://asset/yard%2Fbears.webp';

// ---------- the view from main ----------

window.ba.onYard?.((view) => {
  const first = !yd;
  yd = view;
  if (Y && view.theirs?.at !== Y.theirsAt) {
    ydPlaceTheirs();
    if (ydShown && view.theirs) ydSay(`${view.names.them} made you one! ⛄`, 'hop', 3200);
  }
  if (ydShown && view.open && view.seen && view.unseen) window.ba.yard({ type: 'seen' });
  if (ydShown) ydRenderShell(first);
});

async function ydLoad() {
  if (!yd) yd = await window.ba.yardGet();
  return yd;
}

function yardShown(on) {
  ydShown = on;
  if (!on) {
    if (Y) ydSave(true);
    return;
  }
  ydLoad().then(() => {
    if (!ydShown) return;
    ydRenderShell(true);
    ydLoop();
    // their snowman has been seen now (the tab's dot goes); the first visit says so when its welcome ends
    if (yd.open && yd.seen && yd.theirs) window.ba.yard({ type: 'seen' });
  });
}

// ---------- the page around the yard ----------

function ydRenderShell(rebuild) {
  const root = $('yard-root');
  if (!root || !yd) return;
  if (!yd.open) {
    root.replaceChildren(el('div', { className: 'card' }, el('h2', { textContent: '⛄ Snowman' }), el('p', { className: 'hint', textContent: 'The snowman yard opens with its calendar door.' })));
    return;
  }
  if (rebuild || !$('yard-canvas')) {
    const canvas = el('canvas', { id: 'yard-canvas', className: 'yard-canvas' });
    const stage = el('div', { className: 'yard-stage' }, canvas);
    const head = el('div', { className: 'yard-head' }, el('h2', { textContent: '⛄ The snowman yard' }), el('p', { className: 'hint', id: 'yard-hint' }));
    const tools = el('div', { className: 'yard-tools', id: 'yard-tools' });
    const box = el('div', { className: 'card yard-box', id: 'yard-box' });
    root.replaceChildren(el('div', { className: 'card yard-card' }, head, stage, tools), box);
    ydBindCanvas(canvas);
    if (!Y) ydStart();
  }
  ydRenderTools();
  ydRenderBox();
  ydHint();
}

function ydRenderTools() {
  const tools = $('yard-tools');
  if (!tools || !Y) return;
  const them = yd.names.them;
  const man = ydSnowman();
  tools.replaceChildren();
  if (Y.frozen) {
    tools.append(
      el('span', { className: 'yard-sent', textContent: yd.mine?.got ? `✅ ${them} has him` : `💌 Sent to ${them}` }),
      el('button', { className: 'ghost small', textContent: '✏️ Keep building', onclick: () => ydUnfreeze(true) }),
    );
  } else {
    const ready = man && man.balls >= 2 && man.standing;
    tools.append(
      el('button', {
        className: 'small',
        textContent: `✅ He’s done! Send him to ${them}`,
        disabled: !ready,
        title: ready ? '' : 'Stack two or three snowballs first, and let him stand',
        onclick: () => ydFinish(),
      }),
    );
  }
  const again = el('button', {
    className: 'ghost small',
    textContent: Date.now() - ydStartOver < 4000 ? 'Sure? Tap again to clear the yard' : '🔄 Start over',
    onclick: () => {
      if (Date.now() - ydStartOver < 4000) {
        ydStartOver = 0;
        ydClear();
      } else {
        ydStartOver = Date.now();
        setTimeout(ydRenderTools, 4100);
      }
      ydRenderTools();
    },
  });
  tools.append(again);
  if (yd.demo) tools.append(el('span', { className: 'hint', textContent: '🎬 Demo' }));
}

function ydRenderBox() {
  const box = $('yard-box');
  if (!box) return;
  // not while a part is on its way out of the box (that would drop it), and only when something changed
  const key = `${ydShelf}|${yd.box.join()}`;
  if (Y?.carry || box.dataset.key === key) return;
  box.dataset.key = key;
  const have = new Set(yd.box);
  const shelves = Object.entries(yd.shelves);
  if (!shelves.some(([k]) => k === ydShelf)) ydShelf = shelves[0][0];
  const chips = el('div', { className: 'tr-swatches yard-shelves' });
  for (const [k, label] of shelves) {
    const b = el('button', { className: `tr-chip${k === ydShelf ? ' on' : ''}`, textContent: label });
    b.onclick = () => {
      ydShelf = k;
      ydRenderBox();
    };
    b.type = 'button';
    chips.append(b);
  }
  const grid = el('div', { className: 'yard-grid' });
  const ids = Object.keys(yd.parts).filter((id) => yd.parts[id].shelf === ydShelf);
  for (const id of ids) {
    const p = yd.parts[id];
    const owned = have.has(id);
    const cv = el('canvas', { width: 128, height: 128 });
    const tile = el('button', { type: 'button', className: `yard-tile${owned ? '' : ' locked'}`, title: owned ? `${p.name}: drag it onto your snowman` : `${p.name}: Santa brings this one later 🎅` }, cv, el('small', { textContent: owned ? p.name.replace(/^(pair of|piece of|big lump of|mug of|string of) /, '') : '🎅 later' }));
    const ctx = cv.getContext('2d');
    if (owned) SnowArt.icon(ctx, id, 64, 64, 112, { t: 0, lit: true });
    else {
      ctx.globalAlpha = 0.18;
      SnowArt.icon(ctx, id, 64, 64, 112, { t: 0 });
      ctx.globalAlpha = 1;
    }
    tile.dataset.id = id;
    if (owned) tile.addEventListener('pointerdown', (e) => ydCarryFromBox(e, id, tile));
    grid.append(tile);
  }
  box.replaceChildren(el('h3', { textContent: '🧺 The parts box' }), el('p', { className: 'hint', textContent: 'Drag a part onto your snowman. While you hold it: scroll (or Q / E) to turn it, Shift + scroll (or + / −) to resize it. Drag a part off him to move it, or back here to put it away.' }), chips, grid);
}

function ydHint() {
  const h = $('yard-hint');
  if (!h || !Y) return;
  const them = yd.names.them;
  const balls = ydBalls().filter((b) => !b.theirs);
  const man = ydSnowman();
  let text;
  if (Y.intro) text = 'Bubu and Dudu are coming out…';
  else if (Y.frozen) text = yd.mine?.got ? `He’s in ${them}’s yard too ⛄ Tap Keep building to change him.` : `Sent to ${them} ⛄ He shows up in their yard once their app is on.`;
  else if (!balls.length) text = 'Press on the snow and drag to roll a snowball. It grows as it rolls ❄️';
  else if (balls.length === 1) text = 'Roll it bigger for his bottom, then press on the snow again for the next one.';
  else if (!man || man.balls < 2) text = 'Lift a smaller ball onto a bigger one and hold it still for a moment: it packs on.';
  else if (man.balls === 2) text = 'Two down! One more on top for his head?';
  else if (!man.standing) text = 'Let him settle…';
  else text = 'He stands! ⛄ Dress him up from the box below, then send him to ' + them + '.';
  if (yd.theirs && !Y.frozen && balls.length === 0) text += ` (${them}’s snowman is by the fence.)`;
  h.textContent = text;
}

// ---------- starting the yard ----------

function ydStart() {
  const world = SnowPhysics.createWorld({ width: SnowArt.W, height: SnowArt.H, ground: YG });
  world.left = 236; // the house's wall
  Y = {
    world,
    snow: new Float32Array(YNCOL).map((_, i) => YSNOW - 2 + 2 * Math.sin(i * 0.7)),
    uid: 1,
    carry: null,
    grab: null,
    frozen: false,
    stood: false,
    timers: new Map(),
    wob: new Map(),
    fx: [],
    saidAt: 0,
    said: new Set(),
    dirty: false,
    savedAt: 0,
    last: performance.now(),
    t0: performance.now(),
    bears: { x: YHOME, row: 'idle', t0: 0, until: 0, target: null, say: null, sayUntil: 0, hidden: false },
    intro: false,
    theirsAt: null,
    theirs: null,
    lastLine: performance.now(),
  };
  if (yd.draft) ydRestore(yd.draft);
  ydPlaceTheirs();
  if (!yd.seen) {
    Y.intro = true;
    Object.assign(Y.bears, { hidden: true, x: 130 });
    setTimeout(() => ydBears({ hidden: false, target: YHOME }), 900);
    setTimeout(() => ydSay('The snow is perfect for packing! ⛄', 'wave', 3200), 3600);
    setTimeout(() => ydSay('Let’s build a snowman!', 'talk', 3200), 7000);
    setTimeout(() => {
      Y.intro = false;
      window.ba.yard({ type: 'seen' });
      ydHint();
    }, 10_200);
  } else setTimeout(() => ydSay(ydPick(['Back to build? ⛄', 'More snow fell! ❄️', 'Hi hi! 🤍']), 'wave', 2600), 600);
}

const ydPick = (list) => list[Math.floor(Math.random() * list.length)];

// ---------- pieces and bodies ----------

function ydBallPiece(r, extra = {}) {
  const p = SnowPhysics.ball(r);
  p.uid = extra.uid || Y.uid++;
  Y.uid = Math.max(Y.uid, p.uid + 1);
  p.seed = extra.seed || p.uid * 7 + 3;
  p.on = extra.on ?? null;
  return p;
}

function ydPartPiece(id, s, extra = {}) {
  const d = SnowArt.PARTS[id];
  const k = (v) => v * s;
  const geom = d.shapes.map((sh) => (sh.t === 'c' ? { t: 'c', x: k(sh.x), y: k(sh.y), r: k(sh.r) } : { t: 's', x1: k(sh.x1), y1: k(sh.y1), x2: k(sh.x2), y2: k(sh.y2), r: k(sh.r) }));
  const p = SnowPhysics.part(id, geom, { collide: d.as === 'rest' ? 'all' : 'ground' });
  p.uid = extra.uid || Y.uid++;
  Y.uid = Math.max(Y.uid, p.uid + 1);
  p.s = s;
  p.as = d.as;
  p.on = extra.on ?? null;
  return p;
}

const ydMine = () => Y.world.bodies.filter((b) => !b.theirs);

// Every snowball in the yard with where it is.
function ydBalls() {
  const out = [];
  for (const b of Y.world.bodies)
    for (const e of b.entries) {
      if (e.piece.kind !== 'ball') continue;
      const p = SnowPhysics.poseOf(b, e);
      out.push({ body: b, piece: e.piece, x: p.x, y: p.y, a: p.a, r: e.piece.r, theirs: !!b.theirs });
    }
  return out;
}

// My snowman: the body with the most snowballs (if it has two or more), and whether he's standing.
function ydSnowman() {
  let best = null;
  for (const b of ydMine()) {
    const n = b.entries.filter((e) => e.piece.kind === 'ball').length;
    if (n >= 2 && (!best || n > best.balls)) best = { body: b, balls: n };
  }
  if (!best) return null;
  const base = ydBase(best.body);
  best.standing = !!base?.flat && Math.abs(ydTilt(best.body)) < 0.25 && Y.world.speed(best.body) < 25 && !best.body.held;
  return best;
}

const ydWrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// How far a body leans from standing up straight, as a world angle. A ball is packed at whatever angle it had rolled
// to, so it's its flat bottom that says which way is up (a body without one counts as upright).
function ydTilt(body) {
  const e = body.entries.find((e) => e.piece.kind === 'ball' && e.piece.flat);
  return e ? ydWrap(body.a + e.la + (e.piece.downAngle || 0)) : 0;
}

// A body's lowest snowball.
function ydBase(body) {
  let best = null;
  let low = -Infinity;
  for (const e of body.entries) {
    if (e.piece.kind !== 'ball') continue;
    const p = SnowPhysics.poseOf(body, e);
    if (p.y + e.piece.r > low) {
      low = p.y + e.piece.r;
      best = e.piece;
    }
  }
  return best;
}

// ---------- the other one's snowman, by the fence ----------

function ydPlaceTheirs() {
  if (!Y) return;
  if (Y.theirs) Y.world.remove(Y.theirs);
  Y.theirs = null;
  Y.theirsAt = yd.theirs?.at ?? null;
  const r = yd.theirs?.recipe;
  if (!r) return;
  const X = 850;
  const items = [];
  const uids = [];
  r.balls.forEach(([x, y, rr, flat]) => {
    const p = ydBallPiece(rr);
    if (flat) SnowPhysics.flatten(p, 0);
    uids.push(p.uid);
    items.push({ piece: p, x: X + x, y: YG + y, a: 0 });
  });
  for (const [id, x, y, a, s, on] of r.parts) {
    if (!SnowArt.PARTS[id]) continue;
    const p = ydPartPiece(id, s, { on: uids[on] ?? null });
    if (p.as !== 'rest') p.collide = 'none';
    items.push({ piece: p, x: X + x, y: YG + y, a });
  }
  Y.theirs = Y.world.add(SnowPhysics.newBody(items, 0, { frozen: true, theirs: true }));
}

// ---------- saving and restoring the work in progress ----------

function ydSerialize() {
  const bodies = ydMine().map((b) => ({
    frozen: !!b.frozen,
    a: +b.a.toFixed(3),
    pieces: b.entries.map((e) => {
      const p = SnowPhysics.poseOf(b, e);
      const base = { uid: e.piece.uid, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, a: +p.a.toFixed(3), on: e.piece.on };
      return e.piece.kind === 'ball' ? { k: 'b', r: +e.piece.r.toFixed(1), flat: !!e.piece.flat, down: e.piece.flat ? +(e.piece.downAngle || 0).toFixed(3) : undefined, seed: e.piece.seed, ...base } : { k: 'p', part: e.piece.part, s: +e.piece.s.toFixed(2), att: e.piece.collide === 'none', ...base };
    }),
  }));
  return { v: 1, bodies, snow: [...Y.snow].map((d) => Math.round(d * 10) / 10), stood: Y.stood, frozen: Y.frozen };
}

function ydRestore(d) {
  if (d?.v !== 1) return;
  for (const b of d.bodies || []) {
    const items = [];
    for (const q of b.pieces || []) {
      if (q.k === 'b') {
        const p = ydBallPiece(q.r, { uid: q.uid, seed: q.seed, on: q.on });
        if (q.flat) SnowPhysics.flatten(p, q.down ?? -q.a);
        items.push({ piece: p, x: q.x, y: q.y, a: q.a });
      } else if (SnowArt.PARTS[q.part]) {
        const p = ydPartPiece(q.part, q.s, { uid: q.uid, on: q.on });
        if (q.att && p.as !== 'rest') p.collide = 'none';
        items.push({ piece: p, x: q.x, y: q.y, a: q.a });
      }
    }
    if (items.length) Y.world.add(SnowPhysics.newBody(items, b.a || 0, { frozen: !!b.frozen }));
  }
  if (Array.isArray(d.snow) && d.snow.length === YNCOL) Y.snow = Float32Array.from(d.snow);
  Y.stood = !!d.stood;
  Y.frozen = !!d.frozen;
}

function ydSave(now = false) {
  if (!Y || !Y.dirty) return;
  if (!now && (Date.now() - Y.savedAt < 3000 || Y.grab || Y.carry)) return;
  Y.dirty = false;
  Y.savedAt = Date.now();
  window.ba.yard({ type: 'draft', draft: ydSerialize() });
}

// ---------- the bears ----------

function ydBears(change) {
  Object.assign(Y.bears, change);
}

// The pair says something (and plays an animation for a while).
function ydSay(text, row = 'talk', ms = 3000) {
  if (!Y || Y.bears.hidden) return;
  const now = performance.now();
  Object.assign(Y.bears, { say: text, sayUntil: now + ms, row, t0: now, until: now + ms });
  Y.saidAt = now;
}

// Says a line the first time something happens (or every time, with always).
function ydOnce(key, text, row, ms, always = false) {
  if (!always && Y.said.has(key)) return;
  Y.said.add(key);
  ydSay(text, row, ms);
}

function ydBearsStep(now, dt) {
  const b = Y.bears;
  if (b.hidden) return;
  if (b.target !== null && b.target !== undefined) {
    const dx = b.target - b.x;
    if (Math.abs(dx) < 3) {
      b.x = b.target;
      b.target = null;
      b.row = 'idle';
    } else {
      b.x += Math.sign(dx) * Math.min(Math.abs(dx), 95 * dt);
      b.row = dx > 0 ? 'walkR' : 'walkL';
    }
    return;
  }
  if (b.until && now > b.until) {
    b.until = 0;
    b.row = 'idle';
  }
  // now and then they wander a little, or say something
  if (!b.until && now - Y.lastLine > 26_000 && !Y.carry && !Y.grab) {
    Y.lastLine = now;
    if (Math.random() < 0.5) b.target = YHOME + (Math.random() - 0.5) * 90;
    else ydSay(ydPick(['It’s so cold! 🥶', 'I love building with you 🤍', 'Snowball fight after? ❄️', 'He needs a scarf! 🧣', 'Look, it’s still snowing ✨']), ydPick(['talk', 'hop', 'bounce']), 2800);
  }
}

function ydDrawBears(ctx, now) {
  const b = Y.bears;
  if (b.hidden || !ydBearsImg.complete || !ydBearsImg.naturalWidth) return;
  const [top, h, n, fps] = YBEARS[b.row] || YBEARS.idle;
  const i = Math.floor(((now - (b.t0 || 0)) / 1000) * fps) % n;
  const dh = YBEAR_H;
  const dw = (192 * dh) / h;
  ctx.drawImage(ydBearsImg, 192 * i, top, 192, h, b.x - dw / 2, YG - dh + 6, dw, dh);
  if (document.body.classList.contains('christmas')) {
    // in the Christmas look they wear Santa hats, like the bear at the top of the window (tips pointing apart)
    const [dudu, bubu] = YHEADS[b.row]?.[i] || YHEADS.idle[0];
    const k = dh / h;
    const at = (spot, w, other) => ydSantaHat(ctx, b.x - dw / 2 + spot[0] * k, YG - dh + 6 + spot[1] * k, w * k, spot[0] < other[0]);
    if (bubu && dudu) at(bubu, Math.max(bubu[2], dudu[2] * 0.75), dudu);
    if (dudu && bubu) at(dudu, dudu[2], bubu);
  }
  if (b.say && now < b.sayUntil) ydBubble(ctx, b.x, YG - dh - 14, b.say);
}

// A Santa hat on a head whose top middle is (x, y) and which is w wide; flip sends the tip to the left. The same
// hat as the header bear's (app.js bearFace), drawn on its 40-wide face where the head is 29 wide with its top at (20, 9).
const YHAT = {
  body: new Path2D('M8.6 11.6Q10.4 3 20.6 2.4Q29.6 2 33.8 9.4L30.4 11.6Q28.4 7.6 24.6 8.2Z'),
  trim: (() => {
    const p = new Path2D();
    p.roundRect(6.6, 8.6, 25.6, 5, 2.5);
    return p;
  })(),
  pom: (() => {
    const p = new Path2D();
    p.arc(33.6, 10.4, 3.1, 0, Math.PI * 2);
    return p;
  })(),
};
function ydSantaHat(ctx, x, y, w, flip) {
  const s = w / 29;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip ? -s : s, s);
  ctx.translate(-20, -9);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#4a251f';
  ctx.fillStyle = '#d94c55';
  ctx.fill(YHAT.body);
  ctx.stroke(YHAT.body);
  ctx.fillStyle = '#fffdf9';
  ctx.save();
  ctx.translate(19.4, 11.1);
  ctx.rotate((-5 * Math.PI) / 180);
  ctx.translate(-19.4, -11.1);
  ctx.fill(YHAT.trim);
  ctx.stroke(YHAT.trim);
  ctx.restore();
  ctx.fill(YHAT.pom);
  ctx.stroke(YHAT.pom);
  ctx.restore();
}

function ydBubble(ctx, x, y, text) {
  ctx.save();
  ctx.font = '600 22px system-ui, -apple-system, "Segoe UI", sans-serif';
  const w = Math.min(420, ctx.measureText(text).width + 30);
  const bx = Math.max(240, Math.min(SnowArt.W - w - 10, x - w / 2));
  const p = new Path2D();
  p.roundRect(bx, y - 46, w, 42, 18);
  p.moveTo(x - 10, y - 5);
  p.lineTo(x, y + 10);
  p.lineTo(x + 8, y - 5);
  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  ctx.strokeStyle = '#3d2b2b';
  ctx.lineWidth = 2.5;
  ctx.fill(p);
  ctx.stroke(p);
  ctx.fillStyle = '#3d2b2b';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + 15, y - 25, w - 30);
  ctx.restore();
}

// ---------- the pointer ----------

function ydPoint(e) {
  const c = $('yard-canvas');
  const r = c.getBoundingClientRect();
  const k = r.width / SnowArt.W;
  return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k, inside: e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom };
}

function ydBindCanvas(canvas) {
  canvas.addEventListener('pointerdown', (e) => {
    if (!Y || Y.intro || e.button !== 0) return;
    const pt = ydPoint(e);
    const hit = ydHit(pt.x, pt.y);
    canvas.setPointerCapture(e.pointerId);
    if (hit?.kind === 'part') return ydPickPart(hit, pt, e);
    if (hit?.kind === 'ball') return ydGrabBall(hit, pt);
    // pressing on the snow makes a new little snowball
    const depth = ydDepthAt(pt.x);
    if (pt.y > YG - depth - 40 && pt.x > 250 && depth > 4) {
      if (ydBalls().filter((b) => !b.theirs).length >= YMAX_BALLS) return toast('That’s plenty of snowballs ⛄');
      const r = 16;
      const piece = ydBallPiece(r);
      const body = Y.world.add(SnowPhysics.newBody([{ piece, x: pt.x, y: YG - r, a: 0 }]));
      ydTakeSnow(pt.x, 24, 0.6);
      ydGrabBall({ body, piece }, pt);
      ydOnce('first-ball', 'Roll it! It picks up snow as it goes ❄️', 'bounce', 3000);
      Y.dirty = true;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!Y) return;
    const pt = ydPoint(e);
    if (Y.grab) Y.world.moveGrab(Y.grab.g, pt.x, ydGrabY(pt));
    else if (Y.carry) ydCarryMove(pt);
    else canvas.style.cursor = ydHit(pt.x, pt.y) ? 'grab' : pt.y > YG - ydDepthAt(pt.x) - 40 && pt.x > 250 ? 'crosshair' : 'default';
  });
  const up = (e) => {
    if (!Y) return;
    if (Y.grab) ydRelease();
    else if (Y.carry) ydDrop(ydPoint(e));
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!Y?.carry) return;
      e.preventDefault();
      ydTurn(e.shiftKey ? 0 : Math.sign(e.deltaY) * 0.12, e.shiftKey ? -Math.sign(e.deltaY || e.deltaX) * 0.08 : 0);
    },
    { passive: false },
  );
}

document.addEventListener('keydown', (e) => {
  if (!ydShown || !Y?.carry) return;
  const k = e.key.toLowerCase();
  if (k === 'q') ydTurn(-0.12, 0);
  else if (k === 'e') ydTurn(0.12, 0);
  else if (k === '+' || k === '=') ydTurn(0, 0.08);
  else if (k === '-' || k === '_') ydTurn(0, -0.08);
  else if (k === 'escape') {
    Y.carry = null;
    return;
  } else return;
  e.preventDefault();
});

function ydTurn(da, ds) {
  const c = Y.carry;
  c.userA = Math.max(-Math.PI, Math.min(Math.PI, c.userA + da));
  c.userS = Math.max(0.5, Math.min(2, c.userS * (1 + ds)));
  ydCarryMove({ x: c.x, y: c.y, inside: true });
}

// What's under the pointer: the parts (front first), then the snowballs (small ones first).
function ydHit(x, y) {
  const parts = [];
  const balls = [];
  for (const b of ydMine())
    for (const e of b.entries) {
      const p = SnowPhysics.poseOf(b, e);
      if (e.piece.kind === 'ball') {
        if (Math.hypot(x - p.x, y - p.y) < e.piece.r) balls.push({ kind: 'ball', body: b, piece: e.piece, r: e.piece.r });
      } else {
        const d = SnowArt.PARTS[e.piece.part];
        const [lx, ly] = SnowPhysics.rot(-p.a, x - p.x, y - p.y);
        const s = e.piece.s;
        const pad = 6 / s;
        const [x0, y0, x1, y1] = d.box;
        if (lx / s >= x0 - pad && lx / s <= x1 + pad && ly / s >= y0 - pad && ly / s <= y1 + pad) parts.push({ kind: 'part', body: b, piece: e.piece, layer: SnowArt.layerOf(e.piece.part) });
      }
    }
  parts.sort((a, b) => b.layer - a.layer);
  balls.sort((a, b) => a.r - b.r);
  return parts[0] || balls[0] || null;
}

// ---------- rolling, lifting and stacking snowballs ----------

function ydGrabBall(hit, pt) {
  let { body, piece } = hit;
  if (body.frozen) ydUnfreeze(false);
  const balls = body.entries.filter((e) => e.piece.kind === 'ball');
  if (balls.length > 1) {
    // the top ball of a stack comes off (with whatever is on it); a lower one moves the whole snowman
    const top = balls.reduce((a, b) => (SnowPhysics.poseOf(body, a).y < SnowPhysics.poseOf(body, b).y ? a : b));
    if (top.piece === piece && !balls.some((e) => e.piece !== piece && e.piece.on === piece.uid)) {
      const riders = body.entries.filter((e) => e.piece.on === piece.uid && e.piece.kind === 'part').map((e) => e.piece);
      const nb = Y.world.detach(body, piece);
      for (const r of riders) Y.world.merge(nb, Y.world.detach(body, r));
      piece.on = null;
      body = nb;
    } else {
      body.lockRot = true;
      Y.grab = { g: Y.world.grab(body, pt.x, pt.y, 4e-4), body, whole: true };
      return;
    }
  } else if (body.entries.length > 1 && piece.flat) {
    // a single packed ball with things on it: move it whole
    body.lockRot = true;
    Y.grab = { g: Y.world.grab(body, pt.x, pt.y, 4e-4), body, whole: true };
    return;
  }
  if (piece.flat) {
    SnowPhysics.unflatten(piece);
    Y.world.refresh(body);
  }
  const p = Y.world.find(piece);
  // a lone snowball picked up off the snow stays down on it while the pointer stays low (see ydGrabY)
  const ground = body.entries.length === 1 && p.y > YG - piece.r - 8;
  Y.grab = { g: Y.world.grab(body, p.x, p.y, 6e-4), body, piece, ground, low: pt.y, off: Math.max(0, p.y - pt.y) };
  Y.world.moveGrab(Y.grab.g, pt.x, ydGrabY(pt));
  Y.dirty = true;
}

// Where a held snowball goes up and down. One taken off the snow is kept pressed onto it while the pointer stays
// about level, so dragging along rolls it (and it picks up snow). Pulling the pointer up lifts it, quickly catching up
// with the pointer. A held ball can rest on top of another one but isn't pushed into it (it would squirt off sideways).
function ydGrabY(pt) {
  const g = Y.grab;
  if (!g.piece || g.whole || g.body.entries.length !== 1) return Math.min(pt.y, YG - 4);
  const r = g.piece.r;
  let y = pt.y + g.off;
  if (g.ground) {
    g.low = Math.max(g.low, pt.y);
    const rest = YG - r + 3;
    y = Math.min(rest, Math.max(y, rest - 2 * Math.max(0, g.low - pt.y - 15)));
    if (y >= rest - 1) return Math.min(y, YG - 4);
  }
  return Math.min(y, ydFloor(g.body, r, pt.x) + 3, YG - 4);
}

// The lowest a held ball of radius r at x can go: on the snow, or sitting on a ball of mine that it's above.
function ydFloor(body, r, x) {
  let floor = YG - r;
  for (const b of ydMine()) {
    if (b === body) continue;
    for (const e of b.entries) {
      if (e.piece.kind !== 'ball') continue;
      const p = SnowPhysics.poseOf(b, e);
      const R = e.piece.r + r;
      const dx = x - p.x;
      if (Math.abs(dx) < R && body.y < p.y) floor = Math.min(floor, p.y - Math.sqrt(R * R - dx * dx));
    }
  }
  return floor;
}

function ydRelease() {
  const { g, body } = Y.grab;
  Y.world.release(g);
  body.lockRot = false;
  Y.grab = null;
  Y.dirty = true;
}

function ydDepthAt(x) {
  const i = Math.max(0, Math.min(YNCOL - 1, Math.round(x / YCOL)));
  return Y.snow[i];
}

// Takes snow off the ground around x (half-width w): returns how much came up.
function ydTakeSnow(x, w, frac) {
  let got = 0;
  const i0 = Math.max(0, Math.floor((x - w) / YCOL));
  const i1 = Math.min(YNCOL - 1, Math.ceil((x + w) / YCOL));
  for (let i = i0; i <= i1; i++) {
    const take = Y.snow[i] * frac;
    Y.snow[i] -= take;
    got += take;
  }
  return got * YCOL;
}

function ydGroundContact(body) {
  return Y.world.contacts.some((c) => c.b1 === null && c.b2 === body && c.n[1] < -0.5);
}

// The game's rules, once per frame after the physics.
function ydRules(dt) {
  const w = Y.world;
  // snow keeps falling: the ground fills back in
  for (let i = 0; i < YNCOL; i++) if (Y.snow[i] < YSNOW) Y.snow[i] = Math.min(YSNOW, Y.snow[i] + dt * 0.7);
  for (const body of ydMine()) {
    if (body.frozen) continue;
    const balls = body.entries.filter((e) => e.piece.kind === 'ball');
    const key = body.id;
    // rolling a single snowball over the snow makes it bigger
    if (body.entries.length === 1 && balls.length === 1 && !balls[0].piece.flat && ydGroundContact(body)) {
      const piece = balls[0].piece;
      const dx = Math.abs(body.vx) * dt;
      if (dx > 0.3 && piece.r < 150) {
        const got = ydTakeSnow(body.x, piece.r * 0.32, Math.min(0.5, dx * 0.035));
        const r = Math.min(150, Math.sqrt(piece.r * piece.r + (got * 4.2) / Math.PI));
        if (r > piece.r + 0.01) {
          SnowPhysics.setBallRadius(piece, r);
          w.refresh(body);
          Y.dirty = true;
          if (r > 70) ydOnce('big', 'That’s a big one! 😮', 'hop', 2600);
        }
      }
    }
    // a ball resting still on the ground packs into it (a flat bottom, so it stands)
    if (!body.held && balls.length && ydGroundContact(body)) {
      const base = ydBase(body);
      if (!base.flat && base.r >= 26 && w.speed(body) < 14 && Math.abs(body.w) < 0.4) {
        const t = (Y.timers.get(`plant${key}`) || 0) + dt;
        Y.timers.set(`plant${key}`, t);
        if (t > 0.45) {
          const pose = w.find(base);
          SnowPhysics.flatten(base, -pose.a);
          w.refresh(body);
          Y.timers.delete(`plant${key}`);
          Y.dirty = true;
        }
      } else Y.timers.delete(`plant${key}`);
    }
    // a snowman tipping over comes apart
    if (balls.length >= 2 && !body.held && Math.abs(ydTilt(body)) > 0.85) ydTopple(body);
  }
  ydPacking(dt);
  // he stands: three (or two) packed snowballs, still and upright for a moment
  const man = ydSnowman();
  if (man?.standing) {
    const t = (Y.timers.get('stand') || 0) + dt;
    Y.timers.set('stand', t);
    if (t > 1.2 && man.balls >= 3 && !Y.stood) {
      Y.stood = true;
      Y.dirty = true;
      ydSay('He’s standing!! 🥳 Now dress him up!', 'happy', 3600);
      ydSparkles(man.body.x, man.body.y - 60, 14);
      ydHint();
      ydRenderTools();
    }
  } else Y.timers.delete('stand');
  if ((!!man?.standing) !== !!Y.wasReady) {
    Y.wasReady = !!man?.standing;
    ydRenderTools();
    ydHint();
  }
}

// Balls and hats settling onto a snowman stick to it.
function ydPacking(dt) {
  const w = Y.world;
  const seen = new Set();
  for (const c of w.contacts) {
    if (!c.b1 || c.b1.theirs || c.b2.theirs) continue;
    // n points from b1 to b2: work out which one is on top
    const [top, low, ny] = c.n[1] < 0 ? [c.b2, c.b1, -c.n[1]] : [c.b1, c.b2, c.n[1]];
    const topE = top === c.b2 ? c.e2 : c.e1;
    const lowE = top === c.b2 ? c.e1 : c.e2;
    // (a snowman that's been sent doesn't pick up loose things that roll into him by itself)
    if (top.frozen || low.frozen || top.held || top.entries.length !== 1 || lowE.piece.kind !== 'ball') continue;
    const tp = topE.piece;
    const lowPose = w.find(lowE.piece);
    const key = `pack${top.id}`;
    seen.add(key);
    if (tp.kind === 'ball') {
      // little lumps of snow stick wherever they touch
      if (tp.r < 30 && lowE.piece.r >= tp.r * 1.4 && w.speed(top) < 260) {
        ydJoin(low, top, tp, lowE.piece);
        continue;
      }
      if (ny < 0.55) continue;
      const dx = top.x - lowPose.x;
      const lim = 0.55 * lowE.piece.r;
      if (Math.abs(dx) > lim) continue;
      // cozy: it's eased towards the middle while it settles, then packs on
      top.x -= dx * Math.min(1, dt * 5);
      top.vx *= 0.9;
      if (Math.abs(dx) < 0.14 * lowE.piece.r && w.speed(top) < 40) {
        const t = (Y.timers.get(key) || 0) + dt;
        Y.timers.set(key, t);
        if (t > 0.3) {
          ydJoin(low, top, tp, lowE.piece);
          const n = low.entries.filter((e) => e.piece.kind === 'ball').length;
          if (n === 2) ydOnce('pack2', 'Pat pat! It’s stuck on 🤍', 'bounce', 2600);
          else if (n === 3) ydOnce('pack3', 'A head! He’s nearly done ⛄', 'happy', 2800);
        }
      }
    } else if (tp.as === 'rest' && ny > 0.35) {
      // a hat that's come to rest on a head stays on
      if (w.speed(top) < 30 && Math.abs(top.w) < 0.8) {
        const t = (Y.timers.get(key) || 0) + dt;
        Y.timers.set(key, t);
        if (t > 0.25) {
          ydJoin(low, top, tp, lowE.piece);
          ydOnce(`hat-${tp.part}`, tp.part === 'bird' ? 'A little friend! 🐦' : 'Ooh, so fancy 🎩', 'happy', 2400);
        }
      }
    }
  }
  for (const k of [...Y.timers.keys()]) if (k.startsWith('pack') && !seen.has(k)) Y.timers.delete(k);
}

function ydJoin(host, guest, piece, onBall) {
  if (host.frozen) ydUnfreeze(false);
  const pose = Y.world.find(piece);
  Y.world.merge(host, guest);
  piece.on = onBall.uid;
  if (piece.kind === 'part' && piece.as !== 'rest') piece.collide = 'none';
  Y.timers.delete(`pack${guest.id}`);
  ydSparkles(pose.x, pose.y - (piece.r || 10) * 0.6, 7);
  Y.dirty = true;
}

function ydTopple(body) {
  const pieces = body.entries.map((e) => e.piece);
  for (const piece of pieces.slice(1)) {
    const nb = Y.world.detach(body, piece);
    if (!nb) continue;
    piece.on = null;
    if (piece.kind === 'part' && piece.as !== 'rest') piece.collide = 'ground';
  }
  pieces[0].on = null;
  if (pieces[0].kind === 'part' && pieces[0].as !== 'rest') pieces[0].collide = 'ground';
  for (const p of pieces) if (p.kind === 'ball' && p.flat) SnowPhysics.unflatten(p);
  for (const b of ydMine()) Y.world.refresh(b);
  Y.stood = false;
  ydSay('Oh no! 😭 We can build him again', 'sad', 3200);
  Y.dirty = true;
  ydHint();
}

// ---------- carrying parts ----------

function ydCarryFromBox(e, id, tile) {
  if (!Y || Y.intro || e.button !== 0) return;
  e.preventDefault();
  tile.setPointerCapture(e.pointerId);
  Y.carry = { id, x: 0, y: 0, a: 0, s: 1, userA: 0, userS: 1, vx: 0, vy: 0, from: 'box', host: null };
  ydCarryMove(ydPoint(e));
  const move = (ev) => ydCarryMove(ydPoint(ev));
  const end = (ev) => {
    tile.removeEventListener('pointermove', move);
    tile.removeEventListener('pointerup', end);
    tile.removeEventListener('pointercancel', end);
    if (Y.carry) ydDrop(ydPoint(ev));
  };
  tile.addEventListener('pointermove', move);
  tile.addEventListener('pointerup', end);
  tile.addEventListener('pointercancel', end);
}

// Picking a part up off the snowman (or the snow).
function ydPickPart(hit, pt) {
  const { body, piece } = hit;
  if (body.frozen) ydUnfreeze(false);
  const pose = Y.world.find(piece);
  if (body.entries.length > 1) Y.world.detach(body, piece);
  const own = Y.world.bodies.find((b) => b.entries.some((e) => e.piece === piece));
  if (own) Y.world.remove(own);
  Y.carry = { id: piece.part, x: pt.x, y: pt.y, a: pose.a, s: piece.s, userA: 0, userS: 1, vx: 0, vy: 0, from: 'world', off: [pose.x - pt.x, pose.y - pt.y], host: null };
  // things that were on it come off too (a mitten on a stick)
  for (const b of ydMine()) for (const e of [...b.entries]) if (e.piece.on === piece.uid) ydLoosen(b, e.piece);
  ydCarryMove(pt);
  Y.dirty = true;
}

function ydLoosen(body, piece) {
  const nb = body.entries.length > 1 ? Y.world.detach(body, piece) : body;
  piece.on = null;
  if (piece.kind === 'part' && piece.as !== 'rest') piece.collide = 'ground';
  return nb;
}

// The automatic size for a part over a snowball of radius r.
function ydAutoScale(as, id, r) {
  if (as === 'rest') return id === 'bird' ? Math.max(0.7, Math.min(1.4, r / 60)) : Math.max(0.5, Math.min(2.4, r / 50));
  if (as === 'insert') return Math.max(0.75, Math.min(1.5, r / 75));
  return Math.max(0.55, Math.min(1.9, r / 55));
}

// The snowball (or stick) a carried part would go onto at (x, y).
function ydHostAt(as, x, y) {
  let best = null;
  for (const b of ydBalls()) {
    if (b.theirs) continue;
    const d = Math.hypot(x - b.x, y - b.y);
    // a hat goes on from anywhere just over the top of a ball; a stick from a little way out from its edge
    const near = as === 'rest' ? y < b.y && Math.abs(x - b.x) < b.r * 1.1 && b.y - y < b.r + Math.max(45, b.r) : d < b.r * (as === 'insert' ? 1.4 : 1);
    if (near && (!best || d / b.r < best.d / best.r)) best = { ...b, d };
  }
  if (best || as !== 'face') return best;
  // a mitten (or anything small) can go on the end of a stick
  for (const body of ydMine())
    for (const e of body.entries) {
      if (e.piece.as !== 'insert' || e.piece.collide !== 'none') continue;
      const p = SnowPhysics.poseOf(body, e);
      const sh = SnowArt.PARTS[e.piece.part].shapes[0];
      const [tx, ty] = SnowPhysics.rot(p.a, sh.x2 * e.piece.s, sh.y2 * e.piece.s);
      if (Math.hypot(x - (p.x + tx), y - (p.y + ty)) < 34) return { body, piece: e.piece, stick: true, x: p.x + tx, y: p.y + ty, r: 30 };
    }
  return null;
}

function ydCarryMove(pt) {
  const c = Y.carry;
  if (!c) return;
  const now = performance.now();
  const dt = Math.max(0.008, (now - (c.at || now - 16)) / 1000);
  let x = pt.x + (c.off?.[0] || 0);
  let y = pt.y + (c.off?.[1] || 0);
  c.vx = c.vx * 0.6 + ((x - c.x) / dt) * 0.4;
  c.vy = c.vy * 0.6 + ((y - c.y) / dt) * 0.4;
  c.at = now;
  c.inside = pt.inside;
  const as = SnowArt.PARTS[c.id].as;
  const host = pt.inside ? ydHostAt(as, x, y) : null;
  c.host = host;
  let a = c.userA;
  let s = c.s;
  if (host && !host.stick) {
    s = ydAutoScale(as, c.id, host.r) * c.userS;
    if (as === 'insert') {
      // a stick points out from the middle of the ball, its end pushed into the snow
      const dir = Math.atan2(y - host.y, x - host.x);
      a = dir + c.userA * 0.5;
      x = host.x + Math.cos(dir) * host.r * 0.8;
      y = host.y + Math.sin(dir) * host.r * 0.8;
    } else if (as === 'rest') {
      a = ydTilt(host.body) + c.userA * 0.3;
    } else if (as === 'wrap') {
      const dy = Math.max(-host.r * 0.9, Math.min(host.r * 0.9, y - host.y));
      const chord = 2 * Math.sqrt(host.r * host.r - dy * dy);
      // a scarf is at least as wide as most of the ball (round the neck, the chord itself is narrow)
      s = Math.max(0.4, (Math.max(chord, host.r * 1.3) / 100) * 1.04);
      a = ydTilt(host.body);
      x = host.x;
      y = host.y + dy;
    }
  } else if (host) {
    // on the end of a stick
    x = host.x;
    y = host.y;
  } else s = c.s * (c.userS / (c.lastUserS || c.userS));
  c.lastUserS = c.userS;
  c.s = s;
  Object.assign(c, { x, y, a, drawX: x, drawY: y });
}

function ydDrop(pt) {
  const c = Y.carry;
  if (!c) return;
  if (pt.inside) ydCarryMove(pt);
  Y.carry = null;
  if (!pt.inside) return; // dropped back on the box (or anywhere off the yard): put away
  const as = SnowArt.PARTS[c.id].as;
  const host = c.host;
  const piece = ydPartPiece(c.id, c.s);
  const body = Y.world.add(SnowPhysics.newBody([{ piece, x: c.x, y: Math.min(c.y, YG - 2), a: c.a }]));
  Y.dirty = true;
  if (host && as !== 'rest' && host.body.entries.filter((e) => e.piece.kind === 'part').length >= 70) {
    toast('He can’t hold any more parts (70 at most) ⛄');
  } else if (host && as !== 'rest') {
    if (host.body.frozen) ydUnfreeze(false);
    Y.world.merge(host.body, body);
    piece.on = host.piece.uid;
    piece.collide = 'none';
    ydSparkles(c.x, c.y, 5);
    const parts = ydMine().reduce((n, b) => n + b.entries.filter((e) => e.piece.kind === 'part').length, 0);
    if (parts === 1) ydSay('So cute! 😍', 'happy', 2400);
    else if (c.id === 'eye-googly') ydOnce('googly', 'Hehe, his eyes wobble 👀', 'hop', 2400);
    else if (as === 'wrap') ydOnce('scarf', c.id === 'lights' ? 'He’s all lit up ✨' : 'Nice and warm 🧣', 'happy', 2400);
    return;
  }
  if (as === 'rest' && host) {
    // set it down right on top of the head, upright, so it can settle (on a snowman that was sent, that's more building)
    if (host.body.frozen) ydUnfreeze(false);
    const half = Math.abs(SnowArt.PARTS[c.id].shapes[0].x) * c.s;
    const rr = host.r + 5 * c.s;
    const lift = Math.sqrt(Math.max(1, rr * rr - half * half));
    body.x += host.x - c.x;
    body.y = host.y - lift + (body.y - c.y) - 1;
    body.px = body.x;
    body.py = body.y;
    body.a = ydTilt(host.body);
    return;
  }
  // a loose part drops onto the snow (thrown a little)
  body.vx = Math.max(-500, Math.min(500, c.vx * 0.4));
  body.vy = Math.max(-500, Math.min(500, c.vy * 0.4));
}

// ---------- done, keep building, start over ----------

function ydRecipe(body) {
  const items = Y.world.piecesOf(body);
  const balls = items.filter((i) => i.piece.kind === 'ball');
  const base = balls.reduce((a, b) => (a.y + a.piece.r > b.y + b.piece.r ? a : b));
  const ox = base.x;
  const oy = Math.max(...balls.map((b) => b.y + b.piece.r * (b.piece.flat ? 0.92 : 1)));
  const index = new Map(balls.map((b, i) => [b.piece.uid, i]));
  return {
    balls: balls.map((b) => [b.x - ox, b.y - oy, b.piece.r, b.piece.flat ? 1 : 0]),
    parts: items.filter((i) => i.piece.kind === 'part').map((i) => [i.piece.part, i.x - ox, i.y - oy, i.a, i.piece.s, index.get(i.piece.on) ?? -1]),
  };
}

async function ydFinish() {
  const man = ydSnowman();
  if (!man) return;
  for (const g of [...Y.world.grabs]) Y.world.release(g);
  Y.grab = null;
  man.body.frozen = true;
  man.body.vx = man.body.vy = man.body.w = 0;
  Y.frozen = true;
  Y.dirty = true;
  ydSave(true);
  const r = await window.ba.yard({ type: 'finish', recipe: ydRecipe(man.body) });
  if (!r?.ok) toast(r?.error || 'Couldn’t send him');
  else toast(`Sent to ${yd.names.them} ⛄`);
  ydSay(`Let’s show ${yd.names.them}! 💌`, 'happy', 3200);
  ydSparkles(man.body.x, man.body.y - 80, 18);
  ydRenderTools();
  ydHint();
}

function ydUnfreeze(say) {
  for (const b of ydMine()) b.frozen = false;
  if (!Y.frozen) return;
  Y.frozen = false;
  Y.dirty = true;
  if (say) ydSay('More decorating! 🎨', 'bounce', 2200);
  ydRenderTools();
  ydHint();
}

function ydClear() {
  for (const b of ydMine()) Y.world.remove(b);
  Y.carry = null;
  Y.grab = null;
  Y.frozen = false;
  Y.stood = false;
  Y.said.clear();
  Y.snow.fill(YSNOW);
  Y.dirty = true;
  ydSave(true);
  ydSay('Fresh snow! Let’s go again ❄️', 'hop', 2600);
  ydRenderTools();
  ydHint();
}

// ---------- little effects ----------

function ydSparkles(x, y, n) {
  const now = performance.now();
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    Y.fx.push({ x, y, vx: Math.cos(a) * (60 + Math.random() * 90), vy: Math.sin(a) * (60 + Math.random() * 90) - 40, born: now, life: 700 + Math.random() * 400 });
  }
}

function ydDrawFx(ctx, now) {
  Y.fx = Y.fx.filter((p) => now - p.born < p.life);
  for (const p of Y.fx) {
    const u = (now - p.born) / p.life;
    const t = (now - p.born) / 1000;
    TreeArt.sparkle(ctx, p.x + p.vx * t, p.y + p.vy * t + 60 * t * t, 9 * (1 - u) + 2, '#ffffff');
  }
}

// Poms bob, pupils roll and scarf ends swing: a springy offset per part, pushed by how its snowman moves.
function ydWobble(dt) {
  for (const b of Y.world.bodies) {
    const ax = (b.vx - (b.lastVx ?? b.vx)) / Math.max(dt, 1e-3);
    const ay = (b.vy - (b.lastVy ?? b.vy)) / Math.max(dt, 1e-3);
    b.lastVx = b.vx;
    b.lastVy = b.vy;
    for (const e of b.entries) {
      if (e.piece.kind !== 'part') continue;
      const w = Y.wob.get(e.piece.uid) || { x: 0, y: 4, vx: 0, vy: 0 };
      const rest = e.piece.part === 'eye-googly' ? [0, 5] : [0, 0];
      w.vx += ((rest[0] - w.x) * 60 - w.vx * 5 - ax * 0.02) * dt;
      w.vy += ((rest[1] - w.y) * 60 - w.vy * 5 - ay * 0.02) * dt;
      w.x = Math.max(-14, Math.min(14, w.x + w.vx * dt));
      w.y = Math.max(-14, Math.min(14, w.y + w.vy * dt));
      Y.wob.set(e.piece.uid, w);
    }
  }
}

// ---------- drawing ----------

function ydDrawBody(ctx, body, now, lit, night) {
  const items = body.entries.map((e) => ({ e, ...SnowPhysics.poseOf(body, e) }));
  const parts = items.filter((i) => i.e.piece.kind === 'part');
  const drawParts = (layer) => {
    for (const i of parts) {
      if (SnowArt.layerOf(i.e.piece.part) !== layer) continue;
      const w = Y.wob.get(i.e.piece.uid);
      const wob = w ? SnowPhysics.rot(-i.a, w.x, w.y) : [0, 4];
      SnowArt.drawPart(ctx, i.e.piece.part, i.x, i.y, i.a, i.e.piece.s, { t: now, lit, wob });
    }
  };
  drawParts(0);
  const balls = items.filter((i) => i.e.piece.kind === 'ball').sort((a, b) => b.e.piece.r - a.e.piece.r);
  for (const i of balls) SnowArt.drawBall(ctx, i.x, i.y, i.e.piece.r, i.a, i.e.piece.flat ? i.a + (i.e.piece.downAngle || 0) : null, i.e.piece.seed, { night });
  // where a ball is packed onto another: a soft crease
  for (const i of balls) {
    const under = balls.find((j) => j.e.piece.uid === i.e.piece.on);
    if (!under) continue;
    const dx = i.x - under.x;
    const dy = i.y - under.y;
    const d = Math.hypot(dx, dy) || 1;
    SnowArt.seam(ctx, under.x + (dx / d) * under.e.piece.r * 0.97, under.y + (dy / d) * under.e.piece.r * 0.97, Math.min(i.e.piece.r, under.e.piece.r) * 0.8, Math.atan2(dy, dx) + Math.PI / 2 + Math.PI);
  }
  for (const l of [2, 3, 4, 5, 6]) drawParts(l);
}

function ydDraw(now) {
  const c = $('yard-canvas');
  if (!c) return;
  const dpr = window.devicePixelRatio || 1;
  const cw = c.clientWidth;
  const ch = Math.round((cw * SnowArt.H) / SnowArt.W);
  if (c.width !== Math.round(cw * dpr) || c.height !== Math.round(ch * dpr)) {
    c.width = Math.round(cw * dpr);
    c.height = Math.round(ch * dpr);
    c.style.height = `${ch}px`;
  }
  const ctx = c.getContext('2d');
  const k = (cw / SnowArt.W) * dpr;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  const t = now - Y.t0;
  const sky = SnowArt.drawYard(ctx, { t, hour: new Date().getHours(), snow: Y.snow, colW: YCOL, lights: true });
  const lit = !!(yd.lit || yd.demo);
  // their snowman's sign
  if (Y.theirs) {
    ctx.save();
    ctx.fillStyle = '#c48b52';
    ctx.strokeStyle = '#3d2b2b';
    ctx.lineWidth = 2.5;
    const sx = Y.theirs.x - 140;
    ctx.fillRect(sx - 3, YG - 70, 6, 72);
    ctx.strokeRect(sx - 3, YG - 70, 6, 72);
    const label = `${yd.names.them}’s ⛄`;
    ctx.font = '600 17px system-ui, -apple-system, "Segoe UI", sans-serif';
    const w = ctx.measureText(label).width + 18;
    const p = new Path2D();
    p.roundRect(sx - w / 2, YG - 100, w, 32, 6);
    ctx.fillStyle = '#e3b17c';
    ctx.fill(p);
    ctx.stroke(p);
    ctx.fillStyle = '#3d2b2b';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, sx - w / 2 + 9, YG - 84);
    ctx.restore();
  }
  for (const b of ydBalls()) SnowArt.shadow(ctx, b.x, b.r, YG - (b.y + b.r));
  ydDrawBears(ctx, now);
  const bodies = [...Y.world.bodies].sort((a, b) => (a.theirs ? -1 : b.theirs ? 1 : 0));
  for (const b of bodies) ydDrawBody(ctx, b, t, lit, sky.night);
  // the part being carried, and where it would go
  if (Y.carry) {
    const cr = Y.carry;
    if (cr.host) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,214,90,0.9)';
      ctx.setLineDash([8, 8]);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cr.host.x, cr.host.y, cr.host.r + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha = cr.inside ? 1 : 0.5;
    SnowArt.drawPart(ctx, cr.id, cr.x, cr.y, cr.a, cr.s, { t, lit, wob: [0, 4] });
    ctx.restore();
  }
  ydDrawFx(ctx, now);
  SnowArt.drawFlakes(ctx, t, 60);
}

// ---------- the loop ----------

function ydLoop() {
  if (ydLoop.running) return;
  ydLoop.running = true;
  const frame = (now) => {
    if (!ydShown || !$('yard-canvas') || !Y) {
      ydLoop.running = false;
      return;
    }
    const dt = Math.min(0.05, (now - Y.last) / 1000);
    Y.last = now;
    if (Y.world.step(dt)) {
      ydRules(dt);
      ydWobble(dt);
    }
    ydBearsStep(now, dt);
    ydDraw(now);
    ydSave();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
