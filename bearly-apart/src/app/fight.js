// The Fight tab (Rooms → ❄️ Fight): the snowball fight's lobby, fighting each other, Practice against the
// computer-played bear, and the result card. It opens with its calendar door, like the snowman yard. The fight itself
// is fight-game.js (drawn by fight-draw.js); main keeps the invites and the season tally (fight-session.js) and sends
// its view here.
//
// Fighting each other: one of you invites, the other joins (main carries both over the relay). The inviter's window
// is the host: it makes the direct link (fight-link.js) and sends its offer through main, the guest's window answers
// the same way, and from then on everything goes window to window: hello, Ready, the fight (the host referees it),
// and any rematch over the same link. The host reports each finished fight to main once, for the tally. A link that
// closes before the end makes the fight unfinished on both sides: nothing counts.
//
// Practice never reaches main: it's never counted, and in the Christmas demo it's all there is (any real invite in
// the view is ignored there). Window globals: $, el, toast.

let fv = null; // the fight's view from main: { open, demo, status, fid, role, count, seed, me, them, names, tally, needsMe, canInvite, why, … }
let fgShown = false;
let fgGame = null; // the fight on the canvas
let fgResult = null; // the last fight's result, while its card shows
let fgCount = 3; // the picked count (3, 6 or 8) …
let fgCustomOn = false; // … or a custom one
let fgCustomN = 5;
let fgLobbyRaf = 0;
let fgNet = null; // the fight with them this window is in, over the link (see fgNetStart)
let fgNote = null; // in place of the lobby after a fight with them didn't start or didn't finish: { kind, count }

const FG_BEAR = { dudu: 'Dudu', bubu: 'Bubu' };
const FG_DONE = ['declined', 'expired', 'cancelled', 'elsewhere'];
// A guest who has joined but hears no offer gives up after this: main's own 15 s, which it only checks every 30 s.
const FG_OFFER_MS = 15_000;
// A window that's only covered or briefly hidden (an alt-tab, a popup) counts as hidden; leave a fight only if it stays so this long.
const FG_HIDE_GRACE_MS = 3000;
let fgHideTimer = 0;

window.ba.onFight?.((view) => {
  const prev = fv;
  fv = view;
  fgNetView(prev, view);
  if (fgShown) fgRender();
});
window.ba.onFightSignal?.((sig) => fgSignal(sig));

// A fight with them only runs while both windows show it (a hidden window is throttled anyway), so a window that stays
// hidden or covered for FG_HIDE_GRACE_MS leaves it. An open invite stays when the window is only hidden (a Mac reports
// a merely covered window as hidden): leaving the tab or closing the window withdraws it.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return fgHideCancel();
  if (!fgNet || fgHideTimer) return;
  const net = fgNet;
  fgHideTimer = setTimeout(() => {
    fgHideTimer = 0;
    if (fgNet === net && document.hidden) fgLeaveFight();
  }, FG_HIDE_GRACE_MS);
});
function fgHideCancel() {
  clearTimeout(fgHideTimer);
  fgHideTimer = 0;
}
window.addEventListener('pagehide', () => fgAway());

async function fgLoad() {
  if (!fv) {
    const v = await window.ba.fightGet();
    if (!fv) {
      fv = v;
      fgNetView(null, v); // a fight main still has from before this window loaded is left
    }
  }
  return fv;
}

function fightShown(on) {
  const was = fgShown;
  fgShown = on;
  if (!on) {
    // leaving the tab ends a fight (with them or a practice), withdraws an open invite and closes the result card
    fgAway();
    fgStopGame();
    fgResult = null;
    fgNote = null;
    // how a finished invite ended has been seen now
    if (was && fv && FG_DONE.includes(fv.status)) window.ba.fight({ type: 'leave', fid: fv.fid });
    return;
  }
  fgLoad().then(() => {
    if (fgShown) fgRender();
  });
}

// Leaving the tab or closing the window: leave a fight with them, or withdraw an invite nobody has answered.
function fgAway() {
  if (fgNet) fgLeaveFight();
  else if (fv && !fv.demo && fv.status === 'inviting') window.ba.fight({ type: 'cancel' });
}

function fgLeaveFight() {
  if (!fgNet) return;
  fgNetLeave();
  if (fgShown) fgRender();
}

// ---------- the page ----------

function fgRender() {
  const root = $('fight-root');
  if (!root || !fv) return;
  if (!fv.open) {
    fgNetLeave();
    fgStopGame();
    fgResult = null;
    if (root.dataset.view !== 'locked') {
      root.dataset.view = 'locked';
      root.replaceChildren(el('div', { className: 'card' }, el('h2', { textContent: '❄️ Snowball fight' }), el('p', { className: 'hint', textContent: 'The snowball fight opens with its calendar door.' })));
    }
    return;
  }
  if (root.dataset.view !== 'yard' || !$('fight-canvas')) {
    root.dataset.view = 'yard';
    const head = el('div', { className: 'fight-head' }, el('h2', { textContent: '❄️ Snowball fight' }), el('p', { className: 'hint', id: 'fight-hint' }));
    const stage = el('div', { className: 'fight-stage' }, el('canvas', { id: 'fight-canvas', className: 'fight-canvas' }));
    const ui = el('div', { className: 'fight-ui', id: 'fight-ui' });
    const kbd = (k) => el('kbd', { textContent: k });
    const keys = el(
      'p',
      { className: 'fight-keys' },
      el('b', { textContent: 'Throw:' }),
      ' drag back from anywhere and let go, like a slingshot. ',
      el('b', { textContent: 'Dodge:' }),
      ' ',
      kbd('←'),
      ' ',
      kbd('→'),
      ' (or ',
      kbd('A'),
      ' ',
      kbd('D'),
      ') run, ',
      kbd('Space'),
      ' hop, ',
      kbd('↓'),
      ' duck behind your fort.',
    );
    root.replaceChildren(el('div', { className: 'card fight-card' }, head, el('div', { className: 'fight-wrap' }, stage, ui), keys));
  }
  fgRenderUi();
  if (!fgGame) fgLobbyLoop();
}

// What the card over the yard shows. A fight with them comes first; then an invite (theirs or mine); then a
// practice's result or a note about the last fight; else the lobby.
function fgUiState() {
  if (fgGame && !fgResult) return 'fight';
  if (fgNet && (fgNet.phase === 'connecting' || fgNet.phase === 'ready')) return 'connect';
  // a result with its link still open (Rematch on offer); once the link has gone, a new invite comes first
  if (fgResult?.net && fgResult.net === fgNet) return 'result';
  if (!fv.demo && fv.needsMe) return 'invited';
  if (!fv.demo && fv.status === 'inviting') return 'inviting';
  if (fgResult) return 'result';
  if (fgNote) return 'note';
  return 'lobby';
}

// The card over the yard: the lobby, nothing while a fight runs, then the result.
function fgRenderUi(force = false) {
  const ui = $('fight-ui');
  if (!ui) return;
  const t = fv.tally || { dudu: 0, bubu: 0 };
  const state = fgUiState();
  const n = fgNet;
  const rn = fgResult?.net;
  const key = JSON.stringify([state, fgCount, fgCustomOn, fv.demo, fv.canInvite, fv.why, fv.names, fv.me, t, fv.status, fv.fid, fv.role, fv.count, fgNote, n && [n.phase, n.meReady, n.themReady], rn && [rn.asked, rn.theyAsked, rn.saidNo, rn.gone, fgNet === rn]]);
  $('fight-hint').textContent =
    state === 'fight'
      ? fgGame.mode === 'net'
        ? `A real fight with ${fv.names.them}. It counts toward the season.`
        : `Practice against the computer’s ${FG_BEAR[FightRules.OTHER[fgGame.me]]}. It doesn’t count toward the season.`
      : 'One of you throws all your snowballs while the other dodges, then you swap. Every hit is a point, and the most hits wins.';
  if (!force && ui.dataset.key === key) return;
  ui.dataset.key = key;
  ui.hidden = state === 'fight';
  if (state === 'fight') return ui.replaceChildren();
  const card = { connect: fgConnectCard, result: () => fgResultCard(fgResult, t), invited: fgInvitedCard, inviting: fgInvitingCard, note: fgNoteCard, lobby: () => fgLobby(t) }[state];
  ui.replaceChildren(card());
}

const fgEach = (n) => `${n} snowball${n === 1 ? '' : 's'} each`;
const fgBtn = (text, onclick, className = '') => el('button', { type: 'button', className, textContent: text, onclick });

function fgLobby(t) {
  const pop = el('div', { className: 'fight-pop' });
  // how the last invite ended, until you leave the tab or start something new
  const note = fv.demo ? '' : fgDoneNote();
  if (note) pop.append(el('p', { className: 'fight-ask', textContent: note }));
  const counts = el('div', { className: 'tr-swatches fight-counts' });
  const chip = (label, on, pick) => {
    const b = el('button', { type: 'button', className: `tr-chip${on ? ' on' : ''}`, textContent: label });
    b.onclick = () => {
      pick();
      fgRenderUi(true);
    };
    return b;
  };
  for (const n of [3, 6, 8])
    counts.append(
      chip(String(n), !fgCustomOn && fgCount === n, () => {
        fgCount = n;
        fgCustomOn = false;
      }),
    );
  counts.append(chip('Custom', fgCustomOn, () => (fgCustomOn = true)));
  pop.append(el('p', { className: 'fight-ask', textContent: 'How many snowballs each?' }), counts);
  if (fgCustomOn) {
    const input = el('input', { type: 'number', id: 'fight-custom', min: 1, max: FightRules.CUSTOM_MAX, step: 1, value: String(fgCustomN) });
    input.oninput = () => {
      const n = Math.round(Number(input.value));
      if (n >= 1 && n <= FightRules.CUSTOM_MAX) fgCustomN = n;
    };
    pop.append(el('label', { className: 'fight-custom', htmlFor: 'fight-custom' }, `Snowballs each (1 to ${FightRules.CUSTOM_MAX})`, input));
  }
  const actions = el('div', { className: 'fight-actions' });
  // The demo is practice only; a real invite in its view belongs to the real app, not to the demo.
  if (!fv.demo) actions.append(el('button', { type: 'button', textContent: `Invite ${fv.names.them}`, disabled: !fv.canInvite, title: fv.why || '', onclick: () => fgInvite() }));
  actions.append(el('button', { type: 'button', className: fv.demo ? '' : 'ghost', textContent: `Practice vs ${FG_BEAR[fv.them]}`, onclick: () => fgPractice() }));
  pop.append(actions);
  if (!fv.demo && fv.why) pop.append(el('p', { className: 'hint fine', textContent: fv.why }));
  pop.append(el('p', { className: 'hint fine', textContent: `This season: Dudu ${t.dudu} · Bubu ${t.bubu}` }));
  if (fv.demo) pop.append(el('p', { className: 'hint fine', textContent: '🎬 Demo: practice only' }));
  return pop;
}

function fgDoneNote() {
  const them = fv.names.them;
  const s = fv.status;
  // their invite withdrawn, or they left (host or guest) before the link opened; calling it off yourself needs no note
  if (s === 'cancelled') return fv.by === 'them' ? `${them} called it off` : '';
  if (fv.role === 'host') return s === 'declined' ? `${them} can’t fight right now` : s === 'expired' ? 'Your invite ran out' : '';
  if (s === 'expired') return `${them}’s invite ran out`;
  if (s === 'elsewhere') return 'You’re in this fight on your other computer';
  return '';
}

function fgInvitingCard() {
  const them = fv.names.them;
  return el(
    'div',
    { className: 'fight-pop' },
    el('h2', { textContent: `Waiting for ${them}…` }),
    el('p', { className: 'hint fine', textContent: `${fgEach(fv.count)}. ${them} gets a little note to join.` }),
    el('div', { className: 'fight-actions' }, fgBtn('Cancel', () => fgCancelInvite(), 'ghost')),
  );
}

function fgInvitedCard() {
  return el(
    'div',
    { className: 'fight-pop' },
    el('h2', { textContent: `${fv.names.them} wants a snowball fight!` }),
    el('p', { className: 'fight-ask', textContent: `${fgEach(fv.count)} ❄️` }),
    el('div', { className: 'fight-actions' }, fgBtn('Join', () => fgJoin()), fgBtn('Not now', () => fgDecline(), 'ghost')),
  );
}

function fgConnectCard() {
  const net = fgNet;
  const them = fv.names.them;
  const pop = el('div', { className: 'fight-pop' });
  const actions = el('div', { className: 'fight-actions' });
  if (net.phase === 'connecting') {
    pop.append(el('h2', { textContent: `Connecting to ${them}…` }), el('p', { className: 'hint fine', textContent: 'This takes a few seconds.' }));
    actions.append(fgBtn('Cancel', () => fgBack(), 'ghost'));
  } else if (!net.meReady) {
    pop.append(el('h2', { textContent: `You’re connected! ❄️` }), el('p', { className: 'fight-ask', textContent: net.themReady ? `${them} is ready!` : fgEach(net.count) }), el('p', { className: 'hint fine', textContent: 'The countdown starts when you’re both ready.' }));
    actions.append(fgBtn('Ready', () => fgReady()), fgBtn('Leave', () => fgBack(), 'ghost'));
  } else {
    pop.append(el('h2', { textContent: 'Ready!' }), el('p', { className: 'hint fine', textContent: `Waiting for ${them} to press Ready…` }));
    actions.append(fgBtn('Leave', () => fgBack(), 'ghost'));
  }
  pop.append(actions);
  return pop;
}

// After a fight with them that didn't start (the link never opened) or didn't finish.
function fgNoteCard() {
  const them = fv.names.them;
  const n = fgNote;
  const pop = el('div', { className: 'fight-pop' });
  const actions = el('div', { className: 'fight-actions' });
  if (n.kind === 'timeout') {
    pop.append(el('p', { className: 'fight-ask', textContent: 'Couldn’t connect directly. A strict network can block this.' }));
    actions.append(fgBtn('Try again', () => fgInvite(n.count)), fgBtn('Practice', () => fgPractice(), 'ghost'), fgBtn('Back', () => fgBack(), 'ghost'));
  } else if (n.kind === 'noanswer') {
    // their app never sent its half of the link: it quit or went to sleep, so it's not the network
    pop.append(el('p', { className: 'fight-ask', textContent: n.role === 'guest' ? `That invite ran out. ${them}’s app didn’t answer.` : `${them}’s app didn’t answer. It may be closed or asleep.` }));
    actions.append(fgBtn('Invite again', () => fgInvite(n.count)), fgBtn('Practice', () => fgPractice(), 'ghost'), fgBtn('Back', () => fgBack(), 'ghost'));
  } else {
    pop.append(el('h2', { textContent: n.kind === 'left' ? `${them} left the fight` : `${them}’s connection dropped` }), el('p', { className: 'hint fine', textContent: 'It doesn’t count, so the season tally stays the same.' }));
    actions.append(fgBtn('Invite again', () => fgInvite(n.count)), fgBtn('Back', () => fgBack(), 'ghost'));
  }
  pop.append(actions);
  return pop;
}

function fgResultCard(r, t) {
  const won = r.winner === r.me;
  const pop = el('div', { className: 'fight-pop' });
  pop.append(
    el('h2', { textContent: won ? 'You win! 🎉' : `${FG_BEAR[r.winner]} wins! ${r.winner === 'bubu' ? '🐼' : '🐻'}` }),
    el('p', { className: 'fight-score', textContent: `Dudu ${r.score.dudu} : ${r.score.bubu} Bubu` }),
  );
  if (r.cheated) pop.append(el('p', { className: 'hint fine', textContent: 'Bubu pulled something once 👀' }));
  if (r.sd) pop.append(el('p', { className: 'hint fine', textContent: 'Settled in sudden death' }));
  if (r.practice) pop.append(el('p', { className: 'hint fine', textContent: 'Just practice, so it doesn’t count.' }));
  pop.append(el('p', { className: 'hint fine', textContent: `This season: Dudu ${t.dudu} · Bubu ${t.bubu}` }));
  const actions = el('div', { className: 'fight-actions' });
  const net = r.net;
  const them = fv.names.them;
  if (!net) actions.append(fgBtn('Rematch', () => fgPractice(r.count)), fgBtn('Back', () => fgBack(), 'ghost'));
  else if (net.gone || fgNet !== net) {
    // the link is gone: a rematch needs a new invite
    pop.append(el('p', { className: 'fight-ask', textContent: net.gone === 'left' ? `${them} left` : `${them}’s connection dropped` }));
    actions.append(fgBtn('Invite again', () => fgInvite(r.count)), fgBtn('Back', () => fgBack(), 'ghost'));
  } else if (net.theyAsked) {
    pop.append(el('p', { className: 'fight-ask', textContent: `${them} wants a rematch!` }));
    actions.append(fgBtn('Rematch', () => fgRematch()), fgBtn('Not now', () => fgRematchNo(), 'ghost'), fgBtn('Back', () => fgBack(), 'ghost'));
  } else if (net.asked) {
    pop.append(el('p', { className: 'fight-ask', textContent: `Waiting for ${them}…` }));
    actions.append(fgBtn('Back', () => fgBack(), 'ghost'));
  } else {
    if (net.saidNo) pop.append(el('p', { className: 'fight-ask', textContent: `${them} said not now` }));
    actions.append(fgBtn('Rematch', () => fgRematch()), fgBtn('Back', () => fgBack(), 'ghost'));
  }
  pop.append(actions);
  return pop;
}

// ---------- practice ----------

function fgPickCount() {
  const n = fgCustomOn ? Math.round(Number($('fight-custom')?.value ?? fgCustomN)) : fgCount;
  return n >= 1 && n <= FightRules.CUSTOM_MAX ? n : 0;
}

function fgSeed() {
  return `practice:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 10)}`;
}

function fgPractice(count = fgPickCount()) {
  if (!count) return toast(`Pick 1 to ${FightRules.CUSTOM_MAX} snowballs.`);
  const canvas = $('fight-canvas');
  if (!canvas || !fv?.open || fgNet) return;
  fgStopGame();
  fgResult = null;
  fgNote = null;
  const game = new FightGame({
    canvas,
    me: fv.me,
    names: fv.names,
    count,
    seed: fgSeed(),
    mode: 'practice',
    referee: true,
    onEnd: (result) => {
      if (fgGame !== game) return;
      fgResult = { ...result, practice: true, count, me: game.me };
      fgRenderUi();
    },
    onQuit: () => {
      if (fgGame === game) fgBack();
    },
  });
  fgGame = game;
  fgRenderUi();
  game.start();
}

function fgBack() {
  fgNetLeave();
  fgStopGame();
  fgResult = null;
  fgNote = null;
  if (fgShown) fgRender();
}

function fgStopGame() {
  if (!fgGame) return;
  fgGame.stop();
  fgGame = null;
}

// ---------- inviting and joining (through main and the relay) ----------

async function fgInvite(count = fgPickCount()) {
  if (!count) return toast(`Pick 1 to ${FightRules.CUSTOM_MAX} snowballs.`);
  if (fgNet) return;
  fgStopGame();
  fgResult = null;
  fgNote = null;
  if (fgShown) fgRender();
  const r = await window.ba.fight({ type: 'invite', count });
  if (!r?.ok) toast(r?.error || 'Couldn’t send the invite.');
}

async function fgCancelInvite() {
  const r = await window.ba.fight({ type: 'cancel' });
  if (!r?.ok && r?.error) toast(r.error);
}

async function fgJoin() {
  const r = await window.ba.fight({ type: 'join' });
  if (!r?.ok) toast(r?.error || 'Couldn’t join.');
}

function fgDecline() {
  window.ba.fight({ type: 'decline' });
}

// ---------- the fight with them: the link ----------

// Main's view decides when a fight with them starts here: this window's invite was taken up (it's the host), or it
// joined theirs (the guest). A 'joined' this window didn't just get into is left over from before (the window was
// reloaded and its link went with it), so it's left. If main moves on while the link is still being made (another
// of your computers took it, they called it off, or no offer came), the link is dropped.
function fgNetView(prev, v) {
  const net = fgNet;
  if (net) {
    if (v.fid === net.fid && v.status === 'joined') return;
    fgNet = null;
    fgHideCancel();
    clearTimeout(net.wait);
    if (net.game && fgGame === net.game) fgStopGame();
    net.link?.close('left');
    // main only lets a guest's join run out when no offer ever came: the inviter's app has gone (quit, asleep)
    if (net.role === 'guest' && v.fid === net.fid && v.status === 'expired') fgNote = { kind: 'noanswer', role: net.role, count: net.count };
    return;
  }
  if (v.demo || v.status !== 'joined' || !v.fid) return;
  const fresh = !!prev && prev.fid === v.fid && (prev.status === 'inviting' || prev.status === 'invited');
  if (fresh && fgShown) fgNetStart(v);
  else window.ba.fight({ type: 'leave', fid: v.fid });
}

// net: { fid, role ('host' | 'guest'), count, seed, link, phase ('connecting' → 'ready' → 'fight' ⇄ 'result'),
// round (0, then 1, 2… for rematches), game, early (messages for a game that's about to start), hello, synced,
// meReady, themReady, asked / theyAsked / saidNo (a rematch), gone (why the link closed) }
function fgNetStart(v) {
  const net = { fid: v.fid, role: v.role, count: v.count, seed: v.seed, link: null, phase: 'connecting', round: 0, game: null, early: [], hello: false, synced: false, meReady: false, themReady: false, asked: false, theyAsked: false, saidNo: false, gone: null, signaled: false, wait: 0 };
  fgNet = net;
  fgNote = null;
  fgStopGame();
  fgResult = null;
  if (net.role === 'host') fgHostLink(net);
  else
    net.wait = setTimeout(() => {
      if (fgNet === net && !net.link) fgNetClosed(net, 'timeout');
    }, FG_OFFER_MS);
}

// The host makes the link and sends its offer through main; the answer comes back through fgSignal.
async function fgHostLink(net) {
  let made;
  try {
    made = await FightLink.host();
  } catch (e) {
    console.error(e);
    if (fgNet === net) fgNetClosed(net, 'failed');
    return;
  }
  if (fgNet !== net) return made.link.close('left');
  fgAttach(net, made.link);
  const r = await window.ba.fight({ type: 'signal', fid: net.fid, kind: 'offer', sdp: made.sdp });
  if (!r?.ok && fgNet === net) fgSignalFailed(r);
}

async function fgGuestLink(net, sdp) {
  clearTimeout(net.wait);
  let made;
  try {
    made = await FightLink.guest(String(sdp || ''));
  } catch (e) {
    console.error(e);
    if (fgNet === net) fgNetClosed(net, 'failed');
    return;
  }
  if (fgNet !== net) return made.link.close('left');
  fgAttach(net, made.link);
  const r = await window.ba.fight({ type: 'signal', fid: net.fid, kind: 'answer', sdp: made.sdp });
  if (!r?.ok && fgNet === net) fgSignalFailed(r);
}

// The offer or answer didn't get onto the relay. That's the relay's trouble, not the network's, so it says what the
// relay said, and calls the fight off rather than leaving them waiting for it.
function fgSignalFailed(r) {
  toast(r?.error || 'Couldn’t reach the relay.');
  fgNetLeave();
  if (fgShown) fgRender();
}

// The offer (to the guest) or the answer (to the host). Only the first one for the fight this window is in: the
// relay can replay old ones, and main may pass one on twice.
function fgSignal(sig) {
  const net = fgNet;
  if (!sig || !net || sig.fid !== net.fid || net.signaled) return;
  if (sig.kind === 'offer' && net.role === 'guest') {
    net.signaled = true;
    fgGuestLink(net, sig.sdp);
  } else if (sig.kind === 'answer' && net.role === 'host' && net.link) {
    net.signaled = true;
    net.link.finish(String(sig.sdp || '')).catch((e) => {
      console.error(e);
      net.link.close('timeout');
    });
  }
}

function fgAttach(net, link) {
  net.link = link;
  link.on('open', () => fgNetOpen(net));
  link.on('msg', (m) => fgNetMsg(net, m));
  link.on('pos', (p) => {
    if (fgNet === net && net.game) net.game.receivePos(p);
  });
  link.on('close', (reason) => fgNetClosed(net, reason));
  // it gave up before anyone was listening
  if (link.closed) fgNetClosed(net, 'timeout');
}

// Open: say hello, and the guest sets its clock by the host's before Ready shows (the countdown and every throw run
// on that clock).
async function fgNetOpen(net) {
  if (fgNet !== net) return;
  net.link.send({ t: 'hello', fid: net.fid, me: fv.me });
  await net.link.syncClock();
  if (fgNet !== net) return;
  net.synced = true;
  fgNetReady(net);
}

function fgNetReady(net) {
  if (net.phase !== 'connecting' || !net.synced || !net.hello) return;
  net.phase = 'ready';
  fgRenderUi(true);
}

const fgNetFinished = (net) => net.phase === 'result' || !!net.game?.m.winner;

function fgNetMsg(net, m) {
  if (fgNet !== net) return;
  switch (m.t) {
    case 'hello':
      if (m.fid !== net.fid) return net.link.close('closed'); // a link to some other fight
      net.hello = true;
      return fgNetReady(net);
    case 'ready':
      net.themReady = true;
      fgNetGo(net);
      return fgRenderUi(true);
    case 'step':
    case 'throw':
    case 'ball':
      // the guest's game starts a moment before the host's first step can arrive; the buffer is for safety
      if (net.game) net.game.receive(m);
      else if (net.early.length < 100) net.early.push(m);
      return;
    case 'rematch':
      if (!fgNetFinished(net)) return;
      if (net.asked) return fgRematchGo(net); // both asked at once
      net.theyAsked = true;
      net.saidNo = false;
      return fgRenderUi(true);
    case 'rematch-yes':
      if (net.asked && fgNetFinished(net)) fgRematchGo(net);
      return;
    case 'rematch-no':
      if (!net.asked) return;
      net.asked = false;
      net.saidNo = true;
      return fgRenderUi(true);
  }
}

function fgReady() {
  const net = fgNet;
  if (!net || net.phase !== 'ready' || net.meReady) return;
  net.meReady = true;
  net.link.send({ t: 'ready' });
  fgNetGo(net);
  fgRenderUi(true);
}

function fgNetGo(net) {
  if (net.phase === 'ready' && net.meReady && net.themReady) fgNetFight(net);
}

// Both ready (or a rematch agreed): a new game over the same link. The host referees it and picks the seed (the
// invite's, then one made from it for each rematch), which goes with its start step.
function fgNetFight(net) {
  const canvas = $('fight-canvas');
  if (!canvas) return fgBack();
  fgStopGame();
  fgResult = null;
  fgNote = null;
  net.phase = 'fight';
  net.asked = net.theyAsked = net.saidNo = false;
  const round = net.round;
  const game = new FightGame({
    canvas,
    me: fv.me,
    names: fv.names,
    count: net.count,
    seed: round ? `${net.seed}:r${round}` : net.seed,
    mode: 'net',
    link: net.link,
    referee: net.role === 'host',
    // the host reports each finished fight once (one relay message); every computer of you both counts it once it's
    // on the relay (main keeps one the relay didn't take and sends it again)
    onOver: (result) => {
      if (net.role !== 'host') return;
      window.ba.fight({ type: 'result', fid: net.fid, r: round, ...result }).then((r) => {
        if (!r?.ok) console.warn(`[fight] result not on the relay yet, main will try again: ${r?.error}`);
      });
    },
    onEnd: (result) => {
      if (fgGame !== game) return;
      if (net.game === game) {
        net.phase = 'result';
        net.game = null;
      }
      fgResult = { ...result, count: net.count, me: game.me, net };
      fgRenderUi();
    },
  });
  net.game = game;
  fgGame = game;
  fgRenderUi();
  game.start();
  for (const m of net.early.splice(0)) game.receive(m);
}

function fgRematch() {
  const net = fgNet;
  if (!net || net.phase !== 'result' || net.asked) return;
  if (net.theyAsked) {
    net.link.send({ t: 'rematch-yes' });
    return fgRematchGo(net);
  }
  net.asked = true;
  net.saidNo = false;
  net.link.send({ t: 'rematch' });
  fgRenderUi(true);
}

function fgRematchNo() {
  const net = fgNet;
  if (!net || !net.theyAsked) return;
  net.theyAsked = false;
  net.link.send({ t: 'rematch-no' });
  fgRenderUi(true);
}

function fgRematchGo(net) {
  net.round++;
  fgNetFight(net);
}

// The link closed under us: they left, it dropped, it went quiet for 5 s, or it never opened. Before the end that
// makes the fight unfinished (nothing counts); after it, the result card stays, without Rematch.
function fgNetClosed(net, reason) {
  if (fgNet !== net) return; // this window left it itself
  fgNet = null;
  fgHideCancel();
  clearTimeout(net.wait);
  net.gone = reason;
  window.ba.fight({ type: 'leave', fid: net.fid });
  if (fgNetFinished(net)) {
    if (fgShown) fgRenderUi(true);
    return;
  }
  net.game?.quit(reason);
  fgStopGame();
  fgResult = null;
  fgNote = { kind: fgCloseKind(net, reason), role: net.role, count: net.count };
  if (fgShown) fgRender();
}

// The card follows what went wrong, not only how the link closed. Once it was open: they left, or it dropped. Before:
// their app never sent its half (it quit or is asleep), or both halves came and the two apps still couldn't reach
// each other (a strict network, or Chromium saying 'failed' before the 15 s were up).
function fgCloseKind(net, reason) {
  if (reason === 'left') return 'left';
  if (net.link?.isOpen) return 'dropped';
  return net.signaled || reason === 'failed' ? 'timeout' : 'noanswer';
}

// This window leaves: tell them over the link (they see "left the fight"), and main. Before the link is open there's
// nothing to tell them over, so main calls the fight off over the relay instead (one message): otherwise they'd wait
// out the 15 s and read it as the network failing.
function fgNetLeave() {
  const net = fgNet;
  if (!net) return;
  fgNet = null;
  fgHideCancel();
  clearTimeout(net.wait);
  // the game on the canvas, whether still running or finished behind its result card (onEnd has cleared net.game)
  if (fgGame && (fgGame === net.game || fgResult?.net === net)) fgStopGame();
  if (fgResult?.net === net) fgResult = null;
  const open = !!net.link?.isOpen;
  net.link?.close('left');
  window.ba.fight(open ? { type: 'leave', fid: net.fid } : { type: 'cancel', fid: net.fid });
}

// ---------- behind the cards ----------

// Behind the lobby: the yard with both bears standing by their forts, blinking and breathing.
function fgLobbyLoop() {
  if (fgLobbyRaf) return;
  const bears = { dudu: FightGame.bear('dudu'), bubu: FightGame.bear('bubu') };
  const forts = FightRules.newForts();
  const frame = () => {
    const c = $('fight-canvas');
    if (!fgShown || fgGame || !c || !fv?.open) {
      fgLobbyRaf = 0;
      return;
    }
    if (FightDraw.fit(c)) {
      const you = (k) => `${FG_BEAR[k]}${k === fv.me ? ' (you)' : ''}`;
      FightDraw.frame(c.getContext('2d'), { now: performance.now() / 1000, bears, forts, hud: { names: { dudu: you('dudu'), bubu: you('bubu') }, balls: {}, timer: null } });
    }
    fgLobbyRaf = requestAnimationFrame(frame);
  };
  fgLobbyRaf = requestAnimationFrame(frame);
}

// The window can open straight onto this tab before this file has run (app.js's showTab found no fightShown yet).
if (document.querySelector('[data-page="fight"].on')) fightShown(true);
