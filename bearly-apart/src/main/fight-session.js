// The snowball fight's side of the relay: invites, joining, passing the WebRTC offer/answer between the two windows,
// the season tally and the link test's probes. Every message is a quiet `fight` relay message (kind in `status`,
// JSON body { v: 1, fid, d: device, ... }). The game itself runs window to window over WebRTC; the relay only
// carries what's needed to connect and to remember who won.
const crypto = require('crypto');

const CUSTOM_MAX = 30; // same as FightRules.CUSTOM_MAX (main doesn't load window scripts)
const INVITE_MS = 10 * 60_000;
const JOIN_MS = 15_000;
// A join or a link test this old (by the relay's clock) is a replay: the joiner gave up after JOIN_MS, the tester
// after 30 s.
const STALE_MS = 60_000;
const MAX_MESSAGE = 3800;
const KEEP_COUNTED = 50;
const KEEP_UNSENT = 20;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const FID = /^[A-Z2-7]{12}$/;
const DONE = ['declined', 'expired', 'cancelled', 'elsewhere'];
const WHO = { brown: 'dudu', cream: 'bubu' };
// What the fight says. The cookie kitchen runs on this same session with its own words (kitchen-session.js).
const FIGHT_WORDS = {
  tag: 'fight',
  busy: 'There’s already a fight going.',
  count: (max) => `Pick 1 to ${max} snowballs.`,
  closed: 'This door isn’t open yet',
  theirsClosed: (name) => `${name} hasn’t opened this door yet`,
  notIn: 'Not in that fight.',
  invited: (name, n) => `${name} wants a snowball fight! ${n} snowball${n === 1 ? '' : 's'} each ❄️`,
  joined: (name) => `${name} joined! Come press Ready ❄️`,
  declined: (name) => `${name} can’t fight right now`,
};

const base32 = (n = 12) => Array.from(crypto.randomBytes(n), (b) => ALPHABET[b & 31]).join('');
const validCount = (n) => Number.isInteger(n) && n >= 1 && n <= CUSTOM_MAX;
const validRound = (r) => Number.isInteger(r) && r >= 1 && r <= 999; // a rematch over the same link
const WINNERS = ['dudu', 'bubu'];
// A result's place in the tally: the fid for the first fight over a link, fid:r for rematch r.
const keyOf = (res) => (res.r ? `${res.fid}:${res.r}` : res.fid);
const validResult = (res) => !!res && FID.test(String(res.fid)) && WINNERS.includes(res.winner) && (res.r === undefined || validRound(res.r));

class FightSession {
  constructor({ config, publish, device, now = Date.now, load = () => null, save = () => {}, notify = () => {}, onChange = () => {}, onSignal = () => {}, onProbe = () => {}, doors = () => ({ mine: false, theirs: false }), words = {}, log = () => {} }) {
    Object.assign(this, { config, publish, device, now, saveData: save, notify, onChange, onSignal, onProbe, doors, log });
    this.words = { ...FIGHT_WORDS, ...words };
    const saved = load() || {};
    const counted = Array.isArray(saved.counted) ? saved.counted.slice(-KEEP_COUNTED) : [];
    this.data = {
      tally: { dudu: Number(saved.tally?.dudu) || 0, bubu: Number(saved.tally?.bubu) || 0 },
      counted,
      // results this computer hosted that the relay hasn't taken yet (tick() tries again)
      unsent: Array.isArray(saved.unsent) ? saved.unsent.filter((u) => validResult(u) && !counted.includes(keyOf(u))).slice(-KEEP_UNSENT) : [],
    };
    this.f = null; // the fight (or invite) this computer is in
    this.probes = new Map(); // pid -> the computer that asked, so the answer goes only there
    this.resending = false;
  }

  // ---------- small helpers ----------

  me() {
    return this.config().me.id;
  }
  them() {
    return this.config().partner.id;
  }
  themName() {
    return this.config().partner.name || 'Your love';
  }
  active() {
    return !!this.f && !DONE.includes(this.f.status);
  }
  changed() {
    this.onChange();
  }
  // unsent goes in even when empty: main's JsonFile merges each save into what's there, so leaving it out would keep
  // an old one
  persist() {
    const { tally, counted, unsent } = this.data;
    this.saveData({ tally: { ...tally }, counted: [...counted], unsent: unsent.map((u) => ({ ...u })) });
  }

  async send(kind, body) {
    const text = JSON.stringify({ v: 1, ...body, d: this.device });
    if (Buffer.byteLength(text) >= MAX_MESSAGE) return { ok: false, error: 'That message is too big to send.' };
    try {
      await this.publish(kind, text);
      return { ok: true };
    } catch (err) {
      this.log(`[${this.words.tag}] sending ${kind} failed: ${err.message}`);
      return { ok: false, error: `Couldn’t reach the relay: ${err.message}` };
    }
  }

  // ---------- what the window asks for ----------

  why() {
    const d = this.doors();
    if (!d.mine) return this.words.closed;
    if (!d.theirs) return this.words.theirsClosed(this.themName());
    return '';
  }

  async invite(count) {
    if (this.active()) return { ok: false, error: this.words.busy };
    const why = this.why();
    if (why) return { ok: false, error: why };
    if (!validCount(count)) return { ok: false, error: this.words.count(CUSTOM_MAX) };
    const f = { fid: base32(), seed: base32(), count, role: 'host', status: 'inviting', at: this.now(), mine: true, hostDevice: this.device, guestDevice: '', gotOffer: false };
    this.f = f; // set first: a crossing invite can arrive before the publish returns
    this.changed();
    const r = await this.send('invite', { fid: f.fid, count, seed: f.seed });
    if (!r.ok && this.f === f) {
      this.f = null;
      this.changed();
    }
    return r;
  }

  async join() {
    const f = this.f;
    if (!f || f.status !== 'invited' || f.role !== 'guest') return { ok: false, error: 'Nothing to join.' };
    f.status = 'joined';
    f.joinAt = this.now();
    this.changed();
    const r = await this.send('join', { fid: f.fid });
    if (!r.ok && this.f === f && f.status === 'joined') {
      f.status = 'invited';
      this.changed();
    }
    return r;
  }

  async decline() {
    const f = this.f;
    if (!f || f.status !== 'invited') return { ok: false, error: 'Nothing to decline.' };
    f.status = 'declined';
    this.changed();
    return this.send('decline', { fid: f.fid });
  }

  // Calls off an invite nobody has answered, or a fight whose link isn't open yet (the host's or the guest's side):
  // the other app hears it over the relay and stops waiting.
  async cancel(fid) {
    const f = this.f;
    if (!f || DONE.includes(f.status) || (fid && f.fid !== fid)) return { ok: false, error: 'Nothing to cancel.' };
    f.status = 'cancelled';
    f.by = 'me';
    this.changed();
    return this.send('cancel', { fid: f.fid });
  }

  async signal({ fid, kind, sdp } = {}) {
    const f = this.f;
    if (!f || f.fid !== fid || f.status !== 'joined') return { ok: false, error: this.words.notIn };
    if (kind !== 'offer' && kind !== 'answer') return { ok: false, error: 'unknown signal' };
    const to = f.role === 'host' ? f.guestDevice : f.hostDevice;
    if (!to) return { ok: false, error: 'No one to send it to yet.' };
    return this.send(kind, { fid, to, sdp: String(sdp || '') });
  }

  // r: which fight over this fid's link (0 for the first, then 1, 2… for rematches), so each one counts once.
  // It counts here only once it's on the relay, so every computer's tally moves together. One the relay didn't take
  // is kept (in fight.json too) and tick() sends it again.
  async result({ fid, r, winner, score, cheated, sd } = {}) {
    const f = this.f;
    if (!f || f.role !== 'host' || f.fid !== fid) return { ok: false, error: 'Only the host reports the result.' };
    const round = validRound(r) ? r : 0;
    const res = { fid, ...(round ? { r: round } : {}), winner, score, cheated: !!cheated, sd: !!sd };
    if (!validResult(res)) return { ok: false, error: 'That isn’t a result.' };
    const key = keyOf(res);
    if (this.data.counted.includes(key)) return { ok: true };
    if (!this.data.unsent.some((u) => keyOf(u) === key)) {
      this.data.unsent = [...this.data.unsent, res].slice(-KEEP_UNSENT);
      this.persist();
    }
    return this.sendResult(res);
  }

  async sendResult(res) {
    const r = await this.send('result', res);
    if (r.ok) this.delivered(res);
    return r;
  }

  // A result of mine is on the relay (the publish said so, or its echo came back after a publish that looked like it
  // failed): count it, and stop sending it.
  delivered(res) {
    const before = this.data.unsent.length;
    this.data.unsent = this.data.unsent.filter((u) => keyOf(u) !== keyOf(res));
    if (!this.count(res.fid, res.winner, res.r || 0) && this.data.unsent.length !== before) this.persist();
  }

  // The results the relay didn't take, oldest first. It stops at the first that fails again (still offline).
  async resend() {
    if (this.resending) return;
    this.resending = true;
    try {
      for (const res of [...this.data.unsent]) {
        if (!this.data.unsent.includes(res)) continue; // its echo came back meanwhile
        if (!(await this.sendResult(res)).ok) break;
      }
    } finally {
      this.resending = false;
    }
  }

  leave(fid) {
    if (this.f && (!fid || this.f.fid === fid)) {
      this.f = null;
      this.changed();
    }
    return { ok: true };
  }

  async probe({ pid, sdp } = {}) {
    return this.send('probe', { pid, sdp: String(sdp || '') });
  }

  async probeAnswer({ pid, sdp } = {}) {
    const to = this.probes.get(pid);
    if (!to) return { ok: false, error: 'No one asked.' };
    return this.send('probe-answer', { pid, to, sdp: String(sdp || '') });
  }

  // True when it counted (false for one already counted, or not a result).
  count(fid, winner, r = 0) {
    const key = keyOf({ fid, r });
    if (!FID.test(String(fid)) || this.data.counted.includes(key) || !WINNERS.includes(winner)) return false;
    this.data.tally[winner]++;
    this.data.counted = [...this.data.counted, key].slice(-KEEP_COUNTED);
    this.persist();
    this.changed();
    return true;
  }

  // ---------- from the relay ----------

  onEvent(ev) {
    let body;
    try {
      body = JSON.parse(ev.text);
    } catch {
      return;
    }
    if (!body || typeof body !== 'object') return;
    const dev = String(body.d || ev.device || '');
    const mine = ev.from === this.me();
    if (!mine && ev.from !== this.them()) return;
    const fid = String(body.fid || '');
    const f = this.f;
    if (dev === this.device) {
      // My own echo: I already know, except that my join coming back marks its place in the relay's order, and my
      // result coming back is on the relay even if sending it looked like it failed (a timeout, say).
      if (ev.status === 'join' && f && f.fid === fid && f.status === 'joined') f.joinSeen = true;
      if (ev.status === 'result') this.delivered({ fid, r: validRound(body.r) ? body.r : 0, winner: body.winner });
      return;
    }

    switch (ev.status) {
      case 'invite':
        return this.onInvite(ev, body, dev, mine);
      case 'join':
        if (!f || f.fid !== fid) return;
        if (mine) {
          // My other computer took the visit.
          // Or both of mine joined at once and theirs came first in the relay's order.
          if (f.status === 'invited' || (f.role === 'guest' && f.status === 'joined' && !f.joinSeen && !f.gotOffer)) {
            f.status = 'elsewhere';
            this.changed();
          }
          return;
        }
        if (f.role === 'host' && f.status === 'inviting' && !f.guestDevice) {
          if (this.now() - (ev.at || 0) > STALE_MS) return; // replayed after this computer slept: they gave up long ago
          f.guestDevice = dev;
          f.status = 'joined';
          // A minimized or covered window keeps its invite open, so nobody may be looking at the one that connects.
          this.notify(this.words.joined(this.themName()));
          this.changed();
        }
        return;
      case 'decline':
        if (!f || f.fid !== fid) return;
        if (mine) {
          if (f.status === 'invited') {
            f.status = 'declined';
            this.changed();
          }
          return;
        }
        if (f.role === 'host' && f.status === 'inviting') {
          f.status = 'declined';
          this.notify(this.words.declined(this.themName()));
          this.changed();
        }
        return;
      case 'cancel':
        // their invite withdrawn, or (host or guest) they left before the link opened
        if (!f || f.fid !== fid || mine || DONE.includes(f.status)) return;
        f.status = 'cancelled';
        f.by = 'them';
        this.changed();
        return;
      case 'offer':
      case 'answer':
        if (mine || !f || f.fid !== fid || f.status !== 'joined' || body.to !== this.device) return;
        f.gotOffer = true;
        this.onSignal({ fid, kind: ev.status, sdp: String(body.sdp || '') });
        return;
      case 'result':
        return this.count(fid, body.winner, validRound(body.r) ? body.r : 0);
      case 'probe':
        // one replayed after this app wakes up: the tester stopped waiting long ago, so no hidden window for it
        if (mine || !body.pid || this.now() - (ev.at || 0) > STALE_MS) return;
        this.probes.set(body.pid, dev);
        if (this.probes.size > 20) this.probes.delete(this.probes.keys().next().value);
        this.onProbe({ kind: 'probe', pid: body.pid, sdp: String(body.sdp || '') });
        return;
      case 'probe-answer':
        if (mine || !body.pid || body.to !== this.device) return;
        this.onProbe({ kind: 'probe-answer', pid: body.pid, sdp: String(body.sdp || '') });
        return;
    }
  }

  onInvite(ev, body, dev, mine) {
    if (mine) return; // my other computer's invite is its own business
    const fid = String(body.fid || '');
    if (!FID.test(fid) || !validCount(body.count)) return;
    if (this.now() - (ev.at || 0) > INVITE_MS) return; // stale: nobody's waiting any more
    const f = this.f;
    if (f && f.fid === fid) return;
    if (f && (f.status === 'joined' || (f.status === 'inviting' && f.fid < fid))) return; // busy, or my invite wins
    const crossing = !!f && f.status === 'inviting';
    this.f = { fid, seed: String(body.seed || ''), count: body.count, role: 'guest', status: 'invited', at: ev.at || this.now(), mine: false, hostDevice: dev, guestDevice: '', gotOffer: false };
    if (crossing) {
      // Both of us invited at once and mine lost: withdraw it (my other computer may have taken it up) and join theirs.
      this.send('cancel', { fid: f.fid });
      this.changed();
      this.join();
      return;
    }
    const n = body.count;
    const asked = this.f;
    // Only once the rest of what the relay delivered with it has been read: after a wake-up the replay can hold the
    // invite and its cancel, or my other computer's join, and then there's nothing to tell.
    setImmediate(() => {
      if (this.f === asked && asked.status === 'invited') this.notify(this.words.invited(this.themName(), n), { invite: true });
    });
    this.changed();
  }

  // Invites run out after 10 minutes; a guest who never hears an offer gives up after 15 seconds. A result the relay
  // didn't take goes again.
  tick() {
    if (this.data.unsent.length) this.resend();
    const f = this.f;
    if (!f) return;
    const waiting = f.status === 'invited' || (f.status === 'inviting' && !f.guestDevice);
    if (waiting && this.now() - f.at > INVITE_MS) f.status = 'expired';
    else if (f.role === 'guest' && f.status === 'joined' && !f.gotOffer && this.now() - f.joinAt >= JOIN_MS) f.status = 'expired';
    else return;
    this.changed();
  }

  // ---------- for the window ----------

  view() {
    const f = this.f;
    const c = this.config();
    const status = f ? f.status : 'idle';
    const why = this.why();
    return {
      status,
      fid: f ? f.fid : null,
      role: f ? f.role : null,
      count: f ? f.count : null,
      seed: f ? f.seed : null,
      me: WHO[c.me.character] || 'dudu',
      them: WHO[c.partner.character] || 'bubu',
      names: { me: c.me.name || 'Me', them: c.partner.name || 'Them' },
      invite: f && (status === 'inviting' || status === 'invited') ? { fid: f.fid, count: f.count, at: f.at, mine: f.mine } : null,
      by: f && f.by ? f.by : null, // who called it off ('me' or 'them'), once it's cancelled
      tally: { ...this.data.tally },
      needsMe: status === 'invited' && !f.mine,
      canInvite: !why && !this.active(),
      why,
    };
  }
}

module.exports = { FightSession, FIGHT_WORDS };
