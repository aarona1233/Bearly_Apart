// The snowball fight's rules: bears, snowballs, forts and aiming. Pure functions over plain objects so the window and
// the node tests share them. Units are the snowman yard's (1000 x 700, y down, the ground at SnowArt.GROUND).
const FightRules = (() => {
  const W = 1000;
  const H = 700;
  const G = 620; // must equal SnowArt.GROUND
  const GRAV = 1500; // on snowballs
  const BGRAV = 2100; // on bears
  const HOP_V = 680;
  const SPEED = 300;
  const BALL_R = 11;
  const WINDUP = 0.6;
  const TURN = 8;
  const GAP = 0.8;
  const MAX_V = 1150;
  const MIN_V = 260;
  const HALF = 36; // bear hitbox half width
  const TALL = 112;
  const LOW = 60;
  const ZONE = { dudu: [60, 336], bubu: [664, 940] };
  const FORT0 = { dudu: { x: 384, w: 96, h: 86 }, bubu: { x: 616, w: 96, h: 86 } };
  const FORT_MIN = 38;
  const FORT_CHIP = 7;
  const CUSTOM_MAX = 30;
  const OTHER = { dudu: 'bubu', bubu: 'dudu' };
  const DIR = { dudu: 1, bubu: -1 }; // which way each bear throws

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const newBear = (name) => ({ name, x: name === 'dudu' ? 200 : 800, y: 0, vx: 0, vy: 0, duck: false });
  const newForts = () => ({ dudu: { ...FORT0.dudu }, bubu: { ...FORT0.bubu } });

  function stepBear(b, inp, dt) {
    const z = ZONE[b.name];
    const onGround = b.y <= 0;
    b.duck = !!inp.duck && onGround;
    const dir = b.duck ? 0 : inp.dir || 0;
    b.vx = dir * SPEED;
    b.x = clamp(b.x + b.vx * dt, z[0], z[1]);
    if (inp.hop && onGround && !b.duck) b.vy = HOP_V;
    if (b.y > 0 || b.vy > 0) {
      b.y += b.vy * dt;
      b.vy -= BGRAV * dt;
      if (b.y <= 0) {
        b.y = 0;
        b.vy = 0;
      }
    }
  }

  function box(b) {
    const h = b.duck ? LOW : TALL;
    return { x0: b.x - HALF, x1: b.x + HALF, y0: G - b.y - h, y1: G - b.y };
  }

  function hand(b) {
    return { x: b.x + DIR[b.name] * 24, y: G - b.y - 104 };
  }

  // One step of a ball at the target bear. Returns 'hit', 'fort' (the target's), 'ground', 'out' or null.
  function stepBall(ball, dt, target, forts) {
    ball.vy += GRAV * dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.spin !== undefined) ball.spin += ball.vx * dt * 0.02;
    const bx = box(target);
    const cx = clamp(ball.x, bx.x0, bx.x1);
    const cy = clamp(ball.y, bx.y0, bx.y1);
    const d = Math.hypot(ball.x - cx, ball.y - cy);
    ball.minD = Math.min(ball.minD, d - BALL_R);
    if (d < BALL_R) return 'hit';
    const f = forts[target.name];
    if (Math.abs(ball.x - f.x) < f.w / 2 + BALL_R * 0.6) {
      const u = clamp((ball.x - f.x) / (f.w / 2), -0.98, 0.98);
      const top = G - f.h * Math.sqrt(1 - u * u);
      if (ball.y + BALL_R * 0.7 > top) return 'fort';
    }
    if (ball.y + BALL_R >= G) return 'ground';
    if (ball.x < -60 || ball.x > W + 60) return 'out';
    return null;
  }

  // A slingshot drag back from (x0, y0) to (x, y); null when too weak or aimed the wrong way.
  function aimVel(a, thrower) {
    const k = 4.4;
    let vx = (a.x0 - a.x) * k;
    let vy = (a.y0 - a.y) * k;
    const sp = Math.hypot(vx, vy);
    if (sp < MIN_V || vx * DIR[thrower] < 60) return null;
    if (sp > MAX_V) {
      vx *= MAX_V / sp;
      vy *= MAX_V / sp;
    }
    return { vx, vy };
  }

  // A block hit takes a bite out of the fort; returns the new height.
  function chip(f) {
    f.h = Math.max(FORT_MIN, f.h - FORT_CHIP);
    return f.h;
  }

  // ---------- the flow of a fight ----------
  // Both computers apply the same steps, so none of this reads a clock or Math.random.
  const DELAYS = { start: 6.4, ball: 0.8, switch: 1.6, cheat: 4.8, sd: 1.9, sdnext: 1.2 };

  // FNV-1a hash of the string seeds mulberry32: the same seed gives the same numbers on both computers.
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

  const coin = (seed) => (rng(seed + ':coin')() < 0.5 ? 'dudu' : 'bubu');
  const cheatRoll = (seed, behind) => rng(seed + ':cheat')() < (behind ? 0.8 : 0.3);

  function newMatch({ count, seed }) {
    return {
      count,
      seed,
      first: null,
      thrower: null,
      half: 1,
      sd: null,
      balls: { dudu: 0, bubu: 0 },
      score: { dudu: 0, bubu: 0 },
      forts: newForts(),
      cheated: false,
      last: null,
      await: 'start',
      winner: null,
    };
  }

  function apply(m, step) {
    switch (step.k) {
      case 'start':
        m.first = step.first;
        m.thrower = step.first;
        m.balls = { dudu: m.count, bubu: m.count };
        break;
      case 'ball':
        m.balls[m.thrower] -= 1;
        if (step.out === 'hit') m.score[m.thrower] += 1;
        if (typeof step.fortH === 'number') m.forts[OTHER[m.thrower]].h = step.fortH;
        break;
      case 'switch':
        m.thrower = OTHER[m.thrower];
        m.half = 2;
        break;
      case 'cheat':
        m.balls.bubu = 1;
        m.cheated = true;
        break;
      case 'sd':
        m.sd = { step: 0 };
        m.thrower = m.first;
        m.balls[m.thrower] = 1;
        break;
      case 'sdnext':
        if (m.sd.step === 0) {
          m.sd.step = 1;
          m.thrower = OTHER[m.first];
        } else {
          m.sd.step = 0;
          m.thrower = m.first;
        }
        m.balls[m.thrower] = 1;
        break;
      case 'end':
        m.winner = step.winner;
        break;
    }
    m.last = step.k;
    if (step.k === 'turn') m.await = 'ball';
    else if (step.k === 'ball') m.await = 'decide';
    else if (step.k === 'end') m.await = null;
    else m.await = 'turn';
    return m;
  }

  // What happens next, and how long to wait first; null while a ball is in the air or the fight is over.
  function next(m) {
    if (m.await === 'turn') return { step: { k: 'turn' }, delay: DELAYS[m.last] };
    if (m.await !== 'decide') return null;
    const delay = DELAYS[m.last];
    const tied = m.score.dudu === m.score.bubu;
    const lead = m.score.dudu > m.score.bubu ? 'dudu' : 'bubu';
    if (m.balls[m.thrower] > 0) return { step: { k: 'turn' }, delay };
    if (m.thrower === 'bubu' && !m.cheated && !m.sd && cheatRoll(m.seed, m.score.bubu <= m.score.dudu)) return { step: { k: 'cheat' }, delay };
    if (m.sd) {
      if (m.sd.step === 0) return { step: { k: 'sdnext' }, delay };
      return { step: tied ? { k: 'sdnext' } : { k: 'end', winner: lead }, delay };
    }
    if (m.half === 1) return { step: { k: 'switch' }, delay };
    return { step: tied ? { k: 'sd' } : { k: 'end', winner: lead }, delay };
  }

  return { W, H, G, GRAV, BGRAV, HOP_V, SPEED, BALL_R, WINDUP, TURN, GAP, MAX_V, MIN_V, HALF, TALL, LOW, ZONE, FORT0, FORT_MIN, FORT_CHIP, CUSTOM_MAX, OTHER, DIR, newBear, newForts, stepBear, box, hand, stepBall, aimVel, chip, DELAYS, rng, coin, cheatRoll, newMatch, apply, next };
})();

if (typeof module !== 'undefined') module.exports = FightRules;
