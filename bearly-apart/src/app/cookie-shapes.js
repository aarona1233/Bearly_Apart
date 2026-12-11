// Cookie cutter shapes: closed outlines in a 512 x 512 box centred on (256, 256), clockwise on screen. The soft ones
// (person, bear, mitten, snowflake) are built from circles and capsules joined with a smooth union and traced; the
// straight-edged ones (star, tree, heart) are point lists rounded off a little, like a real cutter's corners. Spreading in
// the oven (spread 0..1) rounds a shape's points off and grows it by up to SPREAD_PX; outline() gives that shape, and
// inside() and the art (cookie-art.js) both use it. Pure: works in node and in the window.
/* exported CookieShapes */
const CookieShapes = (() => {
  const BOX = 512;
  const N = 220; // points per outline after resampling
  const SPREAD_PX = 56; // how far a cookie grows at spread = 1
  const ROUND_OFF = 0.35; // how far its points pull toward a circle at spread = 1

  // ---------- distance pieces ----------
  const len = Math.hypot;
  const circle = (cx, cy, r) => (x, y) => len(x - cx, y - cy) - r;
  const capsule = (ax, ay, bx, by, r) => (x, y) => {
    const [px, py, dx, dy] = [x - ax, y - ay, bx - ax, by - ay];
    const h = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy)));
    return len(px - dx * h, py - dy * h) - r;
  };
  const ellipse = (cx, cy, rx, ry) => (x, y) => (len((x - cx) / rx, (y - cy) / ry) - 1) * Math.min(rx, ry);
  const smin = (a, b, k) => {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - (h * h * k) / 4;
  };
  const union = (k, ...fs) => (x, y) => fs.reduce((d, f) => (d === null ? f(x, y) : smin(d, f(x, y), k)), null);

  // ---------- tracing a distance field into one outline (marching squares) ----------
  function trace(f, cells = 170) {
    const s = BOX / cells;
    const v = [];
    for (let j = 0; j <= cells; j++) for (let i = 0; i <= cells; i++) v.push(f(i * s, j * s));
    const at = (i, j) => v[j * (cells + 1) + i];
    const point = {};
    const edge = (kind, i, j) => {
      const key = `${kind}${i},${j}`;
      if (!point[key]) {
        const [a, b] = kind === 'h' ? [at(i, j), at(i + 1, j)] : [at(i, j), at(i, j + 1)];
        const t = a / (a - b);
        point[key] = kind === 'h' ? [(i + t) * s, j * s] : [i * s, (j + t) * s];
      }
      return key;
    };
    const CASES = { 1: [['T', 'L']], 2: [['T', 'R']], 3: [['L', 'R']], 4: [['R', 'B']], 5: [['T', 'L'], ['R', 'B']], 6: [['T', 'B']], 7: [['L', 'B']], 8: [['L', 'B']], 9: [['T', 'B']], 10: [['T', 'R'], ['L', 'B']], 11: [['R', 'B']], 12: [['L', 'R']], 13: [['T', 'R']], 14: [['T', 'L']] };
    const links = {};
    const link = (a, b) => {
      (links[a] = links[a] || []).push(b);
      (links[b] = links[b] || []).push(a);
    };
    for (let j = 0; j < cells; j++)
      for (let i = 0; i < cells; i++) {
        const idx = (at(i, j) < 0 ? 1 : 0) | (at(i + 1, j) < 0 ? 2 : 0) | (at(i + 1, j + 1) < 0 ? 4 : 0) | (at(i, j + 1) < 0 ? 8 : 0);
        const E = { T: () => edge('h', i, j), B: () => edge('h', i, j + 1), L: () => edge('v', i, j), R: () => edge('v', i + 1, j) };
        for (const [a, b] of CASES[idx] || []) link(E[a](), E[b]());
      }
    // walk the loops, keep the longest
    const seen = new Set();
    let best = [];
    for (const start of Object.keys(links)) {
      if (seen.has(start)) continue;
      const loop = [];
      let [prev, cur] = [null, start];
      while (cur && !seen.has(cur)) {
        seen.add(cur);
        loop.push(point[cur]);
        const next = links[cur].find((n) => n !== prev && !seen.has(n));
        [prev, cur] = [cur, next];
      }
      if (loop.length > best.length) best = loop;
    }
    return best;
  }

  // ---------- polygon helpers ----------
  const signedArea = (pts) => pts.reduce((a, [x, y], i) => {
    const [x2, y2] = pts[(i + 1) % pts.length];
    return a + (x * y2 - x2 * y) / 2;
  }, 0);
  const clockwise = (pts) => (signedArea(pts) < 0 ? pts.slice().reverse() : pts);

  function chaikin(pts, times) {
    let p = pts;
    for (let k = 0; k < times; k++) {
      const out = [];
      p.forEach(([x, y], i) => {
        const [x2, y2] = p[(i + 1) % p.length];
        out.push([0.75 * x + 0.25 * x2, 0.75 * y + 0.25 * y2], [0.25 * x + 0.75 * x2, 0.25 * y + 0.75 * y2]);
      });
      p = out;
    }
    return p;
  }

  // n points evenly spaced along the closed outline
  function resample(pts, n = N) {
    const segs = pts.map(([x, y], i) => {
      const [x2, y2] = pts[(i + 1) % pts.length];
      return len(x2 - x, y2 - y);
    });
    const total = segs.reduce((a, b) => a + b, 0);
    const out = [];
    let i = 0;
    let into = 0;
    for (let k = 0; k < n; k++) {
      const want = (k / n) * total;
      while (into + segs[i] < want && i < pts.length - 1) into += segs[i++];
      const t = segs[i] ? (want - into) / segs[i] : 0;
      const [x, y] = pts[i];
      const [x2, y2] = pts[(i + 1) % pts.length];
      out.push([Math.round((x + (x2 - x) * t) * 10) / 10, Math.round((y + (y2 - y) * t) * 10) / 10]);
    }
    return out;
  }

  // Move every point d along its outward normal (d < 0 goes inward).
  function offset(pts, d) {
    if (!d) return pts;
    const n = pts.length;
    return pts.map(([x, y], i) => {
      const [ax, ay] = pts[(i - 1 + n) % n];
      const [bx, by] = pts[(i + 1) % n];
      const [tx, ty] = [bx - ax, by - ay];
      const l = len(tx, ty) || 1;
      return [x + (ty / l) * d, y - (tx / l) * d];
    });
  }

  function starPts(cx, cy, R, r, points = 5) {
    const out = [];
    for (let i = 0; i < points * 2; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / points;
      out.push([cx + Math.cos(a) * (i % 2 ? r : R), cy + Math.sin(a) * (i % 2 ? r : R)]);
    }
    return out;
  }

  function heartPts() {
    const out = [];
    for (let k = 0; k < 160; k++) {
      const t = (k / 160) * Math.PI * 2;
      const x = 16 * Math.sin(t) ** 3;
      const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      out.push([256 + x * 13, 250 - y * 13]);
    }
    return out;
  }

  const snowflake = () => {
    const parts = [circle(256, 256, 66)];
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 - Math.PI / 2;
      const [ex, ey] = [256 + Math.cos(a) * 178, 256 + Math.sin(a) * 178];
      parts.push(capsule(256, 256, ex, ey, 34));
      for (const s of [-1, 1]) {
        const [bx, by] = [256 + Math.cos(a) * 112, 256 + Math.sin(a) * 112];
        const b = a + s * 0.85;
        parts.push(capsule(bx, by, bx + Math.cos(b) * 62, by + Math.sin(b) * 62, 24));
      }
    }
    return union(18, ...parts);
  };

  const BUILD = {
    round: () => chaikin(Array.from({ length: 64 }, (_, k) => [256 + Math.cos((k / 64) * Math.PI * 2) * 196, 256 + Math.sin((k / 64) * Math.PI * 2) * 196]), 1),
    star: () => chaikin(starPts(256, 268, 226, 104), 2),
    heart: () => chaikin(heartPts(), 1),
    tree: () => chaikin([[256, 30], [338, 136], [300, 138], [390, 246], [344, 248], [438, 370], [298, 372], [300, 470], [212, 470], [214, 372], [74, 370], [168, 248], [122, 246], [212, 138], [174, 136]], 3),
    person: () => trace(union(34, circle(256, 122, 80), capsule(256, 210, 256, 318, 92), capsule(116, 232, 396, 232, 46), capsule(244, 320, 168, 448, 54), capsule(268, 320, 344, 448, 54))),
    bear: () => trace(union(30, ellipse(256, 286, 196, 168), circle(118, 128, 70), circle(394, 128, 70))),
    snowflake: () => trace(snowflake()),
    mitten: () => trace(union(30, capsule(282, 150, 282, 300, 128), capsule(150, 270, 118, 190, 52), capsule(196, 420, 362, 420, 60))),
  };

  const SHAPES = {};
  for (const [name, build] of Object.entries(BUILD)) SHAPES[name] = { pts: clockwise(resample(clockwise(build()))) };

  // The outline at a spread (0..1), moved a further `extra` px out (negative: in). Cached, since inside() runs for every
  // point of every icing stroke.
  const cache = new Map();
  function outline(name, spread = 0, extra = 0) {
    const s = Math.max(0, Math.min(1, Number(spread) || 0));
    const key = `${name}|${s.toFixed(3)}|${extra}`;
    if (cache.has(key)) return cache.get(key);
    const base = (SHAPES[name] || SHAPES.round).pts;
    let pts = base;
    if (s) {
      const n = base.length;
      const [cx, cy] = base.reduce(([a, b], [x, y]) => [a + x / n, b + y / n], [0, 0]);
      const R = base.reduce((a, [x, y]) => a + len(x - cx, y - cy), 0) / n;
      const k = s * ROUND_OFF;
      pts = base.map(([x, y]) => {
        const d = len(x - cx, y - cy) || 1;
        return [x + (cx + ((x - cx) / d) * R - x) * k, y + (cy + ((y - cy) / d) * R - y) * k];
      });
    }
    pts = offset(pts, s * SPREAD_PX + extra);
    if (cache.size > 500) cache.clear();
    cache.set(key, pts);
    return pts;
  }

  function inside(name, x, y, spread = 0) {
    const pts = outline(name, spread);
    let inn = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i];
      const [xj, yj] = pts[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inn = !inn;
    }
    return inn;
  }

  const area = (name) => Math.abs(signedArea((SHAPES[name] || SHAPES.round).pts));

  return { BOX, SPREAD_PX, ROUND_OFF, SHAPES, NAMES: Object.keys(BUILD), inside, area, outline, offset };
})();

if (typeof module !== 'undefined') module.exports = CookieShapes;
