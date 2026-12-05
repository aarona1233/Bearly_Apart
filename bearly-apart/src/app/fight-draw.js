// The snowball fight's picture: the approved demo's drawing as one function of a scene, so the game (fight-game.js)
// and the lobby behind the cards draw the same yard. Units are the snowman yard's (1000 x 700, y down, the ground at
// SnowArt.GROUND); the bears come from the strips in assets/fight (FIGHT_ART says how each one is cut).
//
// scene: { now (s), night (true/false to force it, else the clock decides), bears: { dudu, bubu }, forts, ball, held
// (names of bears with a snowball in the paw), particles, floats, says ([{ x, y, text }]), banner, shake, hud: {
// names, score, balls, timer: 0..1 | null, side (whose timer), sd, hint }, aim: { x0, y0, x, y, hand, v, bx }, coin,
// countdown }.
const FightDraw = (() => {
  const R = FightRules;
  const { W, H, G, BALL_R, WINDUP, MAX_V, GRAV, DIR } = R;
  const SC = 0.6; // game units per source pixel of the bear art
  const INK = '#3d2b2b';
  const FONT = "'Segoe UI', system-ui, sans-serif";

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);

  // The strips load the first time a frame is drawn, not while the tab is still locked.
  let IMG = null;
  function images() {
    if (IMG) return IMG;
    IMG = {};
    for (const bear of Object.keys(FIGHT_ART)) {
      IMG[bear] = {};
      for (const anim of Object.keys(FIGHT_ART[bear])) {
        const im = new Image();
        im.src = `ba://asset/fight%2F${bear}-${anim}.png`;
        IMG[bear][anim] = im;
      }
    }
    return IMG;
  }

  // The canvas's pixels follow its size on screen (and the screen's density); the drawing scales to fit.
  function fit(canvas) {
    const dpr = window.devicePixelRatio || 1;
    const cw = canvas.clientWidth;
    if (!cw) return false;
    const w = Math.round(cw * dpr);
    const h = Math.round(((cw * H) / W) * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return true;
  }

  function text(ctx, t, x, y, size, color = '#fff', align = 'center', weight = 800) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, size / 5);
    ctx.strokeStyle = INK;
    ctx.strokeText(t, x, y);
    ctx.fillStyle = color;
    ctx.fillText(t, x, y);
  }

  // The pose comes from what the bear is doing; b.anim and b.animT0 remember when it started.
  function drawBear(ctx, b, now) {
    const art = FIGHT_ART[b.name];
    let anim = 'idle';
    if (b.result) anim = b.result;
    else if (now < b.hitUntil) anim = 'hit';
    else if (now < b.sneakUntil && art.sneaky) anim = 'sneaky';
    else if (Math.abs(b.vx) > 1 || b.y > 0) anim = 'run';
    const a = art[anim];
    const im = images()[b.name][anim];
    if (b.anim !== anim) {
      b.anim = anim;
      b.animT0 = now;
    }
    SnowArt.shadow(ctx, b.x, 44, b.y);
    if (!im.complete || !im.naturalWidth) return;
    const dw = a.src[0] * SC;
    const dh = a.src[1] * SC;
    let sx = 1;
    let sy = 1;
    let i;
    if (anim === 'idle') {
      // standing still: a blink every few seconds (the second frame has the eyes shut) and a slow breath
      const off = b.name === 'dudu' ? 0 : 1.7;
      i = (now + off) % 3.4 < 0.14 ? 1 : 0;
      const breath = Math.sin((now + off) * 2.2);
      sy = 1 + 0.012 * breath;
      sx = 1 - 0.006 * breath;
    } else i = Math.floor(((now - b.animT0) * 1000) / a.ms) % a.n;
    if (b.duck) {
      sy = 0.56;
      sx = 1.12;
    }
    if (b.windup) sy *= 1 - 0.09 * Math.sin(((now - b.windup.t0) / WINDUP) * Math.PI);
    ctx.save();
    ctx.translate(b.x, G - b.y + 4);
    ctx.scale(sx, sy);
    ctx.drawImage(im, i * a.w, 0, a.w, a.h, -dw / 2, -dh, dw, dh);
    ctx.restore();
  }

  // The snowball in the thrower's paw, bobbing, and swung back during the wind-up.
  function drawHeld(ctx, b, now, night) {
    const h = R.hand(b);
    const s = DIR[b.name];
    let ox = 0;
    let oy = -6 * Math.abs(Math.sin(now * 3));
    if (b.windup) {
      const p = (now - b.windup.t0) / WINDUP;
      ox = -s * 22 * Math.sin(p * Math.PI);
      oy = -14 * Math.sin(p * Math.PI);
    }
    SnowArt.drawBall(ctx, h.x + ox, h.y + oy, BALL_R, 0, null, 3, { night });
  }

  function drawFort(ctx, f, night) {
    const p = new Path2D();
    p.moveTo(f.x - f.w / 2 - 8, G + 6);
    for (let i = 0; i <= 30; i++) {
      const u = -1 + (2 * i) / 30;
      p.lineTo(f.x + (u * f.w) / 2, G - f.h * Math.sqrt(Math.max(0, 1 - u * u)) + 2);
    }
    p.lineTo(f.x + f.w / 2 + 8, G + 6);
    p.closePath();
    const g = ctx.createLinearGradient(0, G - f.h, 0, G);
    g.addColorStop(0, night ? '#eef3fb' : '#ffffff');
    g.addColorStop(1, night ? '#b9c7de' : '#d6e3f1');
    ctx.fillStyle = g;
    ctx.fill(p);
    ctx.save();
    ctx.clip(p);
    ctx.strokeStyle = 'rgba(140,165,195,0.5)';
    ctx.lineWidth = 2;
    for (let row = 0; row < 4; row++) {
      const y = G - 4 - row * 24;
      ctx.beginPath();
      ctx.moveTo(f.x - f.w, y);
      ctx.lineTo(f.x + f.w, y);
      for (let j = -3; j <= 3; j++) {
        const x = f.x + j * 30 + (row % 2) * 15;
        ctx.moveTo(x, y);
        ctx.lineTo(x, y - 24);
      }
      ctx.stroke();
    }
    ctx.restore();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = night ? '#7f93b4' : '#9fb3ca';
    ctx.stroke(p);
  }

  function bubble(ctx, x, y, t) {
    ctx.font = `700 17px ${FONT}`;
    const w = ctx.measureText(t).width + 22;
    const bx = clamp(x - w / 2, 8, W - w - 8);
    ctx.fillStyle = '#fffdf8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(bx, y - 34, w, 32, 12);
    ctx.moveTo(x - 7, y - 3);
    ctx.lineTo(x, y + 8);
    ctx.lineTo(x + 7, y - 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(x - 6, y - 5, 12, 4);
    ctx.fillStyle = '#4a2f27';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(t, bx + 11, y - 18);
  }

  function drawHud(ctx, hud, night) {
    const sides = [
      ['dudu', 36, 'left'],
      ['bubu', W - 36, 'right'],
    ];
    for (const [k, x, align] of sides) {
      text(ctx, hud.names[k], x, 36, 22, k === 'dudu' ? '#f1c48c' : '#ffffff', align);
      // the snowballs left (only the thrower's matter right now)
      const n = Math.max(hud.balls?.[k] || 0, 0);
      const dir = align === 'left' ? 1 : -1;
      for (let i = 0; i < Math.min(n, 12); i++) SnowArt.drawBall(ctx, x + dir * (12 + i * 26), 74, 10, 0, null, i + 1, { night });
      if (n > 12) text(ctx, `+${n - 12}`, x + dir * (12 + 12 * 26), 74, 16, '#fff', align);
      if (hud.timer != null && hud.side === k) {
        const left = clamp(hud.timer, 0, 1);
        const bw = 150;
        const x0 = align === 'left' ? x : x - bw;
        ctx.fillStyle = 'rgba(61,43,43,0.35)';
        ctx.beginPath();
        ctx.roundRect(x0, 96, bw, 9, 5);
        ctx.fill();
        ctx.fillStyle = left < 0.3 ? '#e0434d' : '#5fd38a';
        ctx.beginPath();
        ctx.roundRect(align === 'left' ? x0 : x0 + bw * (1 - left), 96, bw * left, 9, 5);
        ctx.fill();
      }
    }
    if (hud.score) text(ctx, `${hud.score.dudu} : ${hud.score.bubu}`, W / 2, 40, 40, '#fff');
    if (hud.sd) text(ctx, 'sudden death', W / 2, 76, 16, '#ffd24a');
    if (hud.hint) text(ctx, hud.hint, W / 2, H - 34, 19, '#fff', 'center', 700);
  }

  // The approved aiming look: a white dashed pull band with a dark edge and a ring where you pressed, then the
  // start of the throw's path (its first 0.45 s) as a thick white line with a dark edge that fades by 45%.
  function drawAim(ctx, aim) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(61,43,43,0.8)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(aim.x0, aim.y0);
    ctx.lineTo(aim.x, aim.y);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 8]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(aim.x0, aim.y0, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.stroke();
    const v = aim.v;
    if (!v) return;
    const h = aim.hand;
    const at = (t) => [h.x + v.vx * t, h.y + v.vy * t + 0.5 * GRAV * t * t];
    const END = 0.45;
    const STEP = 0.02;
    for (const [color, width] of [
      [INK, 11],
      ['#ffffff', 6],
    ]) {
      for (let t = 0.03; t < END - 1e-6; t += STEP) {
        ctx.globalAlpha = 1 - (t / END) * 0.45;
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(...at(t));
        ctx.lineTo(...at(t + STEP + 0.002));
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    // how hard: a little bar over the thrower's head
    const p = Math.hypot(v.vx, v.vy) / MAX_V;
    ctx.fillStyle = 'rgba(61,43,43,0.55)';
    ctx.beginPath();
    ctx.roundRect(aim.bx - 40, h.y - 58, 80, 10, 5);
    ctx.fill();
    ctx.fillStyle = p > 0.85 ? '#e0434d' : '#ffd24a';
    ctx.beginPath();
    ctx.roundRect(aim.bx - 40, h.y - 58, 80 * p, 10, 5);
    ctx.fill();
  }

  function drawCoin(ctx, now) {
    const sx = Math.cos(now * 14);
    ctx.save();
    ctx.translate(W / 2, 300 - Math.abs(Math.sin(now * 3.5)) * 40);
    ctx.scale(Math.abs(sx) < 0.08 ? 0.08 : Math.abs(sx), 1);
    ctx.fillStyle = sx > 0 ? '#c98b5e' : '#fffdf8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    text(ctx, 'Flipping a coin…', W / 2, 390, 22, '#fff');
  }

  function frame(ctx, scene) {
    const now = scene.now;
    const k = ctx.canvas.width / W;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.save();
    if (scene.shake > 0) ctx.translate(rand(-1, 1) * scene.shake * 22, rand(-1, 1) * scene.shake * 22);
    const hour = scene.night === true ? 22 : scene.night === false ? 12 : new Date().getHours();
    const sky = SnowArt.drawYard(ctx, { t: now * 1000, hour, lights: true });
    const night = sky.night;
    const { dudu, bubu } = scene.bears;
    drawBear(ctx, dudu, now);
    drawBear(ctx, bubu, now);
    drawFort(ctx, scene.forts.dudu, night);
    drawFort(ctx, scene.forts.bubu, night);
    for (const name of scene.held || []) drawHeld(ctx, scene.bears[name], now, night);
    const ball = scene.ball;
    if (ball) {
      SnowArt.shadow(ctx, ball.x, 14, G - ball.y);
      (ball.trail || []).forEach(([x, y], i) => {
        ctx.fillStyle = `rgba(255,255,255,${0.08 + i * 0.05})`;
        ctx.beginPath();
        ctx.arc(x, y, BALL_R * (0.4 + i * 0.07), 0, Math.PI * 2);
        ctx.fill();
      });
      SnowArt.drawBall(ctx, ball.x, ball.y, BALL_R, ball.spin || 0, null, ball.id, { night });
    }
    for (const p of scene.particles || []) {
      ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1);
      ctx.fillStyle = p.gold ? '#ffd24a' : '#ffffff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const f of scene.floats || []) {
      const u = (now - f.t0) / 1.1;
      ctx.globalAlpha = clamp(1 - u * u, 0, 1);
      text(ctx, f.text, f.x, f.y - u * 40, 22, f.color);
    }
    ctx.globalAlpha = 1;
    for (const s of scene.says || []) bubble(ctx, s.x, s.y, s.text);
    if (scene.aim) drawAim(ctx, scene.aim);
    ctx.restore();
    SnowArt.drawFlakes(ctx, now * 1000, 40, 0.8);
    if (scene.hud) drawHud(ctx, scene.hud, night);
    if (scene.coin) drawCoin(ctx, now);
    if (scene.countdown > 0) text(ctx, String(scene.countdown), W / 2, 300, 110, '#fff');
    const bn = scene.banner;
    if (bn && now < bn.until) {
      const u = clamp((now - bn.t0) / 0.18, 0, 1);
      ctx.globalAlpha = clamp((bn.until - now) / 0.3, 0, 1);
      text(ctx, bn.text, W / 2, 250, 46 * (0.6 + 0.4 * u), '#fff');
      if (bn.sub) text(ctx, bn.sub, W / 2, 300, 22, '#ffd24a', 'center', 700);
      ctx.globalAlpha = 1;
    }
    return { night };
  }

  return { frame, fit, SC };
})();
