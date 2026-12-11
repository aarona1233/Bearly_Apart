const test = require('node:test');
const assert = require('node:assert');
const J = require('../src/main/kitchen-judge');

// A fake Ollama: tags lists the installed models, show says what each can do, chat answers with `reply` (a string,
// or a function of the request body).
function ollama({ tags = [], vision = [], reply = '{}', down = false } = {}) {
  const calls = [];
  const fetch = async (url, opts = {}) => {
    calls.push({ url, body: opts.body ? JSON.parse(opts.body) : null });
    if (down) throw new Error('connect ECONNREFUSED');
    const ok = (data) => ({ ok: true, json: async () => data });
    if (url.endsWith('/api/tags')) return ok({ models: tags.map((name) => ({ name })) });
    if (url.endsWith('/api/show')) return ok({ capabilities: vision.includes(JSON.parse(opts.body).model) ? ['completion', 'vision'] : ['completion'] });
    if (url.endsWith('/api/chat')) {
      const body = JSON.parse(opts.body);
      const content = typeof reply === 'function' ? reply(body) : reply;
      return ok({ message: { role: 'assistant', content } });
    }
    return { ok: false, json: async () => ({}) };
  };
  return { fetch, calls };
}

const facts = (over = {}) => ({ count: 6, doughs: 6, bakes: Array(6).fill('golden'), spread: Array(6).fill(0.2), neat: Array(6).fill(0.9), toppingKinds: ['holly'], colours: ['red'], shapes: ['star'], decorated: 6, themePieces: 6, request: true, waitedSec: 420, ...over });
const order = { dough: 'red-velvet', count: 6, theme: 'holiday', request: 'sprinkles', line: '6 red velvet cookies, holiday style! Lots of sprinkles, please!' };
const box = (s, line = 'Yum') => ({ bake: s, icing: s, presentation: s, inventive: s, order: s, line });

test('no Ollama means no judge', async () => {
  J.forget();
  assert.strictEqual(await J.findVisionModel(ollama({ down: true }).fetch), null);
});

test('a text-only model is not a judge, a vision one from the list wins', async () => {
  J.forget();
  assert.strictEqual(await J.findVisionModel(ollama({ tags: ['granite4.1:8b', 'nomic-embed-text'] }).fetch), null);
  J.forget();
  assert.strictEqual(await J.findVisionModel(ollama({ tags: ['qwen3-vl:8b', 'qwen3.5:4b'] }).fetch), 'qwen3.5:4b');
  J.forget();
  assert.strictEqual(await J.findVisionModel(ollama({ tags: ['granite4.1:8b', 'llava:13b'], vision: ['llava:13b'] }).fetch), 'llava:13b');
  assert.deepStrictEqual(J.MODELS, ['qwen3.5:9b', 'qwen3.5:4b', 'gemma4:12b', 'qwen3-vl:8b']);
});

test('the request carries plain base64 images, the schema and the model settings', async () => {
  J.forget();
  const o = ollama({ tags: ['qwen3.5:9b'], reply: JSON.stringify({ boxA: box(4), boxB: box(3), winner: 'A' }) });
  const v = await J.askKitchenJudge({ images: { dudu: 'data:image/png;base64,AAAA', bubu: 'BBBB' }, reports: { dudu: facts(), bubu: facts({ request: false }) }, order }, { fetch: o.fetch, rand: () => 0.9 });
  const chat = o.calls.find((c) => c.url.endsWith('/api/chat') && c.body.messages?.length);
  assert.strictEqual(chat.body.model, 'qwen3.5:9b');
  assert.strictEqual(chat.body.stream, false);
  assert.strictEqual(chat.body.think, false);
  assert.strictEqual(chat.body.keep_alive, '30m');
  assert.deepStrictEqual(chat.body.options, { temperature: 0.2, num_ctx: 8192 });
  assert.deepStrictEqual(chat.body.format, J.schemaFor(2));
  assert.strictEqual(chat.body.messages[0].role, 'system');
  const user = chat.body.messages[1];
  assert.deepStrictEqual(user.images, ['AAAA', 'BBBB']); // rand 0.9: no swap, dudu is A
  assert.match(user.content, /wish met: no/);
  assert.ok(!/Aaron|Yimei|dudu|bubu/i.test(user.content), 'no names: the boxes are A and B');
  assert.deepStrictEqual(v.scores.dudu, { bake: 4, icing: 4, presentation: 4, inventive: 4, order: 4 });
  assert.strictEqual(v.winner, 'dudu');
  assert.strictEqual(v.model, 'qwen3.5:9b');
});

test('the boxes are shuffled and mapped back', async () => {
  J.forget();
  const o = ollama({ tags: ['qwen3.5:9b'], reply: JSON.stringify({ boxA: box(5, 'A line'), boxB: box(2, 'B line'), winner: 'A' }) });
  const v = await J.askKitchenJudge({ images: { dudu: 'DD', bubu: 'BB' }, reports: { dudu: facts(), bubu: facts() }, order }, { fetch: o.fetch, rand: () => 0.1 });
  const user = o.calls.find((c) => c.body?.messages?.length).body.messages[1];
  assert.deepStrictEqual(user.images, ['BB', 'DD']); // swapped: bubu is A
  assert.strictEqual(v.scores.bubu.bake, 5);
  assert.strictEqual(v.comments.bubu, 'A line');
  assert.strictEqual(v.winner, 'bubu');
});

test('junk JSON is retried once, then gives null', async () => {
  J.forget();
  const o = ollama({ tags: ['qwen3.5:9b'], reply: 'not json at all' });
  assert.strictEqual(await J.askKitchenJudge({ images: { dudu: 'A', bubu: 'B' }, reports: { dudu: facts(), bubu: facts() }, order }, { fetch: o.fetch }), null);
  assert.strictEqual(o.calls.filter((c) => c.url.endsWith('/api/chat') && c.body.messages?.length).length, 2);
});

test('scores are clamped to 1..5 and rounded, a tie has no winner, a missing box gives null', () => {
  const map = { A: 'dudu', B: 'bubu' };
  const v = J.readKitchenVerdict({ boxB: { ...box(9), line: 'x'.repeat(500) }, boxA: { ...box(0.4), icing: 3.6 }, winner: 'tie' }, map);
  assert.deepStrictEqual(v.scores.dudu, { bake: 1, icing: 4, presentation: 1, inventive: 1, order: 1 });
  assert.strictEqual(v.scores.bubu.bake, 5);
  assert.strictEqual(v.comments.bubu.length, 200);
  assert.strictEqual(v.winner, null);
  assert.strictEqual(J.readKitchenVerdict({ boxA: box(3), winner: 'A' }, map), null);
  assert.strictEqual(J.readKitchenVerdict({ boxA: { ...box(3), bake: 'good' }, boxB: box(3) }, map), null);
});

test('one box (practice) is judged alone', async () => {
  J.forget();
  const o = ollama({ tags: ['qwen3.5:4b'], reply: JSON.stringify({ boxA: box(4, 'Nice!') }) });
  const v = await J.askKitchenJudge({ images: { dudu: 'A' }, reports: { dudu: facts() }, order }, { fetch: o.fetch });
  assert.deepStrictEqual(o.calls.find((c) => c.body?.messages?.length).body.format, J.schemaFor(1));
  assert.strictEqual(v.comments.dudu, 'Nice!');
  assert.strictEqual(v.winner, null);
});

test('the report describes the box in one line', () => {
  const box = { color: 'red', pattern: 'dots', ribbon: 'gold', bow: 'bow', liner: 'white', note: 'Happy Holidays!', stickers: ['holly', 'star'], themePieces: 3 };
  assert.strictEqual(J.boxLine(box), "box: red with dots, gold ribbon and bow, white cups, note 'Happy Holidays!', stickers: holly, star");
  assert.strictEqual(J.boxLine({ color: 'kraft', pattern: 'plain', ribbon: null, bow: 'none', liner: 'pink', note: null, stickers: [] }), 'box: kraft, no ribbon, pink cups, no note, no stickers');
  assert.strictEqual(J.boxLine({ color: 'sky', pattern: 'plain', ribbon: 'navy', bow: 'rosette', liner: 'white', note: null, stickers: [] }), 'box: sky, navy ribbon and rosette, white cups, no note, no stickers');
  assert.strictEqual(J.boxLine(undefined), 'box: plain, as it came');
});

test('the box line goes into the judge’s report', async () => {
  J.forget();
  const o = ollama({ tags: ['qwen3.5:9b'], reply: JSON.stringify({ boxA: box(4) }) });
  const withBox = facts({ box: { color: 'red', pattern: 'dots', ribbon: 'gold', bow: 'bow', liner: 'white', note: 'Happy Holidays!', stickers: ['holly'], themePieces: 2 } });
  await J.askKitchenJudge({ images: { dudu: 'A' }, reports: { dudu: withBox }, order }, { fetch: o.fetch });
  assert.match(o.calls.find((c) => c.body?.messages?.length).body.messages[1].content, /- box: red with dots, gold ribbon and bow, white cups, note 'Happy Holidays!', stickers: holly/);
});
