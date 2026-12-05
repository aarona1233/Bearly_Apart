// The silent link test, inside its hidden window. Host: make an offer, wait for the answer, open, then time a few
// round trips for about 3 seconds. Guest: answer the offer, open, stay until the host hangs up. Then report once.
(() => {
  const MEASURE_MS = 3000;
  const PING_EVERY_MS = 150;
  let done = false;
  const report = (r) => {
    if (done) return;
    done = true;
    window.linkprobe.report(r);
  };
  const median = (a) => {
    const s = a.slice().sort((x, y) => x - y);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };

  // One ping over the link's own ping/pong (the same one syncClock uses); resolves to the round trip in ms or null.
  const pingOnce = (link) => new Promise((res) => {
    const id = ++link.pingId;
    const t0 = performance.now();
    const timer = setTimeout(() => { link.waiting.delete(id); res(null); }, 1000);
    link.waiting.set(id, (their) => { clearTimeout(timer); res(their === null ? null : performance.now() - t0); });
    link.raw({ t: 'ping', id });
  });

  async function measure(link, startedAt) {
    const rtts = [];
    const until = performance.now() + MEASURE_MS;
    while (performance.now() < until && !link.closed) {
      const r = await pingOnce(link);
      if (r !== null) rtts.push(r);
      await new Promise((res) => setTimeout(res, PING_EVERY_MS));
    }
    const s = await link.stats();
    const rttMs = rtts.length ? median(rtts) : s.rttMs;
    report({ ok: true, kind: s.kind, rttMs, ms: Math.round(startedAt) });
    link.close('left');
  }

  window.linkprobe.onStart(async ({ role, sdp }) => {
    const t0 = performance.now();
    try {
      if (role === 'host') {
        const { link, sdp: offer } = await FightLink.host();
        let answered = false; // before the answer, main's own 30 s limit decides (it says their app didn’t answer)
        link.on('close', (why) => { if (answered) report({ ok: false, error: why === 'timeout' ? 'the link never opened' : `the link closed (${why})` }); });
        link.on('open', () => measure(link, performance.now() - t0));
        window.linkprobe.onAnswer((answer) => {
          answered = true;
          link.finish(answer).catch((e) => report({ ok: false, error: e.message }));
        });
        window.linkprobe.sendSdp(offer);
      } else {
        const { link, sdp: answer } = await FightLink.guest(sdp);
        let opened = false;
        link.on('open', () => { opened = true; });
        link.on('close', (why) => report(opened ? { ok: true } : { ok: false, error: `the link closed (${why})` }));
        window.linkprobe.sendSdp(answer);
      }
    } catch (e) {
      report({ ok: false, error: e.message });
    }
  });
})();
