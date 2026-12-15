// One bake in the cookie kitchen: both counters and the shared oven, held the same on both windows.
//
// Each window owns its own counter (dough, cutting, scooting, decorating, serving): mine() applies one of my moves
// here and returns the message to send, and receive() applies the other window's in the same order (the link's 'ctl'
// channel is ordered and reliable). The oven is shared, so the referee (the inviter's window, or the only window in
// practice) decides who gets a slot: ovenAsk() on the referee decides at once; elsewhere it asks, and the referee's
// answer ('oven' or 'oven-no') comes back through receive(). Every time here is the shared clock in seconds (the
// host's, FightLink.now()), so a tray's bake comes out the same on both sides. Pure: the node tests run it.
const KitchenMatch = (() => {
  const K = typeof KitchenRules !== 'undefined' ? KitchenRules : require('./kitchen-rules.js');
  const SH = typeof CookieShapes !== 'undefined' ? CookieShapes : require('./cookie-shapes.js');

  const MAX_PTS = 400;
  const MAX_TOPPINGS = 40;
  const MAX_STROKES = 60;
  const WIDTHS = ['s', 'm'];
  const inBox = (v) => Number.isFinite(v) && v >= -64 && v <= 576;
  const int = (v) => Math.round(Number(v));

  // A stroke's points as whole numbers, at most MAX_PTS of them (every k-th point, keeping the last).
  function thin(pts) {
    const p = (Array.isArray(pts) ? pts : []).map((q) => [int(q?.[0]), int(q?.[1])]);
    if (p.length <= MAX_PTS) return p;
    const k = Math.ceil(p.length / (MAX_PTS - 1));
    const out = p.filter((_, i) => i % k === 0);
    out.push(p[p.length - 1]);
    return out.slice(0, MAX_PTS);
  }

  const newCounter = () => ({
    dough: null,
    cookies: [],
    trays: Array.from({ length: K.TRAYS }, () => ({ bake: 0, spread: 0, slot: -1, since: 0, pending: false, out: null })),
    served: null,
    style: K.cleanStyle(null), // how the box is dressed (KitchenRules.cleanStyle)
    n: 0,
  });

  class KitchenMatch {
    constructor({ seed, players = ['dudu', 'bubu'], me, referee = true, month }) {
      this.seed = String(seed);
      this.players = players.slice();
      this.me = me;
      this.referee = !!referee;
      this.order = K.orderFor(this.seed, month);
      this.counters = {};
      for (const p of this.players) this.counters[p] = newCounter();
      this.oven = Array(K.OVEN_SLOTS).fill(null);
      this.start = 0;
      this.q = 0;
    }

    begin(at) {
      this.start = at;
    }

    trayOf(i) {
      return Math.floor(i / K.PER_TRAY);
    }

    // A tray can be worked on (cut into, decorated) while it's out of the oven and not waiting for a slot.
    trayFree(who, t) {
      const tr = this.counters[who].trays[t];
      return !!tr && tr.slot === -1 && !tr.pending;
    }

    canServe(who) {
      const c = this.counters[who];
      return c.served === null && c.trays.every((t) => t.slot === -1 && !t.pending);
    }

    // ---------- counter moves (the owner's) ----------

    // Checks one move on `who`'s counter and makes it; false (and nothing changes) when it isn't allowed. The same
    // check runs on both windows over the same state, so they agree.
    apply(who, op) {
      const c = this.counters[who];
      if (!c || !op || typeof op !== 'object' || c.served !== null) return false;
      const cookie = Number.isInteger(op.i) ? c.cookies[op.i] : null;
      const decorable = cookie && this.trayFree(who, this.trayOf(op.i));
      switch (op.k) {
        case 'dough':
          if (!K.DOUGHS.some((d) => d.id === op.dough)) return false;
          c.dough = op.dough;
          return true;
        case 'cut': {
          const i = c.cookies.length;
          const t = this.trayOf(i);
          if (!c.dough || i >= K.COUNT || !SH.SHAPES[op.shape] || !this.trayFree(who, t) || c.trays[t].bake > 0) return false;
          c.cookies.push({ dough: c.dough, shape: op.shape, seed: `${this.seed}:${who}:${i}`, x: int(op.x) || 0, y: int(op.y) || 0, pull: 0, icing: [], flood: null, toppings: [], log: [] });
          return true;
        }
        case 'uncut': {
          const i = c.cookies.length - 1;
          if (i < 0) return false;
          const t = this.trayOf(i);
          if (!this.trayFree(who, t) || c.trays[t].bake > 0) return false;
          c.cookies.pop();
          return true;
        }
        case 'scoot': {
          // swirling the matching cutter around a warm cookie pulls its spread edge back in (op.at: when, shared clock)
          const t = this.trayOf(op.i);
          if (!decorable || op.cutter !== cookie.shape || !(op.amt > 0 && op.amt <= K.SCOOT.STEP) || !(this.warmLeft(who, t, op.at) > 0)) return false;
          const spread = c.trays[t].spread;
          if (spread - cookie.pull <= 0) return false;
          cookie.pull = Math.min(spread, cookie.pull + op.amt);
          if (spread - cookie.pull < 0.001) cookie.pull = spread; // within a hair is back in shape
          return true;
        }
        case 'ice': {
          const s = op.stroke;
          if (!decorable || !s || !K.ICING[s.color] || !WIDTHS.includes(s.width) || cookie.icing.length >= MAX_STROKES) return false;
          if (!Array.isArray(s.pts) || !s.pts.length || s.pts.length > MAX_PTS || !s.pts.every((q) => Array.isArray(q) && inBox(q[0]) && inBox(q[1]))) return false;
          cookie.icing.push({ color: s.color, width: s.width, pts: s.pts.map((q) => [q[0], q[1]]) });
          cookie.log.push({ k: 'ice' });
          return true;
        }
        case 'flood':
          if (!decorable || (op.color !== null && !K.ICING[op.color])) return false;
          cookie.log.push({ k: 'flood', prev: cookie.flood });
          cookie.flood = op.color;
          return true;
        case 'top': {
          const tp = op.top;
          if (!decorable || !tp || !K.TOPPINGS[tp.kind] || !inBox(tp.x) || !inBox(tp.y) || cookie.toppings.length >= MAX_TOPPINGS) return false;
          if (tp.color !== undefined && !K.ICING[tp.color]) return false;
          cookie.toppings.push({ kind: tp.kind, x: tp.x, y: tp.y, rot: Number(tp.rot) || 0, ...(tp.color ? { color: tp.color } : {}) });
          cookie.log.push({ k: 'top' });
          return true;
        }
        case 'undo': {
          const last = decorable && cookie.log.pop();
          if (!last) return false;
          if (last.k === 'ice') cookie.icing.pop();
          else if (last.k === 'top') cookie.toppings.pop();
          else cookie.flood = last.prev;
          return true;
        }
        case 'clear':
          if (!decorable || !cookie.log.length) return false;
          Object.assign(cookie, { icing: [], flood: null, toppings: [], log: [] });
          return true;
        case 'box': {
          // the whole style each time (it's small); only known ids, stickers on the rim
          const raw = op.style && typeof op.style === 'object' ? op.style : null;
          if (!raw || (Array.isArray(raw.stickers) && raw.stickers.some((t) => !K.onRim(Number(t?.x), Number(t?.y))))) return false;
          c.style = K.cleanStyle(raw);
          return true;
        }
        case 'serve':
          if (!this.canServe(who) || !Number.isFinite(op.at)) return false;
          c.served = Math.max(0, Math.round(op.at - this.start));
          return true;
        default:
          return false;
      }
    }

    // One of my moves: made here, and the message for the other window (null when it isn't allowed).
    mine(op, at) {
      if (!op || typeof op !== 'object') return null;
      let o = op;
      if (op.k === 'ice' && op.stroke) o = { ...op, stroke: { ...op.stroke, pts: thin(op.stroke.pts) } };
      if (op.k === 'top' && op.top) o = { ...op, top: { ...op.top, x: int(op.top.x), y: int(op.top.y), rot: Math.round((Number(op.top.rot) || 0) * 100) / 100 } };
      if (op.k === 'serve') o = { k: 'serve', at: Number.isFinite(op.at) ? op.at : at };
      if (op.k === 'scoot') o = { k: 'scoot', i: op.i, cutter: op.cutter, amt: Math.round((Number(op.amt) || 0) * 1e4) / 1e4, at: Number.isFinite(op.at) ? op.at : at };
      if (!this.apply(this.me, o)) return null;
      const c = this.counters[this.me];
      c.n++;
      return { t: 'op', who: this.me, n: c.n, op: o };
    }

    // ---------- the shared oven ----------

    // A tray goes back in only while it's still warm: once it cools, its cookies are set.
    decide(k, who, tray, at) {
      const c = this.counters[who];
      const tr = c?.trays[tray];
      if (!tr) return -1;
      if (k === 'in') {
        const has = c.cookies.some((_, i) => this.trayOf(i) === tray);
        if (c.served !== null || tr.slot !== -1 || !has) return -1;
        if (tr.out !== null && at - tr.out > K.WARM_SEC) return -1;
        return this.oven.indexOf(null);
      }
      if (k === 'out') return tr.slot;
      return -1;
    }

    bakeOut(tr, at) {
      const dt = Math.max(0, at - tr.since);
      tr.bake = K.bakeAfter(tr.bake, dt);
      tr.spread = Math.min(1, tr.spread + dt * K.SPREAD_PER_SEC);
    }

    applyOven({ k, who, tray, slot, at }) {
      const tr = this.counters[who]?.trays[tray];
      if (!tr) return;
      if (k === 'in') {
        this.oven[slot] = { who, tray };
        Object.assign(tr, { slot, since: at, pending: false, out: null });
      } else if (k === 'out' && tr.slot >= 0) {
        this.bakeOut(tr, at);
        this.oven[tr.slot] = null;
        Object.assign(tr, { slot: -1, pending: false, out: at });
      }
    }

    // Put my tray in or take it out. On the referee: decided now, the message is the result for the other window.
    // Elsewhere: the message asks the referee, and the tray waits (pending) for its answer.
    ovenAsk(k, tray, at) {
      const tr = this.counters[this.me]?.trays[tray];
      if (!tr || tr.pending || (k !== 'in' && k !== 'out')) return null;
      if (k === 'in' && this.counters[this.me].served !== null) return null;
      if (this.referee) {
        const slot = this.decide(k, this.me, tray, at);
        if (slot < 0) return null;
        const msg = { t: 'oven', k, who: this.me, tray, slot, at };
        this.applyOven(msg);
        return msg;
      }
      if (k === 'in' ? tr.slot !== -1 || this.decide('in', this.me, tray, at) < 0 : tr.slot < 0) return null;
      tr.pending = true;
      return { t: 'oven?', k, who: this.me, tray, q: ++this.q };
    }

    // The other window's message. Returns what to send back (the referee's answer to an ask), or null.
    receive(msg, at) {
      if (!msg || typeof msg !== 'object') return null;
      const them = msg.who;
      if (msg.t === 'op') {
        const c = this.counters[them];
        if (them === this.me || !c || msg.n !== c.n + 1) return null;
        if (this.apply(them, msg.op)) c.n = msg.n;
        return null;
      }
      if (msg.t === 'oven?') {
        if (!this.referee || them === this.me || !this.counters[them]) return null;
        const slot = this.decide(msg.k, them, msg.tray, at);
        if (slot < 0) return { t: 'oven-no', k: msg.k, who: them, tray: msg.tray, q: msg.q };
        const out = { t: 'oven', k: msg.k, who: them, tray: msg.tray, slot, at };
        this.applyOven(out);
        return out;
      }
      if (msg.t === 'oven') {
        if (this.referee || !this.counters[them] || !Number.isFinite(msg.at)) return null;
        this.applyOven(msg);
        return null;
      }
      if (msg.t === 'oven-no') {
        const tr = this.counters[them]?.trays[msg.tray];
        if (them === this.me && tr) tr.pending = false;
        return null;
      }
      return null;
    }

    // ---------- reading it ----------

    // A tray's bake and spread now (a tray in the oven keeps baking).
    trayNow(who, tray, at) {
      const tr = this.counters[who].trays[tray];
      if (tr.slot < 0) return { bake: tr.bake, spread: tr.spread };
      const dt = Math.max(0, at - tr.since);
      return { bake: K.bakeAfter(tr.bake, dt), spread: Math.min(1, tr.spread + dt * K.SPREAD_PER_SEC) };
    }

    // How long a tray out of the oven stays warm (soft enough to scoot), in seconds; 0 in the oven, before it's baked,
    // and once it has cooled.
    warmLeft(who, tray, at) {
      const tr = this.counters[who]?.trays[tray];
      if (!tr || tr.slot !== -1 || tr.pending || tr.out === null || !Number.isFinite(at)) return 0;
      return Math.max(0, Math.min(K.WARM_SEC, K.WARM_SEC - (at - tr.out)));
    }

    // `who`'s cookies as the art draws them (CookieArt's cookie object). A cookie's spread is its tray's, less what
    // scooting pulled back in.
    cookiesOf(who, at) {
      const c = this.counters[who];
      if (!c) return [];
      return c.cookies.map((k, i) => {
        const { bake, spread } = this.trayNow(who, this.trayOf(i), at);
        return { dough: k.dough, shape: k.shape, seed: k.seed, bake, spread: Math.max(0, spread - (k.pull || 0)), icing: k.icing, flood: k.flood, toppings: k.toppings };
      });
    }

    // What `who` should do next: { station, say, tray? } (the station it happens on, a line to show, the tray it's
    // about). The oven comes first (a golden tray to take out, then a pale one to put back while it's warm), then warm
    // cookies to shape, then trays still to bake, then decorating and the box.
    nextStep(who, at) {
      const c = this.counters[who];
      if (c.served !== null) return { station: 'serve', say: 'Served! Waiting for the customer.' };
      if (!c.dough) return { station: 'dough', say: 'Pick a dough.' };
      const left = K.COUNT - c.cookies.length;
      if (left > 0) return { station: 'dough', say: `Cut ${left} more cookie${left === 1 ? '' : 's'}: click the dough.` };
      const trays = c.trays.map((tr, t) => ({ t, tr, bake: this.trayNow(who, t, at).bake })).filter((x) => c.cookies.some((_, i) => this.trayOf(i) === x.t));
      const baking = trays.filter((x) => x.tr.slot >= 0).sort((a, b) => b.bake - a.bake);
      if (baking.length && baking[0].bake >= K.BAKE.UNDER) {
        const { t, bake } = baking[0];
        const how = { dark: 'is getting dark', burnt: 'is burning' }[K.bakeLevel(bake)] || 'is golden';
        return { station: 'oven', tray: t, say: `Tray ${t + 1} ${how}: take it out!` };
      }
      const pale = trays.find((x) => this.warmLeft(who, x.t, at) > 0 && x.tr.bake < K.BAKE.UNDER);
      if (pale) return { station: 'oven', tray: pale.t, say: `Tray ${pale.t + 1} came out pale: put it back in while it’s warm.` };
      const warm = trays.find((x) => this.warmLeft(who, x.t, at) > 0 && c.cookies.some((k, i) => this.trayOf(i) === x.t && x.tr.spread - k.pull > 0));
      if (warm) return { station: 'shape', tray: warm.t, say: `Swirl the matching cutter around tray ${warm.t + 1}’s cookies while they’re warm.` };
      const raw = trays.find((x) => x.tr.slot === -1 && x.tr.bake === 0);
      if (raw) {
        const wait = raw.tr.pending || !this.oven.includes(null);
        return { station: 'oven', tray: raw.t, say: wait ? `Wait for a free oven slot for tray ${raw.t + 1}.` : `Put tray ${raw.t + 1} in the oven.` };
      }
      if (baking.length) {
        const { t, bake } = baking[0];
        if (trays.some((x) => x.tr.slot === -1 && !x.tr.pending && x.tr.bake > 0)) return { station: 'decorate', tray: t, say: `Decorate while tray ${t + 1} bakes.` };
        return { station: 'oven', tray: t, say: `Tray ${t + 1} is baking: golden in ${Math.max(0, Math.ceil((K.BAKE.UNDER - bake) * K.BAKE.SEC))} s.` };
      }
      const done = c.cookies.filter((k) => k.icing.length || k.flood || k.toppings.length).length;
      if (done < K.COUNT) return { station: 'decorate', say: `Decorate your cookies (${done} of ${K.COUNT}).` };
      return { station: 'serve', say: 'Dress your box and serve it.' };
    }

    // What the judge (and the game's scorer) gets for one box: after serving, as served.
    factsOf(who, at) {
      const c = this.counters[who];
      const when = c.served !== null ? this.start + c.served : at;
      return K.facts(this.cookiesOf(who, when), this.order, c.served !== null ? c.served : Math.max(0, (at || 0) - this.start), c.style);
    }

    allServed() {
      return this.players.every((p) => this.counters[p].served !== null);
    }

    // Everything both windows must agree on, as plain data.
    snapshot(at) {
      const counters = {};
      for (const p of this.players) {
        const c = this.counters[p];
        counters[p] = { dough: c.dough, served: c.served, n: c.n, style: c.style, trays: c.trays.map((t) => ({ bake: t.bake, spread: t.spread, slot: t.slot, out: t.out })), cookies: this.cookiesOf(p, at).map((k, i) => ({ ...k, x: c.cookies[i].x, y: c.cookies[i].y })) };
      }
      return JSON.parse(JSON.stringify({ order: this.order, oven: this.oven, counters }));
    }
  }

  KitchenMatch.MAX_PTS = MAX_PTS;
  KitchenMatch.MAX_TOPPINGS = MAX_TOPPINGS;
  KitchenMatch.thin = thin;
  return KitchenMatch;
})();

if (typeof module !== 'undefined') module.exports = KitchenMatch;
