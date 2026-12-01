// The snowman yard's drawings: the backyard, the snow on the ground, snowballs and every part in the box, drawn in code
// so each part's look matches its physics shapes (snow-physics.js). Used by the Snowman tab (yard.js), the desktop
// overlay (a snowman from them) and the calendar's door cards. Units are the yard's (1000 x 700, y down).
//
// A part is drawn around its anchor (0, 0) at angle 0: sticks and carrots point right from the end that goes into
// the snow; hats sit on y = 0 with the crown going up; scarves are centred on the band; everything else is centred.
const SnowArt = (() => {
  const W = 1000;
  const H = 700;
  const GROUND = 620;
  const OL = '#3d2b2b';

  // ---------- helpers ----------
  const circle = (x, y, r) => {
    const p = new Path2D();
    p.arc(x, y, r, 0, Math.PI * 2);
    return p;
  };
  const ellipse = (x, y, rx, ry, rot = 0) => {
    const p = new Path2D();
    p.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    return p;
  };
  const rrect = (x, y, w, h, r) => {
    const p = new Path2D();
    p.roundRect(x, y, w, h, r);
    return p;
  };
  const poly = (pts, close = true) => {
    const p = new Path2D();
    pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
    if (close) p.closePath();
    return p;
  };
  function fs(ctx, path, fill, lw = 3, stroke = OL) {
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(path);
    }
    if (lw) {
      ctx.lineWidth = lw;
      ctx.strokeStyle = stroke;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke(path);
    }
  }
  function line(ctx, pts, color, lw) {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  // A thick outlined branch along points (an outline pass, then the colour).
  function branch(ctx, pts, color, w) {
    line(ctx, pts, OL, w + 5);
    line(ctx, pts, color, w);
  }
  function heartPath(x, y, s) {
    const p = new Path2D();
    p.moveTo(x, y + s * 0.9);
    p.bezierCurveTo(x - s * 1.4, y + s * 0.1, x - s * 0.9, y - s * 1.0, x, y - s * 0.35);
    p.bezierCurveTo(x + s * 0.9, y - s * 1.0, x + s * 1.4, y + s * 0.1, x, y + s * 0.9);
    p.closePath();
    return p;
  }
  function starPath(x, y, R, r, n = 5) {
    const p = new Path2D();
    for (let i = 0; i < n * 2; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / n;
      const rr = i % 2 ? r : R;
      i ? p.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : p.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    p.closePath();
    return p;
  }
  function shine(ctx, x, y, r) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fill(circle(x, y, r));
  }
  function seeded(seed) {
    let s = (seed * 9301 + 49297) % 233280 || 1;
    return () => (s = (s * 9301 + 49297) % 233280) / 233280;
  }
  const BULBS = ['#ff5d6c', '#ffd24a', '#5fd38a', '#5fb7ff', '#ff9ad5'];

  // ---------- the parts ----------
  // Each: shapes (physics, at scale 1), box [x0, y0, x1, y1] (for icons), as (how it behaves) and draw(ctx, o) with
  // o = { t, wob: [x, y] (a springy offset for poms, pupils and tails), lit (lights on) }.
  const STICK = '#7a5230';
  const seg = (x1, y1, x2, y2, r) => ({ t: 's', x1, y1, x2, y2, r });
  const circ = (x, y, r) => ({ t: 'c', x, y, r });
  const rims = (half, top) => [circ(-half, 0, 5), circ(half, 0, 5), seg(-half * 0.5, -top, half * 0.5, -top, 7)];

  const P = {};
  const def = (id, as, shapes, box, draw) => (P[id] = { as, shapes, box, draw });

  // sticks: the end at (0, 0) goes into the snow
  def('stick', 'insert', [seg(0, 0, 122, 0, 5)], [-4, -16, 126, 12], (ctx) => {
    branch(ctx, [[0, 0], [55, -4], [122, 2]], STICK, 9);
    branch(ctx, [[80, -2], [96, -14]], STICK, 5);
  });
  def('stick-fork', 'insert', [seg(0, 0, 120, 0, 5)], [-4, -34, 124, 10], (ctx) => {
    branch(ctx, [[0, 0], [60, 0], [120, -4]], STICK, 9);
    branch(ctx, [[66, 0], [114, -30]], STICK, 6);
  });
  def('stick-crooked', 'insert', [seg(0, 0, 118, 0, 5)], [-4, -16, 122, 12], (ctx) => {
    branch(ctx, [[0, 0], [38, -10], [72, 6], [118, -8]], '#6b4528', 8);
  });
  def('stick-twig', 'insert', [seg(0, 0, 112, 0, 5)], [-4, -22, 140, 22], (ctx) => {
    branch(ctx, [[0, 0], [60, -3], [110, 0]], STICK, 8);
    branch(ctx, [[110, 0], [132, -16]], STICK, 4);
    branch(ctx, [[110, 0], [138, 0]], STICK, 4);
    branch(ctx, [[110, 0], [131, 15]], STICK, 4);
    branch(ctx, [[48, -2], [60, 12]], STICK, 4);
  });
  def('stick-birch', 'insert', [seg(0, 0, 124, 0, 5)], [-4, -10, 128, 10], (ctx) => {
    branch(ctx, [[0, 0], [124, -2]], '#efe8dc', 10);
    for (const x of [22, 47, 70, 96, 114]) line(ctx, [[x, -3], [x + 7, -2]], '#3d3a38', 2.5);
  });
  def('stick-long', 'insert', [seg(0, 0, 150, -26, 5)], [-4, -40, 160, 10], (ctx) => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(90, 6, 152, -30);
    ctx.strokeStyle = OL;
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = '#8a5d36';
    ctx.lineWidth = 8;
    ctx.stroke();
  });
  def('broom', 'insert', [seg(0, 0, 160, 0, 6)], [-4, -24, 168, 24], (ctx) => {
    branch(ctx, [[0, 0], [122, 0]], '#c48b52', 7);
    fs(ctx, poly([[118, -8], [166, -22], [170, 0], [166, 22], [118, 8]]), '#e7b450', 3);
    for (const y of [-12, -4, 4, 12]) line(ctx, [[126, y * 0.6], [164, y * 1.5]], '#b9852e', 2);
    fs(ctx, rrect(114, -9, 10, 18, 3), '#c0392b', 2.5);
  });

  // coal and buttons
  def('coal', 'face', [circ(0, 0, 8)], [-10, -10, 10, 10], (ctx) => {
    fs(ctx, poly([[-8, -3], [-3, -8], [5, -7], [8, 1], [3, 7], [-5, 7]]), '#2a2a2e', 2);
    shine(ctx, -2, -3, 1.8);
  });
  def('coal-big', 'face', [circ(0, 0, 11)], [-13, -13, 13, 13], (ctx) => {
    fs(ctx, poly([[-11, -4], [-5, -11], [6, -10], [11, -1], [6, 9], [-2, 11], [-10, 6]]), '#25252a', 2.5);
    shine(ctx, -3, -4, 2.4);
  });
  def('pebble', 'face', [circ(0, 0, 8)], [-10, -8, 10, 8], (ctx) => {
    fs(ctx, ellipse(0, 0, 9, 7, 0.3), '#9aa0a6', 2);
    shine(ctx, -3, -2, 1.8);
  });
  const button = (color) => (ctx) => {
    fs(ctx, circle(0, 0, 9), color, 2.5);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.stroke(circle(0, 0, 6));
    ctx.fillStyle = OL;
    for (const [x, y] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) ctx.fill(circle(x, y, 1.2));
  };
  def('button-red', 'face', [circ(0, 0, 9)], [-11, -11, 11, 11], button('#e04b52'));
  def('button-gold', 'face', [circ(0, 0, 9)], [-11, -11, 11, 11], button('#f4c542'));
  def('button-green', 'face', [circ(0, 0, 9)], [-11, -11, 11, 11], button('#4caf6e'));
  def('button-blue', 'face', [circ(0, 0, 9)], [-11, -11, 11, 11], button('#4e93d8'));

  // eyes
  def('eye-coal', 'face', [circ(0, 0, 9)], [-11, -11, 11, 11], (ctx) => {
    fs(ctx, circle(0, 0, 9), '#232327', 2);
    shine(ctx, -3, -3, 3);
  });
  def('eye-googly', 'face', [circ(0, 0, 12)], [-14, -14, 14, 14], (ctx, o) => {
    fs(ctx, circle(0, 0, 12), '#ffffff', 2.5);
    const [wx, wy] = o.wob || [0, 4];
    const d = Math.hypot(wx, wy);
    const k = d > 5 ? 5 / d : 1;
    ctx.fillStyle = '#18181c';
    ctx.fill(circle(wx * k, wy * k, 6.5));
  });
  def('eye-sleepy', 'face', [circ(0, 0, 9)], [-12, -6, 12, 8], (ctx) => {
    ctx.beginPath();
    ctx.arc(0, -2, 10, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.strokeStyle = '#232327';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.stroke();
  });
  def('eye-heart', 'face', [circ(0, 0, 10)], [-14, -13, 14, 13], (ctx) => {
    fs(ctx, heartPath(0, 0, 11), '#ff5277', 2.5);
    shine(ctx, -5, -4, 2.2);
  });
  def('eye-sparkle', 'face', [circ(0, 0, 10)], [-10, -14, 10, 14], (ctx) => {
    fs(ctx, ellipse(0, 0, 9, 12), '#232327', 2);
    shine(ctx, -3, -5, 3.4);
    shine(ctx, 3, 4, 1.8);
  });
  def('brow-twig', 'face', [circ(0, 0, 8)], [-16, -6, 16, 6], (ctx) => {
    branch(ctx, [[-14, 3], [0, -2], [14, 1]], '#6b4528', 4);
  });

  // noses: carrots point right from their base
  const carrot = (len, half, bend = 0) => (ctx) => {
    const p = new Path2D();
    p.moveTo(0, -half);
    p.quadraticCurveTo(len * 0.55, -half * 0.6 + bend, len, bend * 1.6);
    p.quadraticCurveTo(len * 0.55, half * 0.6 + bend, 0, half);
    p.closePath();
    fs(ctx, p, '#f28c28', 2.5);
    for (const f of [0.3, 0.55]) line(ctx, [[len * f, -half * (1 - f) * 0.8 + bend * f], [len * f + 4, -half * (1 - f) * 0.2 + bend * f]], '#c4661a', 1.8);
    fs(ctx, ellipse(0, 0, 3.5, half), '#e07a1f', 2);
  };
  def('carrot', 'face', [seg(0, 0, 38, 0, 6)], [-4, -11, 48, 11], carrot(46, 9));
  def('carrot-crooked', 'face', [seg(0, 0, 38, 4, 6)], [-4, -11, 50, 16], carrot(48, 9, 7));
  def('carrot-tiny', 'face', [seg(0, 0, 18, 0, 5)], [-3, -7, 26, 7], carrot(25, 6));
  def('bear-snout', 'face', [circ(0, 0, 14)], [-19, -15, 19, 15], (ctx) => {
    fs(ctx, ellipse(0, 2, 18, 13), '#f6e3c8', 2.5);
    fs(ctx, ellipse(0, -3, 6, 4.5), '#3d2b2b', 0);
    line(ctx, [[0, 1], [0, 6]], OL, 2);
    ctx.beginPath();
    ctx.arc(-4, 6, 4, 0, Math.PI * 0.9);
    ctx.arc(4, 6, 4, Math.PI * 0.1, Math.PI);
    ctx.strokeStyle = OL;
    ctx.lineWidth = 2;
    ctx.stroke();
  });
  def('red-nose', 'face', [circ(0, 0, 10)], [-14, -14, 14, 14], (ctx, o) => {
    if (o.lit) {
      const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 26);
      g.addColorStop(0, 'rgba(255,80,80,0.55)');
      g.addColorStop(1, 'rgba(255,80,80,0)');
      ctx.fillStyle = g;
      ctx.fill(circle(0, 0, 26));
    }
    fs(ctx, circle(0, 0, 10.5), '#e3262e', 2.5);
    shine(ctx, -3.5, -4, 3);
  });

  // mouths
  def('mouth-pebbles', 'face', [circ(0, 0, 10)], [-24, -6, 24, 14], (ctx) => {
    for (let i = 0; i < 5; i++) {
      const u = i / 4 - 0.5;
      fs(ctx, circle(u * 40, 9 - 30 * u * u + 2 - 6, 4.2), '#26262b', 1.5);
    }
  });
  def('mouth-w', 'face', [circ(0, 0, 8)], [-15, -6, 15, 8], (ctx) => {
    ctx.beginPath();
    ctx.arc(-6, -1, 6, 0.1 * Math.PI, 0.95 * Math.PI);
    ctx.moveTo(12, 0);
    ctx.arc(6, -1, 6, 0.05 * Math.PI, 0.9 * Math.PI);
    ctx.strokeStyle = OL;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.stroke();
  });
  def('mouth-open', 'face', [circ(0, 0, 10)], [-16, -6, 16, 16], (ctx) => {
    const p = new Path2D();
    p.moveTo(-14, -3);
    p.quadraticCurveTo(0, -6, 14, -3);
    p.quadraticCurveTo(12, 15, 0, 15);
    p.quadraticCurveTo(-12, 15, -14, -3);
    p.closePath();
    fs(ctx, p, '#8c2a35', 2.5);
    ctx.save();
    ctx.clip(p);
    ctx.fillStyle = '#ff8fa3';
    ctx.fill(ellipse(0, 14, 9, 6));
    ctx.restore();
  });
  def('mouth-cane', 'face', [circ(0, 0, 10)], [-26, -8, 26, 14], (ctx) => {
    const p = new Path2D();
    p.moveTo(-22, -4);
    p.quadraticCurveTo(0, 22, 22, -4);
    ctx.lineCap = 'round';
    ctx.strokeStyle = OL;
    ctx.lineWidth = 9;
    ctx.stroke(p);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 5.5;
    ctx.stroke(p);
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = '#e0303b';
    ctx.stroke(p);
    ctx.setLineDash([]);
  });
  def('blush', 'face', [circ(0, 0, 10)], [-46, -10, 46, 10], (ctx) => {
    ctx.fillStyle = 'rgba(255,128,150,0.55)';
    ctx.fill(ellipse(-32, 0, 13, 8));
    ctx.fill(ellipse(32, 0, 13, 8));
  });

  // hats: sit on y = 0, crown up; the two small circles at the brim's ends are what rests on the head
  def('top-hat', 'rest', rims(30, 62), [-46, -72, 46, 6], (ctx) => {
    fs(ctx, rrect(-28, -68, 56, 64, 5), '#2b2733', 3);
    fs(ctx, rrect(-28, -22, 56, 11, 0), '#c8343e', 2);
    fs(ctx, ellipse(0, -4, 44, 8), '#2b2733', 3);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fill(rrect(-20, -62, 9, 36, 4));
  });
  const beanie = (color, band, pom) => (ctx, o) => {
    const [wx, wy] = o.wob || [0, 0];
    const p = new Path2D();
    p.moveTo(-40, 0);
    p.bezierCurveTo(-42, -60, 42, -60, 40, 0);
    p.closePath();
    fs(ctx, p, color, 3);
    for (const x of [-22, -8, 8, 22]) line(ctx, [[x, -6], [x * 0.7, -38]], 'rgba(0,0,0,0.12)', 3);
    fs(ctx, rrect(-42, -14, 84, 16, 7), band, 3);
    fs(ctx, circle(wx, -50 + wy, 13), pom, 3);
  };
  def('beanie-red', 'rest', rims(34, 54), [-44, -66, 44, 4], beanie('#d9444a', '#f6f1ea', '#f6f1ea'));
  def('beanie-green', 'rest', rims(34, 54), [-44, -66, 44, 4], beanie('#3f8f5a', '#e7e1d3', '#ffffff'));
  def('bucket', 'rest', rims(34, 56), [-44, -66, 44, 4], (ctx) => {
    fs(ctx, poly([[-40, 0], [-30, -56], [30, -56], [40, 0]]), '#5fa3dc', 3);
    fs(ctx, rrect(-42, -6, 84, 8, 3), '#4a86bd', 2.5);
    ctx.beginPath();
    ctx.arc(0, -40, 34, Math.PI * 1.1, Math.PI * 1.9, false);
    ctx.strokeStyle = OL;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fill(poly([[-26, -50], [-20, -50], [-28, -8], [-34, -8]]));
  });
  def('flowerpot', 'rest', rims(32, 52), [-40, -84, 40, 4], (ctx, o) => {
    const [wx] = o.wob || [0, 0];
    line(ctx, [[0, -52], [wx * 0.6, -70]], '#3f8f5a', 4);
    fs(ctx, ellipse(-8 + wx * 0.5, -64, 8, 4, -0.5), '#5fbf73', 2);
    fs(ctx, circle(wx * 0.6, -76, 7), '#ff9ad5', 2.5);
    fs(ctx, circle(wx * 0.6, -76, 2.6), '#ffd24a', 0);
    fs(ctx, poly([[-38, 0], [-26, -50], [26, -50], [38, 0]]), '#cf6f45', 3);
    fs(ctx, rrect(-40, -8, 80, 10, 3), '#b85c36', 2.5);
  });
  def('earmuffs', 'rest', [circ(-40, 6, 6), circ(40, 6, 6), seg(-18, -42, 18, -42, 6)], [-58, -50, 58, 26], (ctx) => {
    ctx.beginPath();
    ctx.moveTo(-42, 6);
    ctx.bezierCurveTo(-42, -56, 42, -56, 42, 6);
    ctx.strokeStyle = OL;
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.strokeStyle = '#8a7dd8';
    ctx.lineWidth = 6;
    ctx.stroke();
    for (const x of [-44, 44]) {
      fs(ctx, circle(x, 10, 15), '#ffb3cf', 3);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fill(circle(x - 4, 6, 6));
    }
  });
  def('bow', 'rest', [circ(-14, 0, 5), circ(14, 0, 5), circ(0, -24, 10)], [-40, -44, 40, 6], (ctx) => {
    for (const s of [-1, 1]) {
      const p = new Path2D();
      p.moveTo(0, -16);
      p.bezierCurveTo(s * 20, -50, s * 46, -36, s * 34, -10);
      p.bezierCurveTo(s * 26, 6, s * 10, -4, 0, -16);
      fs(ctx, p, '#e8414f', 3);
      fs(ctx, poly([[s * 4, -12], [s * 14, 4], [s * 6, 6]]), '#c92f3c', 2.5);
    }
    fs(ctx, rrect(-7, -24, 14, 15, 5), '#c92f3c', 2.5);
  });
  def('santa-hat', 'rest', rims(32, 50), [-46, -76, 76, 8], (ctx, o) => {
    const [wx, wy] = o.wob || [0, 0];
    const tipX = 46 + wx;
    const tipY = -40 + wy;
    const p = new Path2D();
    p.moveTo(-36, -8);
    p.bezierCurveTo(-34, -60, 14, -78, tipX, tipY);
    p.bezierCurveTo(16, -52, 30, -30, 36, -8);
    p.closePath();
    fs(ctx, p, '#d9343e', 3);
    fs(ctx, rrect(-44, -14, 88, 18, 9), '#fbf7f0', 3);
    fs(ctx, circle(tipX, tipY + 2, 11), '#fbf7f0', 3);
  });
  def('crown', 'rest', rims(28, 40), [-38, -48, 38, 6], (ctx) => {
    fs(ctx, poly([[-32, 0], [-34, -40], [-18, -22], [0, -46], [18, -22], [34, -40], [32, 0]]), '#f4c542', 3);
    for (const [x, c] of [[-18, '#e04b52'], [0, '#4e93d8'], [18, '#4caf6e']]) fs(ctx, circle(x, -9, 4.5), c, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fill(poly([[-26, -4], [-28, -30], [-23, -24], [-21, -4]]));
  });
  const ears = (outer, inner) => (ctx) => {
    ctx.beginPath();
    ctx.moveTo(-40, 6);
    ctx.bezierCurveTo(-40, -48, 40, -48, 40, 6);
    ctx.strokeStyle = OL;
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.strokeStyle = '#f3b6c9';
    ctx.lineWidth = 5;
    ctx.stroke();
    for (const s of [-1, 1]) {
      fs(ctx, circle(s * 27, -34, 17), outer, 3);
      fs(ctx, circle(s * 27, -33, 8.5), inner, 0);
    }
  };
  def('bubu-ears', 'rest', rims(34, 44), [-48, -54, 48, 8], ears('#3b2c2c', '#6b5555'));
  def('dudu-ears', 'rest', rims(34, 44), [-48, -54, 48, 8], ears('#c68a5a', '#eab98d'));
  def('bird', 'rest', [circ(-6, 0, 4), circ(6, 0, 4), circ(0, -22, 10)], [-22, -38, 26, 4], (ctx, o) => {
    const bob = Math.sin((o.t || 0) / 300) * 1.5;
    line(ctx, [[-5, 0], [-4, -8]], '#d88a2a', 2.2);
    line(ctx, [[5, 0], [4, -8]], '#d88a2a', 2.2);
    fs(ctx, ellipse(0, -18 + bob, 16, 13), '#8a5a3a', 2.5);
    fs(ctx, ellipse(4, -14 + bob, 9, 8), '#f0703a', 0);
    fs(ctx, circle(8, -27 + bob, 9), '#8a5a3a', 2.5);
    fs(ctx, poly([[16, -28 + bob], [24, -25 + bob], [16, -23 + bob]]), '#f4c542', 1.5);
    ctx.fillStyle = OL;
    ctx.fill(circle(11, -29 + bob, 1.8));
    fs(ctx, ellipse(-9, -20 + bob, 7, 5, 0.5), '#6e4529', 1.5);
  });

  // scarves and the string of lights: a band across the snowman, centred on (0, 0), 100 wide at scale 1, with a
  // tail hanging from the right
  const wrapShapes = [seg(-46, 0, 46, 0, 9)];
  function band(ctx, fill, lw = 3) {
    const p = new Path2D();
    p.moveTo(-50, -10);
    p.quadraticCurveTo(0, 2, 50, -10);
    p.lineTo(50, 10);
    p.quadraticCurveTo(0, 22, -50, 10);
    p.closePath();
    fs(ctx, p, fill, lw);
    return p;
  }
  function tail(ctx, o, fill, stripes) {
    const [wx, wy] = o.wob || [0, 0];
    const p = new Path2D();
    p.moveTo(22, 6);
    p.quadraticCurveTo(26 + wx * 0.5, 34 + wy * 0.3, 20 + wx, 64 + wy);
    p.lineTo(40 + wx, 62 + wy);
    p.quadraticCurveTo(42 + wx * 0.5, 32 + wy * 0.3, 40, 6);
    p.closePath();
    fs(ctx, p, fill, 3);
    if (stripes) {
      ctx.save();
      ctx.clip(p);
      ctx.fillStyle = stripes;
      for (const y of [20, 36, 52]) ctx.fill(poly([[0, y], [80, y + wx * 0.1], [80, y + 7], [0, y + 7]]));
      ctx.restore();
    }
    for (let i = 0; i < 4; i++) line(ctx, [[22 + wx + i * 5, 63 + wy], [21 + wx + i * 5, 71 + wy]], fill, 3);
  }
  def('scarf-red', 'wrap', wrapShapes, [-52, -14, 52, 72], (ctx, o) => {
    tail(ctx, o, '#d9444a', '#fbf7f0');
    const b = band(ctx, '#d9444a');
    ctx.save();
    ctx.clip(b);
    ctx.fillStyle = '#fbf7f0';
    for (const x of [-34, -10, 14, 38]) ctx.fill(poly([[x, -20], [x + 8, -20], [x + 8, 30], [x, 30]]));
    ctx.restore();
  });
  def('scarf-green', 'wrap', wrapShapes, [-52, -14, 52, 72], (ctx, o) => {
    tail(ctx, o, '#3f8f5a', null);
    band(ctx, '#3f8f5a');
    for (let x = -44; x <= 44; x += 8) line(ctx, [[x, -2 + (x * x) / 1300], [x + 4, 6 + (x * x) / 1300]], 'rgba(255,255,255,0.3)', 2);
  });
  const RAINBOW = ['#e8414f', '#f39a3c', '#f4d03f', '#5cc27a', '#4e93d8', '#9b6bd8'];
  def('scarf-rainbow', 'wrap', wrapShapes, [-52, -14, 52, 72], (ctx, o) => {
    tail(ctx, o, '#9b6bd8', null);
    const b = band(ctx, '#e8414f');
    ctx.save();
    ctx.clip(b);
    RAINBOW.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fill(poly([[-50 + i * 17, -20], [-50 + (i + 1) * 17, -20], [-50 + (i + 1) * 17, 30], [-50 + i * 17, 30]]));
    });
    ctx.restore();
    fs(ctx, b, null, 3);
  });
  def('lights', 'wrap', wrapShapes, [-54, -12, 54, 22], (ctx, o) => {
    const ys = (x) => 2 + 10 * (1 - (x / 50) ** 2);
    ctx.beginPath();
    for (let x = -52; x <= 52; x += 4) ctx[x === -52 ? 'moveTo' : 'lineTo'](x, ys(x));
    ctx.strokeStyle = '#2f5d3f';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const x = -45 + i * 15;
      const c = BULBS[i % BULBS.length];
      const on = o.lit && Math.sin((o.t || 0) / 260 + i * 1.7) > -0.6;
      if (on) {
        const g = ctx.createRadialGradient(x, ys(x) + 7, 1, x, ys(x) + 7, 16);
        g.addColorStop(0, c + 'cc');
        g.addColorStop(1, c + '00');
        ctx.fillStyle = g;
        ctx.fill(circle(x, ys(x) + 7, 16));
      }
      fs(ctx, ellipse(x, ys(x) + 7, 4.5, 6.5), on ? c : '#b9b4ad', 1.8);
    }
  });

  // glasses: centred on the bridge
  const lens = (path, tint) => (ctx) => {
    ctx.fillStyle = tint;
    ctx.fill(path);
  };
  def('glasses', 'face', [seg(-24, 0, 24, 0, 8)], [-36, -16, 36, 16], (ctx) => {
    for (const x of [-18, 18]) {
      lens(circle(x, 0, 14), 'rgba(190,230,255,0.35)')(ctx);
      fs(ctx, circle(x, 0, 14), null, 3.5, '#3d3a52');
    }
    ctx.beginPath();
    ctx.arc(0, 2, 5, Math.PI * 1.15, Math.PI * 1.85);
    ctx.strokeStyle = '#3d3a52';
    ctx.lineWidth = 3;
    ctx.stroke();
  });
  def('sunglasses', 'face', [seg(-24, 0, 24, 0, 8)], [-38, -14, 38, 14], (ctx) => {
    for (const x of [-19, 19]) {
      fs(ctx, rrect(x - 16, -11, 32, 22, 9), '#1d1d24', 3);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fill(poly([[x - 10, -6], [x - 4, -6], [x - 12, 6], [x - 14, 6]]));
    }
    line(ctx, [[-4, -3], [4, -3]], '#1d1d24', 4);
  });
  def('heart-glasses', 'face', [seg(-24, 0, 24, 0, 8)], [-38, -16, 38, 16], (ctx) => {
    for (const x of [-19, 19]) {
      fs(ctx, heartPath(x, 0, 14), 'rgba(255,82,119,0.8)', 3, '#c21f4b');
      shine(ctx, x - 6, -4, 2.6);
    }
    line(ctx, [[-6, -2], [6, -2]], '#c21f4b', 3);
  });
  def('star-glasses', 'face', [seg(-24, 0, 24, 0, 8)], [-40, -18, 40, 18], (ctx) => {
    for (const x of [-20, 20]) fs(ctx, starPath(x, 1, 18, 8.5), 'rgba(255,210,74,0.85)', 3, '#c48a12');
    line(ctx, [[-6, -2], [6, -2]], '#c48a12', 3);
  });
  def('monocle', 'face', [circ(0, 0, 13)], [-16, -16, 16, 40], (ctx) => {
    ctx.beginPath();
    ctx.moveTo(10, 10);
    ctx.quadraticCurveTo(18, 30, 4, 38);
    ctx.strokeStyle = '#c9a23c';
    ctx.lineWidth = 2;
    ctx.stroke();
    lens(circle(0, 0, 13), 'rgba(190,230,255,0.4)')(ctx);
    fs(ctx, circle(0, 0, 13), null, 3.5, '#c9a23c');
  });
  def('goggles', 'face', [seg(-30, 0, 30, 0, 10)], [-50, -18, 50, 18], (ctx) => {
    fs(ctx, rrect(-50, -6, 100, 12, 5), '#5d5dbb', 2.5);
    fs(ctx, rrect(-38, -16, 76, 32, 15), '#ff9f43', 3.5);
    const g = ctx.createLinearGradient(-30, -12, 30, 12);
    g.addColorStop(0, 'rgba(255,255,255,0.6)');
    g.addColorStop(0.5, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fill(rrect(-32, -11, 64, 22, 11));
  });

  // extras
  const mitten = (c, cuff) => (ctx) => {
    const p = new Path2D();
    p.moveTo(-10, 12);
    p.lineTo(-11, -6);
    p.bezierCurveTo(-12, -20, 10, -20, 10, -6);
    p.lineTo(11, 12);
    p.closePath();
    fs(ctx, p, c, 3);
    fs(ctx, ellipse(-12, -2, 5, 8, -0.5), c, 3);
    fs(ctx, rrect(-12, 10, 24, 8, 3), cuff, 2.5);
  };
  def('mitten-red', 'face', [circ(0, 0, 12)], [-18, -18, 14, 20], mitten('#d9444a', '#fbf7f0'));
  def('mitten-blue', 'face', [circ(0, 0, 12)], [-18, -18, 14, 20], mitten('#4e93d8', '#fbf7f0'));
  def('bowtie', 'face', [circ(0, 0, 12)], [-24, -13, 24, 13], (ctx) => {
    fs(ctx, poly([[-22, -12], [0, -3], [0, 3], [-22, 12]]), '#d9343e', 3);
    fs(ctx, poly([[22, -12], [0, -3], [0, 3], [22, 12]]), '#d9343e', 3);
    ctx.fillStyle = '#fbf7f0';
    for (const [x, y] of [[-14, -3], [-16, 6], [14, -4], [15, 5]]) ctx.fill(circle(x, y, 2.2));
    fs(ctx, rrect(-5, -6, 10, 12, 3), '#b02a33', 2.5);
  });
  def('boba', 'face', [circ(0, 0, 14)], [-16, -34, 16, 22], (ctx) => {
    line(ctx, [[3, -16], [8, -34]], '#ff7aa8', 4.5);
    fs(ctx, poly([[-13, -14], [13, -14], [10, 20], [-10, 20]]), '#f2d7b6', 3);
    fs(ctx, rrect(-15, -18, 30, 6, 3), '#ffffff', 2.5);
    ctx.fillStyle = '#4a2f2a';
    for (const [x, y] of [[-5, 14], [2, 15], [7, 12], [-2, 10], [5, 7]]) ctx.fill(circle(x, y, 2.6));
  });
  def('cocoa', 'face', [circ(0, 0, 14)], [-20, -30, 20, 16], (ctx, o) => {
    const t = (o.t || 0) / 500;
    for (const x of [-6, 4]) line(ctx, [[x, -16], [x + 3 * Math.sin(t + x), -24], [x, -30]], 'rgba(255,255,255,0.7)', 2.5);
    fs(ctx, rrect(-14, -14, 26, 28, 5), '#e8414f', 3);
    ctx.beginPath();
    ctx.arc(14, 0, 6, -Math.PI / 2, Math.PI / 2);
    ctx.strokeStyle = OL;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = '#e8414f';
    ctx.lineWidth = 3;
    ctx.stroke();
    fs(ctx, ellipse(-1, -14, 13, 3.5), '#7a4a32', 2);
    fs(ctx, rrect(-7, -19, 6, 6, 1.5), '#fff', 1.5);
    fs(ctx, rrect(1, -18, 6, 6, 1.5), '#fff', 1.5);
    fs(ctx, heartPath(-1, 2, 5), '#fff', 0);
  });
  def('candy-cane', 'face', [seg(0, -22, 0, 30, 6)], [-14, -34, 18, 32], (ctx) => {
    const p = new Path2D();
    p.moveTo(-2, 30);
    p.lineTo(-2, -18);
    p.arc(7, -18, 9, Math.PI, 0);
    ctx.lineCap = 'round';
    ctx.strokeStyle = OL;
    ctx.lineWidth = 11;
    ctx.stroke(p);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 7;
    ctx.stroke(p);
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = '#e0303b';
    ctx.stroke(p);
    ctx.setLineDash([]);
  });
  def('heart', 'face', [circ(0, 0, 11)], [-16, -14, 16, 14], (ctx) => {
    fs(ctx, heartPath(0, 0, 12), '#ff6f91', 3);
    shine(ctx, -5, -4, 2.6);
  });

  // ---------- snowballs ----------

  // A snowball: soft shading, a few flecks that turn as it rolls, and a flat bottom once it's packed into the ground
  // (flat: how far the flat bottom is turned from straight down, or null for a round one).
  function drawBall(ctx, x, y, r, angle, flat, seed = 1, opts = {}) {
    ctx.save();
    ctx.translate(x, y);
    const p = new Path2D();
    if (flat !== null && flat !== undefined) {
      const a0 = Math.acos(0.92);
      p.arc(0, 0, r, Math.PI / 2 + a0 + flat, Math.PI / 2 - a0 + Math.PI * 2 + flat);
      p.closePath();
    } else p.arc(0, 0, r, 0, Math.PI * 2);
    const g = ctx.createRadialGradient(-r * 0.35, -r * 0.42, r * 0.08, 0, 0, r * 1.05);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.55, opts.night ? '#e3ebf6' : '#f2f7fc');
    g.addColorStop(1, opts.night ? '#aebdd6' : '#c9d8e8');
    ctx.fillStyle = g;
    ctx.fill(p);
    ctx.save();
    ctx.clip(p);
    ctx.rotate(angle);
    const rnd = seeded(seed);
    ctx.fillStyle = 'rgba(120,150,185,0.22)';
    for (let i = 0; i < 9; i++) {
      const a = rnd() * Math.PI * 2;
      const d = Math.sqrt(rnd()) * r * 0.85;
      ctx.fill(ellipse(Math.cos(a) * d, Math.sin(a) * d, 2 + rnd() * r * 0.05, 1.5 + rnd() * r * 0.03, rnd() * 3));
    }
    ctx.restore();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = opts.night ? '#7f93b4' : '#9fb3ca';
    ctx.stroke(p);
    ctx.restore();
  }

  // Where two packed snowballs meet: a soft crease.
  function seam(ctx, x, y, w, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.ellipse(0, 0, w, w * 0.16, 0, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.strokeStyle = 'rgba(140,165,195,0.55)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }

  function drawPart(ctx, id, x, y, angle = 0, scale = 1, o = {}) {
    const d = P[id];
    if (!d) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    d.draw(ctx, o);
    ctx.restore();
  }

  // A part, fitted into a square of size px centred on (x, y) (box tiles, door cards).
  function icon(ctx, id, x, y, size, o = {}) {
    const d = P[id];
    if (!d) return;
    const [x0, y0, x1, y1] = d.box;
    const k = (size * 0.86) / Math.max(x1 - x0, y1 - y0);
    drawPart(ctx, id, x - ((x0 + x1) / 2) * k, y - ((y0 + y1) / 2) * k, 0, k, { lit: true, ...o });
  }

  // How things stack up front to back: sticks behind the snowballs, then scarves, the face, glasses, hats, a bird.
  const LAYER = { insert: 0, wrap: 2, face: 3, rest: 5 };
  const layerOf = (id) => (P[id]?.as === 'face' && /glasses|goggles|monocle/.test(id) ? 4 : id === 'bird' ? 6 : LAYER[P[id]?.as] ?? 3);

  // ---------- a whole snowman from a recipe (theirs, and the desktop picture) ----------
  // recipe: { balls: [[x, y, r, flat]], parts: [[id, x, y, a, s, on]] }, the base's bottom centre at (0, 0).
  function drawRecipe(ctx, recipe, x, y, scale = 1, o = {}) {
    if (!recipe) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    const parts = recipe.parts.map((p, i) => ({ p, i, layer: layerOf(p[0]) }));
    const draw = (l) => parts.filter((q) => q.layer === l).forEach(({ p, i }) => drawPart(ctx, p[0], p[1], p[2], p[3], p[4], { t: o.t, lit: o.lit, wob: P[p[0]].as === 'wrap' ? [Math.sin((o.t || 0) / 700 + i) * 3, 0] : [0, 4] }));
    draw(0);
    const balls = [...recipe.balls].sort((a, b) => b[2] - a[2]);
    balls.forEach((b, i) => drawBall(ctx, b[0], b[1], b[2], 0, b[3] ? 0 : null, i + 3, o));
    for (const l of [2, 3, 4, 5, 6]) draw(l);
    ctx.restore();
  }

  // The box around a recipe (for fitting it into a picture).
  function recipeBounds(recipe) {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const [x, y, r] of recipe.balls) [x0, y0, x1, y1] = [Math.min(x0, x - r), Math.min(y0, y - r), Math.max(x1, x + r), Math.max(y1, y + r)];
    for (const [id, x, y, , s] of recipe.parts) {
      const [bx0, by0, bx1, by1] = P[id].box.map((v) => v * s);
      const R = Math.max(Math.abs(bx0), Math.abs(by0), Math.abs(bx1), Math.abs(by1));
      [x0, y0, x1, y1] = [Math.min(x0, x - R), Math.min(y0, y - R), Math.max(x1, x + R), Math.max(y1, y + R)];
    }
    return { x0, y0, x1, y1 };
  }

  // ---------- the yard ----------

  // The sky by the hour: day, evening, night.
  function skyFor(hour) {
    if (hour >= 7 && hour < 16) return { top: '#bfe0f5', bottom: '#eaf5fb', night: false };
    if (hour >= 16 && hour < 18) return { top: '#9fb4e3', bottom: '#f7cfb5', night: false };
    if (hour >= 6 && hour < 7) return { top: '#a9b8e6', bottom: '#f5d6c4', night: false };
    return { top: '#16223f', bottom: '#33456d', night: true };
  }

  function house(ctx, night, t, lights) {
    // the back wall of the house, on the left
    fs(ctx, rrect(-20, 150, 250, 480, 0), '#c98b5e', 0);
    ctx.fillStyle = 'rgba(0,0,0,0.07)';
    for (let y = 170; y < 620; y += 26) ctx.fillRect(-20, y, 250, 3);
    fs(ctx, rrect(-20, 150, 250, 480, 0), null, 4);
    // the roof's edge with snow on it
    fs(ctx, poly([[-30, 150], [250, 150], [262, 128], [-30, 128]]), '#8f4b3a', 4);
    const snowCap = new Path2D();
    snowCap.moveTo(-30, 130);
    for (let x = -30; x <= 262; x += 22) snowCap.quadraticCurveTo(x + 11, 112 + (x % 3), x + 22, 128);
    snowCap.lineTo(262, 138);
    snowCap.lineTo(-30, 138);
    snowCap.closePath();
    fs(ctx, snowCap, '#ffffff', 3);
    for (let x = 6; x < 250; x += 31) fs(ctx, poly([[x, 150], [x + 7, 150], [x + 3, 166 + (x % 5) * 2]]), 'rgba(220,240,255,0.95)', 1.5, '#9fb3ca');
    // the lights along the edge (they're up from Nov 28)
    if (lights)
      for (let i = 0; i < 12; i++) {
        const x = -10 + i * 22;
        const c = BULBS[i % BULBS.length];
        const on = Math.sin(t / 380 + i * 1.3) > -0.5;
        if (on) {
          const g = ctx.createRadialGradient(x, 160, 1, x, 160, 14);
          g.addColorStop(0, c + 'cc');
          g.addColorStop(1, c + '00');
          ctx.fillStyle = g;
          ctx.fill(circle(x, 160, 14));
        }
        fs(ctx, ellipse(x, 160, 4, 6), on ? c : '#9d968e', 1.5);
      }
    // a window, warm at night
    fs(ctx, rrect(60, 220, 110, 90, 8), night ? '#ffd98a' : '#cfe7f6', 4);
    line(ctx, [[115, 222], [115, 308]], OL, 3);
    line(ctx, [[62, 265], [168, 265]], OL, 3);
    fs(ctx, rrect(52, 306, 126, 12, 4), '#fbf7f0', 3);
    // the back door, with a wreath
    fs(ctx, rrect(78, 430, 104, 192, 10), '#8f5a3c', 4);
    fs(ctx, rrect(92, 446, 76, 60, 6), night ? '#ffd98a' : '#cfe7f6', 3);
    fs(ctx, circle(164, 540, 6), '#f4c542', 2.5);
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#3f8f5a';
    ctx.beginPath();
    ctx.arc(130, 476, 20, 0, Math.PI * 2);
    ctx.stroke();
    fs(ctx, poly([[124, 494], [136, 494], [140, 506], [130, 500], [120, 506]]), '#d9343e', 2);
    fs(ctx, rrect(70, 612, 120, 12, 3), '#b5b0a6', 3);
  }

  function pine(ctx, x, base, h, night) {
    const green = night ? '#2a5a46' : '#3f8a62';
    fs(ctx, rrect(x - 7, base - 20, 14, 24, 2), '#7a5230', 3);
    for (let i = 0; i < 3; i++) {
      const y = base - 20 - i * h * 0.26;
      const w = h * (0.42 - i * 0.1);
      fs(ctx, poly([[x - w, y], [x, y - h * 0.42], [x + w, y]]), green, 3);
      fs(ctx, poly([[x - w * 0.55, y - h * 0.16], [x, y - h * 0.42], [x + w * 0.55, y - h * 0.16], [x + w * 0.2, y - h * 0.12], [x - w * 0.2, y - h * 0.13]]), '#ffffff', 2);
    }
  }

  function fence(ctx, night) {
    const wood = night ? '#9c7f68' : '#d9b38c';
    fs(ctx, rrect(240, 490, 780, 12, 3), wood, 3);
    fs(ctx, rrect(240, 528, 780, 12, 3), wood, 3);
    for (let x = 252; x < 1010; x += 46) {
      fs(ctx, poly([[x, 600], [x, 470], [x + 9, 460], [x + 18, 470], [x + 18, 600]]), wood, 3);
      fs(ctx, poly([[x - 1, 471], [x + 9, 457], [x + 19, 471], [x + 14, 474], [x + 4, 474]]), '#ffffff', 2);
    }
    fs(ctx, rrect(238, 484, 784, 8, 4), '#ffffff', 2);
  }

  // The whole backyard behind the snowmen: sky, moon, trees, the house, the fence and the snow on the ground.
  // snow: depths per column (colW apart) on top of GROUND.
  function drawYard(ctx, { t = 0, hour = 12, snow = null, colW = 8, lights = true } = {}) {
    const sky = skyFor(hour);
    const g = ctx.createLinearGradient(0, 0, 0, GROUND);
    g.addColorStop(0, sky.top);
    g.addColorStop(1, sky.bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    if (sky.night) {
      const rnd = seeded(7);
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 40; i++) {
        const tw = 0.5 + 0.5 * Math.sin(t / 700 + i);
        ctx.globalAlpha = 0.4 + 0.6 * tw;
        ctx.fill(circle(rnd() * W, rnd() * 380, 1 + rnd() * 1.4));
      }
      ctx.globalAlpha = 1;
      fs(ctx, circle(830, 110, 34), '#fff6d6', 0);
      ctx.fillStyle = sky.top;
      ctx.fill(circle(846, 100, 30));
    } else {
      const sun = ctx.createRadialGradient(840, 100, 10, 840, 100, 90);
      sun.addColorStop(0, 'rgba(255,250,220,0.95)');
      sun.addColorStop(1, 'rgba(255,250,220,0)');
      ctx.fillStyle = sun;
      ctx.fill(circle(840, 100, 90));
    }
    // far hills and trees behind the fence
    fs(ctx, poly([[230, 520], [380, 430], [520, 470], [680, 410], [860, 460], [1000, 420], [1000, 560], [230, 560]]), sky.night ? '#c9d4ea' : '#f4f8fc', 0);
    pine(ctx, 430, 500, 190, sky.night);
    pine(ctx, 720, 498, 230, sky.night);
    pine(ctx, 930, 500, 170, sky.night);
    fence(ctx, sky.night);
    house(ctx, sky.night, t, lights);
    // the snow on the ground (where it's been rolled up, the grass shows)
    const top = (i) => GROUND - (snow ? snow[i] : 18);
    const n = snow ? snow.length : Math.ceil(W / colW) + 1;
    ctx.fillStyle = sky.night ? '#59705a' : '#7fa36a';
    ctx.fillRect(0, GROUND - 4, W, H - GROUND + 4);
    const p = new Path2D();
    p.moveTo(0, H);
    for (let i = 0; i < n; i++) p.lineTo(i * colW, top(i));
    p.lineTo(W, top(n - 1));
    p.lineTo(W, H);
    p.closePath();
    const sg = ctx.createLinearGradient(0, GROUND - 30, 0, H);
    sg.addColorStop(0, sky.night ? '#e4ecf8' : '#ffffff');
    sg.addColorStop(1, sky.night ? '#b8c6de' : '#dfe9f4');
    ctx.fillStyle = sg;
    ctx.fill(p);
    ctx.strokeStyle = sky.night ? '#9fb0cc' : '#b9cbe0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < n; i++) ctx[i ? 'lineTo' : 'moveTo'](i * colW, top(i));
    ctx.stroke();
    return sky;
  }

  // Falling snow, in front of everything (flakes drift and wrap round).
  function drawFlakes(ctx, t, count = 70, strength = 1) {
    const rnd = seeded(11);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < count; i++) {
      const sp = 30 + rnd() * 50;
      const x0 = rnd() * W;
      const y0 = rnd() * H;
      const r = 1.5 + rnd() * 2.8;
      const y = (y0 + (t / 1000) * sp * strength) % (H + 20);
      const x = (x0 + Math.sin(t / 1500 + i) * 18 + W) % W;
      ctx.fill(circle(x, y - 10, r));
    }
  }

  // A shadow on the snow under something at x (wider when it's closer to the ground).
  function shadow(ctx, x, w, lift) {
    const k = Math.max(0, 1 - lift / 300);
    if (k <= 0) return;
    ctx.fillStyle = `rgba(90,120,160,${0.22 * k})`;
    ctx.fill(ellipse(x, GROUND + 2, w * (0.6 + 0.4 * k), 9 * k));
  }

  return { W, H, GROUND, PARTS: P, drawYard, drawFlakes, drawBall, drawPart, drawRecipe, recipeBounds, icon, seam, shadow, layerOf, heartPath };
})();

if (typeof module !== 'undefined') module.exports = SnowArt;
