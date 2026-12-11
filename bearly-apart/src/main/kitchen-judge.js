// The cookie kitchen's customer: a vision model in Ollama on whichever computer has one. It gets a picture of each
// box and what the game measured about it, and answers with scores and a line for each box. The game's own scorer
// (KitchenRules.score) takes over when there's no model or its answer can't be trusted. No Electron here.
const OLLAMA = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
// First one installed wins (research 2026-12-10: tags checked on ollama.com). Any other installed model that says it
// can see is the last resort.
const MODELS = ['qwen3.5:9b', 'qwen3.5:4b', 'gemma4:12b', 'qwen3-vl:8b'];
const FIND_TIMEOUT_MS = 3000;
const JUDGE_TIMEOUT_MS = 120_000;
const FOUND_FOR_MS = 60_000;
const KEEP_ALIVE = '30m';
const OPTIONS = { temperature: 0.2, num_ctx: 8192 };
const CRITERIA = ['bake', 'icing', 'presentation', 'inventive', 'order'];
const LINE_MAX = 200;
const MAX_SHOW = 6;

let found = null; // { model, at }

function forget() {
  found = null;
}

async function findVisionModel(fetch = globalThis.fetch, now = Date.now()) {
  if (found && now - found.at < FOUND_FOR_MS) return found.model;
  let model = null;
  try {
    const res = await fetch(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(FIND_TIMEOUT_MS) });
    if (res.ok) {
      const names = ((await res.json()).models || []).map((m) => m.name).filter((n) => n && !/embed/i.test(n));
      model = MODELS.find((m) => names.includes(m)) || null;
      for (const name of names.filter((n) => !MODELS.includes(n)).slice(0, MAX_SHOW)) {
        if (model) break;
        const show = await fetch(`${OLLAMA}/api/show`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: name }), signal: AbortSignal.timeout(FIND_TIMEOUT_MS) });
        if (show.ok && ((await show.json()).capabilities || []).includes('vision')) model = name;
      }
    }
  } catch {
    model = null;
  }
  found = { model, at: now };
  return model;
}

// Loads the model into memory when a round starts, so judging doesn't wait for it.
async function preload(fetch = globalThis.fetch) {
  const model = await findVisionModel(fetch);
  if (!model) return null;
  try {
    await fetch(`${OLLAMA}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model, messages: [], keep_alive: KEEP_ALIVE }), signal: AbortSignal.timeout(JUDGE_TIMEOUT_MS) });
  } catch {
    /* it loads on the first real call instead */
  }
  return model;
}

const BOX = {
  type: 'object',
  properties: { ...Object.fromEntries(CRITERIA.map((c) => [c, { type: 'integer', minimum: 1, maximum: 5 }])), line: { type: 'string' } },
  required: [...CRITERIA, 'line'],
};
// n boxes (1 in practice, 2 in a bake-off).
function schemaFor(n) {
  if (n === 1) return { type: 'object', properties: { boxA: BOX }, required: ['boxA'] };
  return { type: 'object', properties: { boxA: BOX, boxB: BOX, winner: { type: 'string', enum: ['A', 'B', 'tie'] } }, required: ['boxA', 'boxB', 'winner'] };
}

const RUBRIC = `You are a customer at a cookie shop in a cosy cartoon game, judging boxes of decorated cookies drawn as flat cartoon art.
Score each box from 1 to 5 on each of these:
- bake: 5 every cookie golden; 4 one a bit pale or dark; 3 several under or over; 2 many raw or dark; 1 raw or burnt.
- icing: 5 clean lines that stay on the cookies; 4 small wobbles; 3 some mess; 2 messy, off the edges; 1 smeared everywhere or no icing at all.
- presentation: 5 a beautiful, even, matching set; 4 nice with a weak cookie; 3 fine; 2 uneven or sloppy; 1 a mess.
- inventive: 5 clever, surprising toppings and designs; 4 creative; 3 a few ideas; 2 plain; 1 nothing added.
- order: 5 exactly what was ordered (dough, count, theme, wish); 4 one small miss; 3 a couple of misses; 2 mostly wrong; 1 not the order.
Measured facts come with each box. Trust them over the picture for counts, which dough, how baked, icing neatness and whether the wish was met. Use the pictures for the overall look, presentation and creativity.
Be a fun, slightly cheeky customer but fair: don't give every score the same, and don't tie the boxes unless they are truly equal.
For each box write "line": one or two short sentences you say to the baker about that box.
Answer with JSON only, shaped like {"boxA": {"bake": 3, "icing": 3, "presentation": 3, "inventive": 3, "order": 3, "line": "..."}, "boxB": {...}, "winner": "A" or "B" or "tie"} (with one box, only "boxA").`;

const pct = (x) => `${Math.round(x * 100)}%`;
// One line on how the box is dressed: "box: red with dots, gold ribbon and bow, white cups, note '…', stickers: …".
function boxLine(b) {
  if (!b) return 'box: plain, as it came';
  const look = b.pattern && b.pattern !== 'plain' ? `${b.color} with ${b.pattern}` : b.color;
  const bow = b.bow && b.bow !== 'none' ? b.bow : '';
  const ribbon = b.ribbon ? `${b.ribbon} ribbon${bow ? ` and ${bow}` : ''}` : `no ribbon${bow ? `, ${bow}` : ''}`;
  const note = b.note ? `note '${b.note}'` : 'no note';
  const stickers = b.stickers && b.stickers.length ? `stickers: ${b.stickers.join(', ')}` : 'no stickers';
  return `box: ${look}, ${ribbon}, ${b.liner} cups, ${note}, ${stickers}`;
}

function report(label, f) {
  const levels = {};
  for (const b of f.bakes || []) levels[b] = (levels[b] || 0) + 1;
  const iced = (f.neat || []).filter((n) => n !== null);
  const mins = Math.round((f.waitedSec || 0) / 60);
  return [
    `Box ${label}:`,
    `- cookies: ${f.count} of the 6 ordered (${f.doughs} of the ordered dough)`,
    `- bake: ${Object.entries(levels).map(([k, n]) => `${k} x${n}`).join(', ') || 'none'}`,
    `- icing neatness: ${iced.length ? `${pct(iced.reduce((s, x) => s + x, 0) / iced.length)} on average over ${iced.length} iced cookies` : 'no icing'}`,
    `- toppings: ${(f.toppingKinds || []).join(', ') || 'none'}; icing colours: ${(f.colours || []).join(', ') || 'none'}; shapes: ${(f.shapes || []).join(', ') || 'none'}`,
    `- decorated: ${f.decorated} of ${f.count}; theme pieces on ${f.themePieces}`,
    `- wish met: ${f.request ? 'yes' : 'no'}`,
    `- ${boxLine(f.box)}`,
    `- served after ${mins} minute${mins === 1 ? '' : 's'}`,
  ].join('\n');
}

function userText(order, labels, reports) {
  const intro = `The order: ${order.line}`;
  const which = labels.length === 1 ? 'The picture is box A.' : 'The first picture is box A, the second is box B.';
  return [intro, which, ...labels.map((l, i) => report(l, reports[i]))].join('\n\n');
}

const stripData = (s) => String(s || '').replace(/^data:[^,]*,/, '');

// map: { A: player, B: player }. Returns { scores: { player: {…} }, comments: { player: line }, winner: player|null }
// or null when the answer isn't usable.
function readKitchenVerdict(raw, map) {
  if (!raw || typeof raw !== 'object') return null;
  const scores = {};
  const comments = {};
  for (const [label, who] of Object.entries(map)) {
    const b = raw[`box${label}`];
    if (!b || typeof b !== 'object') return null;
    const s = {};
    for (const c of CRITERIA) {
      const n = Number(b[c]);
      if (typeof b[c] === 'boolean' || b[c] === null || b[c] === '' || !Number.isFinite(n)) return null;
      s[c] = Math.max(1, Math.min(5, Math.round(n)));
    }
    scores[who] = s;
    comments[who] = String(b.line || '').trim().slice(0, LINE_MAX);
  }
  const winner = map[raw.winner] || null;
  return { scores, comments, winner };
}

// images, reports: { player: … } for the one or two boxes. rand decides which box is A (against position bias).
async function askKitchenJudge({ images, reports, order }, { fetch = globalThis.fetch, log = () => {}, rand = Math.random } = {}) {
  const players = Object.keys(images || {});
  if (!players.length || players.length > 2 || !players.every((p) => reports?.[p])) return null;
  const model = await findVisionModel(fetch);
  if (!model) return null;
  const order2 = players.length === 2 && rand() < 0.5 ? [players[1], players[0]] : players;
  const labels = order2.length === 2 ? ['A', 'B'] : ['A'];
  const map = Object.fromEntries(labels.map((l, i) => [l, order2[i]]));
  const body = {
    model,
    stream: false,
    think: false,
    keep_alive: KEEP_ALIVE,
    options: OPTIONS,
    format: schemaFor(labels.length),
    messages: [
      { role: 'system', content: RUBRIC },
      { role: 'user', content: userText(order, labels, order2.map((p) => reports[p])), images: order2.map((p) => stripData(images[p])) },
    ],
  };
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(`${OLLAMA}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(JUDGE_TIMEOUT_MS) });
      if (!res.ok) throw new Error(`Ollama answered HTTP ${res.status}`);
      const v = readKitchenVerdict(JSON.parse((await res.json()).message?.content || 'null'), map);
      if (v) return { ...v, model };
      log(`[kitchen] the judge's answer wasn't usable (try ${attempt})`);
    } catch (err) {
      log(`[kitchen] AI judge (try ${attempt}): ${err.message}`);
    }
  }
  return null;
}

module.exports = { MODELS, CRITERIA, RUBRIC, schemaFor, findVisionModel, preload, askKitchenJudge, readKitchenVerdict, boxLine, forget };
