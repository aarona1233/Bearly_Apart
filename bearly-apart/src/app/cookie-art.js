// Draws the cookie kitchen's cookies and boxes in the tree art's style: a thick brown outline that's a little heavier on
// the lower right, one flat colour with one shade, a soft highlight top left. Tuned with Aaron on a practice page.
//   CookieArt.drawCookie(ctx, cookie, { x, y, size })          (x, y) the centre, size the drawn width of the 512 box
//   CookieArt.drawBox(ctx, cookies, { x, y, w, h, style })      a dressed box of up to 6 (KitchenRules.BOX, .CUPS)
// A cookie is { dough, shape, seed, bake, spread, icing: [{ color, width, pts }], flood, toppings: [{ kind, x, y, rot,
// color }] } in CookieShapes' 512 x 512 box. Colours may be KitchenRules.ICING names or hex. A cookie's body (dough,
// bake, texture) is the slow part, so it is drawn once per look into a cache and copied after that.
/* global CookieShapes, KitchenRules */
/* exported CookieArt */
const CookieArt = (() => {
  const OL = '#4a251f';
  const LW = 12; // outline width in the 512 box
  const SHADOW = 'rgba(74,37,31,0.22)';
  // The kitchen's rules, looked up when drawing (not when this file loads), so the order the window loads scripts in
  // can't turn every named colour white.
  const rules = () => (typeof KitchenRules !== 'undefined' ? KitchenRules : null);
  // a colour name (KitchenRules.ICING) or a hex colour, else the fallback
  const colorOf = (c, fallback) => (c && (rules()?.ICING?.[c] || (String(c)[0] === '#' ? c : null))) || fallback;

  // ---------- little helpers ----------
  function rng(seed) {
    let a = typeof seed === 'number' ? seed >>> 0 : [...String(seed ?? 1)].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261);
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  function mix(a, b, t) {
    const [x, y] = [hex(a), hex(b)];
    t = Math.max(0, Math.min(1, t));
    return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
  }
  const darken = (h, f = 0.78) => mix(h, '#000000', 1 - f);
  const lighten = (h, f = 0.35) => mix(h, '#ffffff', f);
  const rgba = (h, a) => `rgba(${hex(h).join(',')},${a})`;

  // a smooth closed path through the points (quadratic curves through the midpoints)
  function smoothPath(pts) {
    const p = new Path2D();
    const n = pts.length;
    const mid = (i) => [(pts[i % n][0] + pts[(i + 1) % n][0]) / 2, (pts[i % n][1] + pts[(i + 1) % n][1]) / 2];
    p.moveTo(...mid(0));
    for (let i = 1; i <= n; i++) p.quadraticCurveTo(pts[i % n][0], pts[i % n][1], ...mid(i));
    p.closePath();
    return p;
  }
  // an open stroke through the points
  function strokePath(pts) {
    const p = new Path2D();
    if (pts.length < 2) {
      p.moveTo(pts[0][0], pts[0][1]);
      p.lineTo(pts[0][0] + 0.1, pts[0][1]);
      return p;
    }
    p.moveTo(...pts[0]);
    for (let i = 1; i < pts.length - 1; i++) p.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    p.lineTo(...pts[pts.length - 1]);
    return p;
  }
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
  function starPath(cx, cy, R, r, points = 5, rot = -Math.PI / 2) {
    const p = new Path2D();
    for (let i = 0; i < points * 2; i++) {
      const a = rot + (i * Math.PI) / points;
      const [x, y] = [cx + Math.cos(a) * (i % 2 ? r : R), cy + Math.sin(a) * (i % 2 ? r : R)];
      if (i) p.lineTo(x, y);
      else p.moveTo(x, y);
    }
    p.closePath();
    return p;
  }
  function heartPath(cx, cy, s) {
    const p = new Path2D();
    p.moveTo(cx, cy + s * 0.95);
    p.bezierCurveTo(cx - s * 0.2, cy + s * 0.75, cx - s * 1.05, cy + s * 0.3, cx - s * 0.98, cy - s * 0.3);
    p.bezierCurveTo(cx - s * 0.92, cy - s * 0.85, cx - s * 0.2, cy - s * 0.95, cx, cy - s * 0.45);
    p.bezierCurveTo(cx + s * 0.2, cy - s * 0.95, cx + s * 0.92, cy - s * 0.85, cx + s * 0.98, cy - s * 0.3);
    p.bezierCurveTo(cx + s * 1.05, cy + s * 0.3, cx + s * 0.2, cy + s * 0.75, cx, cy + s * 0.95);
    p.closePath();
    return p;
  }

  // The tree art's outline: even all round, a bit heavier on the lower right (as if the pen pressed harder there).
  function outline(ctx, path, lw = LW, cx = 256, cy = 256) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = OL;
    ctx.lineWidth = lw;
    ctx.stroke(path);
    ctx.beginPath();
    ctx.moveTo(cx - 600, cy + 600 - 40);
    ctx.lineTo(cx + 600, cy - 600 - 40);
    ctx.lineTo(cx + 900, cy + 900);
    ctx.closePath();
    ctx.clip();
    ctx.lineWidth = lw * 1.45;
    ctx.stroke(path);
    ctx.restore();
  }

  // A filled little shape with a shade lower right, a dot of shine top left and an outline (candies, pearls...).
  function blob(ctx, path, fill, { shade = darken(fill, 0.8), lw = 5, shine = true, box = [0, 0, 40, 40] } = {}) {
    const [x, y, w, h] = box;
    ctx.fillStyle = fill;
    ctx.fill(path);
    ctx.save();
    ctx.clip(path);
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.ellipse(x + w * 0.8, y + h * 0.85, w * 0.6, h * 0.5, -0.5, 0, Math.PI * 2);
    ctx.fill();
    if (shine) {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.ellipse(x + w * 0.32, y + h * 0.3, w * 0.14, h * 0.09, -0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    if (lw) {
      ctx.lineWidth = lw;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = OL;
      ctx.stroke(path);
    }
  }

  // ---------- the cookie itself ----------

  // Paint the part of `path` that a copy of it, moved by (-dx, -dy), doesn't cover: a crescent along the lower-right
  // edge for positive dx/dy (shade), along the upper-left for negative (shine). Call it clipped to the path.
  function rim(ctx, path, color, dx, dy) {
    ctx.save();
    const m = new Path2D();
    m.rect(-200, -200, 912, 912);
    m.addPath(path, new DOMMatrix().translate(-dx, -dy));
    ctx.clip(m, 'evenodd');
    ctx.fillStyle = color;
    ctx.fill(path);
    ctx.restore();
  }

  // Where the soft highlight goes: in from the outline's top-left-most point.
  function highlightSpot(pts) {
    let best = pts[0];
    for (const p of pts) if (p[0] + p[1] < best[0] + best[1]) best = p;
    return [best[0] + 62, best[1] + 56];
  }

  // Each dough at five bake levels, on the game's bake scale (KitchenRules.BAKE: raw below 0.6, underbaked to 0.85,
  // golden to 1.2, getting dark to 1.45, then burnt): one look in the middle of each band, the burnt look complete just
  // past where the game calls it burnt. `mid` is the middle of the cookie, `edge` its browned rim.
  const KEYS = [0, 0.72, 1.0, 1.3, 1.5];
  const DOUGH = {
    sugar: { mid: ['#FFF4E0', '#FBE7C2', '#F4D196', '#DDA562', '#6E4426'], edge: ['#FFF4E0', '#F1D19C', '#C98B4E', '#8C5428', '#2B1A10'], sparkle: true, cracks: true },
    gingerbread: { mid: ['#EBCBA8', '#D9A77C', '#C98B5A', '#9F6337', '#4A2B18'], edge: ['#EBCBA8', '#CC9466', '#93582F', '#5E3219', '#1E120B'], specks: '#7A4A2C' },
    'chocolate-chip': { mid: ['#F8E6C6', '#F2D6A6', '#E8B878', '#C98D4C', '#5A3520'], edge: ['#F8E6C6', '#E6BE84', '#B07438', '#7A4A22', '#22150D'], chips: ['#5A3424'], cracks: true },
    'red-velvet': { mid: ['#F2959E', '#E2616E', '#C73E4C', '#962A36', '#43171A'], edge: ['#F2959E', '#CF4A58', '#8E2433', '#5A1620', '#1C0A0B'], chips: ['#FFF4E0'], cracks: true },
    'double-chocolate': { mid: ['#AC7A5E', '#8F5E44', '#7A4A33', '#573222', '#24160F'], edge: ['#AC7A5E', '#7E5038', '#4B2A1A', '#2E1A10', '#0F0805'], chips: ['#3B2118', '#3B2118', '#FFF4E0'], cracks: true },
    matcha: { mid: ['#DFEEC6', '#C9DF9E', '#B3CF84', '#8F9C52', '#4E4A28'], edge: ['#DFEEC6', '#B6CC82', '#8A8B45', '#665A2C', '#221E10'], chips: ['#FFF4E0'] },
  };
  function keyed(list, b) {
    if (b <= KEYS[0]) return list[0];
    for (let i = 1; i < KEYS.length; i++) if (b <= KEYS[i]) return mix(list[i - 1], list[i], (b - KEYS[i - 1]) / (KEYS[i] - KEYS[i - 1]));
    return list[list.length - 1];
  }
  const between = (b, a, z) => Math.max(0, Math.min(1, (b - a) / (z - a)));
  // the colour of the middle of a cookie of this dough at this bake (the dough sheet uses it too)
  const doughColor = (dough, b) => keyed((DOUGH[dough] || DOUGH.sugar).mid, b);

  // The drawn outline: the cutter's shape spread as CookieShapes.outline says (points rounded off, grown), plus a wavy
  // edge when spread and a lumpy one when raw.
  function cookieOutline(c, extra = 0) {
    const s = Math.max(0, Math.min(1, c.spread || 0));
    const grown = CookieShapes.outline(c.shape, s, extra);
    const wob = Math.max(0, 1 - (c.bake ?? 1) / 0.5) * 6 + s * 9;
    if (!wob) return grown;
    const n = grown.length;
    const seed = rng(c.seed)() * 97;
    return grown.map(([x, y], i) => {
      const [ax, ay] = grown[(i - 1 + n) % n];
      const [bx, by] = grown[(i + 1) % n];
      const [tx, ty] = [bx - ax, by - ay];
      const l = Math.hypot(tx, ty) || 1;
      const w = wob * (Math.sin(i * 0.53 + seed) * 0.6 + Math.sin(i * 0.21 + seed * 2) * 0.4);
      return [x + (ty / l) * w, y - (tx / l) * w];
    });
  }

  function body(ctx, c) {
    const d = DOUGH[c.dough] || DOUGH.sugar;
    const b = c.bake ?? 1;
    const s = Math.max(0, Math.min(1, c.spread || 0));
    const rand = rng(c.seed);
    const pts = cookieOutline(c);
    const path = smoothPath(pts);
    const mid = keyed(d.mid, b);
    const edge = keyed(d.edge, b);
    // raw dough is shiny, baked dough is matte
    const gloss = b < 0.72 ? 1 - between(b, 0, 0.72) * 0.45 : b < 1 ? 0.55 - between(b, 0.72, 1) * 0.35 : 0.2 - between(b, 1, 1.5) * 0.15;

    ctx.save();
    ctx.translate(7, 10);
    ctx.fillStyle = SHADOW;
    ctx.fill(path);
    ctx.restore();
    ctx.fillStyle = mid;
    ctx.fill(path);

    ctx.save();
    ctx.clip(path);
    // spread: the dough that ran out thin round the cut shape bakes darker, and the cut shape stays a raised plateau
    if (s > 0.05) {
      ctx.fillStyle = mix(mid, edge, 0.5 + s * 0.3);
      ctx.fill(path);
      const plateau = smoothPath(CookieShapes.offset(CookieShapes.SHAPES[c.shape].pts, s * 8));
      ctx.fillStyle = mid;
      ctx.fill(plateau);
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 7;
      ctx.stroke(plateau);
    }
    rim(ctx, path, darken(mid, 0.86), 20, 24);
    // the browned rim, wider the longer it bakes; by burnt it covers the cookie
    const ring = b < 0.72 ? between(b, 0.3, 0.72) * 20 : b < 1 ? 20 + between(b, 0.72, 1) * 34 : b < 1.3 ? 54 + between(b, 1, 1.3) * 44 : 98 + between(b, 1.3, 1.5) * 90;
    if (ring > 1) {
      // one wide soft stroke (blurred, so it fades inward) and a firmer one right at the edge
      ctx.strokeStyle = edge;
      ctx.lineJoin = 'round';
      ctx.filter = `blur(${Math.max(2, ring * 0.35)}px)`;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = ring * 1.7;
      ctx.stroke(path);
      ctx.filter = `blur(${Math.max(1, ring * 0.1)}px)`;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = ring * 0.5;
      ctx.stroke(path);
      ctx.filter = 'none';
      ctx.globalAlpha = 1;
    }
    const spots = (count, inset) => {
      const out = [];
      for (let k = 0; out.length < count && k < count * 40; k++) {
        const [x, y] = [40 + rand() * 432, 40 + rand() * 432];
        if ([[0, 0], [inset, 0], [-inset, 0], [0, inset], [0, -inset]].every(([dx, dy]) => CookieShapes.inside(c.shape, x + dx, y + dy))) out.push([x, y]);
      }
      return out;
    };
    // raw: a dusting of flour
    if (b < 0.4) {
      ctx.fillStyle = `rgba(255,255,255,${0.6 * (1 - between(b, 0, 0.4))})`;
      for (const [x, y] of spots(22, 10)) {
        ctx.beginPath();
        ctx.ellipse(x, y, 5 + rand() * 6, 3 + rand() * 3, rand() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // underbaked: a soft, wet-looking middle
    const wet = b < 0.72 ? between(b, 0.35, 0.72) : 1 - between(b, 0.72, 0.98);
    if (wet > 0) {
      const [cx, cy] = pts.reduce(([a, bb], [x, y]) => [a + x / pts.length, bb + y / pts.length], [0, 0]);
      ctx.fillStyle = rgba(darken(mid, 0.9), 0.7 * wet);
      ctx.fill(ellipse(cx, cy + 6, 92, 74));
      ctx.fillStyle = `rgba(255,255,255,${0.35 * wet})`;
      ctx.fill(ellipse(cx - 26, cy - 20, 40, 16, -0.5));
    }
    if (d.specks) {
      ctx.fillStyle = rgba(d.specks, 0.45);
      for (const [x, y] of spots(26, 14)) {
        ctx.beginPath();
        ctx.ellipse(x, y, 3 + rand() * 3, 2 + rand() * 2, rand() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // golden and past: small cracks in the top (light when golden, dark when it's getting dark)
    const crack = d.cracks ? between(b, 0.85, 1.02) : 0;
    if (crack > 0) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 5;
      ctx.strokeStyle = b < 1.2 ? `rgba(255,255,255,${0.45 * crack})` : rgba(darken(edge, 0.8), 0.6 * crack);
      for (const [x, y] of spots(4, 40)) {
        const a = rand() * Math.PI;
        const p = new Path2D();
        p.moveTo(x - Math.cos(a) * 26, y - Math.sin(a) * 26);
        p.lineTo(x + Math.sin(a) * 6, y - Math.cos(a) * 6);
        p.lineTo(x + Math.cos(a) * 28, y + Math.sin(a) * 28);
        ctx.stroke(p);
      }
    }
    if (d.sparkle && b >= 0.72) {
      for (const [x, y] of spots(16, 16)) {
        const r = 4 + rand() * 4;
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.moveTo(x, y - r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.quadraticCurveTo(x, y, x, y + r);
        ctx.quadraticCurveTo(x, y, x - r, y);
        ctx.quadraticCurveTo(x, y, x, y - r);
        ctx.fill();
      }
    }
    if (d.chips && !c.flood) {
      const melt = between(b, 0.5, 1.1);
      for (const [x, y] of spots(c.shape === 'round' || c.shape === 'bear' ? 9 : 7, 30)) {
        const chip = d.chips[Math.floor(rand() * d.chips.length)];
        const [rx, ry, rot] = [19 + rand() * 8, 15 + rand() * 7, rand() * 3];
        const lumps = [];
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * Math.PI * 2;
          const r = 1 + (rand() - 0.5) * (0.45 - melt * 0.25);
          const [px, py] = [Math.cos(a) * rx * r * (0.9 + melt * 0.2), Math.sin(a) * ry * r];
          lumps.push([x + px * Math.cos(rot) - py * Math.sin(rot), y + px * Math.sin(rot) + py * Math.cos(rot)]);
        }
        const p = melt < 0.3 ? (() => { const q = new Path2D(); lumps.forEach(([lx, ly], i) => (i ? q.lineTo(lx, ly) : q.moveTo(lx, ly))); q.closePath(); return q; })() : smoothPath(lumps);
        const charred = between(b, 1.3, 1.5);
        blob(ctx, p, mix(chip, '#1d120d', charred * 0.7), { lw: 5, box: [x - rx, y - ry, rx * 2, ry * 2], shade: chip === '#FFF4E0' ? mix('#E6D6BC', '#1d120d', charred * 0.7) : darken(chip, 0.8) });
      }
    }
    // getting dark and burnt: charred patches
    const char = between(b, 1.2, 1.5);
    if (char > 0) {
      ctx.fillStyle = rgba('#140c08', 0.55 * char);
      for (const [x, y] of spots(6, 10)) {
        ctx.beginPath();
        ctx.ellipse(x, y, 26 + rand() * 34, 18 + rand() * 22, rand() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // shine: a light rim along the upper-left edge and a soft spot, both stronger on shiny raw dough
    rim(ctx, path, `rgba(255,255,255,${0.08 + gloss * 0.32})`, -10, -12);
    const [hx, hy] = highlightSpot(pts);
    ctx.fillStyle = `rgba(255,255,255,${0.1 + gloss * 0.5})`;
    ctx.beginPath();
    ctx.ellipse(hx, hy, 26 + gloss * 20, 10 + gloss * 10, -0.75, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(hx - 34, hy + 40, 6 + gloss * 4, 6 + gloss * 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    outline(ctx, path);
    return path;
  }

  // ---------- icing ----------
  const ICING_W = { s: 15, m: 24 };

  function flood(ctx, c) {
    const pts = cookieOutline(c, -24);
    const path = smoothPath(pts);
    const col = colorOf(c.flood, '#FFFFFF');
    // moving the outline inward can poke out past a sharp tip (the heart's point), so keep it on the cookie
    ctx.save();
    ctx.clip(smoothPath(cookieOutline(c, -8)));
    ctx.fillStyle = col;
    ctx.fill(path);
    ctx.save();
    ctx.clip(path);
    rim(ctx, path, darken(col, 0.9), 14, 16);
    rim(ctx, path, 'rgba(255,255,255,0.5)', -7, -8);
    const [hx, hy] = highlightSpot(pts);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.ellipse(hx - 6, hy - 6, 30, 11, -0.75, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6;
    ctx.strokeStyle = darken(col, 0.72);
    ctx.stroke(path);
    ctx.restore();
  }

  // One line of piped icing: a soft shadow under it, a darker rim, the icing, and a thin shine along the top.
  function pipe(ctx, line) {
    const w = ICING_W[line.width] || ICING_W.s;
    const path = strokePath(line.pts);
    const col = colorOf(line.color, '#FFFFFF');
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.translate(3, 5);
    ctx.strokeStyle = SHADOW;
    ctx.lineWidth = w;
    ctx.stroke(path);
    ctx.restore();
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = darken(col, col === '#FFFFFF' ? 0.86 : 0.75);
    ctx.lineWidth = w;
    ctx.stroke(path);
    ctx.strokeStyle = col;
    ctx.lineWidth = w - 5;
    ctx.stroke(path);
    ctx.translate(-w * 0.14, -w * 0.18);
    ctx.strokeStyle = col === '#FFFFFF' ? 'rgba(255,255,255,0.9)' : lighten(col, 0.55);
    ctx.lineWidth = w * 0.22;
    ctx.stroke(path);
    ctx.restore();
  }

  // ---------- toppings ----------
  const TOPPING = {
    jimmy(ctx, t) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.rot || 0);
      const p = new Path2D();
      p.roundRect(-13, -4.5, 26, 9, 4.5);
      ctx.fillStyle = t.color;
      ctx.fill(p);
      ctx.lineWidth = 3;
      ctx.strokeStyle = OL;
      ctx.stroke(p);
      ctx.restore();
    },
    nonpareil(ctx, t) {
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 5, 0, Math.PI * 2);
      ctx.fill();
    },
    candy(ctx, t) {
      blob(ctx, circle(t.x, t.y, 18), t.color, { lw: 5, box: [t.x - 18, t.y - 18, 36, 36] });
    },
    pearl(ctx, t) {
      blob(ctx, circle(t.x, t.y, 9), t.color || '#E9EDF2', { lw: 3, box: [t.x - 9, t.y - 9, 18, 18], shade: '#AEB7C4' });
    },
    'sugar-star'(ctx, t) {
      blob(ctx, starPath(t.x, t.y, 19, 9, 5, -Math.PI / 2 + (t.rot || 0)), t.color || '#F2C14E', { lw: 4, box: [t.x - 19, t.y - 19, 38, 38], shade: '#D9A43A' });
    },
    'heart-candy'(ctx, t) {
      blob(ctx, heartPath(t.x, t.y, 17), t.color || '#F6B5C1', { lw: 4.5, box: [t.x - 17, t.y - 17, 34, 34] });
    },
    gumdrop(ctx, t) {
      const p = new Path2D();
      p.moveTo(t.x - 20, t.y + 14);
      p.bezierCurveTo(t.x - 22, t.y - 20, t.x + 22, t.y - 20, t.x + 20, t.y + 14);
      p.quadraticCurveTo(t.x, t.y + 20, t.x - 20, t.y + 14);
      blob(ctx, p, t.color, { lw: 4.5, box: [t.x - 20, t.y - 18, 40, 34] });
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (const [dx, dy] of [[-8, -2], [4, -8], [9, 5], [-2, 8]]) ctx.fillRect(t.x + dx, t.y + dy, 2.5, 2.5);
    },
    peppermint(ctx, t) {
      const r = t.r || 26;
      ctx.fillStyle = '#FFFFFF';
      ctx.fill(circle(t.x, t.y, r));
      ctx.fillStyle = '#D9534F';
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + (t.rot || 0);
        ctx.beginPath();
        ctx.moveTo(t.x, t.y);
        ctx.quadraticCurveTo(t.x + Math.cos(a + 0.5) * r * 0.9, t.y + Math.sin(a + 0.5) * r * 0.9, t.x + Math.cos(a + 0.3) * r, t.y + Math.sin(a + 0.3) * r);
        ctx.arc(t.x, t.y, r, a + 0.3, a + 0.62);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      ctx.ellipse(t.x - 7, t.y - 8, 6, 3.5, -0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = OL;
      ctx.stroke(circle(t.x, t.y, r));
    },
    holly(ctx, t) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.rot || 0);
      for (const s of [-1, 1]) {
        const p = new Path2D();
        p.moveTo(0, 0);
        p.bezierCurveTo(s * 10, -16, s * 30, -14, s * 44, -6);
        p.bezierCurveTo(s * 34, 2, s * 36, 10, s * 26, 12);
        p.bezierCurveTo(s * 18, 6, s * 12, 12, 0, 0);
        blob(ctx, p, '#3F7D5C', { lw: 4.5, shine: false, box: s < 0 ? [-44, -16, 44, 28] : [0, -16, 44, 28], shade: '#2C5A42' });
      }
      for (const [x, y] of [[-8, 4], [8, 4], [0, -6]]) blob(ctx, circle(x, y, 8), '#D9534F', { lw: 3.5, box: [x - 8, y - 8, 16, 16], shade: '#A8322D' });
      ctx.restore();
    },
    'mini-cane'(ctx, t) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.rot || 0);
      const p = new Path2D();
      p.moveTo(0, 26);
      p.lineTo(0, -10);
      p.arc(-11, -10, 11, 0, Math.PI, true);
      ctx.lineCap = 'round';
      ctx.strokeStyle = OL;
      ctx.lineWidth = 15;
      ctx.stroke(p);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 9;
      ctx.stroke(p);
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = '#D9534F';
      ctx.stroke(p);
      ctx.restore();
    },
    eye(ctx, t) {
      ctx.fillStyle = OL;
      ctx.fill(circle(t.x, t.y, t.r || 13));
      ctx.fillStyle = '#FFFFFF';
      ctx.fill(circle(t.x - (t.r || 13) * 0.32, t.y - (t.r || 13) * 0.34, (t.r || 13) * 0.32));
    },
    nose(ctx, t) {
      ctx.fillStyle = OL;
      ctx.fill(ellipse(t.x, t.y, 15, 11));
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fill(ellipse(t.x - 5, t.y - 4, 4, 2.5));
    },
    // a spot of flood icing (a bear's muzzle, inner ears): fill, shade, shine and a darker rim
    patch(ctx, t) {
      const p = ellipse(t.x, t.y, t.rx || 40, t.ry || 30, t.rot || 0);
      ctx.fillStyle = t.color;
      ctx.fill(p);
      ctx.save();
      ctx.clip(p);
      rim(ctx, p, darken(t.color, 0.9), 6, 8);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fill(ellipse(t.x - (t.rx || 40) * 0.4, t.y - (t.ry || 30) * 0.45, (t.rx || 40) * 0.3, (t.ry || 30) * 0.16, -0.5));
      ctx.restore();
      ctx.lineWidth = 5;
      ctx.strokeStyle = darken(t.color, 0.72);
      ctx.stroke(p);
    },
    blush(ctx, t) {
      ctx.fillStyle = t.color || 'rgba(249,150,160,0.75)';
      ctx.fill(ellipse(t.x, t.y, 20, 12));
    },

    // the game's topping kinds (KitchenRules.TOPPINGS) that aren't one of the above under another name
    // a pinch of sprinkles: seven around the spot
    sprinkles(ctx, t) {
      const r = rng(`${Math.round(t.x)},${Math.round(t.y)}`);
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9 + r() * 0.4;
        const d = 8 + r() * 18;
        TOPPING.jimmy(ctx, { x: t.x + Math.cos(a) * d, y: t.y + Math.sin(a) * d, rot: r() * Math.PI, color: t.color || PASTEL[Math.floor(r() * PASTEL.length)] });
      }
    },
    // a pinch of nonpareils: a dozen tiny dots
    nonpareils(ctx, t) {
      const r = rng(`n${Math.round(t.x)},${Math.round(t.y)}`);
      for (let i = 0; i < 12; i++) {
        const a = r() * Math.PI * 2;
        const d = r() * 24;
        TOPPING.nonpareil(ctx, { x: t.x + Math.cos(a) * d, y: t.y + Math.sin(a) * d, color: t.color || PASTEL[Math.floor(r() * PASTEL.length)] });
      }
    },
    chip(ctx, t) {
      const r = rng(`c${Math.round(t.x)},${Math.round(t.y)}`);
      const lumps = Array.from({ length: 7 }, (_, k) => {
        const a = (k / 7) * Math.PI * 2;
        const d = 18 * (1 + (r() - 0.5) * 0.35);
        return [t.x + Math.cos(a) * d, t.y + Math.sin(a) * d * 0.85];
      });
      blob(ctx, smoothPath(lumps), '#5A3424', { lw: 5, box: [t.x - 18, t.y - 16, 36, 32], shade: '#3E2318' });
    },
    // a white sugar snowflake
    snowflake(ctx, t) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.rot || 0);
      ctx.lineCap = 'round';
      for (const [col, lw] of [[OL, 10], ['#FFFFFF', 5]]) {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        for (let a = 0; a < 3; a++) {
          const [dx, dy] = [Math.cos((a * Math.PI) / 3) * 20, Math.sin((a * Math.PI) / 3) * 20];
          ctx.beginPath();
          ctx.moveTo(-dx, -dy);
          ctx.lineTo(dx, dy);
          ctx.stroke();
        }
      }
      ctx.restore();
    },
    // a mint leaf
    leaf(ctx, t) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.rot || 0);
      const p = new Path2D();
      p.moveTo(-24, 0);
      p.bezierCurveTo(-10, -18, 12, -18, 24, 0);
      p.bezierCurveTo(12, 18, -10, 18, -24, 0);
      blob(ctx, p, '#6FBF8E', { lw: 4.5, box: [-24, -14, 48, 28], shade: '#4E9A6B' });
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(16, 0);
      ctx.stroke();
      ctx.restore();
    },
  };
  const PASTEL = ['#F6B5C1', '#8FD3B6', '#F2C14E', '#7FB2E5', '#B9A7E8', '#FFFFFF', '#D9534F'];
  // the game's names for toppings this file draws under its own
  const ALIAS = { cane: 'mini-cane', star: 'sugar-star', heart: 'heart-candy' };
  const TOPPING_DEFAULT = { candy: '#D9534F', 'heart-candy': '#D9534F', 'sugar-star': '#F2C14E' };

  // A wisp of smoke over a burnt cookie, in the 512 box (t in seconds keeps it drifting).
  function smokeIn(ctx, t) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const [dx, ph] of [[-60, 0], [30, 1.7], [110, 3.1]]) {
      const p = new Path2D();
      p.moveTo(256 + dx, 120);
      for (let k = 1; k <= 6; k++) p.lineTo(256 + dx + Math.sin(k * 0.9 + ph + t * 2) * 16, 120 - k * 20);
      ctx.strokeStyle = 'rgba(120,110,110,0.45)';
      ctx.lineWidth = 16;
      ctx.stroke(p);
    }
    ctx.restore();
  }

  // ---------- the API ----------

  // The cookie's body (dough, bake, spread, texture) drawn once per look and pixel size, then copied: the blurred rim
  // and the texture are too slow to redraw every frame for a counter full of cookies.
  const MARGIN = 90; // the body can reach past the 512 box (spread, shadow, outline)
  const bodies = new Map();
  function cachedBody(ctx, c) {
    const m = ctx.getTransform();
    const px = Math.max(0.05, Math.hypot(m.a, m.b));
    if (typeof document === 'undefined' && typeof OffscreenCanvas === 'undefined') return body(ctx, c);
    const key = [c.dough, c.shape, c.seed, Math.round((c.bake ?? 1) * 60), Math.round((c.spread || 0) * 60), Math.round(px * 40)].join('|');
    let img = bodies.get(key);
    if (!img) {
      const side = Math.ceil((512 + MARGIN * 2) * px);
      img = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(side, side) : Object.assign(document.createElement('canvas'), { width: side, height: side });
      const b = img.getContext('2d');
      b.setTransform(px, 0, 0, px, MARGIN * px, MARGIN * px);
      body(b, c);
      if (bodies.size > 160) bodies.delete(bodies.keys().next().value);
      bodies.set(key, img);
    }
    ctx.drawImage(img, -MARGIN, -MARGIN, 512 + MARGIN * 2, 512 + MARGIN * 2);
  }

  function drawCookie(ctx, cookie, { x = 256, y = 256, size = 512, t, smoke = true } = {}) {
    if (!cookie) return;
    const c = { ...cookie, shape: CookieShapes.SHAPES[cookie.shape] ? cookie.shape : 'round', dough: DOUGH[cookie.dough] ? cookie.dough : 'sugar' };
    ctx.save();
    ctx.translate(x - size / 2, y - size / 2);
    ctx.scale(size / 512, size / 512);
    cachedBody(ctx, c);
    if (c.flood) flood(ctx, c);
    for (const line of c.icing || []) if (line?.pts?.length) pipe(ctx, line);
    for (const tp of c.toppings || []) {
      const kind = ALIAS[tp.kind] || tp.kind;
      TOPPING[kind]?.(ctx, { ...tp, color: colorOf(tp.color, TOPPING_DEFAULT[kind]) });
    }
    if (smoke && (c.bake ?? 0) >= (rules()?.BAKE?.BURNT || 1.45)) smokeIn(ctx, t ?? (typeof performance !== 'undefined' ? performance.now() / 1000 : 0));
    ctx.restore();
  }

  // ---------- the box ----------
  // A box's look: { color, pattern, ribbon, bow, liner, note, stickers: [{ kind, x, y }] } (x, y as 0..1 of the box).
  const BOX_COLORS = { kraft: ['#E3BF8C', '#C99E68'], red: ['#D9534F', '#A8322D'], green: ['#3F7D5C', '#2C5A42'], pink: ['#F6B5C1', '#E58FA0'], white: ['#FFF8EE', '#EADFCF'], navy: ['#2F3B5C', '#232C45'], sky: ['#7FB2E5', '#5B8FC6'], lavender: ['#B9A7E8', '#937FCF'], gold: ['#F2C14E', '#C9962E'] };
  const RIBBONS = { red: '#D9534F', green: '#3F7D5C', gold: '#F2C14E', pink: '#F6B5C1', white: '#FFFFFF', sky: '#7FB2E5', navy: '#2F3B5C', lavender: '#B9A7E8' };
  const LINERS = { white: '#FFF8EE', red: '#F4C2BF', green: '#C7E3D1', pink: '#FBDCE3', gold: '#F8E4AC' };
  const PATTERNS = ['plain', 'stripes', 'dots', 'snowflakes', 'plaid', 'hearts', 'stars'];
  const BOWS = ['bow', 'rosette', 'none'];
  const NOTES = { 'happy-holidays': 'Happy Holidays!', 'merry-christmas': 'Merry Christmas!', 'made-with-love': 'Made with love ♥', 'ho-ho-ho': 'Ho ho ho!', 'seasons-eatings': 'Season’s eatings!', 'for-you': 'Baked just for you', 'warm-wishes': 'Warm wishes', 'sweet-treats': 'Sweet treats!', xoxo: 'xoxo' };
  const STICKERS = ['heart', 'star', 'snowflake', 'holly', 'cane', 'dudu', 'bubu', 'gingerbread'];
  const HAND = '"Segoe Print", "Chalkboard SE", "Comic Sans MS", cursive';
  // how big stickers are on a box, against the box's own scale (a sticker is 34 x that in radius)
  const STICKER_K = 1.7;

  function pattern(ctx, kind, w, h, k, ink) {
    const gap = 36 * k;
    ctx.fillStyle = ink;
    ctx.strokeStyle = ink;
    ctx.lineCap = 'round';
    if (kind === 'stripes') {
      ctx.lineWidth = 12 * k;
      for (let x = -h; x < w + h; x += gap) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + h, h);
        ctx.stroke();
      }
    } else if (kind === 'plaid') {
      ctx.globalAlpha = 0.55;
      for (let x = 0; x < w; x += gap * 1.6) ctx.fillRect(x, 0, 14 * k, h);
      for (let y = 0; y < h; y += gap * 1.6) ctx.fillRect(0, y, w, 14 * k);
      ctx.globalAlpha = 1;
      ctx.lineWidth = 2.5 * k;
      for (let x = gap * 0.8; x < w; x += gap * 1.6) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
    } else if (kind !== 'plain') {
      let row = 0;
      for (let y = gap / 2; y < h; y += gap, row++)
        for (let x = (row % 2 ? gap : gap / 2); x < w; x += gap) {
          if (kind === 'dots') ctx.fill(circle(x, y, 6 * k));
          else if (kind === 'hearts') ctx.fill(heartPath(x, y, 8 * k));
          else if (kind === 'stars') ctx.fill(starPath(x, y, 9 * k, 4 * k));
          else if (kind === 'snowflakes') {
            ctx.lineWidth = 2.5 * k;
            for (let a = 0; a < 3; a++) {
              const [dx, dy] = [Math.cos((a * Math.PI) / 3) * 8 * k, Math.sin((a * Math.PI) / 3) * 8 * k];
              ctx.beginPath();
              ctx.moveTo(x - dx, y - dy);
              ctx.lineTo(x + dx, y + dy);
              ctx.stroke();
            }
          }
        }
    }
  }

  function bow(ctx, kind, x, y, k, color) {
    const dk = darken(color, 0.8);
    if (kind === 'none') return;
    if (kind === 'rosette') {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        blob(ctx, ellipse(x + Math.cos(a) * 24 * k, y + Math.sin(a) * 24 * k, 20 * k, 11 * k, a), color, { lw: 4 * k, shine: false, shade: dk, box: [x - 20 * k, y - 20 * k, 40 * k, 40 * k] });
      }
      blob(ctx, circle(x, y, 18 * k), color, { lw: 5 * k, shade: dk, box: [x - 18 * k, y - 18 * k, 36 * k, 36 * k] });
      return;
    }
    // tails, loops, knot
    for (const s of [-1, 1]) {
      const t = new Path2D();
      t.moveTo(x, y);
      t.lineTo(x + s * 18 * k, y + 46 * k);
      t.lineTo(x + s * 8 * k, y + 40 * k);
      t.lineTo(x + s * 2 * k, y + 50 * k);
      t.closePath();
      blob(ctx, t, color, { lw: 4 * k, shine: false, shade: dk, box: [x - 20 * k, y, 40 * k, 50 * k] });
    }
    for (const s of [-1, 1]) blob(ctx, ellipse(x + s * 30 * k, y - 2 * k, 32 * k, 19 * k, s * 0.42), color, { lw: 5 * k, shade: dk, box: [x + s * 30 * k - 32 * k, y - 21 * k, 64 * k, 38 * k] });
    blob(ctx, circle(x, y, 13 * k), color, { lw: 5 * k, shine: false, box: [x - 13 * k, y - 13 * k, 26 * k, 26 * k] });
  }

  // a round sticker with a white border
  function drawSticker(ctx, kind, x, y, k = 1) {
    const r = 28 * k;
    ctx.save();
    ctx.translate(3 * k, 4 * k);
    ctx.fillStyle = SHADOW;
    ctx.fill(circle(x, y, r + 6 * k));
    ctx.restore();
    ctx.fillStyle = '#FFFFFF';
    ctx.fill(circle(x, y, r + 6 * k));
    ctx.lineWidth = 3.5 * k;
    ctx.strokeStyle = OL;
    ctx.stroke(circle(x, y, r + 6 * k));
    const bg = { heart: '#FBDCE3', star: '#FFF1C9', snowflake: '#DCEBFA', holly: '#E3F1E8', cane: '#FDE4E3', dudu: '#F6E3D2', bubu: '#FDEFF1', gingerbread: '#F6E7D6' }[kind] || '#FFF8EE';
    ctx.fillStyle = bg;
    ctx.fill(circle(x, y, r));
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    if (kind === 'heart') blob(ctx, heartPath(0, 2, 17), '#D9534F', { lw: 4, box: [-17, -15, 34, 34] });
    else if (kind === 'star') blob(ctx, starPath(0, 2, 20, 9), '#F2C14E', { lw: 4, box: [-20, -18, 40, 40], shade: '#D9A43A' });
    else if (kind === 'snowflake') {
      ctx.lineCap = 'round';
      for (const [col, lw] of [[OL, 9], ['#FFFFFF', 4.5]]) {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        for (let a = 0; a < 3; a++) {
          const [dx, dy] = [Math.cos((a * Math.PI) / 3 + Math.PI / 2) * 18, Math.sin((a * Math.PI) / 3 + Math.PI / 2) * 18];
          ctx.beginPath();
          ctx.moveTo(-dx, -dy);
          ctx.lineTo(dx, dy);
          ctx.stroke();
        }
      }
    } else if (kind === 'holly') {
      ctx.scale(0.62, 0.62);
      TOPPING.holly(ctx, { x: 0, y: 4 });
    } else if (kind === 'cane') {
      ctx.scale(0.78, 0.78);
      TOPPING['mini-cane'](ctx, { x: 11, y: -3, rot: 0 });
    }
    else if (kind === 'dudu' || kind === 'bubu') {
      const [fur, ear] = kind === 'dudu' ? ['#DCA68B', '#F2C9A8'] : ['#FFFFFF', '#FFC2BB'];
      for (const s of [-1, 1]) {
        blob(ctx, circle(s * 13, -12, 8), fur, { lw: 3.5, shine: false, box: [s * 13 - 8, -20, 16, 16] });
        ctx.fillStyle = ear;
        ctx.fill(circle(s * 13, -12, 4));
      }
      blob(ctx, ellipse(0, 3, 19, 16), fur, { lw: 3.5, shine: false, box: [-19, -13, 38, 32] });
      ctx.fillStyle = OL;
      for (const s of [-1, 1]) ctx.fill(circle(s * 7, 0, 2.6));
      ctx.fill(ellipse(0, 6, 3.5, 2.6));
      ctx.fillStyle = 'rgba(249,150,160,0.7)';
      for (const s of [-1, 1]) ctx.fill(ellipse(s * 11, 7, 4, 2.4));
    } else if (kind === 'gingerbread') {
      drawCookie(ctx, { dough: 'gingerbread', shape: 'person', seed: 3, bake: 1, toppings: [] }, { x: 0, y: -2, size: 46 });
    }
    ctx.restore();
  }

  // a gift tag with one of the ready-made notes
  function drawTag(ctx, note, x, y, k = 1, rot = -0.06) {
    const text = (rules()?.BOX?.notes || NOTES)[note];
    if (!text) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.font = `700 ${25 * k}px ${HAND}`;
    const tw = Math.max(150 * k, ctx.measureText(text).width + 70 * k);
    const th = 62 * k;
    const tag = new Path2D();
    tag.moveTo(0, th / 2);
    tag.lineTo(22 * k, 0);
    tag.lineTo(tw, 0);
    tag.lineTo(tw, th);
    tag.lineTo(22 * k, th);
    tag.closePath();
    ctx.save();
    ctx.translate(4 * k, 6 * k);
    ctx.fillStyle = SHADOW;
    ctx.fill(tag);
    ctx.restore();
    ctx.fillStyle = '#FFF4E0';
    ctx.fill(tag);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4 * k;
    ctx.strokeStyle = OL;
    ctx.stroke(tag);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill(circle(24 * k, th / 2, 6 * k));
    ctx.lineWidth = 3 * k;
    ctx.stroke(circle(24 * k, th / 2, 6 * k));
    ctx.fillStyle = OL;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left'; // the canvas may have been left centred by whoever drew before
    ctx.fillText(text, 44 * k, th / 2 + 2 * k);
    ctx.restore();
  }

  // The box the customer gets: a box in its colour and pattern, paper cups 3 x 2, the cookies, a ribbon and bow on the
  // corner, stickers and a tag.
  function drawBox(ctx, cookies, { x = 0, y = 0, w = 900, h = 520, style = {} } = {}) {
    const st = { color: 'kraft', pattern: 'plain', ribbon: 'red', bow: 'bow', liner: 'white', note: null, stickers: [], ...style };
    const [col, inner] = BOX_COLORS[st.color] || BOX_COLORS.kraft;
    const ribbon = RIBBONS[st.ribbon] || null;
    const ink = st.color === 'white' ? 'rgba(217,83,79,0.55)' : st.color === 'gold' ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.55)';
    const k = Math.min(w / 900, h / 520);
    // the cups fill KitchenRules.BOX.CUPS (fractions of the box); the rest is the patterned rim, where stickers go
    const C = rules()?.BOX?.CUPS || { x0: 0.15, y0: 0.22, x1: 0.85, y1: 0.86 };
    const [ax, ay, bx, by] = [C.x0 * w, C.y0 * h, C.x1 * w, C.y1 * h];
    ctx.save();
    ctx.translate(x, y);
    const box = new Path2D();
    box.roundRect(10 * k, 30 * k, w - 20 * k, h - 44 * k, 26 * k);
    ctx.save();
    ctx.translate(8 * k, 12 * k);
    ctx.fillStyle = SHADOW;
    ctx.fill(box);
    ctx.restore();
    ctx.fillStyle = col;
    ctx.fill(box);
    ctx.save();
    ctx.clip(box);
    pattern(ctx, st.pattern, w, h, k, ink);
    rim(ctx, box, rgba(darken(col, 0.8), 0.6), 8 * k, 10 * k);
    ctx.restore();
    const tray = new Path2D();
    tray.roundRect(ax - 8 * k, ay - 8 * k, bx - ax + 16 * k, by - ay + 16 * k, 16 * k);
    ctx.fillStyle = inner;
    ctx.fill(tray);
    ctx.save();
    ctx.clip(tray);
    // the pattern carries on inside the box, fainter
    ctx.globalAlpha = 0.45;
    pattern(ctx, st.pattern, w, h, k, ink);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(74,37,31,0.14)';
    ctx.fillRect(ax - 8 * k, ay - 8 * k, w, 16 * k);
    ctx.restore();
    ctx.lineWidth = 8 * k;
    ctx.strokeStyle = OL;
    ctx.stroke(tray);
    outline(ctx, box, 10 * k, w / 2, h / 2);
    if (ribbon) {
      ctx.save();
      ctx.clip(box);
      ctx.fillStyle = ribbon;
      ctx.beginPath();
      ctx.moveTo(w - 150 * k, 30 * k);
      ctx.lineTo(w - 110 * k, 30 * k);
      ctx.lineTo(w, 140 * k);
      ctx.lineTo(w, 180 * k);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 3 * k;
      ctx.strokeStyle = rgba(darken(ribbon, 0.7), 0.8);
      ctx.stroke();
      ctx.restore();
    }
    const cell = [(bx - ax) / 3, (by - ay) / 2];
    const size = Math.min(cell[0], cell[1]) * 1.02;
    const liner = LINERS[st.liner] || LINERS.white;
    for (let i = 0; i < 6; i++) {
      const cx = ax + cell[0] * (i % 3) + cell[0] / 2;
      const cy = ay + cell[1] * Math.floor(i / 3) + cell[1] / 2;
      const cup = new Path2D();
      const r = size * 0.47;
      for (let j = 0; j <= 48; j++) {
        const a = (j / 48) * Math.PI * 2;
        const rr = r * (j % 2 ? 1 : 0.95);
        if (j) cup.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
        else cup.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      cup.closePath();
      ctx.fillStyle = liner;
      ctx.fill(cup);
      ctx.save();
      ctx.clip(cup);
      ctx.strokeStyle = rgba(darken(liner, 0.75), 0.35);
      ctx.lineWidth = 2 * k;
      for (let j = 0; j < 24; j++) {
        const a = (j / 24) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62);
        ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        ctx.stroke();
      }
      ctx.restore();
      ctx.lineWidth = 4 * k;
      ctx.strokeStyle = 'rgba(74,37,31,0.35)';
      ctx.stroke(cup);
      if (cookies?.[i]) drawCookie(ctx, cookies[i], { x: cx, y: cy, size: size * 0.86 });
    }
    for (const s of st.stickers || []) drawSticker(ctx, s.kind, s.x * w, s.y * h, k * STICKER_K);
    if (ribbon) bow(ctx, st.bow, w - 70 * k, 44 * k, k, ribbon);
    if (st.note) drawTag(ctx, st.note, w - 330 * k, h - 58 * k, k);
    ctx.restore();
  }

  return { OL, DOUGH, DOUGHS: Object.keys(DOUGH), TOPPINGS: Object.keys(TOPPING), KEYS, BOX_COLORS, RIBBONS, LINERS, PATTERNS, BOWS, NOTES, STICKERS, STICKER_K, colorOf, drawCookie, drawBox, drawSticker, drawTag, doughColor, cookieOutline };
})();

if (typeof module !== 'undefined') module.exports = CookieArt;
