// One snowball fight on the Fight tab's canvas: the loop, the controls and the flow of a match, on top of FightRules
// (the rules both apps share) and drawn by FightDraw. Ported from the approved demo; either bear can be "me" (Yimei
// plays Bubu on the right and throws left).
//
// Three places run a fight, whatever the mode:
// - applyStep(step): the only way the match moves on (FightRules.apply), plus what you see and hear (banners,
//   bubbles, puffs). Practice applies its own steps; a net follower applies the referee's.
// - the referee (schedule/issue): asks FightRules.next what comes next and applies it after its delay. Only the
//   referee's computer does this; in net mode it also sends each step over the link.
// - ballLanded/report: where a ball lands is decided by the computer whose bear it was thrown at, against that
//   bear's true position and its own fort. In practice this computer decides every ball.
// In practice FightBot plays the other bear (wander, aim, dodge after its reaction time), exactly like the demo.
//
// Net mode (mode 'net', with the FightLink): the host's game is the referee, the guest's follows its steps. Each
// computer moves only its own bear and sends where it is about 30 times a second; the other bear is drawn 100 ms
// behind, between the two samples around that moment. Every time on the screen is the shared clock (the host's), so
// a step, a launch or the 8 s timer happens at the same moment on both. The link's messages come in through
// receive() and receivePos(); fight.js owns the link and passes them on.
class FightGame {
  constructor({ canvas, me, names, count, seed, mode = 'practice', link = null, referee = true, onEnd = () => {}, onQuit = () => {}, onOver = () => {} }) {
    const R = FightRules;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.me = me;
    this.them = R.OTHER[me];
    this.names = names || {};
    this.count = count;
    this.seed = String(seed);
    this.mode = mode;
    this.link = link;
    this.referee = !!referee;
    this.onEnd = onEnd;
    this.onQuit = onQuit;
    this.onOver = onOver; // the moment the end step lands (onEnd comes 1.4 s later, with the result card)
    this.bot = mode === 'practice' ? this.them : null; // the bear the computer plays
    this.rnd = Math.random; // the bot and the little lines; the match itself only uses the seed
    this.m = R.newMatch({ count, seed: this.seed });
    this.bears = { dudu: FightGame.bear('dudu'), bubu: FightGame.bear('bubu') };
    this.timers = [];
    this.particles = [];
    this.floats = [];
    this.ball = null;
    this.aim = null;
    this.lastPoint = null; // the last pointer event, as a canvas point (for checking the mapping)
    this.shake = 0;
    this.banner = null;
    this.phase = 'ready'; // ready → countdown → coin → play ⇄ cheat → over
    this.live = false; // the bears can move (from the coin on)
    this.revealed = false; // the snowballs show in the HUD (once the coin has landed)
    this.turnOpen = false;
    this.turnStart = 0;
    this.botThrowAt = 0;
    this.cheatT0 = 0;
    this.t0 = 0;
    this.stepN = 0;
    this.ballN = 0;
    this.resolved = new Set(); // ball ids the referee has turned into steps
    this.settled = new Set(); // ball ids whose ball step has been applied here (a late launch of one is dropped)
    this.lastBallId = 0; // the ball of the current turn (thrown here, or announced by their throw)
    this.inbox = new Map(); // a follower's steps from the referee, by n, until their turn comes
    this.applied = 0; // the last step n a follower applied
    this.remote = []; // their bear's position samples, oldest first
    this.posAt = -Infinity; // when this computer last sent its bear's position
    this.keys = new Set();
    this.running = false;
    this.raf = 0;
    this.now = this.clock();
    this.handlers = {
      keydown: (e) => this.onKey(e, true),
      keyup: (e) => this.onKey(e, false),
      blur: () => this.keys.clear(),
      resize: () => this.resize(),
      pointerdown: (e) => this.onPointer(e, 'down'),
      pointermove: (e) => this.onPointer(e, 'move'),
      pointerup: (e) => this.onPointer(e, 'up'),
      pointercancel: (e) => this.onPointer(e, 'cancel'),
    };
  }

  static bear(name) {
    return { ...FightRules.newBear(name), hitUntil: 0, sneakUntil: 0, windup: null, say: null, sayUntil: 0, anim: 'idle', animT0: 0, ai: null, mem: {}, result: null };
  }

  // Seconds on the fight's clock: this computer's, or in net mode the shared one (the host's).
  clock() {
    return this.link ? this.link.now() : performance.now() / 1000;
  }

  // ---------- starting and stopping ----------

  start() {
    if (this.running) return;
    this.running = true;
    window.addEventListener('keydown', this.handlers.keydown);
    window.addEventListener('keyup', this.handlers.keyup);
    window.addEventListener('blur', this.handlers.blur);
    window.addEventListener('resize', this.handlers.resize);
    for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) this.canvas.addEventListener(ev, this.handlers[ev]);
    // a button that started the fight mustn't be pressed again by Space
    document.activeElement?.blur?.();
    this.resize();
    this.now = this.clock();
    const frame = () => {
      if (!this.running) return;
      const t = this.clock();
      const dt = Math.min(0.033, Math.max(0, t - this.now));
      this.now = t;
      this.update(dt);
      this.draw();
      this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
    // the seed goes with the start step: a rematch's seed is the host's to pick
    if (this.referee) this.issue({ k: 'start', first: FightRules.coin(this.seed), seed: this.seed }, 0);
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.handlers.keydown);
    window.removeEventListener('keyup', this.handlers.keyup);
    window.removeEventListener('blur', this.handlers.blur);
    window.removeEventListener('resize', this.handlers.resize);
    for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) this.canvas.removeEventListener(ev, this.handlers[ev]);
    this.timers = [];
    this.keys.clear();
    this.aim = null;
  }

  // Leaving before the end: stop, and tell the tab why ('left', 'closed', 'silent'…).
  quit(reason) {
    if (!this.running) return;
    this.stop();
    this.onQuit(reason);
  }

  resize() {
    FightDraw.fit(this.canvas);
  }

  later(s, fn, from = this.now) {
    this.timers.push({ at: from + s, fn });
  }

  // ---------- the flow: one path for every step ----------

  // at: the shared-clock moment the step takes effect. The beats that follow a step (the countdown, the 8 s timer,
  // the cheat's) count from it, so they line up on both computers even when the step arrived a little late.
  applyStep(step, at = this.now) {
    const R = FightRules;
    const m = this.m;
    if (step.k === 'start' && step.seed) this.seed = m.seed = String(step.seed);
    R.apply(m, step);
    switch (step.k) {
      case 'start':
        this.phase = 'countdown';
        this.t0 = at;
        this.later(
          3,
          () => {
            this.phase = 'coin';
            this.live = true;
          },
          at,
        );
        this.later(
          4.8,
          () => {
            this.phase = 'play';
            this.revealed = true;
            const mine = step.first === this.me;
            this.setBanner(mine ? 'You throw first!' : `${FightGame.NAME[step.first]} throws first!`, mine ? 'Drag back and let go' : 'Get ready to dodge');
          },
          at,
        );
        break;
      case 'turn':
        if (this.phase === 'cheat') this.phase = 'play';
        // their throw can land a moment before this step does (a clock a few ms off): the turn is already taken
        this.turnOpen = !this.bears[m.thrower].windup && !this.ball;
        this.turnStart = at;
        if (m.thrower === this.bot) this.botThrowAt = this.now + 0.9 + this.rnd() * 2.5;
        break;
      case 'ball':
        this.settled.add(step.id);
        this.showBall(step);
        break;
      case 'switch':
        this.setBanner('Switch!', m.thrower === this.me ? 'Your turn to throw' : `${FightGame.NAME[m.thrower]} throws, you dodge`);
        break;
      case 'cheat':
        this.showCheat(at);
        break;
      case 'sd':
        this.setBanner('Tied! Sudden death', 'One snowball each until someone gets the edge');
        break;
      case 'sdnext':
        this.setBanner(`${FightGame.NAME[m.thrower]}’s throw`, 'Sudden death');
        break;
      case 'end':
        this.showEnd(step.winner);
        break;
    }
    this.schedule();
  }

  // The referee: what comes next and when. Net mode sends each step with the shared-clock time it takes effect.
  schedule() {
    if (!this.referee || !this.running) return;
    const nx = FightRules.next(this.m);
    if (nx) this.issue(nx.step, nx.delay);
  }

  issue(step, delay) {
    const n = ++this.stepN;
    const at = this.now + delay;
    if (this.link) this.link.send({ t: 'step', n, at, step });
    if (delay <= 0) this.applyStep(step, at);
    else this.timers.push({ at, fn: () => this.applyStep(step, at) });
  }

  // ---------- throwing ----------

  // Let go: the wind-up, then the ball leaves the paw WINDUP later. In net mode the throw goes to the other computer
  // at once, so both launch the same ball (id, launch point, velocity) at the same shared-clock moment.
  commitThrow(name, vx, vy) {
    const b = this.bears[name];
    if (!this.turnOpen || this.m.thrower !== name || b.windup || this.ballsShown(name) <= 0) return;
    this.turnOpen = false;
    if (name === this.me) this.aim = null;
    const at = this.now + FightRules.WINDUP;
    // even ids for Dudu's balls, odd for Bubu's: each computer numbers its own throws, and the ids never collide
    const id = 2 * ++this.ballN + (name === 'bubu' ? 1 : 0);
    // where the paw will be when the ball leaves it (a bear stands still while winding up, but a hop still lands)
    const h = FightGame.handAfter(b, FightRules.WINDUP);
    b.windup = { t0: this.now, vx, vy, x: h.x, y: h.y, at };
    this.lastBallId = id;
    // a juke: the computer's bear sometimes sets off somewhere new as you let go
    if (name === this.me && this.bot && this.rnd() < 0.35) {
      const z = FightRules.ZONE[this.bot];
      Object.assign(this.bears[this.bot].mem, { tx: z[0] + this.rnd() * (z[1] - z[0]), until: this.now + 0.7, duck: false });
    }
    if (this.link) this.link.send({ t: 'throw', id, x: h.x, y: h.y, vx, vy, at });
    this.timers.push({ at, fn: () => this.launch(name, id) });
  }

  // Their throw, from the link: their bear winds up here too, and the same ball leaves at the same moment.
  theirThrow(msg) {
    const name = this.them;
    const b = this.bears[name];
    const ok = ['x', 'y', 'vx', 'vy', 'at'].every((k) => Number.isFinite(msg[k])) && Number.isInteger(msg.id);
    // one ball a turn, from the bear whose turn it is (Bubu's ids are odd)
    if (!ok || this.m.thrower !== name || msg.id % 2 !== (name === 'bubu' ? 1 : 0) || msg.id === this.lastBallId || b.windup || this.ball) return;
    this.turnOpen = false;
    this.lastBallId = msg.id;
    b.windup = { t0: msg.at - FightRules.WINDUP, vx: msg.vx, vy: msg.vy, x: msg.x, y: msg.y, at: msg.at };
    this.timers.push({ at: msg.at, fn: () => this.launch(name, msg.id) });
  }

  launch(name, id) {
    const b = this.bears[name];
    const w = b.windup;
    b.windup = null;
    if (!w || this.settled.has(id)) return;
    // the ball's own clock starts at the launch moment, so it flies the same path on both computers whatever their
    // frames are doing
    const ball = { id, x: w.x, y: w.y, vx: w.vx, vy: w.vy, t: w.at ?? this.now, from: name, target: FightRules.OTHER[name], spin: 0, minD: Infinity, trail: [] };
    this.ball = ball;
    this.puff(w.x, w.y, 5, 0.6);
    if (ball.target === this.bot) this.later(FightBot.reactDelay(this.rnd), () => this.botDodge(id));
  }

  // The paw after `sec` with no input: where a ball let go now leaves from.
  static handAfter(b, sec) {
    const p = { ...b };
    for (let t = 0; t < sec - 1e-9; t += FightGame.BALL_DT) FightRules.stepBear(p, {}, Math.min(FightGame.BALL_DT, sec - t));
    return FightRules.hand(p);
  }

  // The dodger's computer decides: a hit, the fort (and its new height), the ground or out of the yard. The ball
  // stops where it lands either way, so it's reported once; elsewhere it waits there for the dodger's word.
  ballLanded(ev, ball) {
    ball.landed = ev;
    if (!this.decides(ball)) return;
    let fortH;
    if (ev === 'fort') fortH = FightRules.chip({ ...this.m.forts[ball.target] });
    this.report({ k: 'ball', id: ball.id, out: ev, fortH, x: ball.x, y: ball.y });
  }

  decides(ball) {
    return this.mode === 'practice' || ball.target === this.me;
  }

  // Where every ball's outcome goes, this computer's own and (in net mode) the other dodger's {t:'ball'}. The
  // referee takes each ball once: a repeat of one it has already resolved is dropped.
  report(step) {
    if (!this.referee) {
      if (this.link) this.link.send({ t: 'ball', id: step.id, out: step.out, fortH: step.fortH, x: step.x, y: step.y });
      return;
    }
    // only this turn's ball, and only once
    if (step.id !== this.lastBallId || this.resolved.has(step.id) || !FightGame.OUTS.has(step.out)) return;
    if (step.fortH !== undefined && !Number.isFinite(step.fortH)) return;
    this.resolved.add(step.id);
    this.issue({ k: 'ball', id: step.id, out: step.out, fortH: step.fortH, x: Number(step.x) || 0, y: Number(step.y) || 0 }, 0);
  }

  // ---------- the link (net mode): fight.js hands over what arrives ----------

  receive(msg) {
    if (!this.running || !msg) return;
    if (msg.t === 'step') {
      // a follower applies the referee's steps in n order, each at its moment (see drain)
      if (!this.referee && Number.isInteger(msg.n) && msg.n > this.applied && msg.step && typeof msg.step.k === 'string' && Number.isFinite(msg.at)) this.inbox.set(msg.n, msg);
    } else if (msg.t === 'throw') this.theirThrow(msg);
    else if (msg.t === 'ball' && this.referee) this.report({ k: 'ball', id: msg.id, out: msg.out, fortH: msg.fortH, x: msg.x, y: msg.y });
  }

  drain() {
    for (let s = this.inbox.get(this.applied + 1); s && s.at <= this.now && this.running; s = this.inbox.get(this.applied + 1)) {
      this.inbox.delete(++this.applied);
      this.applyStep(s.step, s.at);
    }
  }

  // Their bear's position, about 30 times a second over the lossy channel (so in any order).
  receivePos(p) {
    if (!this.running || !p || !['x', 'y', 'ts'].every((k) => Number.isFinite(p[k]))) return;
    const s = this.remote;
    const sample = { x: p.x, y: Math.max(0, p.y), duck: !!p.duck, vx: Number(p.vx) || 0, sneak: !!p.sneak, ts: p.ts };
    let i = s.length;
    while (i > 0 && s[i - 1].ts > sample.ts) i--;
    if (i > 0 && s[i - 1].ts === sample.ts) return;
    s.splice(i, 0, sample);
    // keep a second of them, behind the moment they're drawn at
    const keep = this.now - FightGame.BEHIND - 1;
    while (s.length > 2 && s[1].ts < keep) s.shift();
  }

  // Their bear as it was BEHIND seconds ago, between the two samples around that moment (held at the ends).
  follow(name) {
    const s = this.remote;
    if (!s.length) return;
    const b = this.bears[name];
    const t = this.now - FightGame.BEHIND;
    let i = s.length - 1;
    while (i > 0 && s[i].ts > t) i--;
    const a = s[i];
    const c = s[i + 1];
    const u = c && t > a.ts ? Math.min(1, (t - a.ts) / Math.max(1e-3, c.ts - a.ts)) : 0;
    const near = c && u >= 0.5 ? c : a;
    b.x = c ? a.x + (c.x - a.x) * u : a.x;
    b.y = c ? a.y + (c.y - a.y) * u : a.y;
    b.duck = near.duck;
    b.vx = near.vx;
    if (near.sneak) b.sneakUntil = Math.max(b.sneakUntil, this.now + 0.1);
  }

  // On a 1/30 s beat rather than every other frame, so it stays near 30 a second whatever the frame rate is.
  sendPos() {
    const beat = 1 / FightGame.POS_HZ;
    if (!this.link || this.now < this.posAt + beat - 0.002) return;
    this.posAt = this.now - this.posAt > 2 * beat ? this.now : this.posAt + beat;
    const b = this.bears[this.me];
    const r = (v) => Math.round(v * 10) / 10;
    this.link.sendPos({ x: r(b.x), y: r(b.y), duck: b.duck, vx: Math.round(b.vx), sneak: this.now < b.sneakUntil, ts: Math.round(this.now * 1000) / 1000 });
  }

  // ---------- what each step looks like ----------

  showBall(step) {
    const G = FightRules.G;
    const thrower = this.m.thrower;
    const target = this.bears[FightRules.OTHER[thrower]];
    const bubu = this.bears.bubu;
    const x = step.x ?? target.x;
    const y = step.y ?? G - 60;
    // the bears' lines come from the seed and the ball, so both screens say the same thing
    const rnd = FightRules.rng(`${this.seed}:ball:${step.id}`);
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    this.ball = null;
    this.bears.dudu.ai = this.bears.bubu.ai = null;
    if (step.out === 'hit') {
      target.hitUntil = this.now + 0.95;
      this.puff(x, y, 22, 1.4);
      this.floatText('+1', target.x, G - target.y - 140, '#e0434d');
      this.shake = 0.28;
      if (target.name === 'bubu') this.say(target, pick(['ow!', 'heyy!!', 'not fair 😤', 'my face!']), 1.3);
      else {
        this.say(target, pick(['ow!', 'oof', 'hey!']), 1.1);
        const line = pick(['hehe', 'gotcha!', 'bullseye 🎯', 'too easy']);
        this.later(0.5, () => this.say(bubu, line, 1.4));
      }
    } else if (step.out === 'fort') {
      this.puff(x, y, 14, 1.1);
      this.floatText('blocked', x, y - 30, '#5b7ca8');
    } else {
      if (step.out === 'ground') this.puff(x, G - 4, 10, 0.9);
      this.floatText('miss', Math.max(40, Math.min(960, x)), G - 40, '#7d8aa3');
      if (target.name === 'bubu' && rnd() < 0.35) this.say(target, pick(['too slow!', 'missed me~', 'hehe nope']), 1.3);
    }
  }

  // Bubu pulls something: she ducks behind her fort, snow flies, she pops up giggling with one more snowball. The
  // computer that drives her bear (the bot's, or Yimei's) walks her there; the rest is the same on both screens.
  showCheat(at = this.now) {
    const B = this.bears.bubu;
    this.phase = 'cheat';
    this.cheatT0 = at;
    this.turnOpen = false;
    this.say(B, 'hmm…', 0.9);
    const line = FightGame.CHEAT_LINES[Math.floor(FightRules.rng(`${this.seed}:line`)() * FightGame.CHEAT_LINES.length)];
    this.later(
      1.8,
      () => {
        B.sneakUntil = this.now + 2.2;
        this.say(B, line, 2.8);
        this.setBanner('Bubu pulled something!', '+1 snowball', 2.8);
        this.sparkle(910, 74);
      },
      at,
    );
    this.later(3.7, () => this.say(this.bears.dudu, 'Hey!! 😤', 1.4), at);
  }

  cheatInput(b) {
    if (this.now - this.cheatT0 < 1.8) return b.x > FightRules.ZONE.bubu[0] + 4 ? { dir: -1 } : { duck: true };
    return {};
  }

  showEnd(winner) {
    this.phase = 'over';
    this.turnOpen = false;
    this.aim = null;
    this.keys.clear();
    this.bears[winner].result = 'win';
    this.bears[FightRules.OTHER[winner]].result = 'lose';
    this.say(this.bears[winner], winner === 'bubu' ? (FightRules.rng(`${this.seed}:end`)() < 0.5 ? 'I win!! 🐼' : 'hehe, again?') : 'YES!', 2.5);
    const m = this.m;
    const result = { winner, score: { ...m.score }, cheated: !!m.cheated, sd: !!m.sd };
    this.onOver(result);
    this.later(1.4, () => this.onEnd(result));
  }

  setBanner(text, sub, sec = 1.7) {
    this.banner = { text, sub, t0: this.now, until: this.now + sec };
  }

  // ---------- the bears ----------

  // Which bears this computer moves: both in practice (you and the bot), only yours in net mode.
  drives(name) {
    return this.mode === 'practice' || name === this.me;
  }

  playerInput() {
    const b = this.bears[this.me];
    if (b.windup || this.phase === 'over') return {};
    if (this.phase === 'cheat' && this.me === 'bubu') return this.cheatInput(b); // the keys go away while she does it
    const k = this.keys;
    const l = k.has('ArrowLeft') || k.has('KeyA');
    const r = k.has('ArrowRight') || k.has('KeyD');
    return { dir: (r ? 1 : 0) - (l ? 1 : 0), hop: k.has('Space') || k.has('ArrowUp') || k.has('KeyW'), duck: k.has('ArrowDown') || k.has('KeyS') };
  }

  botInput(name) {
    const b = this.bears[name];
    if (b.windup) return {};
    if (this.phase === 'cheat' && name === 'bubu') return this.cheatInput(b);
    if (b.ai) return b.ai.plan.f(this.now - b.ai.t0, b);
    if (this.phase === 'over') return {};
    return FightBot.wander(b, b.mem, this.rnd, this.now, this.m.thrower === name);
  }

  botDodge(id) {
    const ball = this.ball;
    if (!ball || ball.id !== id) return;
    const b = this.bears[this.bot];
    b.ai = { plan: FightBot.dodge(ball, b, this.m.forts, this.rnd), t0: this.now };
  }

  botThrow() {
    const v = FightBot.aim(this.bears[this.bot], this.bears[this.me], this.rnd);
    this.commitThrow(this.bot, v.vx, v.vy);
  }

  // 8 s and still holding it: it goes anyway (where you're aiming, or anywhere forward).
  autoThrow() {
    const R = FightRules;
    const v = this.aim && R.aimVel(this.aim, this.me);
    this.aim = null;
    this.floatText('too slow, auto-throw!', this.me === 'dudu' ? 200 : 800, 300, '#e0434d');
    this.commitThrow(this.me, v ? v.vx : R.DIR[this.me] * (450 + this.rnd() * 400), v ? v.vy : -750 + this.rnd() * 450);
  }

  // The thrower's snowballs as the HUD shows them: none before the coin lands, the one in the air already gone,
  // and Bubu's extra one only once she pops up with it.
  ballsShown(name) {
    if (!this.revealed) return 0;
    if (this.phase === 'cheat' && name === 'bubu' && this.now - this.cheatT0 < 1.8) return 0;
    return this.m.balls[name] - (this.ball && this.ball.from === name ? 1 : 0);
  }

  // ---------- the loop ----------

  update(dt) {
    const R = FightRules;
    const now = this.now;
    this.drain();
    const due = this.timers.filter((t) => t.at <= now).sort((a, b) => a.at - b.at);
    this.timers = this.timers.filter((t) => t.at > now);
    for (const t of due) {
      if (!this.running) return;
      t.fn();
    }
    if (this.live) {
      for (const name of ['dudu', 'bubu']) {
        if (!this.drives(name)) continue;
        R.stepBear(this.bears[name], name === this.me ? this.playerInput() : this.botInput(name), dt);
      }
    }
    if (this.mode === 'net') this.follow(this.them);
    if (this.phase === 'play' && this.turnOpen) {
      const t = this.m.thrower;
      if (t === this.bot && now >= this.botThrowAt) this.botThrow();
      else if (t === this.me && now - this.turnStart > R.TURN) this.autoThrow();
    }
    const ball = this.ball;
    if (ball && !ball.landed) {
      // small steps on the ball's own clock, from its launch moment up to now
      for (let i = 0; ball.t < now - 1e-9 && i < 600; i++) {
        const h = Math.min(FightGame.BALL_DT, now - ball.t);
        ball.t += h;
        const ev = R.stepBall(ball, h, this.bears[ball.target], this.m.forts);
        if (ev) {
          this.ballLanded(ev, ball);
          break;
        }
      }
      if (this.ball === ball) {
        ball.trail.push([ball.x, ball.y]);
        if (ball.trail.length > 7) ball.trail.shift();
      }
    }
    if (this.phase === 'cheat') {
      const t = now - this.cheatT0;
      if (t > 0.9 && t < 1.75 && this.rnd() < dt * 14) {
        const f = this.m.forts.bubu;
        this.particles.push({ x: f.x - 10 + this.rnd() * 50, y: R.G - f.h + 6, vx: -40 + this.rnd() * 80, vy: -260 + this.rnd() * 120, r: 2 + this.rnd() * 2.5, life: 0.6, t: 0 });
      }
    }
    for (const p of this.particles) {
      p.t += dt;
      p.vy += 900 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.particles = this.particles.filter((p) => p.t < p.life);
    this.floats = this.floats.filter((f) => now - f.t0 < 1.1);
    this.shake = Math.max(0, this.shake - dt);
    this.sendPos();
  }

  scene() {
    const R = FightRules;
    const m = this.m;
    const now = this.now;
    const me = this.me;
    const playing = this.phase === 'play' || this.phase === 'cheat';
    const held = [];
    for (const name of ['dudu', 'bubu']) {
      const b = this.bears[name];
      if (!playing || m.thrower !== name || this.ball || this.ballsShown(name) <= 0) continue;
      if (this.turnOpen || b.windup || (this.phase === 'cheat' && now < b.sneakUntil)) held.push(name);
    }
    const says = [];
    for (const b of [this.bears.dudu, this.bears.bubu]) if (b.say && now < b.sayUntil) says.push({ x: b.x, y: R.G - b.y - (b.duck ? 80 : 136), text: b.say });
    let hint = '';
    if (playing) {
      if (m.thrower === me) hint = this.turnOpen ? (this.aim ? 'let go to throw' : 'Your throw: drag back from anywhere and let go') : '';
      else hint = 'Dodge!  ← → run  ·  Space hop  ·  ↓ duck behind your fort';
    }
    const name = (k) => `${FightGame.NAME[k]}${k === me ? ' (you)' : ''}`;
    const aiming = this.aim && m.thrower === me && this.turnOpen;
    return {
      now,
      bears: this.bears,
      forts: m.forts,
      ball: this.ball,
      held,
      particles: this.particles,
      floats: this.floats,
      says,
      banner: this.banner,
      shake: this.shake,
      hud: {
        names: { dudu: name('dudu'), bubu: name('bubu') },
        score: this.phase === 'ready' ? null : m.score,
        balls: { dudu: this.ballsShown('dudu'), bubu: this.ballsShown('bubu') },
        timer: this.phase === 'play' && this.turnOpen ? Math.max(0, Math.min(1, 1 - (now - this.turnStart) / R.TURN)) : null,
        side: m.thrower,
        sd: !!m.sd && this.phase === 'play',
        hint,
      },
      aim: aiming ? { ...this.aim, hand: R.hand(this.bears[me]), v: R.aimVel(this.aim, me), bx: this.bears[me].x } : null,
      coin: this.phase === 'coin',
      countdown: this.phase === 'countdown' ? Math.ceil(this.t0 + 3 - now) : null,
    };
  }

  draw() {
    if (!FightDraw.fit(this.canvas)) return;
    FightDraw.frame(this.ctx, this.scene());
  }

  // ---------- input ----------

  // While a fight runs, the game keys belong to it: no scrolling, and no focused button pressed again by Space.
  onKey(e, down) {
    if (!down) {
      this.keys.delete(e.code);
      return;
    }
    if (!FightGame.KEYS.has(e.code) || this.phase === 'over' || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    const a = document.activeElement;
    if (a && a !== document.body) a.blur();
    this.keys.add(e.code);
  }

  // Screen to yard units, from the canvas's rect at the moment of the event (the window may have been resized).
  toGame(e) {
    const r = this.canvas.getBoundingClientRect();
    const p = { x: ((e.clientX - r.left) / r.width) * FightRules.W, y: ((e.clientY - r.top) / r.height) * FightRules.H };
    this.lastPoint = { clientX: e.clientX, clientY: e.clientY, ...p };
    return p;
  }

  canAim() {
    const b = this.bears[this.me];
    return this.phase === 'play' && this.m.thrower === this.me && this.turnOpen && !b.windup && this.ballsShown(this.me) > 0;
  }

  onPointer(e, kind) {
    if (kind === 'down') {
      if (e.button !== 0 || !this.canAim()) return;
      const p = this.toGame(e);
      this.aim = { x0: p.x, y0: p.y, x: p.x, y: p.y };
      this.canvas.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }
    if (!this.aim) return;
    if (kind === 'cancel') {
      this.aim = null;
      return;
    }
    const p = this.toGame(e);
    this.aim.x = p.x;
    this.aim.y = p.y;
    if (kind !== 'up') return;
    const v = FightRules.aimVel(this.aim, this.me);
    this.aim = null;
    if (v && this.turnOpen) this.commitThrow(this.me, v.vx, v.vy);
  }

  // ---------- effects ----------

  pick(arr) {
    return arr[Math.floor(this.rnd() * arr.length)];
  }

  say(b, text, sec) {
    if (!b) return;
    b.say = text;
    b.sayUntil = this.now + sec;
  }

  puff(x, y, n, power) {
    for (let i = 0; i < n; i++) {
      const a = this.rnd() * Math.PI * 2;
      const s = (60 + this.rnd() * 200) * power;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120 * power, r: 2 + this.rnd() * 3.5, life: 0.4 + this.rnd() * 0.5, t: 0 });
    }
  }

  sparkle(x, y) {
    for (let i = 0; i < 14; i++) this.particles.push({ x, y, vx: -160 + this.rnd() * 320, vy: -200 + this.rnd() * 240, r: 2 + this.rnd() * 2, life: 0.5 + this.rnd() * 0.5, t: 0, gold: true });
  }

  floatText(text, x, y, color) {
    this.floats.push({ text, x, y, color, t0: this.now });
  }
}

FightGame.NAME = { dudu: 'Dudu', bubu: 'Bubu' };
FightGame.BALL_DT = 1 / 240; // a snowball's step, in seconds
FightGame.BEHIND = 0.1; // their bear is drawn this far in the past, between two of its samples
FightGame.POS_HZ = 30; // how often each computer sends its own bear
FightGame.OUTS = new Set(['hit', 'fort', 'ground', 'out']);
FightGame.KEYS = new Set(['ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD', 'Space', 'ArrowUp', 'KeyW', 'ArrowDown', 'KeyS']);
FightGame.CHEAT_LINES = ['hehe… I had one in my hood', 'that last one slipped, it doesn’t count', 'Dudu look, a bird! …oh I found another one', 'I made this one while you were not looking'];
