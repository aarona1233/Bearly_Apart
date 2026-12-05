// The snowball fight's direct link: one WebRTC connection between the two windows. Two data channels ('ctl' reliable
// and ordered for rules and chat, 'pos' lossy and unordered for positions). The offer and answer are non-trickle
// (sent whole once ICE gathering ends or GATHER_MS passes); the caller moves the SDP strings through main and the relay.
const FightLink = (() => {
  const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }]; // no TURN
  const GATHER_MS = 3000;
  const OPEN_MS = 15000;
  const SILENT_MS = 5000;
  const BEAT_MS = 1000;
  const SYNC_SAMPLES = 9;

  const median = (a) => {
    const s = a.slice().sort((x, y) => x - y);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };
  // samples: [{ t0, t1, their }] in ms; t0/t1 on our clock, their on the other side's clock.
  const offsetFrom = (samples) => median(samples.map((s) => s.their - (s.t0 + s.t1) / 2));
  const rttFrom = (samples) => median(samples.map((s) => s.t1 - s.t0));

  const clockMs = () => performance.timeOrigin + performance.now();

  const gathered = (pc) => new Promise((res) => {
    if (pc.iceGatheringState === 'complete') return res();
    const done = () => { clearTimeout(timer); pc.removeEventListener('icegatheringstatechange', onState); res(); };
    const onState = () => { if (pc.iceGatheringState === 'complete') done(); };
    const timer = setTimeout(done, GATHER_MS);
    pc.addEventListener('icegatheringstatechange', onState);
  });

  class Link {
    constructor(pc, isHost) {
      this.pc = pc;
      this.isHost = isHost;
      this.offset = 0; // ms to add to our clock to get the host's (0 on the host)
      this.beating = true; // tests flip this to simulate a dead peer
      this.closed = false;
      this.isOpen = false;
      this.ctl = null;
      this.pos = null;
      this.h = { open: [], msg: [], pos: [], close: [] };
      this.waiting = new Map(); // ping id -> resolve
      this.pingId = 0;
      this.lastRx = clockMs();
      // OPEN_MS counts from when negotiation can finish (arm()); this backstop covers a guest that never answers.
      this.openTimer = null;
      this.backstop = setTimeout(() => this.close('timeout'), OPEN_MS + 2 * GATHER_MS);
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.close('closed');
      };
      if (!isHost) {
        pc.ondatachannel = (e) => this.adopt(e.channel);
      }
    }

    // Start the 15 s open window: host once the answer is applied, guest once its answer is set.
    arm() {
      if (this.closed || this.isOpen) return;
      clearTimeout(this.openTimer);
      this.openTimer = setTimeout(() => this.close('timeout'), OPEN_MS);
    }

    adopt(ch) {
      if (ch.label === 'ctl') {
        this.ctl = ch;
        ch.onmessage = (e) => this.onCtl(e.data);
      } else if (ch.label === 'pos') {
        this.pos = ch;
        ch.onmessage = (e) => this.onPos(e.data);
      } else return;
      ch.onopen = () => this.maybeOpen();
      ch.onclose = () => this.close('closed');
      this.maybeOpen();
    }

    maybeOpen() {
      if (this.closed || this.isOpen) return;
      if (!this.ctl || !this.pos || this.ctl.readyState !== 'open' || this.pos.readyState !== 'open') return;
      this.isOpen = true;
      clearTimeout(this.openTimer);
      clearTimeout(this.backstop);
      this.lastRx = clockMs();
      this.beatTimer = setInterval(() => {
        if (this.beating) this.raw({ t: 'beat' });
        if (clockMs() - this.lastRx > SILENT_MS) this.close('silent');
      }, BEAT_MS);
      this.emit('open');
    }

    on(ev, fn) { this.h[ev].push(fn); return this; }
    emit(ev, a) { for (const fn of this.h[ev].slice()) { try { fn(a); } catch (e) { console.error(e); } } }

    raw(o) {
      if (this.ctl && this.ctl.readyState === 'open') {
        try { this.ctl.send(JSON.stringify(o)); } catch (e) { /* closing; the close handler deals with it */ }
      }
    }
    send(o) { this.raw(o); }
    sendPos(o) {
      if (this.pos && this.pos.readyState === 'open') {
        try { this.pos.send(JSON.stringify(o)); } catch (e) { /* dropped on purpose: positions are lossy */ }
      }
    }

    onCtl(data) {
      this.lastRx = clockMs();
      let m;
      try { m = JSON.parse(data); } catch (e) { return; }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'beat') return;
      if (m.t === 'ping') { this.raw({ t: 'pong', id: m.id, their: clockMs() }); return; }
      if (m.t === 'pong') { const r = this.waiting.get(m.id); if (r) { this.waiting.delete(m.id); r(m.their); } return; }
      if (m.t === 'leave') { this.close('left'); return; }
      this.emit('msg', m);
    }

    onPos(data) {
      this.lastRx = clockMs();
      let m;
      try { m = JSON.parse(data); } catch (e) { return; }
      this.emit('pos', m);
    }

    async finish(answerSdp) {
      await this.pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
      this.arm();
    }

    // Host's clock in seconds, on both sides.
    now() { return (clockMs() + this.offset) / 1000; }

    async syncClock() {
      if (this.isHost) { this.offset = 0; return; }
      const samples = [];
      for (let i = 0; i < SYNC_SAMPLES; i++) {
        const id = ++this.pingId;
        const t0 = clockMs();
        const their = await new Promise((res) => {
          this.waiting.set(id, res);
          setTimeout(() => { if (this.waiting.delete(id)) res(null); }, 2000);
          this.raw({ t: 'ping', id });
        });
        if (their === null) continue; // lost or late: skip it
        samples.push({ t0, t1: clockMs(), their });
      }
      if (samples.length) this.offset = offsetFrom(samples);
    }

    async stats() {
      const out = { rttMs: null, kind: 'unknown' };
      try {
        const rep = await this.pc.getStats();
        const all = [];
        rep.forEach((v) => all.push(v));
        const byId = new Map(all.map((v) => [v.id, v]));
        const transport = all.find((v) => v.type === 'transport' && v.selectedCandidatePairId);
        let pair = transport && byId.get(transport.selectedCandidatePairId);
        if (!pair) pair = all.find((v) => v.type === 'candidate-pair' && v.state === 'succeeded' && (v.selected || v.nominated));
        if (pair) {
          const local = byId.get(pair.localCandidateId);
          if (local && local.candidateType) out.kind = local.candidateType;
          if (typeof pair.currentRoundTripTime === 'number') out.rttMs = pair.currentRoundTripTime * 1000;
        }
      } catch (e) { /* leave the unknowns */ }
      return out;
    }

    // reason: 'timeout' | 'silent' | 'closed' | 'left'. Emits 'close' exactly once.
    close(reason = 'closed') {
      if (this.closed) return;
      this.closed = true;
      clearTimeout(this.openTimer);
      clearTimeout(this.backstop);
      clearInterval(this.beatTimer);
      if (reason === 'left') this.raw({ t: 'leave' });
      for (const r of this.waiting.values()) r(null);
      this.waiting.clear();
      // let the leave message out before the connection goes away
      setTimeout(() => { try { this.pc.close(); } catch (e) { /* already closed */ } }, reason === 'left' ? 100 : 0);
      this.emit('close', reason);
    }
  }

  return class FightLink {
    static get ICE() { return ICE; }
    static get GATHER_MS() { return GATHER_MS; }
    static get OPEN_MS() { return OPEN_MS; }
    static get SILENT_MS() { return SILENT_MS; }
    static get BEAT_MS() { return BEAT_MS; }
    static offsetFrom(s) { return offsetFrom(s); }
    static rttFrom(s) { return rttFrom(s); }

    static async host() {
      const pc = new RTCPeerConnection({ iceServers: ICE });
      const link = new Link(pc, true);
      link.adopt(pc.createDataChannel('ctl', { ordered: true }));
      link.adopt(pc.createDataChannel('pos', { ordered: false, maxRetransmits: 0 }));
      await pc.setLocalDescription(await pc.createOffer());
      await gathered(pc);
      return { link, sdp: pc.localDescription.sdp };
    }

    static async guest(offerSdp) {
      const pc = new RTCPeerConnection({ iceServers: ICE });
      const link = new Link(pc, false);
      await pc.setRemoteDescription({ type: 'offer', sdp: offerSdp });
      await pc.setLocalDescription(await pc.createAnswer());
      link.arm();
      await gathered(pc);
      return { link, sdp: pc.localDescription.sdp };
    }
  };
})();

if (typeof module !== 'undefined') module.exports = { offsetFrom: FightLink.offsetFrom, rttFrom: FightLink.rttFrom, FightLink };
