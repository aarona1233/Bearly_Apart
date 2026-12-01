// The snowman yard: its parts, the snowmen the two apps send each other, and the physics under the game.
const test = require('node:test');
const assert = require('node:assert');
const S = require('../src/main/snowman');
const P = require('../src/app/snow-physics');

// snow-art.js draws with Path2D, which Node doesn't have; a stand-in is enough to load it and read its parts.
globalThis.Path2D = class {
  moveTo() {}
  lineTo() {}
  arc() {}
  ellipse() {}
  roundRect() {}
  quadraticCurveTo() {}
  bezierCurveTo() {}
  closePath() {}
};
const Art = require('../src/app/snow-art');

test('every part in the box has a drawing and behaves the way its shelf says', () => {
  assert.deepStrictEqual(Object.keys(S.PARTS).sort(), Object.keys(Art.PARTS).sort());
  for (const id of Object.keys(S.PARTS)) {
    assert.ok(S.SHELVES[S.PARTS[id].shelf], `${id} is on a shelf`);
    assert.strictEqual(Art.PARTS[id].as, S.behaviour(id), `${id} behaves the same in both`);
    assert.ok(Art.PARTS[id].shapes.length, `${id} has physics shapes`);
  }
  assert.strictEqual(S.behaviour('top-hat'), 'rest');
  assert.strictEqual(S.behaviour('stick-twig'), 'insert');
  assert.strictEqual(S.behaviour('scarf-red'), 'wrap');
  assert.strictEqual(S.behaviour('carrot'), 'face');
  assert.strictEqual(S.behaviour('bird'), 'rest');
});

test('the box: most parts on the day, the bonus ones once Santa brings them', () => {
  const box = S.boxFor([]);
  assert.ok(box.length >= 50, `${box.length} parts on the day`);
  for (const id of S.BONUS) assert.ok(!box.includes(id), `${id} waits for its door`);
  assert.ok(S.boxFor(['crown']).includes('crown'));
  assert.deepStrictEqual(S.BONUS_GIFTS.map(S.partOf), S.BONUS);
  assert.strictEqual(S.isPartGift('sm-crown'), true);
  assert.strictEqual(S.isPartGift('sm-nope'), false);
  assert.strictEqual(S.isPartGift('crown'), false);
});

test('a snowman recipe: only real parts, numbers in range, never too big for one relay message', () => {
  assert.strictEqual(S.cleanRecipe(null), null);
  assert.strictEqual(S.cleanRecipe({ balls: [] }), null, 'no snowballs, no snowman');
  const r = S.cleanRecipe({
    balls: [[0, -74, 80, 1], [0, -190, 9999, 0], ['x', 1, 2]],
    parts: [['top-hat', 0, -300, 0.1234, 0.9, 1], ['laser', 0, 0, 0, 1, 0], ['carrot', 1e9, 0, 0, 1, 5]],
  });
  assert.deepStrictEqual(r.balls, [[0, -74, 80, 1], [0, -190, 200, 0]], 'a giant ball is cut down, junk is dropped');
  assert.deepStrictEqual(r.parts, [['top-hat', 0, -300, 0.12, 0.9, 1], ['carrot', 800, 0, 0, 1, 1]]);
  const huge = { balls: Array.from({ length: 30 }, (_, i) => [i, -i * 10, 100, 0]), parts: Array.from({ length: 300 }, () => ['scarf-rainbow', -123, -456, 1.23, 1.23, 3]) };
  const big = S.cleanRecipe(huge);
  assert.strictEqual(big.balls.length, S.MAX_BALLS);
  assert.strictEqual(big.parts.length, S.MAX_PARTS);
  assert.ok(JSON.stringify({ v: 1, op: 'snowman', at: Date.now(), recipe: big }).length < 3800, 'fits in one message');
});

function pair() {
  const sent = { aaron: [], yimei: [] };
  const gifts = { aaron: [], yimei: [] };
  let now = 1000;
  const make = (me) => {
    let saved = null;
    return new S.YardSession({
      config: () => ({ me: { id: me } }),
      publish: async (text) => sent[me].push(text),
      load: () => saved,
      save: (d) => (saved = d),
      onGift: (t) => gifts[me].push(t),
      now: () => now,
    });
  };
  return { a: make('aaron'), y: make('yimei'), sent, gifts, tick: (ms) => (now += ms) };
}

const MAN = { balls: [[0, -74, 80, 1], [0, -190, 56, 0]], parts: [['top-hat', 0, -280, 0, 0.8, 1]] };

test('two apps: a finished snowman goes over, the other app says it got it, and it isn’t sent again', async () => {
  const w = pair();
  assert.deepStrictEqual(await w.a.finish({ balls: [] }), { ok: false, error: 'There’s no snowman to send yet.' });
  assert.ok((await w.a.finish(MAN)).ok);
  assert.strictEqual(w.sent.aaron.length, 1);
  w.y.receive(w.sent.aaron[0]);
  assert.deepStrictEqual(w.y.view().theirs.recipe, MAN);
  assert.strictEqual(w.gifts.yimei.length, 1, 'her app shows it once');
  assert.strictEqual(w.y.view().unseen, true, 'the tab gets a dot');
  w.y.markSeen();
  assert.strictEqual(w.y.view().unseen, false);
  // the same message again (the relay can repeat itself): no second popup
  w.y.receive(w.sent.aaron[0]);
  assert.strictEqual(w.gifts.yimei.length, 1);
  // her app answered "got it"
  const got = w.sent.yimei.map((t) => JSON.parse(t)).find((m) => m.op === 'got');
  assert.ok(got);
  w.a.receive(JSON.stringify(got));
  assert.strictEqual(w.a.view().mine.got, true);
  w.tick(60 * 60_000);
  w.a.resend();
  assert.strictEqual(w.sent.aaron.length, 1, 'nothing to resend once she has it');
});

test('two apps: with no answer, the snowman is sent again when the relay or she comes back (not too often)', async () => {
  const w = pair();
  await w.a.finish(MAN);
  w.a.resend();
  assert.strictEqual(w.sent.aaron.length, 1, 'not straight away');
  w.tick(11 * 60_000);
  w.a.resend();
  assert.strictEqual(w.sent.aaron.length, 2);
  // a newer snowman replaces the old one on her side; an older one arriving late doesn't
  w.y.receive(w.sent.aaron[1]);
  w.tick(1000);
  await w.a.finish({ ...MAN, parts: [] });
  w.y.receive(w.sent.aaron.at(-1));
  assert.deepStrictEqual(w.y.view().theirs.recipe.parts, []);
  w.y.receive(w.sent.aaron[0]);
  assert.deepStrictEqual(w.y.view().theirs.recipe.parts, [], 'the late old one is ignored');
  // junk is ignored
  w.y.receive('not json');
  w.y.receive(JSON.stringify({ v: 1, op: 'snowman', at: 5, recipe: { balls: [] } }));
  assert.strictEqual(w.gifts.yimei.length, 2);
});

test('the work in progress is kept (and a yard too big to keep is refused)', () => {
  const w = pair();
  assert.ok(w.a.saveDraft({ v: 1, bodies: [] }).ok);
  assert.deepStrictEqual(w.a.view().draft, { v: 1, bodies: [] });
  assert.strictEqual(w.a.saveDraft({ junk: 'x'.repeat(500_000) }).ok, false);
  assert.deepStrictEqual(w.a.view().draft, { v: 1, bodies: [] });
});

// ---------- the physics ----------

const run = (w, s) => {
  for (let i = 0; i < s * 60; i++) w.step(1 / 60);
};

test('physics: a snowball settles on the snow and rolls without sliding', () => {
  const w = P.createWorld();
  const b = w.add(P.newBody([{ piece: P.ball(60), x: 300, y: 200, a: 0 }]));
  run(w, 2);
  assert.ok(Math.abs(b.y - 560) < 0.5, `rests on the ground (${b.y})`);
  const r = w.add(P.newBody([{ piece: P.ball(30), x: 600, y: 590, a: 0 }]));
  r.vx = 300;
  run(w, 0.5);
  assert.ok(Math.abs(r.w * 30 - r.vx) < 3, 'rolling: spin matches speed');
  run(w, 4);
  assert.ok(Math.abs(r.vx) < 2, 'and slows to a stop in the snow');
});

test('physics: a ball off to one side rolls off; a packed snowman stands', () => {
  const w = P.createWorld();
  w.add(P.newBody([{ piece: P.flatten(P.ball(90)), x: 500, y: 530, a: 0 }]));
  const top = w.add(P.newBody([{ piece: P.ball(60), x: 540, y: 370, a: 0 }]));
  run(w, 4);
  assert.ok(top.y > 500, 'off-centre, it falls off');
  const w2 = P.createWorld();
  const man = w2.add(
    P.newBody([
      { piece: P.flatten(P.ball(90)), x: 500, y: 530, a: 0 },
      { piece: P.ball(65), x: 505, y: 390, a: 0 },
      { piece: P.ball(45), x: 500, y: 290, a: 0 },
    ]),
  );
  run(w2, 6);
  assert.ok(Math.abs(man.a) < 0.01 && w2.speed(man) < 0.5, 'three packed balls stand still');
});

test('physics: a hat stays on a head, and pieces come apart and join again', () => {
  const w = P.createWorld();
  const head = w.add(P.newBody([{ piece: P.ball(45), x: 500, y: 290, a: 0 }], 0, { frozen: true }));
  const hat = P.part('top-hat', [{ t: 'c', x: -24, y: 0, r: 5 }, { t: 'c', x: 24, y: 0, r: 5 }, { t: 's', x1: -14, y1: -44, x2: 14, y2: -44, r: 6 }], { collide: 'all' });
  const hb = w.add(P.newBody([{ piece: hat, x: 500, y: 244, a: 0 }]));
  run(w, 3);
  assert.ok(Math.abs(hb.x - 500) < 2 && hb.y < 260, 'it sits on top');
  w.merge(head, hb);
  assert.strictEqual(w.bodies.length, 1);
  assert.strictEqual(head.entries.length, 2);
  const back = w.detach(head, hat);
  assert.strictEqual(w.bodies.length, 2);
  const pose = w.find(hat);
  assert.ok(Math.abs(pose.x - 500) < 2, 'it comes off where it was');
  assert.strictEqual(pose.body, back);
});

test('physics: a ball resting on another counts as touching it on every frame (so it can pack on)', () => {
  const w = P.createWorld();
  const base = w.add(P.newBody([{ piece: P.flatten(P.ball(76)), x: 885, y: 544, a: 0 }]));
  const top = w.add(P.newBody([{ piece: P.ball(56), x: 885, y: 410, a: 0 }]));
  run(w, 2);
  let frames = 0;
  for (let i = 0; i < 120; i++) {
    w.step(1 / 60);
    if (w.contacts.some((c) => (c.b1 === base && c.b2 === top) || (c.b1 === top && c.b2 === base))) frames++;
  }
  assert.strictEqual(frames, 120, `touching on ${frames} of 120 frames`);
  assert.strictEqual(new Set(w.contacts.map((c) => `${c.b1?.id}/${c.b2.id}`)).size, w.contacts.length, 'one contact per pair of pieces');
});

test('physics: holding a snowball lifts it, heavier ones sag more', () => {
  const sag = (r) => {
    const w = P.createWorld();
    const b = w.add(P.newBody([{ piece: P.ball(r), x: 500, y: 300, a: 0 }]));
    const g = w.grab(b, 500, 300);
    run(w, 2);
    w.release(g);
    return b.y - 300;
  };
  const small = sag(20);
  const big = sag(110);
  assert.ok(small < 3, `a small ball hangs right under the pointer (${small.toFixed(1)})`);
  assert.ok(big > small * 3 && big < 120, `a big one sags (${big.toFixed(1)})`);
});
