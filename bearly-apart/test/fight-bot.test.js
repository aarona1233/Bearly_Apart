// The computer player for practice: dodging, aiming and wandering.
const test = require('node:test');
const assert = require('node:assert');
const R = require('../src/app/fight-rules.js');
const Bot = require('../src/app/fight-bot.js');

const DT = 1 / 120;

// A perfectly aimed shot from `thrower` at a standing `bot`; the bot reacts, dodges, and the ball flies. True on a hit.
function trial(botName, lob, rnd) {
  const thrower = botName === 'bubu' ? 'dudu' : 'bubu';
  const z = R.ZONE[botName];
  const forts = R.newForts();
  const bot = R.newBear(botName);
  bot.x = z[0] + rnd() * (z[1] - z[0]);
  const th = R.newBear(thrower);
  const h = R.hand(th);
  const T = lob ? 1 + rnd() * 0.4 : Math.abs(bot.x - h.x) / (850 + rnd() * 300);
  const ty = R.G - (40 + rnd() * 50);
  let vx = (bot.x - h.x) / T;
  let vy = (ty - h.y - 0.5 * R.GRAV * T * T) / T;
  const sp = Math.hypot(vx, vy);
  if (sp > R.MAX_V) {
    vx *= R.MAX_V / sp;
    vy *= R.MAX_V / sp;
  }
  const ball = { x: h.x, y: h.y, vx, vy, minD: Infinity };
  const react = Bot.reactDelay(rnd);
  let plan = null;
  let t0 = 0;
  for (let t = 0; t < 4; t += DT) {
    if (!plan && t >= react) {
      plan = Bot.dodge(ball, bot, forts, rnd);
      t0 = t;
    }
    R.stepBear(bot, plan ? plan.f(t - t0, bot) : {}, DT);
    const ev = R.stepBall(ball, DT, bot, forts);
    if (ev) return ev === 'hit';
  }
  return false;
}

function rate(botName, lob, rnd, n = 1500) {
  let hits = 0;
  for (let i = 0; i < n; i++) if (trial(botName, lob, rnd)) hits++;
  return hits / n;
}

test('a perfectly aimed fastball hits the bot about 43% of the time, a lob about 30%', () => {
  const rnd = R.rng('bot');
  const flat = rate('bubu', false, rnd);
  const lob = rate('bubu', true, rnd);
  assert.ok(flat >= 0.36 && flat <= 0.5, `flat ${flat}`);
  assert.ok(lob >= 0.23 && lob <= 0.37, `lob ${lob}`);
});

test('the bot dodges the same way when it plays Dudu', () => {
  const rnd = R.rng('bot-mirror');
  for (const lob of [false, true]) {
    const b = rate('bubu', lob, rnd);
    const d = rate('dudu', lob, rnd);
    assert.ok(Math.abs(b - d) <= 0.07, `lob=${lob} bubu ${b} dudu ${d}`);
  }
});

test('the bot’s throws land on a bear that stands still', () => {
  const rnd = R.rng('bot-aim');
  for (const botName of ['bubu', 'dudu']) {
    const targetName = R.OTHER[botName];
    const z = R.ZONE[targetName];
    const forts = R.newForts();
    let hits = 0;
    for (let i = 0; i < 500; i++) {
      const bot = R.newBear(botName);
      const target = R.newBear(targetName);
      target.x = z[0] + rnd() * (z[1] - z[0]);
      target.duck = rnd() < 0.3;
      const h = R.hand(bot);
      const v = Bot.aim(bot, target, rnd);
      assert.ok(v.vx * R.DIR[botName] > 0);
      const ball = { x: h.x, y: h.y, vx: v.vx, vy: v.vy, minD: Infinity };
      for (let k = 0; k < 600; k++) {
        const ev = R.stepBall(ball, 1 / 120, target, forts);
        if (ev) {
          if (ev === 'hit') hits++;
          break;
        }
      }
    }
    assert.ok(hits / 500 >= 0.85, `${botName} ${hits / 500}`);
  }
});

test('reactDelay stays in 0.2..0.54 and wander stays in the bot’s zone', () => {
  const rnd = R.rng('bot-misc');
  for (let i = 0; i < 200; i++) {
    const d = Bot.reactDelay(rnd);
    assert.ok(d >= 0.2 && d <= 0.54 + 1e-9);
  }
  for (const name of ['bubu', 'dudu']) {
    const bot = R.newBear(name);
    const mem = {};
    for (let t = 0; t < 2000; t++) {
      const inp = Bot.wander(bot, mem, rnd, t / 60, false);
      R.stepBear(bot, inp, 1 / 60);
    }
    assert.ok(bot.x >= R.ZONE[name][0] && bot.x <= R.ZONE[name][1]);
  }
});
