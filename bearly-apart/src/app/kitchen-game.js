// One bake on the kitchen window's canvas: the stations (dough, oven, shape, decorate, serve), the controls beside the
// canvas (a Next line on top), the pointer, and the KitchenMatch both windows hold. Drawn with CookieArt (cookie-art.js)
// in KitchenScene's room (kitchen-scene.js). The game moves you on by itself when the next step is plain: to the oven
// after the sixth cut, to Shape when a tray comes out, and on from Shape when its cookies are done or have cooled.
//
// My moves go through the match first (match.mine / match.ovenAsk) and, in a bake with them, out over the link; their
// moves and the referee's oven answers come in through receive(). In practice there's no link and this window is the
// referee. kitchen.js owns the link, the cards and the judging; this file only plays.
// Window globals: el, toast (app.js), KitchenRules, KitchenMatch, KitchenScene, CookieArt, CookieShapes.
class KitchenGame {
  constructor({ canvas, controls, match, names = {}, link = null, onChange = () => {}, onAllServed = () => {} }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.controls = controls;
    this.m = match;
    this.me = match.me;
    this.them = match.players.find((p) => p !== this.me) || null;
    this.names = names;
    this.link = link;
    this.onChange = onChange;
    this.onAllServed = onAllServed;
    this.station = 'dough';
    this.cutter = 'round';
    this.tool = 'icing';
    this.color = 'white';
    this.width = 's';
    this.topping = 'sprinkles';
    this.pick = 0;
    this.sticker = 'heart'; // the sticker the next click on the box's rim puts on
    this.stroke = null; // the icing being piped right now (512-box points), until the pointer lets go
    this.shapeTray = 0; // the tray on the Shape view
    this.held = null; // the cutter in hand on the Shape view
    this.swirl = null; // swirling it round a cookie: { i, tray, cx, cy, size, last: [x, y] in its 512 box, acc }
    this.shakeUntil = 0; // the wrong cutter wobbles until then (shared clock)
    this.hover = null; // where the pointer is on the canvas (scene units), for the cutter and the sticker preview
    this.down = false; // the pointer is held on the canvas
    this.pendingGo = null; // a station change waiting for the pointer to come up
    this.hits = []; // the buttons drawn on the canvas this frame: [{ x, y, w, h, fn }]
    this.rang = new Set(); // the bakes the bell has rung for (`tray:since`)
    this.seenOut = match.counters[match.me].trays.map((t) => t.out); // when each of my trays last came out, as seen
    this.wantNext = false; // a tray came out: go where nextStep says, once no other tray of mine is golden in the oven
    this.ui = null; // the controls' Next line and oven lines, updated in place
    this.shownKey = '';
    this.raf = 0;
    this.done = false;
    this.ended = false;
    this.customer = new Image();
    this.customer.src = `ba://asset/tree%2Fitems%2F${encodeURIComponent(match.order.customer)}.png`;
    this.onDown = (e) => this.pointer(e, 'down');
    this.onMove = (e) => this.pointer(e, 'move');
    this.onUp = (e) => this.pointer(e, 'up');
    this.onLeave = () => {
      this.hover = null;
    };
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerleave', this.onLeave);
    window.addEventListener('pointerup', this.onUp);
  }

  static get W() {
    return 1000;
  }
  static get H() {
    return 640;
  }

  // The shared clock in seconds: the host's over the link, this computer's in practice.
  now() {
    return this.link ? this.link.now() : (performance.timeOrigin + performance.now()) / 1000;
  }

  start() {
    this.renderControls();
    const frame = () => {
      if (this.done) return;
      if (this.started()) this.tick(this.now());
      this.draw();
      this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }

  stop() {
    this.done = true;
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerleave', this.onLeave);
    window.removeEventListener('pointerup', this.onUp);
    this.canvas.style.cursor = '';
    this.controls.replaceChildren();
  }

  started() {
    return this.now() >= this.m.start;
  }

  served() {
    return this.m.counters[this.me].served !== null;
  }

  // ---------- moves ----------

  send(msg) {
    if (msg && this.link) this.link.send(msg);
  }

  // One of my counter moves. Returns whether it was allowed.
  move(op) {
    if (!this.started() || this.served()) return false;
    const msg = this.m.mine(op, this.now());
    if (!msg) return false;
    this.send(msg);
    this.changed(op.k === 'scoot');
    // all six cut: off to the oven
    if (op.k === 'cut' && this.m.counters[this.me].cookies.length === KitchenRules.COUNT)
      setTimeout(() => {
        if (!this.done && this.station === 'dough') this.goTo('oven');
      }, 500);
    return true;
  }

  oven(k, tray) {
    if (!this.started() || this.served()) return;
    const msg = this.m.ovenAsk(k, tray, this.now());
    if (!msg) {
      if (k !== 'in' || typeof toast !== 'function') return;
      const tr = this.m.counters[this.me].trays[tray];
      const set = tr.out !== null && this.m.warmLeft(this.me, tray, this.now()) <= 0;
      toast(set ? 'Those have cooled and set, so they stay out.' : this.m.oven.includes(null) ? 'That tray can’t go in.' : 'The oven is full. Wait for a slot!');
      return;
    }
    this.send(msg);
    this.changed();
  }

  // From the link: their moves, and (on the referee) their oven asks, answered at once.
  receive(msg) {
    const reply = this.m.receive(msg, this.now());
    this.send(reply);
    if (msg?.t === 'oven-no' && msg.who === this.me && typeof toast === 'function') toast('The oven filled up first. Try again in a moment!');
    this.changed(true);
  }

  // After a move. light: only the words in the controls change (their layout is rebuilt only if controlsKey says so):
  // the other baker's moves and my scooting come many times a second, and a rebuild under the pointer eats a click.
  changed(light = false) {
    if (light) this.syncControls(this.now());
    else this.renderControls();
    this.onChange();
    if (!this.ended && this.m.allServed()) {
      this.ended = true;
      this.onAllServed();
    }
  }

  serve() {
    if (!this.m.counters[this.me].cookies.length) return toast?.('Cut some cookies first!');
    if (!this.m.canServe(this.me)) return toast?.('Take your trays out of the oven first.');
    this.move({ k: 'serve', at: this.now() });
  }

  // ---------- the controls under the canvas ----------

  renderControls() {
    if (this.done) return;
    const c = this.m.counters[this.me];
    const now = this.now();
    const chip = (label, on, fn, title = '') => el('button', { type: 'button', className: `tr-chip${on ? ' on' : ''}`, textContent: label, title, onclick: fn });
    const btn = (label, fn, { disabled = false, ghost = false } = {}) => el('button', { type: 'button', className: ghost ? 'ghost' : '', textContent: label, disabled, onclick: fn });
    const row = (...kids) => el('div', { className: 'kt-row' }, ...kids);
    const label = (text) => el('span', { className: 'kt-label', textContent: text });
    const set = (k, v) => () => {
      this[k] = v;
      this.renderControls();
    };
    this.ui = { next: el('span', { textContent: this.nextSay(now) }), oven: [] };
    const parts = [el('div', { className: 'kt-next' }, el('b', { textContent: 'Next: ' }), this.ui.next)];
    const shapeable = this.shapeable(now);
    const stations = { dough: '🥣 Dough', oven: '🔥 Oven', ...(shapeable.length ? { shape: '✋ Shape' } : {}), decorate: '🎨 Decorate', serve: '📦 Serve' };
    const tabs = row(...Object.entries(stations).map(([k, v]) => chip(v, this.station === k, () => (k === 'shape' ? this.goTo('shape', shapeable[0]) : this.goTo(k)))));
    tabs.classList.add('kt-stations');
    parts.push(tabs);
    // a tray of mine in the oven can't go unnoticed: on every other station, its timer and a Take out button
    if (!this.served() && this.station !== 'oven') {
      c.trays.forEach((t, i) => {
        if (t.slot < 0 && !t.pending) return;
        if (t.slot < 0) return parts.push(row(label(`🔥 Tray ${i + 1}: waiting for an oven slot…`)));
        this.ui.oven[i] = label(this.ovenLine(i, now));
        parts.push(row(this.ui.oven[i], btn('Take out', () => this.oven('out', i), { disabled: t.pending })));
      });
    }
    if (this.served()) {
      // the Next line says it
    } else if (this.station === 'dough') {
      parts.push(row(label('Dough'), ...KitchenRules.DOUGHS.map((d) => chip(`${d.emoji} ${d.name}`, c.dough === d.id, () => this.move({ k: 'dough', dough: d.id })))));
      parts.push(row(label('Cutter'), ...CookieShapes.NAMES.map((s) => chip(s, this.cutter === s, set('cutter', s)))));
      parts.push(row(label(c.dough ? `${c.cookies.length} of ${KitchenRules.COUNT} cut. Click the dough to cut one.` : 'Pick a dough first.'), btn('Undo cut', () => this.move({ k: 'uncut' }), { ghost: true, disabled: !c.cookies.length })));
    } else if (this.station === 'oven') {
      const B = KitchenRules.BAKE;
      parts.push(row(label(`A tray turns golden in about ${Math.round(B.UNDER * B.SEC)} s and stays golden for about ${Math.round((B.GOLDEN_HI - B.UNDER) * B.AFTER_SEC)} s more, so take it out any time once its ring turns gold. The buttons are on the oven.`)));
    } else if (this.station === 'shape') {
      parts.push(row(label(`Pick up the cutter that matches a cookie, then hold it down on the cookie and swirl in circles. About three turns pull the edge back in. It only works while they’re warm, for ${KitchenRules.WARM_SEC} s after they come out.`)));
    } else if (this.station === 'decorate') {
      parts.push(row(label('Tool'), chip('Icing', this.tool === 'icing', set('tool', 'icing')), chip('Flood', this.tool === 'flood', set('tool', 'flood')), chip('Toppings', this.tool === 'top', set('tool', 'top'))));
      if (this.tool === 'top') {
        parts.push(row(...Object.entries(KitchenRules.TOPPINGS).map(([k, t]) => chip(t.emoji, this.topping === k, set('topping', k), t.name))));
      } else {
        const swatch = (k) => {
          const b = chip('', this.color === k, set('color', k), k);
          b.classList.add('kt-swatch');
          b.style.setProperty('--sw', KitchenRules.ICING[k]);
          return b;
        };
        parts.push(row(...Object.keys(KitchenRules.ICING).map(swatch), ...(this.tool === 'icing' ? [chip('Thin', this.width === 's', set('width', 's')), chip('Thick', this.width === 'm', set('width', 'm'))] : [btn('No flood', () => this.move({ k: 'flood', i: this.pick, color: null }), { ghost: true })])));
      }
      parts.push(row(btn('Undo', () => this.move({ k: 'undo', i: this.pick }), { ghost: true }), btn('Clear this cookie', () => this.move({ k: 'clear', i: this.pick }), { ghost: true })));
    } else {
      this.serveControls(parts, { chip, btn, row, label, set });
    }
    this.controls.replaceChildren(...parts);
    this.shownKey = this.controlsKey(now);
  }

  // What the Next line says.
  nextSay(now) {
    if (this.served()) return this.m.allServed() ? 'Both boxes are in. The customer is tasting…' : this.them ? `Served! Waiting for ${this.names.them || 'them'}…` : 'Served! The customer is tasting…';
    return this.m.nextStep(this.me, now).say;
  }

  // One of my trays in the oven, as a line in the controls.
  ovenLine(i, now) {
    return `🔥 Tray ${i + 1}: ${KitchenGame.ringText(this.m.trayNow(this.me, i, now).bake)}`;
  }

  // What decides the controls' layout (the words in it update in place, every frame).
  controlsKey(now) {
    const c = this.m.counters[this.me];
    return [this.station, this.served(), this.m.allServed(), this.shapeable(now).join(','), c.trays.map((t) => `${t.slot}:${t.pending}`).join(','), c.cookies.length, c.dough].join('|');
  }

  syncControls(now) {
    if (this.controlsKey(now) !== this.shownKey) return this.renderControls();
    const say = this.nextSay(now);
    if (this.ui && this.ui.next.textContent !== say) this.ui.next.textContent = say;
    this.ui?.oven.forEach((lab, i) => {
      const s = lab && this.ovenLine(i, now);
      if (lab && lab.textContent !== s) lab.textContent = s;
    });
  }

  // My trays that are warm and still have a cookie to scoot back into shape.
  shapeable(now) {
    const c = this.m.counters[this.me];
    return c.trays
      .map((t, i) => i)
      .filter((i) => this.m.warmLeft(this.me, i, now) > 0 && c.cookies.some((k, j) => this.m.trayOf(j) === i && c.trays[i].spread - k.pull > 0));
  }

  // Move to a station (and, for Shape, a tray), but never in the middle of a drag: then once the pointer is up.
  goTo(station, tray) {
    if (this.down) {
      this.pendingGo = { station, tray };
      return;
    }
    this.pendingGo = null;
    if (station === 'shape' && Number.isInteger(tray)) this.shapeTray = tray;
    if (this.station !== station) this.swirl = null;
    this.station = station;
    this.renderControls();
  }

  // Every frame: the bell when a tray of mine turns golden, Shape when one comes out, and on from Shape when its
  // cookies are done or have cooled.
  tick(now) {
    const c = this.m.counters[this.me];
    if (!this.served()) {
      c.trays.forEach((t, i) => {
        if (t.slot >= 0) {
          const key = `${i}:${t.since}`;
          if (!this.rang.has(key) && this.m.trayNow(this.me, i, now).bake >= KitchenRules.BAKE.UNDER) {
            this.rang.add(key);
            KitchenScene.chime();
          }
        } else if (t.out !== null && t.out !== this.seenOut[i]) {
          this.seenOut[i] = t.out;
          this.wantNext = true;
        }
      });
      // a tray just came out: on to Shape (or back to the oven if it came out pale), once no other tray of mine is
      // golden in the oven (that one first)
      const hot = c.trays.some((t, i) => t.slot >= 0 && this.m.trayNow(this.me, i, now).bake >= KitchenRules.BAKE.UNDER);
      if (this.wantNext && !hot) {
        this.wantNext = false;
        const s = this.m.nextStep(this.me, now);
        this.goTo(s.station === 'dough' ? 'decorate' : s.station, s.tray);
      }
      if (this.station === 'shape' && !this.shapeable(now).length && !this.wantNext) {
        const s = this.m.nextStep(this.me, now);
        this.goTo(s.station === 'dough' ? 'decorate' : s.station, s.tray);
      }
    }
    this.syncControls(now);
  }

  // The Serve station's controls: dressing the box, then serving it.
  serveControls(parts, { chip, row, label, btn, set }) {
    const c = this.m.counters[this.me];
    // dress the box, then serve it
    const B = KitchenRules.BOX;
    const st = c.style;
    const pickRow = (name, list, key, none) => row(label(name), ...list.map((v) => chip(KitchenGame.words(v), st[key] === v, () => this.dress({ [key]: v }))), ...(none ? [chip(none, st[key] === null, () => this.dress({ [key]: null }))] : []));
    parts.push(row(label('Dress your box, then serve it.')));
    parts.push(pickRow('Box', B.colors, 'color'));
    parts.push(pickRow('Pattern', B.patterns, 'pattern'));
    parts.push(pickRow('Ribbon', B.ribbons, 'ribbon', 'No ribbon'));
    parts.push(pickRow('Bow', B.bows, 'bow'));
    parts.push(pickRow('Cups', B.liners, 'liner'));
    parts.push(row(label('Note'), ...Object.entries(B.notes).map(([id, text]) => chip(text, st.note === id, () => this.dress({ note: id }))), chip('No note', st.note === null, () => this.dress({ note: null }))));
    parts.push(row(label('Stickers'), ...B.stickers.map((k) => KitchenGame.stickerChip(chip(KitchenGame.words(k), this.sticker === k, set('sticker', k)), k))));
    parts.push(row(label(`The sticker follows your pointer: click the edge of the box to stick it on (${st.stickers.length} of ${B.MAX_STICKERS}). Click a sticker to take it off.`)));
    parts.push(row(label(`${c.cookies.length} of ${KitchenRules.COUNT} cookies in your box.`), btn('Serve the box', () => this.serve(), { disabled: !c.cookies.length || !this.m.canServe(this.me) })));
  }

  // A change to my box's dressing (the whole style goes over the link: it's small).
  dress(change) {
    this.move({ k: 'box', style: { ...this.m.counters[this.me].style, ...change } });
  }

  // Where my box sits on the Serve station.
  static get SERVE_BOX() {
    return { x: 150, y: 150, w: 700, h: 440 };
  }

  // How big a sticker is on my box at the Serve station: its scale for CookieArt.drawSticker, and its radius.
  static stickerScale() {
    const B = KitchenGame.SERVE_BOX;
    return Math.min(B.w / 900, B.h / 520) * CookieArt.STICKER_K;
  }

  // A click on the box at the Serve station: take a sticker off, or put the picked one on the rim.
  stickerClick(p) {
    const B = KitchenGame.SERVE_BOX;
    const u = (p.x - B.x) / B.w;
    const v = (p.y - B.y) / B.h;
    if (u < 0 || u > 1 || v < 0 || v > 1) return;
    const st = this.m.counters[this.me].style;
    const hit = st.stickers.findIndex((t) => Math.hypot((t.x - u) * B.w, (t.y - v) * B.h) < 34 * KitchenGame.stickerScale());
    if (hit >= 0) return this.dress({ stickers: st.stickers.filter((_, i) => i !== hit) });
    if (!KitchenRules.onRim(u, v)) return toast?.('Stickers go on the edge of the box.');
    if (st.stickers.length >= KitchenRules.BOX.MAX_STICKERS) return toast?.('Three stickers is plenty! Click one to take it off.');
    this.dress({ stickers: [...st.stickers, { kind: this.sticker, x: Math.round(u * 1000) / 1000, y: Math.round(v * 1000) / 1000 }] });
  }

  // ---------- pointer ----------

  toCanvas(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * KitchenGame.W, y: ((e.clientY - r.top) / r.height) * KitchenGame.H };
  }

  // The big cookie on the decorate station: centre and size on the canvas.
  static get BIG() {
    return { x: 330, y: 390, size: 470 };
  }

  toBox(p) {
    const B = KitchenGame.BIG;
    const k = 512 / B.size;
    return [Math.round((p.x - (B.x - B.size / 2)) * k), Math.round((p.y - (B.y - B.size / 2)) * k)];
  }

  pointer(e, kind) {
    if (this.done) return;
    const p = this.toCanvas(e);
    if (kind === 'up') {
      this.down = false;
      this.pointerUp();
      if (this.pendingGo) this.goTo(this.pendingGo.station, this.pendingGo.tray);
      return;
    }
    this.hover = p;
    if (kind === 'down') this.down = true;
    if (this.served() || !this.started()) return;
    if (kind === 'down') {
      const hit = this.hits.find((h) => p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h);
      if (hit) return hit.fn();
    }
    const c = this.m.counters[this.me];
    if (this.station === 'dough' && kind === 'down') {
      if (p.x < 40 || p.x > 560 || p.y < 160 || p.y > 620) return;
      if (!c.dough) return toast?.('Pick a dough first.');
      if (c.cookies.length >= KitchenRules.COUNT) return toast?.('That’s all six. Off to the oven!');
      this.move({ k: 'cut', shape: this.cutter, x: Math.round(p.x), y: Math.round(p.y) });
      return;
    }
    if (this.station === 'serve' && kind === 'down') return this.stickerClick(p);
    if (this.station === 'shape') return this.shapePointer(p, kind, e);
    if (this.station !== 'decorate') return;
    if (kind === 'down') {
      const thumb = this.thumbAt(p);
      if (thumb >= 0) {
        this.pick = thumb;
        this.stroke = null;
        return;
      }
      const cookie = c.cookies[this.pick];
      if (!cookie) return;
      if (!this.m.trayFree(this.me, this.m.trayOf(this.pick))) return toast?.('That one’s in the oven!');
      const [bx, by] = this.toBox(p);
      if (bx < -64 || bx > 576 || by < -64 || by > 576) return;
      if (this.tool === 'icing') {
        this.stroke = [[bx, by]];
        this.canvas.setPointerCapture?.(e.pointerId);
      } else if (this.tool === 'flood') {
        const spread = this.m.cookiesOf(this.me, this.now())[this.pick].spread;
        if (CookieShapes.inside(cookie.shape, bx, by, spread)) this.move({ k: 'flood', i: this.pick, color: this.color });
      } else {
        const kinds = KitchenRules.TOPPINGS[this.topping];
        const color = kinds.colors ? kinds.colors[Math.floor(Math.random() * kinds.colors.length)] : undefined;
        this.move({ k: 'top', i: this.pick, top: { kind: this.topping, x: bx, y: by, rot: Math.round((Math.random() * 2 - 1) * 100) / 100, ...(color ? { color } : {}) } });
      }
      return;
    }
    if (!this.stroke) return;
    const [bx, by] = this.toBox(p);
    const last = this.stroke[this.stroke.length - 1];
    if (Math.hypot(bx - last[0], by - last[1]) >= 3) this.stroke.push([Math.max(-64, Math.min(576, bx)), Math.max(-64, Math.min(576, by))]);
  }

  // The pointer let go: finish the icing line being piped, or send what's left of a swirl.
  pointerUp() {
    if (this.stroke) {
      const pts = this.stroke;
      this.stroke = null;
      this.move({ k: 'ice', i: this.pick, stroke: { color: this.color, width: this.width, pts } });
    }
    if (this.swirl) {
      const { i, acc } = this.swirl;
      this.swirl = null;
      if (acc > 0.005) this.scoot(i, acc);
    }
  }

  // The Shape view's rows: every warm tray of mine (one row, or two smaller ones), else the last one shaped.
  shapeRows(now) {
    const c = this.m.counters[this.me];
    let trays = c.trays.map((_, i) => i).filter((i) => this.m.warmLeft(this.me, i, now) > 0 && c.cookies.some((_, j) => this.m.trayOf(j) === i));
    if (!trays.length) trays = [this.shapeTray];
    const one = trays.length === 1;
    return trays.map((tray, r) => ({ tray, y: one ? 400 : 292 + r * 210, size: one ? 165 : 140, xs: [300, 470, 640] }));
  }

  static rackSpot(n) {
    return { x: 816 + (n % 2) * 112, y: 232 + Math.floor(n / 2) * 100 };
  }

  // A point on the canvas in a cookie's 512 box, the cookie drawn at (cx, cy) at this size.
  static inBox(p, { cx, cy, size }) {
    const k = 512 / size;
    return [(p.x - (cx - size / 2)) * k, (p.y - (cy - size / 2)) * k];
  }

  scoot(i, amt) {
    return this.move({ k: 'scoot', i, cutter: this.held, amt: Math.min(KitchenRules.SCOOT.STEP, amt), at: this.now() });
  }

  // The Shape view: press on a cookie with its cutter and swirl in circles; each bit of a turn pulls its edge in.
  shapePointer(p, kind, e) {
    const now = this.now();
    if (kind === 'down') {
      let spot = null;
      for (const row of this.shapeRows(now))
        row.xs.forEach((x, j) => {
          if (Math.hypot(p.x - x, p.y - row.y) < row.size * 0.62) spot = { i: row.tray * KitchenRules.PER_TRAY + j, tray: row.tray, cx: x, cy: row.y, size: row.size };
        });
      const cookie = spot && this.m.counters[this.me].cookies[spot.i];
      if (!cookie) return;
      if (!this.held) return toast?.('Pick up a cutter from the rack first.');
      if (this.m.warmLeft(this.me, spot.tray, now) <= 0) return toast?.('These have cooled and set.');
      if (this.held !== cookie.shape) {
        this.shakeUntil = now + 0.45;
        return toast?.(`That’s the ${this.held} cutter. This one needs the ${cookie.shape} cutter.`);
      }
      this.swirl = { ...spot, last: KitchenGame.inBox(p, spot), acc: 0 };
      this.canvas.setPointerCapture?.(e.pointerId);
      return;
    }
    if (!this.swirl) return;
    const cur = KitchenGame.inBox(p, this.swirl);
    this.swirl.acc += (KitchenRules.sweep(...this.swirl.last, ...cur) / (2 * Math.PI)) * KitchenRules.SCOOT.PER_TURN;
    this.swirl.last = cur;
    while (this.swirl && this.swirl.acc >= KitchenRules.SCOOT.STEP) {
      this.swirl.acc -= KitchenRules.SCOOT.STEP;
      if (!this.scoot(this.swirl.i, KitchenRules.SCOOT.STEP)) this.swirl = null;
    }
  }

  // The six thumbnails beside the big cookie: which one is under p (-1 for none).
  thumbAt(p) {
    for (let i = 0; i < KitchenRules.COUNT; i++) {
      const t = this.thumb(i);
      if (Math.abs(p.x - t.x) < t.size / 2 && Math.abs(p.y - t.y) < t.size / 2) return i;
    }
    return -1;
  }

  thumb(i) {
    return { x: 700 + (i % 3) * 100, y: 250 + Math.floor(i / 3) * 110, size: 92 };
  }

  // ---------- drawing ----------

  fit() {
    KitchenGame.fitCanvas(this.canvas);
  }

  draw() {
    this.fit();
    const ctx = this.ctx;
    const now = this.now();
    ctx.clearRect(0, 0, KitchenGame.W, KitchenGame.H);
    KitchenScene.drawRoom(ctx);
    this.hits = [];
    this.drawCustomer(ctx, now);
    this.drawPeek(ctx, now);
    const station = this.served() ? 'serve' : this.station;
    if (station === 'dough') this.drawDough(ctx, now);
    else if (station === 'oven') this.drawOven(ctx, now);
    else if (station === 'shape') this.drawShape(ctx, now);
    else if (station === 'decorate') this.drawDecorate(ctx, now);
    else this.drawServe(ctx, now);
    // the held cutter stands in for the pointer
    const cursor = station === 'shape' && this.held && this.hover ? 'none' : '';
    if (this.canvas.style.cursor !== cursor) this.canvas.style.cursor = cursor;
    if (!this.started()) {
      const left = Math.ceil(this.m.start - now);
      ctx.fillStyle = 'rgba(74,37,31,0.45)';
      ctx.fillRect(0, 0, KitchenGame.W, KitchenGame.H);
      ctx.fillStyle = '#fff';
      ctx.font = '800 96px ui-rounded, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(Math.max(1, left)), KitchenGame.W / 2, KitchenGame.H / 2 + 30);
    }
  }

  text(ctx, s, x, y, { size = 16, weight = 700, color = '#4a251f', align = 'left', max = 0, tag = false } = {}) {
    ctx.font = `${weight} ${size}px ui-rounded, system-ui, sans-serif`;
    ctx.textAlign = align;
    if (tag) {
      // a light tag behind words on the counter, so they read on any room's counter
      const w = ctx.measureText(s).width;
      const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
      ctx.fillStyle = 'rgba(255,248,238,0.92)';
      ctx.strokeStyle = 'rgba(74,37,31,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x0 - 8, y - size * 0.95, w + 16, size * 1.35, 8);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = color;
    if (!max) return ctx.fillText(s, x, y);
    // wrap on spaces
    let line = '';
    let yy = y;
    for (const w of String(s).split(' ')) {
      const next = line ? `${line} ${w}` : w;
      if (ctx.measureText(next).width > max && line) {
        ctx.fillText(line, x, yy);
        line = w;
        yy += size * 1.25;
      } else line = next;
    }
    ctx.fillText(line, x, yy);
  }

  drawCustomer(ctx, now) {
    const img = this.customer;
    if (img.complete && img.naturalWidth) {
      const k = Math.min(110 / img.naturalWidth, 120 / img.naturalHeight);
      ctx.drawImage(img, 20 + (110 - img.naturalWidth * k) / 2, 10 + (120 - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
    }
    // the ticket
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#4a251f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(145, 14, 480, 86, 14);
    ctx.fill();
    ctx.stroke();
    this.text(ctx, this.m.order.line, 160, 42, { size: 17, max: 450 });
    // patience
    const waited = Math.max(0, now - this.m.start);
    const f = Math.min(1, waited / KitchenRules.PATIENCE_SEC);
    ctx.fillStyle = '#f3e2cc';
    ctx.fillRect(145, 110, 480, 12);
    ctx.fillStyle = f < 0.7 ? '#8FD3B6' : f < 1 ? '#F2C14E' : '#D9534F';
    ctx.fillRect(145, 110, 480 * (1 - f) || 6, 12);
    ctx.strokeRect(145, 110, 480, 12);
  }

  drawPeek(ctx, now) {
    const x0 = 650;
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#4a251f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x0, 14, 336, 112, 14);
    ctx.fill();
    ctx.stroke();
    if (!this.them) {
      this.text(ctx, 'Practice: just you and the customer', x0 + 168, 76, { size: 15, align: 'center' });
      return;
    }
    const c = this.m.counters[this.them];
    const name = this.names.them || 'Them';
    this.text(ctx, `${name}’s counter${c.served !== null ? ' · served ✓' : ''}`, x0 + 14, 36, { size: 14 });
    const cs = this.m.cookiesOf(this.them, now);
    // once they've started dressing their box (or served it), the peek shows the box
    if (c.served !== null || JSON.stringify(c.style) !== JSON.stringify(KitchenRules.DEFAULT_STYLE)) {
      CookieArt.drawBox(ctx, cs, { x: x0 + 98, y: 44, w: 140, h: 76, style: c.style });
      return;
    }
    for (let i = 0; i < KitchenRules.COUNT; i++) {
      const cx = x0 + 34 + i * 54;
      if (cs[i]) CookieArt.drawCookie(ctx, cs[i], { x: cx, y: 82, size: 46 });
      else {
        ctx.strokeStyle = '#e6d3bd';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(cx, 82, 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  drawTray(ctx, who, tray, x, y, w, h, now) {
    ctx.fillStyle = '#CBD3DD';
    ctx.strokeStyle = '#4a251f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
    const cs = this.m.cookiesOf(who, now);
    const size = Math.min(w / 3.3, h * 0.85);
    for (let j = 0; j < KitchenRules.PER_TRAY; j++) {
      const i = tray * KitchenRules.PER_TRAY + j;
      if (cs[i]) CookieArt.drawCookie(ctx, cs[i], { x: x + (w / 3) * (j + 0.5), y: y + h / 2, size });
    }
  }

  drawDough(ctx, now) {
    const c = this.m.counters[this.me];
    ctx.fillStyle = c.dough && CookieArt.doughColor ? CookieArt.doughColor(c.dough, 0) : '#f3e7d6';
    ctx.strokeStyle = '#4a251f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(40, 160, 520, 460, 40);
    ctx.fill();
    ctx.stroke();
    if (!c.dough) this.text(ctx, 'Pick a dough below', 300, 395, { size: 22, align: 'center' });
    // where each cookie was cut
    ctx.save();
    ctx.globalAlpha = 0.35;
    for (const k of c.cookies) CookieArt.drawCookie(ctx, { ...k, bake: 0, spread: 0, icing: [], toppings: [], flood: null }, { x: k.x, y: k.y, size: 110 });
    ctx.restore();
    this.drawTray(ctx, this.me, 0, 600, 190, 370, 180, now);
    this.drawTray(ctx, this.me, 1, 600, 410, 370, 180, now);
    this.text(ctx, 'Tray 1', 610, 180, { size: 14, tag: true });
    this.text(ctx, 'Tray 2', 610, 400, { size: 14, tag: true });
  }

  // A button on the canvas, remembered for clicks this frame. Disabled ones say why when clicked (why).
  hit(ctx, rect, label, fn, { primary = false, disabled = false, why = '' } = {}) {
    KitchenScene.button(ctx, rect, label, { primary, disabled });
    this.hits.push({ ...rect, fn: disabled ? () => why && toast?.(why) : fn });
  }

  drawOven(ctx, now) {
    const c = this.m.counters[this.me];
    const level = (s) => s && KitchenRules.bakeLevel(this.m.trayNow(s.who, s.tray, now).bake);
    KitchenScene.drawOven(ctx, { glow: this.m.oven.map((s) => !!s && s.who === this.me && level(s) === 'golden'), t: now });
    this.m.oven.forEach((s, i) => {
      const r = KitchenScene.slotRect(i);
      if (!s) {
        this.text(ctx, 'Empty', r.x + r.w / 2, r.y + r.h / 2 + 6, { size: 20, color: '#f3e2cc', align: 'center' });
        return;
      }
      const mine = s.who === this.me;
      this.text(ctx, `${mine ? 'Yours' : this.names.them || 'Theirs'} · tray ${s.tray + 1}`, r.x + 14, r.y + 26, { size: 15, color: '#f3e2cc' });
      this.drawTray(ctx, s.who, s.tray, r.x + 12, r.y + r.h - 122, r.w - 24, 100, now);
      KitchenScene.ring(ctx, r.x + r.w - 44, r.y + 46, 36, this.m.trayNow(s.who, s.tray, now).bake);
      if (mine) {
        const tr = c.trays[s.tray];
        const lv = level(s);
        this.hit(ctx, { x: r.x + r.w / 2 - 75, y: r.y + r.h + 20, w: 150, h: 40 }, tr.pending ? 'Waiting…' : 'Take out', () => this.oven('out', s.tray), { primary: lv !== 'raw' && lv !== 'under', disabled: tr.pending });
      }
    });
    // my trays on the counter, beside the oven
    c.trays.forEach((t, i) => {
      const y = 160 + i * 232;
      const n = c.cookies.filter((_, j) => this.m.trayOf(j) === i).length;
      if (t.slot >= 0) {
        this.text(ctx, `Tray ${i + 1} is in the oven`, 832, y + 90, { size: 17, align: 'center', tag: true });
        return;
      }
      const warm = this.m.warmLeft(this.me, i, now);
      const set = t.out !== null && warm <= 0;
      const state = !n ? 'empty' : t.pending ? 'waiting for a slot…' : t.bake === 0 ? 'ready to bake' : set ? `${KitchenRules.bakeLevel(t.bake)}, cooled` : `${KitchenRules.bakeLevel(t.bake)}, warm`;
      this.text(ctx, `Tray ${i + 1} · ${state}`, 690, y + 14, { size: 15, tag: true });
      this.drawTray(ctx, this.me, i, 686, y + 26, 292, 116, now);
      if (n) this.hit(ctx, { x: 757, y: y + 156, w: 150, h: 40 }, t.pending ? 'Waiting…' : 'Put in', () => this.oven('in', i), { primary: t.bake === 0, disabled: t.pending || set, why: set ? 'Those have cooled and set, so they stay out.' : '' });
    });
  }

  // The Shape view: the warm trays' cookies big on a baking sheet, steam while they're warm, how warm each tray still
  // is, and the rack of cutters.
  drawShape(ctx, now) {
    const cs = this.m.cookiesOf(this.me, now);
    const rows = this.shapeRows(now);
    ctx.fillStyle = 'rgba(74,37,31,0.25)';
    ctx.beginPath();
    ctx.roundRect(46, 168, 700, 462, 26);
    ctx.fill();
    ctx.fillStyle = '#CBD3DD';
    ctx.beginPath();
    ctx.roundRect(40, 160, 700, 462, 26);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#4a251f';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(56, 176, 668, 430, 18);
    ctx.stroke();
    for (const row of rows) {
      const warm = this.m.warmLeft(this.me, row.tray, now);
      const f = warm / KitchenRules.WARM_SEC;
      // how warm this tray still is: a bar that runs down
      this.text(ctx, `Tray ${row.tray + 1}`, 112, row.y - 62, { size: 17, align: 'center' });
      this.text(ctx, warm > 0 ? `warm ${Math.ceil(warm)} s` : 'set', 112, row.y + 80, { size: 15, align: 'center', color: warm > 0 ? '#A8322D' : '#4a251f' });
      const [bx, by, bw, bh] = [98, row.y - 50, 28, 110];
      ctx.fillStyle = '#f3e2cc';
      ctx.fillRect(bx, by, bw, bh);
      const g = ctx.createLinearGradient(0, by + bh, 0, by);
      g.addColorStop(0, '#F2C14E');
      g.addColorStop(1, '#D9534F');
      ctx.fillStyle = g;
      ctx.fillRect(bx, by + bh * (1 - f), bw, bh * f);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#4a251f';
      ctx.strokeRect(bx, by, bw, bh);
      row.xs.forEach((x, j) => {
        const cookie = cs[row.tray * KitchenRules.PER_TRAY + j];
        if (!cookie) return;
        CookieArt.drawCookie(ctx, cookie, { x, y: row.y, size: row.size });
        KitchenScene.steam(ctx, x, row.y, row.size, now, f);
        if (cookie.spread <= 0.001) {
          // back in shape
          ctx.fillStyle = '#3F7D5C';
          ctx.beginPath();
          ctx.arc(x + row.size * 0.4, row.y - row.size * 0.36, 15, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#4a251f';
          ctx.stroke();
          this.text(ctx, '✓', x + row.size * 0.4, row.y - row.size * 0.36 + 6, { size: 17, weight: 900, align: 'center', color: '#fff' });
        }
      });
      if (warm <= 0) this.text(ctx, 'These have set', 470, row.y + 8, { size: 24, align: 'center', color: '#D9534F' });
    }
    // the rack of cutters
    ctx.fillStyle = '#C99E68';
    ctx.beginPath();
    ctx.roundRect(758, 158, 228, 470, 20);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#4a251f';
    ctx.stroke();
    this.text(ctx, 'Cutters', 872, 186, { size: 16, align: 'center' });
    CookieShapes.NAMES.forEach((shape, n) => {
      const { x, y } = KitchenGame.rackSpot(n);
      if (this.held === shape) {
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = 'rgba(74,37,31,0.5)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x - 46, y - 44, 92, 88);
        ctx.setLineDash([]);
      } else KitchenScene.drawCutter(ctx, shape, x, y - 6, 74);
      this.text(ctx, shape, x, y + 44, { size: 12, align: 'center' });
      this.hits.push({ x: x - 52, y: y - 48, w: 104, h: 100, fn: () => (this.held = this.held === shape ? null : shape) });
    });
    // the cutter in hand: over the sheet it's cookie-sized, and while swirling it circles the cookie
    if (this.held && this.hover) {
      let { x, y } = this.hover;
      const near = rows.reduce((a, r) => (Math.abs(r.y - y) < Math.abs(a.y - y) ? r : a), rows[0]);
      let size = x < 750 ? near.size * 1.08 : 80;
      if (this.swirl) [x, y, size] = [this.swirl.cx + (x - this.swirl.cx) * 0.25, this.swirl.cy + (y - this.swirl.cy) * 0.25, this.swirl.size * 1.08];
      KitchenScene.drawCutter(ctx, this.held, x, y, size, { shake: Math.max(0, (this.shakeUntil - now) / 0.45), t: now });
    }
  }

  drawDecorate(ctx, now) {
    const cs = this.m.cookiesOf(this.me, now);
    const B = KitchenGame.BIG;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(B.x, B.y, B.size * 0.52, 0, Math.PI * 2);
    ctx.fill();
    const cookie = cs[this.pick];
    if (cookie) {
      const live = this.stroke ? { ...cookie, icing: [...cookie.icing, { color: this.color, width: this.width, pts: this.stroke }] } : cookie;
      CookieArt.drawCookie(ctx, live, { x: B.x, y: B.y, size: B.size });
      if (!this.m.trayFree(this.me, this.m.trayOf(this.pick))) this.text(ctx, 'In the oven', B.x, B.y, { size: 26, align: 'center', color: '#D9534F' });
    } else this.text(ctx, 'Cut some cookies first', B.x, B.y, { size: 22, align: 'center' });
    for (let i = 0; i < KitchenRules.COUNT; i++) {
      const t = this.thumb(i);
      ctx.fillStyle = i === this.pick ? '#F6B5C1' : '#fff';
      ctx.strokeStyle = '#4a251f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(t.x - t.size / 2, t.y - t.size / 2, t.size, t.size, 12);
      ctx.fill();
      ctx.stroke();
      if (cs[i]) CookieArt.drawCookie(ctx, cs[i], { x: t.x, y: t.y, size: t.size * 0.86 });
    }
    this.text(ctx, 'Pick a cookie', 800, 186, { size: 14, align: 'center', tag: true });
  }

  drawServe(ctx, now) {
    const c = this.m.counters[this.me];
    const at = c.served !== null ? this.m.start + c.served : now;
    const B = KitchenGame.SERVE_BOX;
    CookieArt.drawBox(ctx, this.m.cookiesOf(this.me, at), { ...B, style: c.style });
    if (c.served !== null) {
      this.text(ctx, this.m.allServed() ? 'The customer is tasting…' : `Served! Waiting for ${this.names.them || 'them'}…`, 500, 622, { size: 20, align: 'center', tag: true });
      return;
    }
    // the picked sticker follows the pointer: clear where it can go, faint over the cups or with three on already
    const p = this.hover;
    if (p && p.x >= B.x && p.x <= B.x + B.w && p.y >= B.y && p.y <= B.y + B.h) {
      const fits = KitchenRules.onRim((p.x - B.x) / B.w, (p.y - B.y) / B.h) && c.style.stickers.length < KitchenRules.BOX.MAX_STICKERS;
      ctx.save();
      ctx.globalAlpha = fits ? 0.6 : 0.25;
      CookieArt.drawSticker(ctx, this.sticker, p.x, p.y, KitchenGame.stickerScale());
      ctx.restore();
    }
  }
}

// The canvas's pixels follow its size on screen times the screen's pixel ratio, so it's crisp in a window of any size;
// the drawing is always in the 1000 x 640 scene. Returns the context, set up for scene units.
KitchenGame.fitCanvas = (c) => {
  const r = c.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const W = r.width ? Math.round(r.width * dpr) : KitchenGame.W * 2;
  const H = r.height ? Math.round(r.height * dpr) : KitchenGame.H * 2;
  if (c.width !== W || c.height !== H) {
    c.width = W;
    c.height = H;
  }
  const ctx = c.getContext('2d');
  ctx.setTransform(W / KitchenGame.W, 0, 0, H / KitchenGame.H, 0, 0);
  return ctx;
};

// The picture the judge sees of one box, dressed (a PNG data URL, about 1024 x 600).
KitchenGame.boxPicture = (cookies, style) => {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 600;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#E9C9A3';
  ctx.fillRect(0, 0, c.width, c.height);
  CookieArt.drawBox(ctx, cookies, { x: 24, y: 24, w: 976, h: 552, style: style || KitchenRules.DEFAULT_STYLE });
  return c.toDataURL('image/png');
};

// An id as words on a chip ('seasons-eatings' → 'seasons eatings').
KitchenGame.words = (id) => String(id).replace(/-/g, ' ');
// A sticker chip shows the sticker itself, drawn, in front of its name.
KitchenGame.stickerChip = (chip, kind) => {
  const c = document.createElement('canvas');
  c.className = 'kt-sticker';
  c.width = 72;
  c.height = 72;
  const ctx = c.getContext('2d');
  ctx.scale(2, 2);
  CookieArt.drawSticker(ctx, kind, 18, 17, 0.47);
  chip.prepend(c);
  return chip;
};

// A tray's bake as a few words for the controls ('golden in 6 s', 'golden! Take it out').
KitchenGame.ringText = (bake) => {
  const B = KitchenRules.BAKE;
  if (bake < B.UNDER) return `golden in ${Math.max(1, Math.ceil((B.UNDER - bake) * B.SEC))} s`;
  return { golden: 'golden! Take it out', dark: 'getting dark! Take it out', burnt: 'burnt!' }[KitchenRules.bakeLevel(bake)];
};
