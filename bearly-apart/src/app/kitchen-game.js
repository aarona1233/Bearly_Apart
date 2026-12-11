// One bake on the Kitchen tab's canvas: the four stations (dough, oven, decorate, serve), the controls under the
// canvas, the pointer, and the KitchenMatch both windows hold. Drawn with CookieArt (cookie-art.js).
//
// My moves go through the match first (match.mine / match.ovenAsk) and, in a bake with them, out over the link; their
// moves and the referee's oven answers come in through receive(). In practice there's no link and this window is the
// referee. kitchen.js owns the link, the cards and the judging; this file only plays.
// Window globals: el, toast (app.js), KitchenRules, KitchenMatch, CookieArt, CookieShapes.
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
    this.raf = 0;
    this.done = false;
    this.ended = false;
    this.customer = new Image();
    this.customer.src = `ba://asset/tree%2Fitems%2F${encodeURIComponent(match.order.customer)}.png`;
    this.onDown = (e) => this.pointer(e, 'down');
    this.onMove = (e) => this.pointer(e, 'move');
    this.onUp = (e) => this.pointer(e, 'up');
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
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
    window.removeEventListener('pointerup', this.onUp);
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
    this.changed();
    return true;
  }

  oven(k, tray) {
    if (!this.started()) return;
    const msg = this.m.ovenAsk(k, tray, this.now());
    if (!msg) {
      if (k === 'in' && typeof toast === 'function') toast(this.m.oven.includes(null) ? 'That tray can’t go in.' : 'The oven is full. Wait for a slot!');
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
    this.changed();
  }

  changed() {
    this.renderControls();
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
    const chip = (label, on, fn, title = '') => el('button', { type: 'button', className: `tr-chip${on ? ' on' : ''}`, textContent: label, title, onclick: fn });
    const btn = (label, fn, { disabled = false, ghost = false } = {}) => el('button', { type: 'button', className: ghost ? 'ghost' : '', textContent: label, disabled, onclick: fn });
    const row = (...kids) => el('div', { className: 'kt-row' }, ...kids);
    const label = (text) => el('span', { className: 'kt-label', textContent: text });
    const set = (k, v) => () => {
      this[k] = v;
      this.renderControls();
    };
    const stations = { dough: '🥣 Dough', oven: '🔥 Oven', decorate: '🎨 Decorate', serve: '📦 Serve' };
    const tabs = row(...Object.entries(stations).map(([k, v]) => chip(v, this.station === k, set('station', k))));
    tabs.classList.add('kt-stations');
    const parts = [tabs];
    if (this.served()) {
      parts.push(row(label(this.m.allServed() ? 'Both boxes are in. The customer is tasting…' : `Served! Waiting for ${this.names.them || 'them'}…`)));
    } else if (this.station === 'dough') {
      parts.push(row(label('Dough'), ...KitchenRules.DOUGHS.map((d) => chip(`${d.emoji} ${d.name}`, c.dough === d.id, () => this.move({ k: 'dough', dough: d.id })))));
      parts.push(row(label('Cutter'), ...CookieShapes.NAMES.map((s) => chip(s, this.cutter === s, set('cutter', s)))));
      parts.push(row(label(c.dough ? `${c.cookies.length} of ${KitchenRules.COUNT} cut. Click the dough to cut one.` : 'Pick a dough first.'), btn('Undo cut', () => this.move({ k: 'uncut' }), { ghost: true, disabled: !c.cookies.length })));
    } else if (this.station === 'oven') {
      c.trays.forEach((t, i) => {
        const n = c.cookies.filter((_, j) => this.m.trayOf(j) === i).length;
        const now = this.m.trayNow(this.me, i, this.now());
        const state = t.pending ? 'waiting…' : t.slot >= 0 ? 'in the oven' : n ? KitchenRules.bakeLevel(now.bake) : 'empty';
        parts.push(
          row(
            label(`Tray ${i + 1} (${n} cookie${n === 1 ? '' : 's'}): ${state}`),
            t.slot >= 0 ? btn('Take out', () => this.oven('out', i), { disabled: t.pending }) : btn('Put in', () => this.oven('in', i), { disabled: t.pending || !n }),
            btn('Reshape', () => this.move({ k: 'reshape', tray: i }), { ghost: true, disabled: t.slot >= 0 || t.pending || !t.spread || t.bake >= KitchenRules.BAKE.RESHAPE_MAX }),
          ),
        );
      });
      parts.push(row(label('Golden takes about 45 s. Pull a tray out to reshape spreading cookies, then put it back.')));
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
      parts.push(row(label('Stickers'), ...B.stickers.map((k) => chip(`${KitchenGame.STICKER_EMOJI[k] || ''} ${KitchenGame.words(k)}`, this.sticker === k, set('sticker', k)))));
      parts.push(row(label(`Click the edge of the box to stick one on (${st.stickers.length} of ${B.MAX_STICKERS}). Click a sticker to take it off.`)));
      parts.push(row(label(`${c.cookies.length} of ${KitchenRules.COUNT} cookies in your box.`), btn('Serve the box', () => this.serve(), { disabled: !c.cookies.length || !this.m.canServe(this.me) })));
    }
    this.controls.replaceChildren(...parts);
  }

  // A change to my box's dressing (the whole style goes over the link: it's small).
  dress(change) {
    this.move({ k: 'box', style: { ...this.m.counters[this.me].style, ...change } });
  }

  // Where my box sits on the Serve station.
  static get SERVE_BOX() {
    return { x: 220, y: 170, w: 560, h: 360 };
  }

  // A click on the box at the Serve station: take a sticker off, or put the picked one on the rim.
  stickerClick(p) {
    const B = KitchenGame.SERVE_BOX;
    const u = (p.x - B.x) / B.w;
    const v = (p.y - B.y) / B.h;
    if (u < 0 || u > 1 || v < 0 || v > 1) return;
    const st = this.m.counters[this.me].style;
    const hit = st.stickers.findIndex((t) => Math.hypot((t.x - u) * B.w, (t.y - v) * B.h) < 26);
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
    if (this.done || this.served() || !this.started()) return;
    const p = this.toCanvas(e);
    const c = this.m.counters[this.me];
    if (this.station === 'dough' && kind === 'down') {
      if (p.x < 40 || p.x > 560 || p.y < 160 || p.y > 620) return;
      if (!c.dough) return toast?.('Pick a dough first.');
      if (c.cookies.length >= KitchenRules.COUNT) return toast?.('That’s all six. Off to the oven!');
      this.move({ k: 'cut', shape: this.cutter, x: Math.round(p.x), y: Math.round(p.y) });
      return;
    }
    if (this.station === 'serve' && kind === 'down') return this.stickerClick(p);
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
        if (CookieShapes.inside(cookie.shape, bx, by, this.m.trayNow(this.me, this.m.trayOf(this.pick), this.now()).spread)) this.move({ k: 'flood', i: this.pick, color: this.color });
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
    if (kind === 'move' && Math.hypot(bx - last[0], by - last[1]) >= 3) this.stroke.push([Math.max(-64, Math.min(576, bx)), Math.max(-64, Math.min(576, by))]);
    if (kind === 'up') {
      const pts = this.stroke;
      this.stroke = null;
      this.move({ k: 'ice', i: this.pick, stroke: { color: this.color, width: this.width, pts } });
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
    // wall and counter
    ctx.fillStyle = '#FFF4E0';
    ctx.fillRect(0, 0, KitchenGame.W, 140);
    ctx.fillStyle = '#E9C9A3';
    ctx.fillRect(0, 140, KitchenGame.W, KitchenGame.H - 140);
    ctx.fillStyle = '#4a251f';
    ctx.fillRect(0, 138, KitchenGame.W, 4);
    this.drawCustomer(ctx, now);
    this.drawPeek(ctx, now);
    const station = this.served() ? 'serve' : this.station;
    if (station === 'dough') this.drawDough(ctx, now);
    else if (station === 'oven') this.drawOven(ctx, now);
    else if (station === 'decorate') this.drawDecorate(ctx, now);
    else this.drawServe(ctx, now);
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

  text(ctx, s, x, y, { size = 16, weight = 700, color = '#4a251f', align = 'left', max = 0 } = {}) {
    ctx.font = `${weight} ${size}px ui-rounded, system-ui, sans-serif`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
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

  bar(ctx, bake, x, y, w) {
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#F6E7C8');
    grad.addColorStop(0.55, '#E9B56E');
    grad.addColorStop(0.75, '#B9733F');
    grad.addColorStop(1, '#2a1a12');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, 12);
    ctx.strokeStyle = '#4a251f';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, 12);
    // the golden zone
    const at = (b) => x + (Math.min(b, 1.8) / 1.8) * w;
    ctx.fillStyle = 'rgba(242,193,78,0.5)';
    ctx.fillRect(at(KitchenRules.BAKE.UNDER), y - 3, at(KitchenRules.BAKE.GOLDEN_HI) - at(KitchenRules.BAKE.UNDER), 18);
    ctx.fillStyle = '#4a251f';
    ctx.beginPath();
    ctx.moveTo(at(bake), y - 4);
    ctx.lineTo(at(bake) - 6, y - 12);
    ctx.lineTo(at(bake) + 6, y - 12);
    ctx.fill();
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
    this.text(ctx, 'Tray 1', 610, 182, { size: 14 });
    this.text(ctx, 'Tray 2', 610, 402, { size: 14 });
  }

  drawOven(ctx, now) {
    // the oven
    ctx.fillStyle = '#8A5A3B';
    ctx.strokeStyle = '#4a251f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(110, 160, 780, 300, 24);
    ctx.fill();
    ctx.stroke();
    this.m.oven.forEach((s, i) => {
      const x = 140 + i * 380;
      ctx.fillStyle = '#3a2a24';
      ctx.beginPath();
      ctx.roundRect(x, 190, 340, 230, 16);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,170,60,0.18)';
      ctx.fill();
      if (!s) {
        this.text(ctx, 'Empty', x + 170, 312, { size: 18, color: '#f3e2cc', align: 'center' });
        return;
      }
      const whose = s.who === this.me ? 'Yours' : `${this.names.them || 'Theirs'}`;
      this.text(ctx, `${whose} · tray ${s.tray + 1}`, x + 14, 214, { size: 14, color: '#f3e2cc' });
      this.drawTray(ctx, s.who, s.tray, x + 14, 236, 312, 120, now);
      this.bar(ctx, this.m.trayNow(s.who, s.tray, now).bake, x + 20, 392, 300);
    });
    // my trays on the counter
    const c = this.m.counters[this.me];
    c.trays.forEach((t, i) => {
      const x = 150 + i * 380;
      if (t.slot >= 0) {
        this.text(ctx, `Tray ${i + 1} is in the oven`, x + 150, 545, { size: 15, align: 'center' });
        return;
      }
      this.text(ctx, `Tray ${i + 1}${t.pending ? ' · waiting for a slot…' : ''}`, x, 480, { size: 14 });
      this.drawTray(ctx, this.me, i, x, 488, 300, 100, now);
      if (c.cookies.some((_, j) => this.m.trayOf(j) === i)) this.bar(ctx, t.bake, x, 610, 300);
    });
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
    this.text(ctx, 'Pick a cookie', 800, 186, { size: 14, align: 'center' });
  }

  drawServe(ctx, now) {
    const c = this.m.counters[this.me];
    const at = c.served !== null ? this.m.start + c.served : now;
    CookieArt.drawBox(ctx, this.m.cookiesOf(this.me, at), { ...KitchenGame.SERVE_BOX, style: c.style });
    const msg = c.served !== null ? (this.m.allServed() ? 'The customer is tasting…' : `Served! Waiting for ${this.names.them || 'them'}…`) : 'Dress your box, then serve it. Stickers go on the edge.';
    this.text(ctx, msg, 500, 580, { size: 22, align: 'center' });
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
KitchenGame.STICKER_EMOJI = { heart: '❤️', star: '⭐', snowflake: '❄️', holly: '🌿', cane: '🍭', dudu: '🐻', bubu: '🐼', gingerbread: '🍪' };
