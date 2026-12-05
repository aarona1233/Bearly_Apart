// The computer player for practice mode: dodging, aiming and wandering. Pure functions over the fight's plain objects;
// every roll comes from the injected rnd so tests can seed it. Ported from the approved demo, for either bear.
const FightBot = (() => {
  const R = typeof FightRules !== 'undefined' ? FightRules : require('./fight-rules.js');
  const { ZONE, G, GRAV, MAX_V, WINDUP, DIR } = R;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const gauss = (rnd) => (rnd() + rnd() + rnd() - 1.5) * 1.4;
  const pick = (rnd, arr) => arr[Math.floor(rnd() * arr.length)];
  // The zone edge nearest the middle of the yard, where the bear's fort is.
  const fortEdge = (name) => (name === 'bubu' ? ZONE.bubu[0] : ZONE.dudu[1]);
  const fortDir = (name) => (name === 'bubu' ? -1 : 1);

  // "left" and "right" are plain directions; "toward my fort" depends on the side.
  const PLANS = [
    { cost: 0, f: () => ({}) },
    { cost: 1, f: () => ({ duck: true }) },
    { cost: 1.5, f: (t) => ({ dir: t < 0.18 ? -1 : 0 }) },
    { cost: 1.5, f: (t) => ({ dir: t < 0.18 ? 1 : 0 }) },
    { cost: 2, f: () => ({ dir: -1 }) },
    { cost: 2, f: () => ({ dir: 1 }) },
    { cost: 2.5, f: (t, b) => (Math.abs(b.x - fortEdge(b.name)) > 4 ? { dir: fortDir(b.name) } : { duck: true }) },
    { cost: 2.5, f: (t) => (t < 0.2 ? { dir: -1 } : { duck: true }) },
    { cost: 2.5, f: (t) => (t < 0.2 ? { dir: 1 } : { duck: true }) },
    { cost: 3, f: () => ({ hop: true }) },
    { cost: 3, f: (t) => ({ hop: t > 0.15 }) },
  ];

  function simPlan(plan, ball0, bear0, forts) {
    const ball = { ...ball0, minD: Infinity };
    const b = { ...bear0 };
    const dt = 1 / 120;
    for (let t = 0; t < 2.5; t += dt) {
      R.stepBear(b, plan.f(t, b), dt);
      const ev = R.stepBall(ball, dt, b, forts);
      if (ev === 'hit') return { hit: true, margin: 0 };
      if (ev) return { hit: false, margin: ball.minD };
    }
    return { hit: false, margin: ball.minD };
  }

  function reactDelay(rnd) {
    return 0.2 + rnd() * 0.16 + (rnd() < 0.2 ? 0.18 : 0);
  }

  // She judges the ball by eye, so its speed is a little off, and now and then she just picks something.
  function dodge(ball, bear, forts, rnd) {
    const seen = { ...ball, vx: ball.vx * (1 + gauss(rnd) * 0.07), vy: ball.vy * (1 + gauss(rnd) * 0.07) };
    const results = PLANS.map((p) => ({ p, ...simPlan(p, seen, bear, forts) }));
    if (rnd() < 0.12) return pick(rnd, results).p;
    const safe = results.filter((r) => !r.hit && r.margin > 6);
    if (!safe.length) return pick(rnd, results).p;
    const c = Math.min(...safe.map((r) => r.p.cost));
    return pick(rnd, safe.filter((r) => r.p.cost === c)).p;
  }

  // A throw from bot at target: { vx, vy } for the ball leaving the bot's hand.
  function aim(bot, target, rnd) {
    const h = R.hand(bot);
    const zt = ZONE[target.name];
    const edge = fortEdge(target.name);
    const nearFort = Math.abs(target.x - edge) < 60;
    const hiding = target.duck && Math.abs(target.x - edge) < 50;
    const lob = hiding ? rnd() < 0.8 : rnd() < 0.3;
    const lead = rnd() * 0.8;
    let out = null;
    for (let tries = 0; tries < 6; tries++) {
      const T = lob ? 1.05 + rnd() * 0.35 : clamp(Math.abs(target.x - h.x) / (780 + rnd() * 200), 0.32, 0.7) * (1 + tries * 0.15);
      const tx = clamp(target.x + target.vx * (WINDUP + T) * lead + gauss(rnd) * 26, zt[0] - 10, zt[1] + 10);
      const ty = G - (target.duck ? 30 : nearFort && !lob ? 98 : 62) + gauss(rnd) * 10;
      const vx = (tx - h.x) / T;
      const vy = (ty - h.y - 0.5 * GRAV * T * T) / T;
      if (Math.hypot(vx, vy) <= MAX_V || tries === 5) {
        const s = Math.min(1, MAX_V / Math.hypot(vx, vy));
        out = { vx: vx * s, vy: vy * s };
        break;
      }
    }
    // The throw must go the bot's way; DIR keeps both sides honest.
    if (out.vx * DIR[bot.name] < 0) out.vx = -out.vx;
    return out;
  }

  // Between throws: stroll about the zone, sometimes ducking behind the fort when it isn't the bot's turn.
  function wander(bot, mem, rnd, now, throwing) {
    const z = ZONE[bot.name];
    if (!mem.until || now > mem.until) {
      const hide = !throwing && rnd() < 0.25;
      mem.tx = hide ? fortEdge(bot.name) : z[0] + rnd() * (z[1] - z[0]);
      mem.until = now + 0.8 + rnd() * 1.6;
      mem.duck = hide && rnd() < 0.6;
    }
    if (Math.abs(mem.tx - bot.x) > 6) return { dir: Math.sign(mem.tx - bot.x) * 0.7 };
    return { duck: mem.duck };
  }

  return { PLANS, reactDelay, dodge, aim, wander };
})();

if (typeof module !== 'undefined') module.exports = FightBot;
