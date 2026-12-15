// The cookie kitchen's own window (kitchen.html, opened from Rooms → 🍪 Kitchen): the lobby, baking against each other,
// Practice alone for the customer, the judging and the result card. Only this window plays: the main window's
// Kitchen tab is a card about it (kitchen-card.js). The scene fills the window, the station controls sit beside it
// (or under it in a tall window), and closing the window leaves the bake. The bake itself is kitchen-game.js on a KitchenMatch; main keeps the
// invites and the tally (kitchen-session.js) and asks the vision model (kitchen-judge.js).
//
// Baking against each other works like the snowball fight: one of you invites, the other joins (main carries both
// over the relay). The inviter's window is the host: it makes the direct link (FightLink) and sends its offer
// through main, the guest's window answers the same way, and from then on everything goes window to window: hello
// (with whether this computer has a vision model), Ready, the start, every move, and the verdict. The host referees
// the shared oven. Once both boxes are served, the window with a vision model judges (the host's if both have one);
// with none, the host's window grades with the game's own scorer. The host reports the winner to main once, for the
// tally. A link that closes before the verdict leaves the bake unfinished: nothing counts.
//
// It opens with its calendar door (main remembers it after the tree comes down). In the Christmas demo only Practice
// works: a real invite in the view belongs to the real app, not to the demo.
//
// Window globals: $, el, toast (app.js), KitchenScene (kitchen-scene.js).

let kv = null; // the kitchen's view from main: { open, demo, status, fid, role, count, seed, me, them, names, tally, needsMe, canInvite, why, … }
let ktShown = false;
let ktGame = null; // the bake on the canvas
let ktResult = null; // the last bake's result, while its card shows
let ktNet = null; // the bake with them this window is in, over the link
let ktNote = null; // in place of the lobby after a bake with them didn't start or didn't finish
let ktJudging = null; // the bake being judged here: { match, net }
let ktHideTimer = 0;

const KT_BEAR = { dudu: 'Dudu', bubu: 'Bubu' };
const KT_DONE = ['declined', 'expired', 'cancelled', 'elsewhere'];
const KT_OFFER_MS = 15_000;
const KT_HIDE_GRACE_MS = 3000;
const KT_COUNTDOWN_S = 3;
// The host gives up on the judging computer's verdict after this and grades with the game's own scorer.
const KT_VERDICT_MS = 200_000;

window.ba.onKitchen?.((view) => {
  const prev = kv;
  kv = view;
  ktNetView(prev, view);
  if (ktShown) ktRender();
});
window.ba.onKitchenSignal?.((sig) => ktSignal(sig));

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return ktHideCancel();
  if (!ktNet || ktHideTimer) return;
  const net = ktNet;
  ktHideTimer = setTimeout(() => {
    ktHideTimer = 0;
    if (ktNet === net && document.hidden) ktLeave();
  }, KT_HIDE_GRACE_MS);
});
function ktHideCancel() {
  clearTimeout(ktHideTimer);
  ktHideTimer = 0;
}
window.addEventListener('pagehide', () => ktAway());

async function ktLoad() {
  if (!kv) {
    const v = await window.ba.kitchenGet();
    if (!kv) {
      kv = v;
      ktNetView(null, v);
    }
  }
  return kv;
}

function kitchenShown(on) {
  const was = ktShown;
  ktShown = on;
  if (!on) {
    ktAway();
    ktStopGame();
    ktResult = null;
    ktNote = null;
    if (was && kv && KT_DONE.includes(kv.status)) window.ba.kitchen({ type: 'leave', fid: kv.fid });
    return;
  }
  ktLoad().then(() => {
    if (ktShown) ktRender();
  });
}

function ktAway() {
  if (ktNet) ktLeave();
  else if (kv && !kv.demo && kv.status === 'inviting') window.ba.kitchen({ type: 'cancel' });
}

function ktLeave() {
  if (!ktNet) return;
  ktNetLeave();
  if (ktShown) ktRender();
}

// ---------- the page ----------

function ktRender() {
  const root = $('kitchen-root');
  if (!root || !kv) return;
  if (!kv.open) {
    ktNetLeave();
    ktStopGame();
    ktResult = null;
    if (root.dataset.view !== 'locked') {
      root.dataset.view = 'locked';
      root.replaceChildren(el('div', { className: 'card' }, el('h2', { textContent: '🍪 Cookie kitchen' }), el('p', { className: 'hint', textContent: 'The cookie kitchen opens with its calendar door.' })));
    }
    return;
  }
  if (root.dataset.view !== 'kitchen' || !$('kitchen-canvas')) {
    root.dataset.view = 'kitchen';
    const head = el('div', { className: 'kt-head' }, el('h2', { textContent: '🍪 Cookie kitchen' }), el('p', { className: 'hint', id: 'kitchen-hint' }));
    const stage = el('div', { className: 'kt-stage' }, el('canvas', { id: 'kitchen-canvas', className: 'kt-canvas' }));
    const ui = el('div', { className: 'kt-ui', id: 'kitchen-ui' });
    const area = el('div', { className: 'kt-area', id: 'kitchen-area' }, el('div', { className: 'kt-wrap', id: 'kitchen-wrap' }, stage, ui));
    root.replaceChildren(el('div', { className: 'card kt-card' }, head, el('div', { className: 'kt-body', id: 'kitchen-body' }, area, el('div', { className: 'kt-controls', id: 'kitchen-controls' }))));
    ktWatchSize(area);
  }
  ktRenderUi();
  ktFit();
  if (!ktGame) ktIdle();
}

// ---------- the scene's size ----------

// The scene keeps its 1000 x 640 shape and is as big as the window allows: the controls go beside it in a wide window
// and under it in a tall one.
const KT_ASPECT = 1000 / 640;
const KT_SIDE_ASPECT = 1.25;
function ktFit() {
  const body = $('kitchen-body');
  const area = $('kitchen-area');
  const wrap = $('kitchen-wrap');
  if (!body || !area || !wrap) return;
  body.classList.toggle('side', window.innerWidth / Math.max(1, window.innerHeight) > KT_SIDE_ASPECT);
  const w = area.clientWidth;
  const h = area.clientHeight;
  if (!w || !h) return;
  const width = Math.floor(Math.min(w, h * KT_ASPECT));
  wrap.style.width = `${width}px`;
  wrap.style.height = `${Math.floor(width / KT_ASPECT)}px`;
}

let ktSizeWatch = null;
function ktWatchSize(area) {
  ktSizeWatch?.disconnect();
  ktSizeWatch = new ResizeObserver(() => {
    ktFit();
    if (!ktGame) ktIdle();
  });
  ktSizeWatch.observe(area);
}
window.addEventListener('resize', () => ktFit());

function ktUiState() {
  if (ktGame && !ktResult) return 'bake';
  if (ktNet && (ktNet.phase === 'connecting' || ktNet.phase === 'ready')) return 'connect';
  if (!kv.demo && kv.needsMe) return 'invited';
  if (!kv.demo && kv.status === 'inviting') return 'inviting';
  if (ktResult) return 'result';
  if (ktNote) return 'note';
  return 'lobby';
}

function ktRenderUi(force = false) {
  const ui = $('kitchen-ui');
  if (!ui) return;
  const t = kv.tally || { dudu: 0, bubu: 0 };
  const state = ktUiState();
  const n = ktNet;
  const key = JSON.stringify([state, kv.demo, kv.canInvite, kv.why, kv.names, kv.me, t, kv.status, kv.fid, kv.role, ktNote, n && [n.phase, n.meReady, n.themReady], !!ktResult]);
  $('kitchen-hint').textContent =
    state === 'bake'
      ? ktGame.them
        ? `A bake-off with ${kv.names.them}. Same order, your own box of six. It counts toward the season.`
        : 'Practice: bake the order for the customer. It doesn’t count.'
      : 'A customer comes in with an order. You each bake a box of six (cut, bake, decorate) and the customer picks the best box.';
  if (!force && ui.dataset.key === key) return;
  ui.dataset.key = key;
  ui.hidden = state === 'bake';
  if (state === 'bake') return ui.replaceChildren();
  const card = { connect: ktConnectCard, result: () => ktResultCard(ktResult, t), invited: ktInvitedCard, inviting: ktInvitingCard, note: ktNoteCard, lobby: () => ktLobby(t) }[state];
  ui.replaceChildren(card());
}

const ktBtn = (text, onclick, className = '') => el('button', { type: 'button', className, textContent: text, onclick });
const ktPop = (...kids) => el('div', { className: 'kt-pop' }, ...kids);

function ktLobby(t) {
  const pop = ktPop();
  const note = kv.demo ? '' : ktDoneNote();
  if (note) pop.append(el('p', { className: 'kt-ask', textContent: note }));
  pop.append(el('h2', { textContent: 'Bake-off! 🍪' }), el('p', { className: 'hint fine', textContent: 'Cut six cookies, bake them golden (not burnt!), decorate them, and serve the box.' }));
  const actions = el('div', { className: 'kt-actions' });
  if (!kv.demo) actions.append(el('button', { type: 'button', textContent: `Invite ${kv.names.them}`, disabled: !kv.canInvite, title: kv.why || '', onclick: () => ktInvite() }));
  actions.append(ktBtn('Practice', () => ktPractice(), kv.demo ? '' : 'ghost'));
  pop.append(actions);
  if (!kv.demo && kv.why) pop.append(el('p', { className: 'hint fine', textContent: kv.why }));
  pop.append(el('p', { className: 'hint fine', textContent: `This season: Dudu ${t.dudu} · Bubu ${t.bubu}` }));
  if (kv.demo) pop.append(el('p', { className: 'hint fine', textContent: '🎬 Demo: practice only' }));
  return pop;
}

function ktDoneNote() {
  const them = kv.names.them;
  const s = kv.status;
  if (s === 'cancelled') return kv.by === 'them' ? `${them} called it off` : '';
  if (kv.role === 'host') return s === 'declined' ? `${them} can’t bake right now` : s === 'expired' ? 'Your invite ran out' : '';
  if (s === 'expired') return `${them}’s invite ran out`;
  if (s === 'elsewhere') return 'You’re in this bake on your other computer';
  return '';
}

function ktInvitingCard() {
  return ktPop(el('h2', { textContent: `Waiting for ${kv.names.them}…` }), el('p', { className: 'hint fine', textContent: `${kv.names.them} gets a little note to join.` }), el('div', { className: 'kt-actions' }, ktBtn('Cancel', () => ktCancelInvite(), 'ghost')));
}

function ktInvitedCard() {
  return ktPop(el('h2', { textContent: `${kv.names.them} wants to bake!` }), el('p', { className: 'kt-ask', textContent: 'Six cookies each 🍪' }), el('div', { className: 'kt-actions' }, ktBtn('Join', () => ktJoin()), ktBtn('Not now', () => window.ba.kitchen({ type: 'decline' }), 'ghost')));
}

function ktConnectCard() {
  const net = ktNet;
  const them = kv.names.them;
  const pop = ktPop();
  const actions = el('div', { className: 'kt-actions' });
  if (net.phase === 'connecting') {
    pop.append(el('h2', { textContent: `Connecting to ${them}…` }), el('p', { className: 'hint fine', textContent: 'This takes a few seconds.' }));
    actions.append(ktBtn('Cancel', () => ktBack(), 'ghost'));
  } else if (!net.meReady) {
    pop.append(el('h2', { textContent: 'You’re connected! 🍪' }), el('p', { className: 'kt-ask', textContent: net.themReady ? `${them} is ready!` : 'Six cookies each' }), el('p', { className: 'hint fine', textContent: 'The order comes in when you’re both ready.' }));
    actions.append(ktBtn('Ready', () => ktReady()), ktBtn('Leave', () => ktBack(), 'ghost'));
  } else {
    pop.append(el('h2', { textContent: 'Ready!' }), el('p', { className: 'hint fine', textContent: `Waiting for ${them} to press Ready…` }));
    actions.append(ktBtn('Leave', () => ktBack(), 'ghost'));
  }
  pop.append(actions);
  return pop;
}

function ktNoteCard() {
  const them = kv.names.them;
  const n = ktNote;
  const pop = ktPop();
  const actions = el('div', { className: 'kt-actions' });
  if (n.kind === 'version') pop.append(el('p', { className: 'kt-ask', textContent: `${them}’s app is on a different version. Update both apps, then invite again.` }));
  else if (n.kind === 'timeout') pop.append(el('p', { className: 'kt-ask', textContent: 'Couldn’t connect directly. A strict network can block this.' }));
  else if (n.kind === 'noanswer') pop.append(el('p', { className: 'kt-ask', textContent: `${them}’s app didn’t answer. It may be closed or asleep.` }));
  else pop.append(el('h2', { textContent: n.kind === 'left' ? `${them} left the kitchen` : `${them}’s connection dropped` }), el('p', { className: 'hint fine', textContent: 'It doesn’t count, so the season tally stays the same.' }));
  actions.append(ktBtn('Invite again', () => ktInvite()), ktBtn('Practice', () => ktPractice(), 'ghost'), ktBtn('Back', () => ktBack(), 'ghost'));
  pop.append(actions);
  return pop;
}

// r: { practice, me, winner, finals: { who: grades }, comments: { who: line }, model, boxes: { who: dataURL } }
function ktResultCard(r, t) {
  const pop = ktPop();
  pop.classList.add('kt-result');
  const crit = [['bake', 'Bake'], ['icing', 'Clean icing'], ['presentation', 'Presentation'], ['inventive', 'Inventive'], ['order', 'The order']];
  if (r.practice) {
    const g = r.finals[r.me];
    const stars = Math.max(1, Math.min(5, Math.round(g.total / 5)));
    pop.append(el('h2', { textContent: `${'⭐'.repeat(stars)}${'☆'.repeat(5 - stars)}` }));
  } else pop.append(el('h2', { textContent: r.winner === r.me ? 'Your box wins! 🎉' : `${KT_BEAR[r.winner]}’s box wins! ${r.winner === 'bubu' ? '🐼' : '🐻'}` }));
  const cols = el('div', { className: 'kt-boxes' });
  for (const who of Object.keys(r.finals)) {
    const g = r.finals[who];
    const col = el('div', { className: `kt-box${r.winner === who ? ' won' : ''}` });
    if (r.boxes?.[who]) col.append(el('img', { src: r.boxes[who], alt: `${KT_BEAR[who]}’s box` }));
    col.append(el('b', { textContent: `${KT_BEAR[who]}${who === r.me ? ' (you)' : ''}: ${g.total}` }));
    const list = el('ul', { className: 'kt-grades' });
    for (const [k, label] of crit) list.append(el('li', { textContent: `${label} ${'●'.repeat(g[k])}${'○'.repeat(5 - g[k])}` }));
    if (g.late) list.append(el('li', { textContent: `Kept the customer waiting −${g.late}` }));
    col.append(list);
    if (r.comments?.[who]) col.append(el('p', { className: 'kt-quote', textContent: `“${r.comments[who]}”` }));
    cols.append(col);
  }
  pop.append(cols);
  pop.append(el('p', { className: 'hint fine', textContent: r.model ? `Judged by ${r.model}` : 'Judged by the kitchen’s own scorecard (no vision model found)' }));
  if (r.practice) pop.append(el('p', { className: 'hint fine', textContent: 'Just practice, so it doesn’t count.' }));
  else pop.append(el('p', { className: 'hint fine', textContent: `This season: Dudu ${t.dudu} · Bubu ${t.bubu}` }));
  pop.append(el('div', { className: 'kt-actions' }, r.practice ? ktBtn('Bake again', () => ktPractice()) : ktBtn('Invite again', () => ktInvite()), ktBtn('Back', () => ktBack(), 'ghost')));
  return pop;
}

// ---------- the bake ----------

function ktMonth() {
  return new Date().getMonth();
}

function ktStartGame(match, { link = null, net = null } = {}) {
  const canvas = $('kitchen-canvas');
  const controls = $('kitchen-controls');
  if (!canvas || !controls) return null;
  ktStopGame();
  ktResult = null;
  ktNote = null;
  const game = new KitchenGame({
    canvas,
    controls,
    match,
    names: kv.names,
    link,
    onAllServed: () => {
      if (ktGame !== game) return;
      if (!net) return ktJudge(match, null);
      if (ktJudgeSide(net) === net.role) ktJudge(match, net);
      else if (net.role === 'host')
        net.verdictWait = setTimeout(() => {
          if (ktNet === net && !net.verdict) ktJudge(match, net);
        }, KT_VERDICT_MS);
    },
  });
  ktGame = game;
  ktRenderUi();
  game.start();
  return game;
}

function ktPractice() {
  if (!kv?.open || ktNet) return;
  const seed = `practice:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 10)}`;
  const match = new KitchenMatch({ seed, players: [kv.me], me: kv.me, referee: true, month: ktMonth() });
  match.begin((performance.timeOrigin + performance.now()) / 1000 + KT_COUNTDOWN_S);
  window.ba.kitchen({ type: 'judge-check', preload: true });
  ktStartGame(match);
}

function ktBack() {
  ktNetLeave();
  ktStopGame();
  ktResult = null;
  ktNote = null;
  if (ktShown) ktRender();
}

function ktStopGame() {
  if (!ktGame) return;
  ktGame.stop();
  ktGame = null;
}

// ---------- judging ----------

// Which window judges: the host's if it has a vision model, else the guest's if it has one, else the host's (with
// the game's own scorer).
function ktJudgeSide(net) {
  if (net.judge.host) return 'host';
  if (net.judge.guest) return 'guest';
  return 'host';
}

async function ktJudge(match, net) {
  const game = ktGame;
  ktJudging = { match, net };
  const at = game ? game.now() : 0;
  const players = match.players;
  const images = {};
  const reports = {};
  const boxes = {};
  for (const p of players) {
    const c = match.counters[p];
    const when = c.served !== null ? match.start + c.served : at;
    boxes[p] = KitchenGame.boxPicture(match.cookiesOf(p, when), c.style);
    images[p] = boxes[p];
    reports[p] = match.factsOf(p, at);
  }
  let verdict = null;
  try {
    const r = await window.ba.kitchen({ type: 'judge', images, reports, order: match.order });
    verdict = r?.verdict || null;
  } catch (e) {
    console.error(e);
  }
  if (ktJudging?.match !== match) return;
  const finals = {};
  const comments = {};
  for (const p of players) {
    finals[p] = KitchenRules.blend(KitchenRules.score(reports[p], match.order), verdict?.scores?.[p]);
    comments[p] = verdict?.comments?.[p] || KitchenRules.line(finals[p], `${match.seed}:${p}`);
  }
  const winner = players.length === 2 ? KitchenRules.winnerOf(finals, match.seed, verdict?.winner) : players[0];
  const result = { finals, comments, winner, model: verdict?.model || null };
  if (net) {
    if (ktNet !== net || net.verdict) return;
    net.link.send({ t: 'verdict', result });
  }
  ktFinish(match, net, result, boxes);
}

// A verdict from the other window (it judged). Only numbers 1..5 and short lines get through.
function ktCleanResult(r, players) {
  if (!r || typeof r !== 'object' || !players.includes(r.winner)) return null;
  const finals = {};
  const comments = {};
  const g = (v) => Math.max(0, Math.min(5, Math.round(Number(v) || 0)));
  for (const p of players) {
    const f = r.finals?.[p];
    if (!f) return null;
    finals[p] = { bake: g(f.bake), icing: g(f.icing), presentation: g(f.presentation), inventive: g(f.inventive), order: g(f.order), late: Math.max(0, Math.min(3, Math.round(Number(f.late) || 0))) };
    finals[p].total = finals[p].bake + finals[p].icing + finals[p].presentation + finals[p].inventive + finals[p].order - finals[p].late;
    comments[p] = String(r.comments?.[p] || '').slice(0, 200);
  }
  return { finals, comments, winner: r.winner, model: r.model ? String(r.model).slice(0, 40) : null };
}

function ktFinish(match, net, result, boxes) {
  ktJudging = null;
  if (net) {
    if (net.verdict) return;
    net.verdict = result;
    clearTimeout(net.verdictWait);
    net.phase = 'result';
    if (net.role === 'host') {
      const score = Object.fromEntries(match.players.map((p) => [p, result.finals[p].total]));
      window.ba.kitchen({ type: 'result', fid: net.fid, winner: result.winner, score }).then((r) => {
        if (!r?.ok) console.warn(`[kitchen] result not on the relay yet, main will try again: ${r?.error}`);
      });
    }
  }
  const at = ktGame ? ktGame.now() : 0;
  const pics = boxes || Object.fromEntries(match.players.map((p) => [p, KitchenGame.boxPicture(match.cookiesOf(p, match.counters[p].served !== null ? match.start + match.counters[p].served : at), match.counters[p].style)]));
  ktStopGame();
  ktResult = { ...result, practice: !net, me: match.me, boxes: pics, net };
  if (net) {
    // the bake is over: the link's job is done
    ktNet = null;
    ktHideCancel();
    net.link.close('left');
    window.ba.kitchen({ type: 'leave', fid: net.fid });
  }
  if (ktShown) ktRender();
  ktRenderUi(true);
}

// ---------- inviting and joining (through main and the relay) ----------

async function ktInvite() {
  if (ktNet) return;
  ktStopGame();
  ktResult = null;
  ktNote = null;
  if (ktShown) ktRender();
  const r = await window.ba.kitchen({ type: 'invite', count: KitchenRules.COUNT });
  if (!r?.ok) toast(r?.error || 'Couldn’t send the invite.');
}

async function ktCancelInvite() {
  const r = await window.ba.kitchen({ type: 'cancel' });
  if (!r?.ok && r?.error) toast(r.error);
}

async function ktJoin() {
  const r = await window.ba.kitchen({ type: 'join' });
  if (!r?.ok) toast(r?.error || 'Couldn’t join.');
}

// ---------- the bake with them: the link (as in fight.js) ----------

function ktNetView(prev, v) {
  const net = ktNet;
  if (net) {
    if (v.fid === net.fid && v.status === 'joined') return;
    if (net.phase === 'result') return;
    ktNet = null;
    ktHideCancel();
    clearTimeout(net.wait);
    if (net.game && ktGame === net.game) ktStopGame();
    net.link?.close('left');
    if (net.role === 'guest' && v.fid === net.fid && v.status === 'expired') ktNote = { kind: 'noanswer', role: net.role };
    return;
  }
  if (v.demo || v.status !== 'joined' || !v.fid) return;
  const fresh = !!prev && prev.fid === v.fid && (prev.status === 'inviting' || prev.status === 'invited');
  if (fresh && ktShown) ktNetStart(v);
  else window.ba.kitchen({ type: 'leave', fid: v.fid });
}

function ktNetStart(v) {
  const net = { fid: v.fid, role: v.role, seed: v.seed, link: null, phase: 'connecting', game: null, match: null, early: [], hello: false, synced: false, meReady: false, themReady: false, signaled: false, wait: 0, judge: { host: false, guest: false }, month: ktMonth(), verdict: null, verdictWait: 0 };
  ktNet = net;
  ktNote = null;
  ktStopGame();
  ktResult = null;
  window.ba.kitchen({ type: 'judge-check' }).then((r) => {
    net.judge[net.role] = !!r?.have;
    net.mineHave = !!r?.have;
    if (net.link?.isOpen) net.link.send({ t: 'judge', have: net.mineHave });
  });
  if (net.role === 'host') ktHostLink(net);
  else
    net.wait = setTimeout(() => {
      if (ktNet === net && !net.link) ktNetClosed(net, 'timeout');
    }, KT_OFFER_MS);
}

async function ktHostLink(net) {
  let made;
  try {
    made = await FightLink.host();
  } catch (e) {
    console.error(e);
    if (ktNet === net) ktNetClosed(net, 'failed');
    return;
  }
  if (ktNet !== net) return made.link.close('left');
  ktAttach(net, made.link);
  const r = await window.ba.kitchen({ type: 'signal', fid: net.fid, kind: 'offer', sdp: made.sdp });
  if (!r?.ok && ktNet === net) ktSignalFailed(r);
}

async function ktGuestLink(net, sdp) {
  clearTimeout(net.wait);
  let made;
  try {
    made = await FightLink.guest(String(sdp || ''));
  } catch (e) {
    console.error(e);
    if (ktNet === net) ktNetClosed(net, 'failed');
    return;
  }
  if (ktNet !== net) return made.link.close('left');
  ktAttach(net, made.link);
  const r = await window.ba.kitchen({ type: 'signal', fid: net.fid, kind: 'answer', sdp: made.sdp });
  if (!r?.ok && ktNet === net) ktSignalFailed(r);
}

function ktSignalFailed(r) {
  toast(r?.error || 'Couldn’t reach the relay.');
  ktNetLeave();
  if (ktShown) ktRender();
}

function ktSignal(sig) {
  const net = ktNet;
  if (!sig || !net || sig.fid !== net.fid || net.signaled) return;
  if (sig.kind === 'offer' && net.role === 'guest') {
    net.signaled = true;
    ktGuestLink(net, sig.sdp);
  } else if (sig.kind === 'answer' && net.role === 'host' && net.link) {
    net.signaled = true;
    net.link.finish(String(sig.sdp || '')).catch((e) => {
      console.error(e);
      net.link.close('timeout');
    });
  }
}

function ktAttach(net, link) {
  net.link = link;
  link.on('open', () => ktNetOpen(net));
  link.on('msg', (m) => ktNetMsg(net, m));
  link.on('close', (reason) => ktNetClosed(net, reason));
  if (link.closed) ktNetClosed(net, 'timeout');
}

async function ktNetOpen(net) {
  if (ktNet !== net) return;
  net.link.send({ t: 'hello', fid: net.fid, month: net.month, v: KitchenRules.VERSION });
  if (net.mineHave !== undefined) net.link.send({ t: 'judge', have: net.mineHave });
  await net.link.syncClock();
  if (ktNet !== net) return;
  net.synced = true;
  ktNetReady(net);
}

function ktNetReady(net) {
  if (net.phase !== 'connecting' || !net.synced || !net.hello) return;
  net.phase = 'ready';
  ktRenderUi(true);
}

function ktNetMsg(net, m) {
  if (ktNet !== net) return;
  const other = net.role === 'host' ? 'guest' : 'host';
  switch (m.t) {
    case 'hello':
      if (m.fid !== net.fid) return net.link.close('closed');
      // both windows have to play by the same rules (0.15.x sent no version: 1)
      if ((m.v || 1) !== KitchenRules.VERSION) return net.link.close('version');
      net.hello = true;
      if (net.role === 'guest' && Number.isInteger(m.month)) net.month = m.month; // the host's month picks the order
      return ktNetReady(net);
    case 'judge':
      net.judge[other] = !!m.have;
      return;
    case 'ready':
      net.themReady = true;
      ktNetGo(net);
      return ktRenderUi(true);
    case 'start':
      if (net.role === 'guest' && Number.isFinite(m.at)) ktNetBake(net, m.at);
      return;
    case 'op':
    case 'oven':
    case 'oven?':
    case 'oven-no':
      if (net.game) net.game.receive(m);
      else if (net.early.length < 400) net.early.push(m);
      return;
    case 'verdict': {
      if (!net.match || net.verdict) return;
      const r = ktCleanResult(m.result, net.match.players);
      if (r) ktFinish(net.match, net, r, null);
      return;
    }
  }
}

function ktReady() {
  const net = ktNet;
  if (!net || net.phase !== 'ready' || net.meReady) return;
  net.meReady = true;
  net.link.send({ t: 'ready' });
  ktNetGo(net);
  ktRenderUi(true);
}

// Both ready: the host picks the start (a short countdown on the shared clock) and tells the guest.
function ktNetGo(net) {
  if (net.phase !== 'ready' || !net.meReady || !net.themReady || net.role !== 'host') return;
  const at = net.link.now() + KT_COUNTDOWN_S;
  net.link.send({ t: 'start', at });
  ktNetBake(net, at);
}

function ktNetBake(net, at) {
  if (net.phase !== 'ready') return;
  net.phase = 'bake';
  const players = ['dudu', 'bubu'];
  const match = new KitchenMatch({ seed: net.seed, players, me: kv.me, referee: net.role === 'host', month: net.month });
  match.begin(at);
  net.match = match;
  window.ba.kitchen({ type: 'judge-check', preload: true });
  const game = ktStartGame(match, { link: net.link, net });
  if (!game) return ktBack();
  net.game = game;
  for (const m of net.early.splice(0)) game.receive(m);
}

function ktNetClosed(net, reason) {
  if (ktNet !== net) return;
  ktNet = null;
  ktHideCancel();
  clearTimeout(net.wait);
  clearTimeout(net.verdictWait);
  window.ba.kitchen({ type: 'leave', fid: net.fid });
  if (net.verdict) return;
  ktJudging = null;
  ktStopGame();
  ktResult = null;
  ktNote = { kind: reason === 'version' ? 'version' : reason === 'left' ? 'left' : net.link?.isOpen ? 'dropped' : net.signaled || reason === 'failed' ? 'timeout' : 'noanswer', role: net.role };
  if (ktShown) ktRender();
}

function ktNetLeave() {
  const net = ktNet;
  if (!net) return;
  ktNet = null;
  ktHideCancel();
  clearTimeout(net.wait);
  clearTimeout(net.verdictWait);
  if (ktGame && ktGame === net.game) ktStopGame();
  ktJudging = null;
  const open = !!net.link?.isOpen;
  net.link?.close('left');
  window.ba.kitchen(open ? { type: 'leave', fid: net.fid } : { type: 'cancel', fid: net.fid });
}

// ---------- behind the cards ----------

// Behind the lobby: the counter with a few cookies cooling on it.
function ktIdle() {
  const c = $('kitchen-canvas');
  if (!c) return;
  const ctx = KitchenGame.fitCanvas(c);
  KitchenScene.drawRoom(ctx);
  const doughs = KitchenRules.DOUGHS;
  CookieShapes.NAMES.slice(0, 6).forEach((shape, i) => {
    CookieArt.drawCookie(ctx, { dough: doughs[i].id, shape, seed: `idle${i}`, bake: 1, spread: 0.2, icing: [], flood: null, toppings: [] }, { x: 120 + i * 152, y: 560, size: 120 });
  });
}

if (document.querySelector('[data-page="kitchen"].on')) kitchenShown(true);
