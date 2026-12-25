// The Christmas letter (door 25): a snowy night opens out of the door until it fills the window, the video plays in the
// middle of it with sound, and at the end the night closes back into the door and the calendar carries on.
// The video comes from the main process as ba://asset/christmas-letter (see src/main/letter.js). Uses app.js's el().

let xl = null; // what's playing: { root, video, from, onDone, ... }

const xlWait = (ms) => new Promise((r) => setTimeout(r, ms));
const xlCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Starts loading the video, so it's ready by the time the door is open. letterPlay picks it up.
function letterLoad() {
  const video = el('video', { src: 'ba://asset/christmas-letter', preload: 'auto', playsInline: true, className: 'xl-video' });
  video.load();
  return video;
}

// from(): where the night opens from and closes back to, in window coordinates (asked again at the end, since the
// window changes size). onDone runs once everything is closed, also when the video couldn't play.
async function letterPlay({ video = letterLoad(), from, onDone = () => {} }) {
  if (xl) return;
  const icon = (label, text, onclick) => el('button', { className: 'xl-icon', type: 'button', title: label, ariaLabel: label, textContent: text, onclick });
  const playBtn = icon('Pause', '❚❚', () => xlToggle());
  const muteBtn = icon('Mute', '🔊', () => {
    video.muted = !video.muted;
  });
  const fill = el('div', { className: 'xl-fill' });
  const bar = el('div', { className: 'xl-bar' }, fill);
  const controls = el('div', { className: 'xl-controls' }, playBtn, bar, muteBtn);
  const snow = el('canvas', { className: 'xl-snow' });
  const hello = el('div', { className: 'xl-hello' }, el('span', { textContent: '💌' }), el('p', { textContent: 'There’s a letter behind this door…' }));
  const frame = el('div', { className: 'xl-frame' }, video);
  const root = el('div', { className: 'xl', role: 'dialog', ariaLabel: 'A Christmas letter' }, snow, hello, el('div', { className: 'xl-stage' }, frame, controls), icon('Close', '✕', () => letterClose()));
  root.lastChild.classList.add('xl-close');
  const me = (xl = { root, video, from, onDone, scroll: document.scrollingElement.scrollTop, raf: 0, closing: false, failed: !!video.error });

  video.onerror = () => {
    me.failed = true;
    letterClose();
  };
  video.onplay = video.onpause = () => {
    playBtn.textContent = video.paused ? '▶' : '❚❚';
    playBtn.title = playBtn.ariaLabel = video.paused ? 'Play' : 'Pause';
  };
  video.onvolumechange = () => {
    muteBtn.textContent = video.muted ? '🔇' : '🔊';
    muteBtn.title = muteBtn.ariaLabel = video.muted ? 'Sound on' : 'Mute';
  };
  video.onclick = () => xlToggle();
  video.onended = () => {
    controls.classList.add('done');
    controls.replaceChildren(
      el('button', {
        className: 'ghost small',
        type: 'button',
        textContent: '↺ Watch again',
        onclick: () => {
          controls.classList.remove('done');
          controls.replaceChildren(playBtn, bar, muteBtn);
          video.currentTime = 0;
          video.play().catch(() => {});
        },
      }),
      el('button', { className: 'small', type: 'button', textContent: '🎄 Back to the calendar', onclick: () => letterClose() }),
    );
  };
  const seek = (e) => {
    const r = bar.getBoundingClientRect();
    if (video.duration) video.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * video.duration;
  };
  bar.onpointerdown = (e) => {
    bar.setPointerCapture(e.pointerId);
    seek(e);
  };
  bar.onpointermove = (e) => e.buttons && seek(e);
  document.addEventListener('keydown', xlKey, true);

  document.body.append(root);
  document.body.classList.add('xl-on');
  xlSnow(me, snow, fill);
  if (me.failed) return letterClose();
  await xlIris(me, true);
  if (me.closing) return;
  // Now that the night covers the window, it can grow as tall as the screen without anything jumping.
  await window.ba.letterStage(true).catch(() => {});
  await xlWait(xlCalm() ? 600 : 1500);
  if (me.closing) return;
  hello.classList.add('gone');
  root.classList.add('ready');
  video.volume = 0;
  // The sound comes up softly over the first second.
  const t0 = performance.now();
  const up = setInterval(() => {
    video.volume = Math.min(1, (performance.now() - t0) / 1000);
    if (video.volume >= 1) clearInterval(up);
  }, 40);
  video.play().catch(() => {});
}

function xlToggle() {
  if (!xl || xl.closing) return;
  if (xl.video.paused) xl.video.play().catch(() => {});
  else xl.video.pause();
}

function xlKey(e) {
  if (!xl) return;
  if (e.key === 'Escape') letterClose();
  else if (e.key === ' ' && e.target.tagName !== 'BUTTON') xlToggle();
  else if (e.key === 'ArrowLeft') xl.video.currentTime -= 5;
  else if (e.key === 'ArrowRight') xl.video.currentTime += 5;
  else return;
  e.preventDefault();
  e.stopPropagation();
}

// The night opens out of the door behind a golden light, or closes back into it.
async function xlIris(me, opening) {
  const at = me.from?.() || { x: innerWidth / 2, y: innerHeight / 2 };
  const far = Math.hypot(Math.max(at.x, innerWidth - at.x), Math.max(at.y, innerHeight - at.y)) + 40;
  const circle = (r) => `circle(${r}px at ${at.x}px ${at.y}px)`;
  if (xlCalm()) {
    await me.root.animate([{ opacity: opening ? 0 : 1 }, { opacity: opening ? 1 : 0 }], { duration: 400, fill: 'forwards' }).finished;
    return;
  }
  const frames = [{ clipPath: circle(0) }, { clipPath: circle(far) }];
  const opts = { duration: opening ? 1300 : 800, easing: opening ? 'cubic-bezier(0.6, 0, 0.2, 1)' : 'cubic-bezier(0.5, 0, 0.3, 1)', fill: 'both' };
  const glow = el('div', { className: 'xl-glow' });
  glow.style.background = `radial-gradient(circle at ${at.x}px ${at.y}px, #fffbe8 0, #ffe2a0 30%, #f7b955 70%, #e79a3c 100%)`;
  me.root.before(glow);
  // Opening, the light runs ahead of the night; closing, it follows it back in.
  glow.animate(opening ? frames : [...frames].reverse(), { ...opts, delay: opening ? 0 : 140 });
  const night = me.root.animate(opening ? frames : [...frames].reverse(), { ...opts, delay: opening ? 220 : 0 });
  await night.finished;
  if (opening) {
    night.cancel(); // no clip at all while it's open, so the window can change size
    glow.remove();
  } else {
    await xlWait(140);
    glow.remove();
  }
}

async function letterClose() {
  const me = xl;
  if (!me || me.closing) return;
  me.closing = true;
  document.removeEventListener('keydown', xlKey, true);
  me.root.classList.remove('ready');
  const v0 = me.video.volume;
  for (let i = 1; i <= 8; i++) {
    me.video.volume = Math.max(0, v0 * (1 - i / 8));
    await xlWait(45);
  }
  me.video.onpause = me.video.onerror = null;
  me.video.pause();
  await window.ba.letterStage(false).catch(() => {});
  await xlWait(120); // the page lays itself out at the old size again
  document.scrollingElement.scrollTop = me.scroll; // the taller window may have moved it
  await xlIris(me, false).catch(() => {});
  cancelAnimationFrame(me.raf);
  me.root.remove();
  me.video.removeAttribute('src');
  me.video.load();
  document.body.classList.remove('xl-on');
  xl = null;
  me.onDone(!me.failed);
}

// Snow over the night sky, in three depths, and the progress bar (one loop for both).
function xlSnow(me, canvas, fill) {
  const ctx = canvas.getContext('2d');
  const flakes = Array.from({ length: 110 }, (_, i) => ({ x: Math.random(), y: Math.random(), z: 0.4 + (i % 3) * 0.3, p: Math.random() * 6.28 }));
  let last = performance.now();
  const draw = (now) => {
    me.raf = requestAnimationFrame(draw);
    const dt = Math.min(60, now - last) / 1000;
    last = now;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(innerWidth * dpr);
    const h = Math.round(innerHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
    for (const f of flakes) {
      if (!xlCalm()) f.y += (dt * 42 * f.z * dpr) / h;
      if (f.y > 1.02) [f.y, f.x] = [-0.02, Math.random()];
      ctx.globalAlpha = 0.25 + f.z * 0.55;
      ctx.beginPath();
      ctx.arc(f.x * w + Math.sin(now / 1400 + f.p) * 9 * f.z * dpr, f.y * h, 2.6 * f.z * dpr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (me.video.duration) fill.style.transform = `scaleX(${me.video.currentTime / me.video.duration})`;
  };
  me.raf = requestAnimationFrame(draw);
}
