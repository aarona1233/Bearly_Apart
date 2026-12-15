// The cookie kitchen's room and furniture, in the cookie art's style (cookie-art.js): a thick brown outline, one flat
// colour with one shade. Window only (canvas, WebAudio). Everything is in the 1000 x 640 scene.
//   KitchenScene.drawRoom(ctx, kind)               the wall (0..140) and the counter under everything
//   KitchenScene.drawOven(ctx, { glow, t })        the double oven; slotRect(i) is the window of slot i
//   KitchenScene.ring(ctx, x, y, r, bake)          a tray's timer: fills toward golden, gold while golden, red to burnt
//   KitchenScene.drawCutter(ctx, shape, x, y, size, { shake, t })   a metal cookie cutter
//   KitchenScene.steam(ctx, x, y, size, t, amount), KitchenScene.button(ctx, rect, label, opts), KitchenScene.chime()
/* global CookieShapes, KitchenRules */
/* exported KitchenScene */
const KitchenScene = (() => {
  const OL = '#4a251f';
  const W = 1000;
  const H = 640;
  const WALL = 140;
  const ROOMS = ['tiles', 'cosy', 'cabin'];
  const TAU = Math.PI * 2;

  // the same little random numbers every frame, so the wood grain doesn't crawl
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- the wall ----------

  function wallTiles(ctx) {
    ctx.fillStyle = '#F3F7F4';
    ctx.fillRect(0, 0, W, WALL);
    ctx.strokeStyle = '#D3DDD7';
    ctx.lineWidth = 2;
    for (let row = 0, y = 0; y < WALL; y += 24, row++) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
      for (let x = row % 2 ? -25 : 0; x < W; x += 50) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 24);
        ctx.stroke();
      }
    }
    // a soft shine on the glaze
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let row = 0, y = 0; y < WALL; y += 24, row++) for (let x = row % 2 ? -25 : 0; x < W; x += 50) ctx.fillRect(x + 6, y + 4, 14, 3);
  }

  function wallCosy(ctx) {
    ctx.fillStyle = '#F9E9E2';
    ctx.fillRect(0, 0, W, WALL);
    ctx.fillStyle = '#EDB3AB';
    for (let x = 10; x < W; x += 46) ctx.fillRect(x, 0, 14, WALL);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    for (let x = 40; x < W; x += 46) for (let y = 16; y < WALL; y += 30) {
      ctx.beginPath();
      ctx.arc(x, y + ((x / 46) % 2 ? 15 : 0), 3, 0, TAU);
      ctx.fill();
    }
  }

  function wallCabin(ctx) {
    const r = rng(7);
    for (let i = 0, y = 0; y < WALL; y += 28, i++) {
      ctx.fillStyle = i % 2 ? '#B27D52' : '#A67049';
      ctx.fillRect(0, y, W, 28);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(0, y + 3, W, 4);
      ctx.fillStyle = 'rgba(74,37,31,0.35)';
      ctx.fillRect(0, y + 25, W, 3);
      for (let k = 0; k < 6; k++) {
        const x = r() * W;
        ctx.strokeStyle = 'rgba(74,37,31,0.4)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(x, y + 14, 7, 4, 0, 0, TAU);
        ctx.stroke();
      }
    }
  }

  // Fairy lights along the top of the wall.
  function lights(ctx) {
    const cols = ['#D9534F', '#F2C14E', '#3F7D5C', '#7FB2E5', '#F6B5C1'];
    const wire = (x) => 4 + Math.sin(x / 38) * 3;
    ctx.save();
    ctx.strokeStyle = '#3a2a24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 10) (x ? ctx.lineTo : ctx.moveTo).call(ctx, x, wire(x));
    ctx.stroke();
    for (let i = 0, x = 18; x < W; x += 41, i++) {
      const y = wire(x) + 6;
      ctx.fillStyle = cols[i % cols.length];
      ctx.beginPath();
      ctx.ellipse(x, y, 4.5, 6.5, 0, 0, TAU);
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = OL;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.arc(x - 1.5, y - 2.5, 1.6, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // ---------- the counter ----------

  function counterBlock(ctx) {
    const tones = ['#E7C08E', '#DDB07A', '#EAC897', '#D9A96F', '#E2B984'];
    const r = rng(3);
    for (let i = 0, x = 0; x < W; x += 38, i++) {
      ctx.fillStyle = tones[(i * 3) % tones.length];
      ctx.fillRect(x, WALL, 38, H - WALL);
      ctx.strokeStyle = 'rgba(122,74,44,0.18)';
      ctx.lineWidth = 1.5;
      for (let g = 0; g < 3; g++) {
        const gx = x + 6 + r() * 26;
        ctx.beginPath();
        ctx.moveTo(gx, WALL);
        ctx.bezierCurveTo(gx + 4, WALL + 160, gx - 4, WALL + 320, gx + 2, H);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(74,37,31,0.16)';
      ctx.fillRect(x, WALL, 2, H - WALL);
    }
    return '#B98552';
  }

  function counterMint(ctx) {
    for (let i = 0, y = WALL; y < H; y += 62, i++) {
      ctx.fillStyle = i % 2 ? '#CFE6DA' : '#C5E0D2';
      ctx.fillRect(0, y, W, 62);
      ctx.fillStyle = 'rgba(74,37,31,0.14)';
      ctx.fillRect(0, y + 59, W, 3);
      ctx.fillStyle = 'rgba(74,37,31,0.25)';
      for (let x = 40 + (i % 2) * 120; x < W; x += 240) {
        ctx.beginPath();
        ctx.arc(x, y + 31, 2.2, 0, TAU);
        ctx.fill();
      }
    }
    return '#8FBFA6';
  }

  function counterWalnut(ctx) {
    const r = rng(11);
    for (let i = 0, y = WALL; y < H; y += 56, i++) {
      ctx.fillStyle = i % 2 ? '#8A5A3B' : '#7F5236';
      ctx.fillRect(0, y, W, 56);
      ctx.strokeStyle = 'rgba(255,220,180,0.12)';
      ctx.lineWidth = 2;
      for (let g = 0; g < 4; g++) {
        const gy = y + 8 + r() * 40;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(300, gy + 6, 700, gy - 6, W, gy + 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(30,16,10,0.35)';
      ctx.fillRect(0, y + 54, W, 2);
    }
    // a dusting of flour
    for (let k = 0; k < 5; k++) {
      const [x, y, s] = [80 + r() * 840, WALL + 60 + r() * 380, 50 + r() * 60];
      const g = ctx.createRadialGradient(x, y, 0, x, y, s);
      g.addColorStop(0, 'rgba(255,255,255,0.28)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - s, y - s, s * 2, s * 2);
    }
    return '#5E3B26';
  }

  // The whole room behind the game: the wall with its lights, the counter's front lip, and the counter top.
  function drawRoom(ctx, kind = KitchenScene.room) {
    const k = ROOMS.includes(kind) ? kind : ROOMS[0];
    ctx.save();
    ({ tiles: wallTiles, cosy: wallCosy, cabin: wallCabin })[k](ctx);
    lights(ctx);
    const lip = ({ tiles: counterBlock, cosy: counterMint, cabin: counterWalnut })[k](ctx);
    // the counter's edge against the wall, and a soft shadow it casts on the counter top
    ctx.fillStyle = lip;
    ctx.fillRect(0, WALL - 4, W, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(0, WALL - 3, W, 2);
    ctx.fillStyle = OL;
    ctx.fillRect(0, WALL - 6, W, 3);
    const sh = ctx.createLinearGradient(0, WALL + 10, 0, WALL + 40);
    sh.addColorStop(0, 'rgba(74,37,31,0.22)');
    sh.addColorStop(1, 'rgba(74,37,31,0)');
    ctx.fillStyle = sh;
    ctx.fillRect(0, WALL + 10, W, 30);
    // the corners a little darker, so the middle reads as the work surface
    const v = ctx.createRadialGradient(W / 2, (WALL + H) / 2, 200, W / 2, (WALL + H) / 2, 640);
    v.addColorStop(0, 'rgba(74,37,31,0)');
    v.addColorStop(1, 'rgba(74,37,31,0.16)');
    ctx.fillStyle = v;
    ctx.fillRect(0, WALL + 10, W, H - WALL - 10);
    ctx.restore();
  }

  // ---------- the oven ----------

  const OVEN = { x: 30, y: 150, w: 620, h: 380 };
  // the window of slot i (the oven has two side by side)
  const slotRect = (i) => ({ x: OVEN.x + 26 + i * 296, y: OVEN.y + 92, w: 272, h: 214 });

  function drawOven(ctx, { glow = [false, false], t = 0 } = {}) {
    const { x, y, w, h } = OVEN;
    ctx.save();
    ctx.fillStyle = 'rgba(74,37,31,0.25)';
    ctx.beginPath();
    ctx.roundRect(x + 8, y + 12, w, h, 26);
    ctx.fill();
    const body = ctx.createLinearGradient(0, y, 0, y + h);
    body.addColorStop(0, '#DCE2E9');
    body.addColorStop(1, '#BAC3CE');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 26);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = OL;
    ctx.stroke();
    // the control strip: knobs and a little display
    ctx.fillStyle = '#3A3F47';
    ctx.beginPath();
    ctx.roundRect(x + 18, y + 14, w - 36, 50, 14);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.stroke();
    for (const kx of [x + 60, x + 120, x + w - 120, x + w - 60]) {
      ctx.fillStyle = '#F4F1EC';
      ctx.beginPath();
      ctx.arc(kx, y + 39, 15, 0, TAU);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(kx, y + 39);
      ctx.lineTo(kx + 7, y + 29);
      ctx.stroke();
    }
    ctx.fillStyle = '#1F2A22';
    ctx.beginPath();
    ctx.roundRect(x + w / 2 - 54, y + 24, 108, 30, 8);
    ctx.fill();
    ctx.font = '800 18px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#8FD3B6';
    ctx.fillText('350°F', x + w / 2, y + 40);
    for (let i = 0; i < 2; i++) {
      const s = slotRect(i);
      // the door, its handle and the window
      ctx.fillStyle = '#CDD5DE';
      ctx.beginPath();
      ctx.roundRect(s.x - 10, s.y - 22, s.w + 20, s.h + 34, 16);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = OL;
      ctx.stroke();
      ctx.fillStyle = '#F4F6F8';
      ctx.beginPath();
      ctx.roundRect(s.x + 40, s.y - 16, s.w - 80, 9, 4);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#2B2220';
      ctx.beginPath();
      ctx.roundRect(s.x, s.y, s.w, s.h, 12);
      ctx.fill();
      const g = ctx.createRadialGradient(s.x + s.w / 2, s.y + s.h * 0.6, 10, s.x + s.w / 2, s.y + s.h * 0.6, s.w * 0.7);
      g.addColorStop(0, 'rgba(255,176,64,0.42)');
      g.addColorStop(1, 'rgba(255,110,40,0.06)');
      ctx.fillStyle = g;
      ctx.fill();
      // the rack the tray sits on
      ctx.strokeStyle = 'rgba(220,226,233,0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(s.x + 8, s.y + s.h - 26);
      ctx.lineTo(s.x + s.w - 8, s.y + s.h - 26);
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = OL;
      ctx.beginPath();
      ctx.roundRect(s.x, s.y, s.w, s.h, 12);
      ctx.stroke();
      if (glow[i]) {
        const a = 0.55 + 0.45 * Math.sin(t * 6);
        ctx.save();
        ctx.shadowColor = '#F2C14E';
        ctx.shadowBlur = 24;
        ctx.strokeStyle = `rgba(242,193,78,${a})`;
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.roundRect(s.x - 4, s.y - 4, s.w + 8, s.h + 8, 15);
        ctx.stroke();
        ctx.restore();
      }
    }
    // feet
    ctx.fillStyle = OL;
    ctx.fillRect(x + 40, y + h, 40, 8);
    ctx.fillRect(x + w - 80, y + h, 40, 8);
    ctx.restore();
  }

  // A tray's timer: the ring fills toward golden, turns gold while golden, then fills red toward burnt.
  function ring(ctx, x, y, r, bake) {
    const B = KitchenRules.BAKE;
    const lw = r * 0.24;
    const rr = r - lw / 2 - 4;
    ctx.save();
    ctx.fillStyle = 'rgba(74,37,31,0.25)';
    ctx.beginPath();
    ctx.arc(x + 3, y + 4, r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#FFF8EE';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = OL;
    ctx.stroke();
    ctx.lineCap = 'round';
    ctx.lineWidth = lw;
    ctx.strokeStyle = '#EADFCF';
    ctx.beginPath();
    ctx.arc(x, y, rr, 0, TAU);
    ctx.stroke();
    const arc = (to, col) => {
      if (to <= 0) return;
      ctx.strokeStyle = col;
      ctx.beginPath();
      ctx.arc(x, y, rr, -Math.PI / 2, -Math.PI / 2 + Math.min(1, to) * TAU);
      ctx.stroke();
    };
    let label;
    let small = true;
    if (bake < B.UNDER) {
      arc(bake / B.UNDER, '#E3A35E');
      label = `${Math.max(1, Math.ceil((B.UNDER - bake) * B.SEC))}s`;
      small = false;
    } else if (bake < B.GOLDEN_HI) {
      arc(1, '#F2C14E');
      label = 'Golden!';
    } else if (bake < B.BURNT) {
      arc(1, '#F2C14E');
      arc((bake - B.GOLDEN_HI) / (B.BURNT - B.GOLDEN_HI), '#D9534F');
      label = 'Dark';
    } else {
      arc(1, '#5A2A22');
      label = 'Burnt';
    }
    ctx.fillStyle = OL;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.round(r * (small ? 0.3 : 0.48))}px ui-rounded, system-ui, sans-serif`;
    ctx.fillText(label, x, y + 1);
    ctx.restore();
  }

  // ---------- cutters, steam, buttons ----------

  const cutterPaths = new Map();
  function cutterPath(shape) {
    if (!cutterPaths.has(shape)) {
      const p = new Path2D();
      CookieShapes.outline(shape, 0).forEach(([px, py], i) => (i ? p.lineTo(px, py) : p.moveTo(px, py)));
      p.closePath();
      cutterPaths.set(shape, p);
    }
    return cutterPaths.get(shape);
  }

  // A metal cookie cutter the size of its cookie. shake: 0..1, how hard it's wobbling (the wrong cutter).
  function drawCutter(ctx, shape, x, y, size, { shake = 0, t = 0 } = {}) {
    const p = cutterPath(shape);
    ctx.save();
    ctx.translate(x - size / 2 + Math.sin(t * 50) * 9 * shake, y - size / 2);
    ctx.scale(size / 512, size / 512);
    ctx.lineJoin = 'round';
    ctx.save();
    ctx.translate(12, 16);
    ctx.strokeStyle = 'rgba(74,37,31,0.25)';
    ctx.lineWidth = 30;
    ctx.stroke(p);
    ctx.restore();
    ctx.strokeStyle = OL;
    ctx.lineWidth = 32;
    ctx.stroke(p);
    ctx.strokeStyle = '#C3CCD6';
    ctx.lineWidth = 20;
    ctx.stroke(p);
    ctx.save();
    ctx.translate(-3, -4);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 6;
    ctx.stroke(p);
    ctx.restore();
    ctx.restore();
  }

  // Steam over warm cookies (amount 0..1 fades it out as they cool).
  function steam(ctx, x, y, size, t, amount) {
    if (amount <= 0) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = size * 0.07;
    for (const [dx, ph] of [[-0.22, 0], [0.04, 1.9], [0.26, 3.4]]) {
      const rise = ((t * 0.6 + ph / 3) % 1);
      ctx.strokeStyle = `rgba(255,255,255,${0.6 * amount * (1 - rise)})`;
      ctx.beginPath();
      for (let k = 0; k <= 8; k++) {
        const yy = y - size * 0.35 - rise * size * 0.25 - k * size * 0.05;
        const xx = x + dx * size + Math.sin(k * 0.9 + ph + t * 3) * size * 0.04;
        if (k) ctx.lineTo(xx, yy);
        else ctx.moveTo(xx, yy);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // A button drawn on the canvas (the game keeps where it is, for clicks).
  function button(ctx, rect, label, { primary = false, disabled = false } = {}) {
    const { x, y, w, h } = rect;
    ctx.save();
    if (disabled) ctx.globalAlpha = 0.45;
    ctx.fillStyle = 'rgba(74,37,31,0.3)';
    ctx.beginPath();
    ctx.roundRect(x, y + 4, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = primary ? '#F2C14E' : '#FFF8EE';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, h / 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = OL;
    ctx.stroke();
    ctx.fillStyle = OL;
    ctx.font = `800 ${Math.round(h * 0.44)}px ui-rounded, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    ctx.restore();
  }

  // A short, soft bell (made here, no sound file): two partials that ring out.
  let audio = null;
  function chime() {
    try {
      audio = audio || new AudioContext();
      const now = audio.currentTime;
      for (const [f, g] of [[1318.5, 0.16], [1975.5, 0.07], [2637, 0.03]]) {
        const o = audio.createOscillator();
        const v = audio.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        v.gain.setValueAtTime(0.0001, now);
        v.gain.exponentialRampToValueAtTime(g, now + 0.01);
        v.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
        o.connect(v).connect(audio.destination);
        o.start(now);
        o.stop(now + 0.9);
      }
    } catch {
      // no sound here; the glow still shows
    }
  }

  return { ROOMS, room: 'tiles', WALL, OVEN, slotRect, drawRoom, drawOven, ring, drawCutter, steam, button, chime };
})();
