// The snowman yard's physics: a small 2D rigid-body world (position-based, XPBD style) with circles and capsules.
// Snowballs are circles; sticks, hats and the rest are a few circles and capsules each (their shapes come from
// snow-art.js). A body is a group of pieces glued together: a packed snowman is one body, so it can't come apart by
// itself, and a piece can be pulled off again (detach). Plain functions, no DOM, so the tests run it in Node.
//
// Units are the yard's: 1000 wide, y down, the ground at world.ground. Many small substeps per frame keep stacks
// steady without any tuning per scene.
const SnowPhysics = (() => {
  const cross = (ax, ay, bx, by) => ax * by - ay * bx;
  let nextId = 1;

  // ---------- pieces ----------
  // A piece's own shapes are in its own frame (origin = its anchor): { t: 'c', x, y, r } or { t: 's', x1, y1, x2, y2, r }.
  // collide: 'all' (other bodies and the ground), 'ground' (only the ground and the yard's sides) or 'none'.

  function shapeMass(sh, density) {
    if (sh.t === 'c') {
      const m = density * Math.PI * sh.r * sh.r;
      return { m, cx: sh.x, cy: sh.y, I: (m * sh.r * sh.r) / 2 };
    }
    const L = Math.hypot(sh.x2 - sh.x1, sh.y2 - sh.y1);
    const m = density * (2 * sh.r * L + Math.PI * sh.r * sh.r);
    return { m, cx: (sh.x1 + sh.x2) / 2, cy: (sh.y1 + sh.y2) / 2, I: (m * (L * L + 4 * sh.r * sh.r)) / 12 };
  }

  // Mass, centre of mass (in the piece's frame) and moment of inertia about its own anchor.
  function massOf(piece) {
    let m = 0;
    let cx = 0;
    let cy = 0;
    let I = 0;
    for (const sh of piece.geom) {
      const s = shapeMass(sh, piece.density);
      m += s.m;
      cx += s.m * s.cx;
      cy += s.m * s.cy;
      I += s.I + s.m * (s.cx * s.cx + s.cy * s.cy);
    }
    piece.m = Math.max(m, 1e-4);
    piece.cx = cx / piece.m;
    piece.cy = cy / piece.m;
    piece.I = Math.max(I, 1e-4);
    return piece;
  }

  function ball(r, extra = {}) {
    return massOf({ id: extra.id || nextId++, kind: 'ball', r, geom: [{ t: 'c', x: 0, y: 0, r }], density: 0.001, collide: 'all', flat: false, ...extra });
  }

  function part(partId, geom, extra = {}) {
    return massOf({ id: extra.id || nextId++, kind: 'part', part: partId, geom, density: 0.0006, collide: 'ground', ...extra });
  }

  // A ball's radius changed (rolling picked up snow): its shape and mass follow.
  function setBallRadius(piece, r) {
    piece.r = r;
    piece.geom[0].r = r;
    if (piece.flat) flatten(piece, piece.downAngle || 0);
    return massOf(piece);
  }

  // A ball packed into the ground gets a flat bottom (a short capsule along it), so it stands instead of rolling.
  // down: the world's "down" direction in the ball's own frame, as an angle (0 = its own +y).
  function flatten(piece, down = 0) {
    const r = piece.r;
    const c = Math.cos(down);
    const s = Math.sin(down);
    // the foot in the ball's frame, rotated so it lies along the world's bottom
    const rot = (x, y) => [x * c - y * s, x * s + y * c];
    const [x1, y1] = rot(-0.58 * r, 0.8 * r);
    const [x2, y2] = rot(0.58 * r, 0.8 * r);
    piece.geom = [piece.geom[0], { t: 's', x1, y1, x2, y2, r: 0.2 * r }];
    piece.flat = true;
    piece.downAngle = down;
    return massOf(piece);
  }

  function unflatten(piece) {
    piece.geom = [piece.geom[0]];
    piece.flat = false;
    return massOf(piece);
  }

  // ---------- bodies ----------

  function rot(a, x, y) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [x * c - y * s, x * s + y * c];
  }

  // A piece's anchor and angle in the world.
  function poseOf(body, e) {
    const [ox, oy] = rot(body.a, e.lx, e.ly);
    return { x: body.x + ox, y: body.y + oy, a: body.a + e.la };
  }

  // Builds (or rebuilds) a body from pieces at world poses: its centre of mass becomes its position.
  function compose(body, items, angle) {
    let m = 0;
    let X = 0;
    let Y = 0;
    const cents = items.map(({ piece, x, y, a }) => {
      const [cx, cy] = rot(a, piece.cx, piece.cy);
      m += piece.m;
      X += piece.m * (x + cx);
      Y += piece.m * (y + cy);
      return [x + cx, y + cy];
    });
    X /= m;
    Y /= m;
    let I = 0;
    items.forEach(({ piece }, i) => {
      const own = piece.I - piece.m * (piece.cx * piece.cx + piece.cy * piece.cy);
      const dx = cents[i][0] - X;
      const dy = cents[i][1] - Y;
      I += own + piece.m * (dx * dx + dy * dy);
    });
    body.x = X;
    body.y = Y;
    body.a = angle;
    body.m = m;
    body.I = Math.max(I, 1e-4);
    body.entries = items.map(({ piece, x, y, a }) => {
      const [lx, ly] = rot(-angle, x - X, y - Y);
      return { piece, lx, ly, la: a - angle };
    });
    body.px = body.x;
    body.py = body.y;
    body.pa = body.a;
    return body;
  }

  function newBody(items, angle = 0, extra = {}) {
    return compose({ id: nextId++, vx: 0, vy: 0, w: 0, frozen: false, lockRot: false, held: false, ...extra }, items, angle);
  }

  const invM = (b) => (!b || b.frozen ? 0 : 1 / b.m);
  const invI = (b) => (!b || b.frozen || b.lockRot ? 0 : 1 / b.I);

  // ---------- shapes in the world ----------

  function worldShapes(body) {
    const out = [];
    for (const e of body.entries) {
      const p = poseOf(body, e);
      for (const sh of e.piece.geom) {
        if (sh.t === 'c') {
          const [x, y] = rot(p.a, sh.x, sh.y);
          out.push({ t: 'c', x: p.x + x, y: p.y + y, r: sh.r, e });
        } else {
          const [x1, y1] = rot(p.a, sh.x1, sh.y1);
          const [x2, y2] = rot(p.a, sh.x2, sh.y2);
          out.push({ t: 's', x1: p.x + x1, y1: p.y + y1, x2: p.x + x2, y2: p.y + y2, r: sh.r, e });
        }
      }
    }
    return out;
  }

  function bounds(shapes) {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const s of shapes) {
      const xs = s.t === 'c' ? [s.x] : [s.x1, s.x2];
      const ys = s.t === 'c' ? [s.y] : [s.y1, s.y2];
      x0 = Math.min(x0, ...xs.map((v) => v - s.r));
      x1 = Math.max(x1, ...xs.map((v) => v + s.r));
      y0 = Math.min(y0, ...ys.map((v) => v - s.r));
      y1 = Math.max(y1, ...ys.map((v) => v + s.r));
    }
    return { x0, y0, x1, y1 };
  }

  function closestOnSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const L2 = dx * dx + dy * dy;
    const t = L2 > 1e-9 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / L2)) : 0;
    return [x1 + t * dx, y1 + t * dy];
  }

  // The closest points between two segments.
  function segSeg(a, b) {
    const cands = [
      [a.x1, a.y1, ...closestOnSeg(a.x1, a.y1, b.x1, b.y1, b.x2, b.y2)],
      [a.x2, a.y2, ...closestOnSeg(a.x2, a.y2, b.x1, b.y1, b.x2, b.y2)],
      [...closestOnSeg(b.x1, b.y1, a.x1, a.y1, a.x2, a.y2), b.x1, b.y1],
      [...closestOnSeg(b.x2, b.y2, a.x1, a.y1, a.x2, a.y2), b.x2, b.y2],
    ];
    let best = cands[0];
    let bd = Infinity;
    for (const c of cands) {
      const d = Math.hypot(c[2] - c[0], c[3] - c[1]);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    return best;
  }

  // Two shapes as "a point and a radius" each, nearest to the other.
  function nearest(s1, s2) {
    if (s1.t === 'c' && s2.t === 'c') return [s1.x, s1.y, s2.x, s2.y];
    if (s1.t === 'c') return [s1.x, s1.y, ...closestOnSeg(s1.x, s1.y, s2.x1, s2.y1, s2.x2, s2.y2)];
    if (s2.t === 'c') return [...closestOnSeg(s2.x, s2.y, s1.x1, s1.y1, s1.x2, s1.y2), s2.x, s2.y];
    return segSeg(s1, s2);
  }

  // ---------- the world ----------

  function createWorld({ width = 1000, height = 700, ground = 620, gravity = 1600, substeps = 10, wall = 0 } = {}) {
    const world = {
      width,
      height,
      ground,
      gravity,
      substeps,
      left: wall,
      right: width - wall,
      bodies: [],
      grabs: [],
      contacts: [],
      muStatic: 1.6,
      muDynamic: 0.8,
      acc: 0,
    };

    world.add = (b) => (world.bodies.includes(b) ? b : (world.bodies.push(b), b));
    world.remove = (b) => {
      world.bodies = world.bodies.filter((x) => x !== b);
      world.grabs = world.grabs.filter((g) => g.body !== b);
    };

    const toWorld = (b, lx, ly) => {
      const [x, y] = rot(b.a, lx, ly);
      return [b.x + x, b.y + y];
    };
    const toPrev = (b, lx, ly) => {
      const [x, y] = rot(b.pa, lx, ly);
      return [b.px + x, b.py + y];
    };
    const toLocal = (b, x, y) => rot(-b.a, x - b.x, y - b.y);

    function push(b, px, py, rx, ry) {
      if (!b || b.frozen) return;
      b.x += px * invM(b);
      b.y += py * invM(b);
      b.a += invI(b) * cross(rx, ry, px, py);
    }
    function pushV(b, px, py, rx, ry) {
      if (!b || b.frozen) return;
      b.vx += px * invM(b);
      b.vy += py * invM(b);
      b.w += invI(b) * cross(rx, ry, px, py);
    }
    const gen = (b, rx, ry, nx, ny) => (b ? invM(b) + invI(b) * cross(rx, ry, nx, ny) ** 2 : 0);

    // Every touching pair this substep: { b1 (null = the ground or a side), b2, n (from b1 to b2), l1, l2 (local
    // points), p1 (a fixed world point for the ground), e1, e2 (the pieces), ln (normal push so far) }.
    function detect() {
      const out = [];
      const cache = world.bodies.map((b) => {
        const shapes = worldShapes(b);
        return { b, shapes, box: bounds(shapes) };
      });
      const G = world.ground;
      for (const { b, shapes } of cache) {
        if (b.frozen) continue;
        for (const s of shapes) {
          if (s.e.piece.collide === 'none') continue;
          const pts = s.t === 'c' ? [[s.x, s.y]] : [[s.x1, s.y1], [s.x2, s.y2]];
          for (const [x, y] of pts) {
            if (y + s.r > G) out.push({ b1: null, b2: b, n: [0, -1], p1: [x, G], l2: toLocal(b, x, y + s.r), e2: s.e });
            if (x - s.r < world.left) out.push({ b1: null, b2: b, n: [1, 0], p1: [world.left, y], l2: toLocal(b, x - s.r, y), e2: s.e });
            if (x + s.r > world.right) out.push({ b1: null, b2: b, n: [-1, 0], p1: [world.right, y], l2: toLocal(b, x + s.r, y), e2: s.e });
          }
        }
      }
      for (let i = 0; i < cache.length; i++) {
        for (let j = i + 1; j < cache.length; j++) {
          const A = cache[i];
          const B = cache[j];
          if (A.b.frozen && B.b.frozen) continue;
          if (A.box.x1 < B.box.x0 || B.box.x1 < A.box.x0 || A.box.y1 < B.box.y0 || B.box.y1 < A.box.y0) continue;
          for (const s1 of A.shapes) {
            if (s1.e.piece.collide !== 'all') continue;
            for (const s2 of B.shapes) {
              if (s2.e.piece.collide !== 'all') continue;
              const [x1, y1, x2, y2] = nearest(s1, s2);
              const dx = x2 - x1;
              const dy = y2 - y1;
              const dist = Math.hypot(dx, dy);
              if (dist >= s1.r + s2.r) continue;
              const [nx, ny] = dist > 1e-6 ? [dx / dist, dy / dist] : [0, -1];
              out.push({ b1: A.b, b2: B.b, n: [nx, ny], l1: toLocal(A.b, x1 + nx * s1.r, y1 + ny * s1.r), l2: toLocal(B.b, x2 - nx * s2.r, y2 - ny * s2.r), e1: s1.e, e2: s2.e });
            }
          }
        }
      }
      for (const c of out) c.ln = 0;
      return out;
    }

    function solveContact(c) {
      const { b1, b2 } = c;
      const [nx, ny] = c.n;
      const p1 = b1 ? toWorld(b1, ...c.l1) : c.p1;
      const p2 = toWorld(b2, ...c.l2);
      const d = (p1[0] - p2[0]) * nx + (p1[1] - p2[1]) * ny;
      if (d <= 0) return;
      const r1 = b1 ? [p1[0] - b1.x, p1[1] - b1.y] : [0, 0];
      const r2 = [p2[0] - b2.x, p2[1] - b2.y];
      const w = gen(b1, r1[0], r1[1], nx, ny) + gen(b2, r2[0], r2[1], nx, ny);
      if (w <= 0) return;
      const dl = d / w;
      push(b1, -dl * nx, -dl * ny, r1[0], r1[1]);
      push(b2, dl * nx, dl * ny, r2[0], r2[1]);
      c.ln += dl;
      // Static friction: undo the sliding of the two contact points this substep, as long as it's small enough.
      const q1 = b1 ? toWorld(b1, ...c.l1) : c.p1;
      const q2 = toWorld(b2, ...c.l2);
      const o1 = b1 ? toPrev(b1, ...c.l1) : c.p1;
      const o2 = toPrev(b2, ...c.l2);
      const dx = q1[0] - o1[0] - (q2[0] - o2[0]);
      const dy = q1[1] - o1[1] - (q2[1] - o2[1]);
      const dn = dx * nx + dy * ny;
      const tx = dx - dn * nx;
      const ty = dy - dn * ny;
      const len = Math.hypot(tx, ty);
      if (len < 1e-9) return;
      const ux = tx / len;
      const uy = ty / len;
      const s1 = b1 ? [q1[0] - b1.x, q1[1] - b1.y] : [0, 0];
      const s2 = [q2[0] - b2.x, q2[1] - b2.y];
      const wt = gen(b1, s1[0], s1[1], ux, uy) + gen(b2, s2[0], s2[1], ux, uy);
      if (wt <= 0) return;
      const dlt = len / wt;
      if (dlt < world.muStatic * c.ln) {
        push(b1, -dlt * ux, -dlt * uy, s1[0], s1[1]);
        push(b2, dlt * ux, dlt * uy, s2[0], s2[1]);
      }
    }

    function solveGrab(g, h) {
      const b = g.body;
      if (b.frozen) return;
      const [px, py] = toWorld(b, g.lx, g.ly);
      const dx = px - g.tx;
      const dy = py - g.ty;
      const C = Math.hypot(dx, dy);
      if (C < 1e-6) return;
      const nx = dx / C;
      const ny = dy / C;
      const rx = px - b.x;
      const ry = py - b.y;
      const w = gen(b, rx, ry, nx, ny);
      const dl = -C / (w + g.compliance / (h * h));
      push(b, dl * nx, dl * ny, rx, ry);
    }

    function velocities(c, h) {
      if (c.ln <= 0) return;
      const { b1, b2 } = c;
      const [nx, ny] = c.n;
      const p1 = b1 ? toWorld(b1, ...c.l1) : c.p1;
      const p2 = toWorld(b2, ...c.l2);
      const r1 = b1 ? [p1[0] - b1.x, p1[1] - b1.y] : [0, 0];
      const r2 = [p2[0] - b2.x, p2[1] - b2.y];
      const v1x = b1 ? b1.vx - b1.w * r1[1] : 0;
      const v1y = b1 ? b1.vy + b1.w * r1[0] : 0;
      const v2x = b2.vx - b2.w * r2[1];
      const v2y = b2.vy + b2.w * r2[0];
      const vx = v1x - v2x;
      const vy = v1y - v2y;
      const vn = vx * nx + vy * ny;
      const vtx = vx - vn * nx;
      const vty = vy - vn * ny;
      const vt = Math.hypot(vtx, vty);
      let dvx = -vn * nx;
      let dvy = -vn * ny;
      if (vt > 1e-6) {
        const f = Math.min((world.muDynamic * c.ln) / h, vt);
        dvx -= (vtx / vt) * f;
        dvy -= (vty / vt) * f;
      }
      const dv = Math.hypot(dvx, dvy);
      if (dv < 1e-9) return;
      const ux = dvx / dv;
      const uy = dvy / dv;
      const w = gen(b1, r1[0], r1[1], ux, uy) + gen(b2, r2[0], r2[1], ux, uy);
      if (w <= 0) return;
      const P = dv / w;
      pushV(b1, P * ux, P * uy, r1[0], r1[1]);
      pushV(b2, -P * ux, -P * uy, r2[0], r2[1]);
    }

    function substep(h) {
      for (const b of world.bodies) {
        b.px = b.x;
        b.py = b.y;
        b.pa = b.a;
        if (b.frozen) {
          b.vx = b.vy = b.w = 0;
          continue;
        }
        b.vy += world.gravity * h;
        if (b.lockRot) b.w = 0;
        b.x += b.vx * h;
        b.y += b.vy * h;
        b.a += b.w * h;
      }
      const contacts = detect();
      for (const g of world.grabs) solveGrab(g, h);
      for (const c of contacts) solveContact(c);
      for (const b of world.bodies) {
        if (b.frozen) continue;
        b.vx = (b.x - b.px) / h;
        b.vy = (b.y - b.py) / h;
        b.w = (b.a - b.pa) / h;
      }
      for (const c of contacts) velocities(c, h);
      // Snow is sticky and soft: things in contact slow down; held things don't swing about.
      const touching = new Set();
      for (const c of contacts) if (c.ln > 0) touching.add(c.b2).add(c.b1);
      for (const b of world.bodies) {
        if (b.frozen) continue;
        const k = b.held ? 7 : touching.has(b) ? 1.6 : 0.15;
        const kw = b.held ? 14 : touching.has(b) ? 2.4 : 0.3;
        b.vx *= Math.exp(-k * h);
        b.vy *= Math.exp(-(b.held ? k : 0.15) * h);
        b.w *= Math.exp(-kw * h);
      }
      return contacts;
    }

    // Advances by dt seconds in fixed steps of 1/60 s (each split into substeps).
    world.step = (dt) => {
      world.acc = Math.min(world.acc + dt, 1 / 15);
      const STEP = 1 / 60;
      let ran = false;
      while (world.acc >= STEP) {
        world.acc -= STEP;
        const h = STEP / world.substeps;
        // Two things resting on each other can be exactly touching in one substep and pressed together in the next,
        // so the step's contacts are everything that pushed in any of its substeps (one per pair of pieces).
        const touched = new Map();
        for (let i = 0; i < world.substeps; i++) {
          for (const c of substep(h)) {
            if (c.ln <= 0) continue;
            const key = `${c.b1 ? `${c.b1.id}.${c.b1.entries.indexOf(c.e1)}` : `w${c.n[0]},${c.n[1]}`}/${c.b2.id}.${c.b2.entries.indexOf(c.e2)}`;
            touched.set(key, c);
          }
        }
        world.contacts = [...touched.values()];
        ran = true;
      }
      return ran;
    };

    // ---- holding things with the mouse: a soft spring from a point on the body to the pointer ----
    world.grab = (body, x, y, compliance = 6e-4) => {
      const [lx, ly] = toLocal(body, x, y);
      const g = { body, lx, ly, tx: x, ty: y, compliance };
      world.grabs.push(g);
      body.held = true;
      return g;
    };
    world.moveGrab = (g, x, y) => {
      g.tx = x;
      g.ty = y;
    };
    world.release = (g) => {
      world.grabs = world.grabs.filter((x) => x !== g);
      if (!world.grabs.some((x) => x.body === g.body)) g.body.held = false;
    };

    // ---- gluing and pulling apart ----
    world.piecesOf = (b) => b.entries.map((e) => ({ piece: e.piece, ...poseOf(b, e) }));

    // guest's pieces join host (where they are now); the host keeps its angle and its motion.
    world.merge = (host, guest) => {
      if (host === guest) return host;
      const items = [...world.piecesOf(host), ...world.piecesOf(guest)];
      const vx = (host.vx * host.m + guest.vx * guest.m) / (host.m + guest.m);
      const vy = (host.vy * host.m + guest.vy * guest.m) / (host.m + guest.m);
      compose(host, items, host.a);
      host.vx = vx;
      host.vy = vy;
      for (const g of world.grabs) if (g.body === guest) world.release(g);
      world.remove(guest);
      return host;
    };

    // One piece comes off as a body of its own, moving the way that point of the old body was moving.
    world.detach = (body, piece) => {
      const all = world.piecesOf(body);
      const mine = all.find((p) => p.piece === piece);
      if (!mine) return null;
      const vAt = (x, y) => [body.vx - body.w * (y - body.y), body.vy + body.w * (x - body.x)];
      const nb = newBody([mine], mine.a);
      [nb.vx, nb.vy] = vAt(nb.x, nb.y);
      nb.w = body.w;
      const rest = all.filter((p) => p.piece !== piece);
      if (!rest.length) {
        world.remove(body);
      } else {
        const keep = { vx: body.vx, vy: body.vy, w: body.w };
        compose(body, rest, body.a);
        Object.assign(body, keep);
        // grabs on the old body keep their world point
      }
      world.add(nb);
      return nb;
    };

    // A piece's world pose, and the body it's in.
    world.find = (piece) => {
      for (const b of world.bodies) for (const e of b.entries) if (e.piece === piece) return { body: b, ...poseOf(b, e) };
      return null;
    };

    // Recomputes a body's mass after one of its pieces changed (a ball grew, a foot was added).
    world.refresh = (body) => {
      const keep = { vx: body.vx, vy: body.vy, w: body.w };
      compose(body, world.piecesOf(body), body.a);
      Object.assign(body, keep);
      return body;
    };

    world.speed = (b) => Math.hypot(b.vx, b.vy);
    return world;
  }

  return { createWorld, newBody, ball, part, setBallRadius, flatten, unflatten, massOf, worldShapes, poseOf, rot, closestOnSeg };
})();

if (typeof module !== 'undefined') module.exports = SnowPhysics;
