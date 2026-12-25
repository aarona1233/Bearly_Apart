const $ = (id) => document.getElementById(id);
let data = null; // from ba.get(): config, statuses, sendables, scenes, …
let live = null; // pushed by the app whenever something changes

function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...children);
  return e;
}

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2600);
}

function ago(ms) {
  const m = Math.round((Date.now() - ms) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
}

const partner = () => data.config.partner.name || 'your love';
const timeOf = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

// ---------- tabs ------------------------------------------------------------

// Three tabs (Send, Rooms, Bears) plus the gear. Rooms and the gear each hold a few pages, picked in a second row.
const GROUPS = { rooms: ['tree', 'yard', 'fight', 'kitchen', 'booth', 'draft'], gear: ['settings', 'check'] };
const groupOf = (name) => Object.keys(GROUPS).find((g) => GROUPS[g].includes(name)) || '';
let lastRoom = '';
// The rooms there are right now (each shows only in its season, or once unlocked).
const openRooms = () => GROUPS.rooms.filter((r) => !$(`${r}-tab`).hidden);

function showTab(name) {
  const access = name === 'access'; // after an update: only the Full Disk Access step of setup
  if (access) name = 'setup';
  if (name === 'rooms') name = openRooms().includes(lastRoom) ? lastRoom : openRooms()[0] || 'send';
  if (name === 'gear') name = 'settings';
  if (!access && (!document.querySelector(`[data-page="${name}"]`) || (name === 'setup' && data.config.setupDone))) name = 'send';
  document.body.classList.toggle('setup', name === 'setup');
  if (access) startAccessCheck();
  else if (name === 'setup') startSetup();
  const group = groupOf(name);
  if (group === 'rooms') lastRoom = name;
  // The main row lights up the group's tab (Rooms, or the gear); the second row the page itself.
  const main = group === 'gear' ? 'gear-tab' : group === 'rooms' ? 'rooms-tab' : '';
  for (const b of document.querySelectorAll('.tabs [data-tab], #gear-tab')) b.classList.toggle('on', main ? b.id === main : b.dataset.tab === name);
  for (const b of document.querySelectorAll('.subtabs [data-tab]')) b.classList.toggle('on', b.dataset.tab === name);
  for (const n of document.querySelectorAll('.subtabs')) n.hidden = n.dataset.group !== group;
  for (const s of document.querySelectorAll('[data-page]')) s.classList.toggle('on', s.dataset.page === name);
  window.scrollTo(0, 0);
  if (name === 'send' && location.hash === '#send') $('note').focus();
  if (name === 'draft') renderDraft(true);
  // booth.js loads after this file, and the window can open straight onto the Booth tab before it has run.
  if (name === 'booth') typeof renderBooth === 'function' && renderBooth(true);
  else if (typeof boothLeft === 'function') boothLeft();
  if (typeof treeShown === 'function') treeShown(name === 'tree');
  if (typeof yardShown === 'function') yardShown(name === 'yard');
  if (typeof fightShown === 'function') fightShown(name === 'fight');
  if (typeof kitchenShown === 'function') kitchenShown(name === 'kitchen');
}
for (const b of document.querySelectorAll('[data-tab]')) b.addEventListener('click', () => showTab(b.dataset.tab));
window.ba.onShowTab((tab) => {
  showTab(tab);
  if (tab === 'send') $('note').focus();
});

// ---------- live parts (header, banner, status, recent) ----------------------

// Settings → Updates: what the updater is doing, in words.
function renderUpdate() {
  const u = live.update;
  const off = !u || u.status === 'off';
  const when = u?.lastCheckedAt ? ` · checked ${ago(u.lastCheckedAt)}` : '';
  const mac = data.platform === 'darwin';
  const text = off
    ? 'Automatic updates aren’t set up in this build.'
    : {
        idle: `Version ${u.version}. Checks for a new one every hour.`,
        checking: 'Checking for a new version…',
        'up-to-date': `✓ Up to date (version ${u.version})${when}`,
        available: `Version ${u.latest} is out (you have ${u.version}).${mac ? '' : ' Run the new installer to get it.'}`,
        downloading: `⬇️ Downloading version ${u.latest}… ${u.total ? Math.round((100 * u.received) / u.total) : 0}%`,
        installing: `Installing version ${u.latest}: Bearly Apart closes and opens again by itself in a few seconds.`,
        error: `Couldn’t update: ${u.error}${when}`,
      }[u.status] || `Version ${u.version}`;
  $('update-status').textContent = text;
  $('update-summary').textContent = off || u.status === 'up-to-date' || u.status === 'idle' ? 'Updates' : u.status === 'error' ? 'Updates · ⚠️' : 'Updates · new version';
  $('check-update').disabled = off || ['checking', 'downloading', 'installing'].includes(u.status);
  $('auto-update').closest('label').hidden = off || !mac;
  const hasKey = !!data.config.updateToken;
  $('update-key-box').hidden = off;
  $('update-key-set').hidden = !hasKey;
  $('update-key').hidden = $('update-key-save').hidden = hasKey;
}

function renderLive() {
  renderUpdate();
  // Halloween mode dresses the window up (app.css, body.halloween), and so does Christmas (body.christmas).
  document.body.classList.toggle('halloween', !!live.halloween);
  document.body.classList.toggle('christmas', !!live.christmas && !live.halloween);
  renderXmas();
  $('halloween-card').hidden = !live.halloween;
  // After Halloween: who gave whom how many candies (until it's closed).
  $('candy-card').hidden = !live.candyRecap;
  $('candy-text').textContent = live.candyRecap || '';
  const av = $('avatar');
  const hat = !!live.christmas && !live.halloween;
  const look = live.halloween ? 'pumpkin' : `${data.config.partner.character || 'brown'}${hat ? '+hat' : ''}`;
  if (av.dataset.look !== look) {
    av.dataset.look = look;
    av.replaceChildren(live.halloween ? '🎃' : bearFace(data.config.partner.character || 'brown', { hat }));
  }
  for (const n of document.querySelectorAll('.partner-name')) n.textContent = partner();
  // Nothing of Halloween in the Animations tab before it starts (Oct 30 23:59), unless this computer is a tester.
  for (const t of document.querySelectorAll('.tile[data-season="halloween"]')) t.hidden = !live.halloweenOpen;
  $('tester-locked').hidden = !!live.tester;
  $('tester-tools').hidden = !live.tester;
  $('demo-card').hidden = !live.tester; // the demo opens every door, so only a tester gets it
  $('tester-there').textContent = `🎃 Play it on ${partner()}’s screen`;
  const c = data.config;
  const s = data.statuses;
  $('partner-name').textContent = live.paired ? partner() : 'Not paired yet';
  const ps = live.partnerStatus && s[live.partnerStatus.name];
  // "🟢 Here now · 💼 At work" / "💤 Away for 2h · 😴 Sleepy". Older apps don't report presence: last heard instead.
  const pp = live.partnerPresence;
  const where = !pp ? '' : pp.state === 'away' ? `💤 Away for ${ago(pp.at).replace(' ago', '')}` : '🟢 Here now';
  const what = ps ? `${ps.emoji} ${ps.short}` : '';
  $('partner-sub').textContent =
    where || what ? [where, what].filter(Boolean).join(' · ') : live.paired && live.lastHeardAt ? `Last heard from ${ago(live.lastHeardAt)}` : '';
  $('conn').textContent = live.connected ? '● Connected' : '○ Connecting…';
  $('conn').className = `conn ${live.connected ? 'on' : 'off'}`;

  // One banner at a time, most important first.
  const banner = $('banner');
  banner.replaceChildren();
  let msg = null;
  let action = null;
  if (!live.paired) [msg, action] = ['Not connected to your person yet.', ['Connect', () => showTab(data.config.setupDone ? 'settings' : 'setup')]];
  else if (live.imessage === 'no-access')
    [msg, action] = [
      live.justUpdated
        ? 'Bearly Apart was updated, so macOS needs one more click: in Full Disk Access, switch Bearly Apart off and back on (or select it, click −, then + to add it again).'
        : 'Texts can’t be seen yet: give Bearly Apart Full Disk Access.',
      ['Open that setting', () => window.ba.open('fda')],
    ];
  else if (live.imessage === 'missing') msg = 'Texts can’t be seen yet: sign in to Messages on this Mac (with Messages in iCloud on).';
  else if (live.snoozedUntil) [msg, action] = [`🔕 Bears are snoozed until ${timeOf(live.snoozedUntil)}.`, ['Resume', () => window.ba.snooze(0)]];
  else if (live.paused) msg = `⏸ Bears are waiting because ${data.pauseReasons[live.paused] || (live.paused.startsWith('app:') ? `${live.paused.slice(4)} is in front` : live.paused)}. They’ll play as soon as that’s over.`;
  banner.hidden = !msg;
  if (msg) {
    banner.append(el('span', { textContent: msg }));
    if (action) banner.append(el('button', { className: 'ghost small', textContent: action[0], onclick: action[1] }));
  }

  for (const b of document.querySelectorAll('.send-btn')) b.disabled = !live.paired;
  $('note-send').disabled = $('note-later').disabled = !live.paired;

  const mine = live.myStatus && s[live.myStatus.name];
  $('my-status').textContent = mine ? `${mine.emoji} ${mine.short} · ${ago(live.myStatus.at)}` : 'Not set';
  $('status-clear').hidden = !mine;
  for (const chip of document.querySelectorAll('.chip')) {
    chip.classList.toggle('on', chip.dataset.status === live.myStatus?.name);
    chip.disabled = !live.paired;
  }
  $('note-hint').textContent =
    `“Save for their morning” keeps it a secret until the first time ${partner()} is at the computer the next day.` +
    (live.noteJar ? ` ${partner()} saved ${live.noteJar} note${live.noteJar > 1 ? 's' : ''} for your morning 🫙` : '');

  $('draft-tab').hidden = !live.draftOpen;
  $('draft-dot').hidden = !live.draftTurn;
  $('booth-tab').hidden = !live.booth?.tab;
  $('booth-dot').hidden = !live.booth?.needsMe;
  $('tree-tab').hidden = !live.tree?.tab;
  $('yard-tab').hidden = !live.yard?.tab;
  $('yard-dot').hidden = !live.yard?.needsMe;
  $('fight-tab').hidden = !live.fight?.tab;
  $('fight-dot').hidden = !live.fight?.needsMe;
  $('kitchen-tab').hidden = !live.kitchen?.tab;
  $('kitchen-dot').hidden = !live.kitchen?.needsMe;
  $('tree-dot').hidden = !live.tree?.needsMe;
  // Rooms shows when any room is open; its dot when any room is waiting for you.
  $('rooms-tab').hidden = !openRooms().length;
  document.querySelector('.subtabs[data-group="rooms"]').classList.toggle('many', openRooms().length > 4);
  $('rooms-dot').hidden = GROUPS.rooms.every((r) => $(`${r}-dot`).hidden || $(`${r}-tab`).hidden);
  // A room that closes while it's on screen sends you to another one.
  const on = document.querySelector('[data-page].on')?.dataset.page;
  if (groupOf(on) === 'rooms' && $(`${on}-tab`).hidden) showTab('rooms');
  $('check-dot').hidden = !live.check?.results?.some((r) => r.status === 'fail');
  $('gear-dot').hidden = $('check-dot').hidden && !['available', 'error'].includes(live.update?.status);
  // Presence changes switch the lights: the open tree asks again.
  if (typeof treeLive === 'function') treeLive();
  renderDevices();
  renderCheck();
  const list = $('activity');
  list.replaceChildren(
    ...(live.activity.length
      ? live.activity.map((a) => {
          const mark = { sent: ' ✓', seen: ' ✓ 👀 seen', failed: ' ✗ not sent', sending: ' …' }[a.dir === 'in' ? '' : a.state] || '';
          return el(
            'li',
            {},
            el('span', { className: a.dir === 'in' ? 'in' : a.state, textContent: `${a.text}${mark}`, title: a.error || '' }),
            el('span', { className: 'meta', textContent: ago(a.at) }),
          );
        })
      : [el('li', { className: 'empty', textContent: 'Nothing yet.' })]),
  );
}

// ---------- send tab ----------------------------------------------------------

// The window's own bear face (Dudu caramel or Bubu cream), drawn in the bears' outline colour.
// The Send tab's Christmas card: the countdown, and a shortcut to whatever is waiting in the Christmas room.
function renderXmas() {
  const x = live.xmas;
  $('xmas-card').hidden = !x;
  if (!x) return;
  const d = x.day;
  // Season days (src/main/tree.js): 28 is Christmas Eve, 29 Christmas Day, 35 New Year's Eve, 36 New Year's Day.
  const [num, unit, title] =
    d < 28
      ? [String(29 - d), 'days to go', `Christmas with ${partner()}`]
      : d === 28
        ? ['⭐', 'tonight', 'It’s Christmas Eve']
        : d === 29
          ? ['🎄', 'today', 'Merry Christmas!']
          : d < 35
            ? ['❄️', 'holidays', `Holidays with ${partner()}`]
            : d === 35
              ? ['🥂', 'tonight', 'New Year’s Eve']
              : ['✨', 'today', 'Happy New Year!'];
  $('xmas-num').textContent = num;
  $('xmas-unit').textContent = unit;
  $('xmas-title').textContent = title;
  let line;
  let go;
  if (x.waiting.length) {
    const n = x.waiting.length;
    line = n === 1 ? `🎁 Door ${x.waiting[0]} is ready to open.` : `🎁 ${n} doors are ready to open${n <= 4 ? ` (${x.waiting.join(', ')})` : ''}.`;
    go = ['Open it', 'calendar', false];
  } else if (x.choose) {
    line = `🎄 Pick one tree together or your own trees.`;
    go = ['Choose', 'tree', false];
  } else if (x.box) {
    line = `🎀 Your box has ${x.box} thing${x.box === 1 ? '' : 's'} to put on the tree.`;
    go = ['Decorate', 'tree', false];
  } else {
    line = x.next ? `All caught up. Door ${x.next} opens at midnight.` : 'Every door is open. 💕';
    go = ['See the tree', 'tree', true];
  }
  if (x.theyOpened) line += ` ${partner()} opened today’s door too.`;
  $('xmas-line').textContent = (x.demo ? '🎬 Demo · ' : '') + line;
  const b = $('xmas-go');
  b.textContent = go[0];
  b.dataset.view = go[1];
  b.className = go[2] ? 'ghost' : '';
}
$('xmas-go').addEventListener('click', (e) => {
  // trView lives in tree.js (the same window).
  if (typeof trView !== 'undefined') trView = e.currentTarget.dataset.view || 'tree';
  showTab('tree');
});

function bearFace(character, { hat = false } = {}) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 40 40');
  svg.setAttribute('class', `bear-face ${character === 'cream' ? 'cream' : 'brown'}`);
  const add = (tag, attrs) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    svg.append(e);
  };
  add('circle', { cx: 9.5, cy: 10.5, r: 5.5, class: 'fur' });
  add('circle', { cx: 30.5, cy: 10.5, r: 5.5, class: 'fur' });
  add('circle', { cx: 9.5, cy: 10.5, r: 2.4, class: 'inner' });
  add('circle', { cx: 30.5, cy: 10.5, r: 2.4, class: 'inner' });
  add('ellipse', { cx: 20, cy: 22, rx: 14.5, ry: 13, class: 'fur' });
  add('circle', { cx: 14.6, cy: 21, r: 1.6, class: 'eye' });
  add('circle', { cx: 25.4, cy: 21, r: 1.6, class: 'eye' });
  add('ellipse', { cx: 11, cy: 26, rx: 2.6, ry: 1.6, class: 'cheek' });
  add('ellipse', { cx: 29, cy: 26, rx: 2.6, ry: 1.6, class: 'cheek' });
  add('ellipse', { cx: 20, cy: 25.2, rx: 1.8, ry: 1.2, class: 'eye' });
  add('path', { d: 'M17.6 27.6q2.4 2 4.8 0', class: 'mouth' });
  if (hat) {
    // a Santa hat, a little to one side
    add('path', { d: 'M8.6 11.6Q10.4 3 20.6 2.4Q29.6 2 33.8 9.4L30.4 11.6Q28.4 7.6 24.6 8.2Z', class: 'hat' });
    add('rect', { x: 6.6, y: 8.6, width: 25.6, height: 5, rx: 2.5, transform: 'rotate(-5 19.4 11.1)', class: 'hat-trim' });
    add('circle', { cx: 33.6, cy: 10.4, r: 3.1, class: 'hat-trim' });
  }
  return svg;
}

// The picture a send plays on their screen, with my bear in it.
function sendThumb(scene) {
  const asset = data.scenes.find((s) => s.name === scene)?.asset;
  if (!asset) return '';
  const c = data.config;
  return `ba://asset/${encodeURIComponent(asset.replace(/\{pc\}/g, c.me.character).replace(/\{mc\}/g, c.partner.character))}`;
}

// A send button that shows … while sending, then ✓ or ✗. With a picture, it's one of the big quick sends.
function sendButton(emoji, label, send, pic = '') {
  const face = pic ? el('img', { className: 'pic', src: pic, alt: '' }) : el('span', { className: 'emoji', textContent: emoji });
  const b = el('button', { className: `send-btn${pic ? ' big' : ''}`, title: label }, face, el('span', { className: 'lbl', textContent: label }), el('span', { className: 'tick' }));
  b.addEventListener('click', async () => {
    b.className = 'send-btn sending';
    b.querySelector('.tick').textContent = '';
    const r = await send();
    b.className = `send-btn ${r.ok ? 'sent' : 'failed'}`;
    b.querySelector('.tick').textContent = r.ok ? '✓' : '✗';
    if (!r.ok) toast(`Couldn’t send: ${r.error}`);
    else if (r.away) toast(`Sent! ${partner()} is away; it’ll be waiting for them 💌`);
    setTimeout(() => (b.className = `send-btn${pic ? ' big' : ''}`), 2500);
  });
  return b;
}

function buildSend() {
  $('send-hint').textContent = `Plays on ${partner()}’s screen right away. If they’re away or busy it waits, then shows up when they’re back.`;
  $('send-grid').replaceChildren(...Object.entries(data.sendables).map(([type, s]) => sendButton(s.emoji, s.short, () => window.ba.send(type), sendThumb(type))));
  const gifts = Object.entries(data.gifts);
  const more = gifts.filter(([, g]) => !g.season);
  $('more-grid').replaceChildren(
    ...more.map(([gift, g]) => {
      const b = sendButton(g.emoji, g.label, () => window.ba.send('gift', { gift }));
      b.dataset.find = `${gift} ${g.label}`.toLowerCase();
      return b;
    }),
  );
  $('more-count').textContent = `${more.length} more sends`;
  $('more-peek').textContent = `${more
    .slice(0, 4)
    .map(([, g]) => g.label)
    .join(', ')}…`;
  // Halloween (shown while the mode is on): ask for candy, plus the Halloween gifts.
  $('halloween-hint').textContent = `🍬 I want candy sends your bear trick-or-treating on ${partner()}’s screen: they drag a candy into its bucket, and you hear when it lands.`;
  $('halloween-grid').replaceChildren(
    sendButton('🍬', 'I want candy', () => window.ba.send('candy')),
    ...gifts.filter(([, g]) => g.season === 'halloween').map(([gift, g]) => sendButton(g.emoji, g.label, () => window.ba.send('gift', { gift }))),
  );

  $('status-hint').textContent = `${partner()}’s bear acts it out once, and it stays next to your name on their side until you change or clear it.`;
  $('status-chips').replaceChildren(
    ...Object.entries(data.statuses).map(([name, s]) => {
      const chip = el('button', { className: 'chip', textContent: `${s.emoji} ${s.short}` });
      chip.dataset.status = name;
      chip.addEventListener('click', () => setStatus(name, `${s.emoji} ${s.short}`));
      return chip;
    }),
  );
}

// The drawer's search: shows the sends whose name has what you typed.
$('more-search').addEventListener('input', () => {
  const q = $('more-search').value.trim().toLowerCase();
  let shown = 0;
  for (const b of $('more-grid').children) {
    b.hidden = !!q && !b.dataset.find.includes(q);
    shown += b.hidden ? 0 : 1;
  }
  $('more-none').hidden = shown > 0;
});

async function setStatus(name, text) {
  const r = await window.ba.send('status', { status: name });
  toast(r.ok ? (name === 'clear' ? 'Status cleared' : `Status set: ${text}`) : `Couldn’t send: ${r.error}`);
}
$('status-clear').addEventListener('click', () => setStatus('clear'));

async function sendNote(later) {
  const text = $('note').value.trim();
  if (!text) return toast('Write something first 🙂');
  const buttons = [$('note-send'), $('note-later')];
  buttons.forEach((b) => (b.disabled = true));
  toast('Sending…');
  const r = await window.ba.note(text, later);
  buttons.forEach((b) => (b.disabled = false));
  if (r.ok) {
    $('note').value = '';
    toast(later ? `Saved for ${partner()}’s morning 🫙` : 'Delivered 💌');
  } else toast(`Couldn’t send: ${r.error}. Your note is still here.`);
}
$('note-send').addEventListener('click', () => sendNote(false));
$('note-later').addEventListener('click', () => sendNote(true));

// ---------- animations tab ----------------------------------------------------

function buildGallery() {
  $('gallery').replaceChildren(
    ...data.scenes.map((sc) => {
      const play = el('button', { className: 'ghost small', textContent: '▶ Play' });
      play.addEventListener('click', () => window.ba.preview(sc.name));
      const tile = el('div', { className: 'tile', title: sc.name }, sc.thumb ? el('img', { src: sc.thumb, alt: '' }) : '', el('b', { textContent: sc.title }), el('small', { textContent: sc.when }), play);
      if (sc.season) tile.dataset.season = sc.season;
      return tile;
    }),
  );
}

// ---------- settings tab ----------------------------------------------------

function fillZones(selected) {
  const zones = Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : [];
  $('partner-tz').replaceChildren(new Option('(not set)', ''), ...zones.map((z) => new Option(z.replace(/_/g, ' '), z)));
  $('partner-tz').value = selected || '';
}

function fillSettings() {
  const c = data.config;
  $('me-name').value = c.me.name;
  $('me-character').value = c.me.character;
  $('me-handles').value = (c.me.handles || []).join(', ');
  $('partner-name-input').value = c.partner.name;
  $('partner-character').value = c.partner.character;
  fillZones(c.partner.timezone);
  $('handles').value = (c.partner.imessageHandles || []).join('\n');
  $('imessage-block').hidden = data.platform !== 'darwin';
  $('fda-warn').hidden = live.imessage !== 'no-access';
  $('quiet-start').value = c.quietHours.start;
  $('quiet-end').value = c.quietHours.end;
  $('calls').checked = c.pauseDuringCalls;
  $('fullscreen').checked = c.pauseWhenFullscreen;
  $('focus').checked = c.respectFocus;
  $('scale').value = c.scale;
  $('visit').value = c.visitDate;
  c.missing.slice(0, 3).forEach((m, i) => ($(`miss-${i}`).value = m.hours));
  $('login').checked = c.launchAtLogin;
  $('auto-update').checked = c.autoUpdate !== false;
  $('xmas-look').checked = c.christmasLook !== false;
  $('my-code').textContent = c.me.name ? data.pairing : 'Save your name first';
  $('pair-summary').textContent = c.partner.id ? `Connection · paired with ${partner()} 💞` : 'Connection · not paired yet';
  $('link-code').textContent = c.me.name && c.partner.id ? data.linkCode : 'Finish setting up first';
  renderDevices();
  $('profile').textContent = data.profileDir;
  $('sc-url').textContent = `${c.relay.server.replace(/\/+$/, '')}/${c.relay.topic}`;
  const id = c.me.id || '(save your name first)';
  $('sc-tags').textContent = [
    ...Object.entries(data.sendables).map(([type, s]) => `${s.emoji} ${type.padEnd(9)} ba,e.${type},f.${id}`),
    ...Object.entries(data.gifts).map(([gift, g]) => `${g.emoji} ${gift.padEnd(9)} ba,e.gift,g.${gift},f.${id}`),
    ...Object.entries(data.statuses).map(([name, s]) => `${s.emoji} ${name.padEnd(9)} ba,e.status,s.${name},f.${id}`),
  ].join('\n');
}

function collect() {
  const c = data.config;
  return {
    me: { name: $('me-name').value.trim(), character: $('me-character').value, handles: $('me-handles').value.split(/\n|,/).map((s) => s.trim()).filter(Boolean) },
    partner: {
      name: $('partner-name-input').value.trim(),
      character: $('partner-character').value,
      timezone: $('partner-tz').value,
      imessageHandles: $('handles').value.split(/\n|,/).map((s) => s.trim()).filter(Boolean),
    },
    quietHours: { start: $('quiet-start').value, end: $('quiet-end').value },
    pauseDuringCalls: $('calls').checked,
    pauseWhenFullscreen: $('fullscreen').checked,
    respectFocus: $('focus').checked,
    scale: Number($('scale').value),
    visitDate: $('visit').value,
    missing: c.missing.map((m, i) => ({ ...m, hours: Number($(`miss-${i}`)?.value) || m.hours })),
    launchAtLogin: $('login').checked,
    autoUpdate: $('auto-update').checked,
    christmasLook: $('xmas-look').checked,
  };
}

async function reload() {
  data = await window.ba.get();
  live = data.live;
  buildSend();
  buildGallery();
  fillSettings();
  renderLive();
}

$('save').addEventListener('click', async () => {
  if (!$('me-name').value.trim()) return toast('Add your name first 🙂');
  await window.ba.save(collect());
  await reload();
  toast('Saved 💕');
});
$('copy-code').addEventListener('click', () => {
  navigator.clipboard.writeText($('my-code').textContent);
  toast('Copied. Send it to them!');
});
$('pair').addEventListener('click', async () => {
  if (!$('me-name').value.trim()) return toast('Add your name first 🙂');
  await window.ba.save(collect());
  const r = await window.ba.pair($('their-code').value);
  if (!r.ok) return toast(r.error);
  $('their-code').value = '';
  await reload();
  toast('Paired! 💞');
});
// ---------- check tab -------------------------------------------------------

const CHECK_MARK = { ok: '✓', warn: '⚠', fail: '✗', skip: '–' };
function renderCheck() {
  const c = live?.check;
  $('check-partner-label').textContent = `Also ask ${partner()}’s app how it’s doing`;
  $('their-log-title').textContent = `${partner()}’s app log`;
  if (!$('their-log-get').disabled) $('their-log-get').textContent = `Get ${partner()}’s log`;
  $('link-test').hidden = !live?.tester;
  if (!live?.tester) $('link-test-status').hidden = true;
  if (!$('link-test').disabled) $('link-test').textContent = `Test the link with ${partner()}’s app`;
  $('check-run').disabled = !!c?.running;
  $('check-run').textContent = c?.running ? 'Checking…' : 'Run the check';
  if (!c?.at) {
    $('check-summary').textContent = 'Not run yet.';
    $('check-results').replaceChildren();
    return;
  }
  $('check-summary').textContent = c.running ? 'Checking…' : `${c.summary} · ${ago(c.at)}`;
  $('check-summary').className = `check-summary ${c.results.some((r) => r.status === 'fail') ? 'bad' : c.results.some((r) => r.status === 'warn') ? 'meh' : 'good'}`;
  $('check-results').replaceChildren(
    ...c.results.map((r) =>
      el('li', { className: r.status }, el('span', { className: 'mark', textContent: CHECK_MARK[r.status] }), el('div', {}, el('b', { textContent: r.label }), el('small', { textContent: r.detail }))),
    ),
  );
}
$('check-run').addEventListener('click', async () => {
  const r = await window.ba.check({ partner: $('check-partner').checked });
  toast(r.summary === 'everything works' ? 'Everything works 💕' : r.summary);
});
$('check-copy').addEventListener('click', async () => {
  navigator.clipboard.writeText(await window.ba.checkReport());
  toast('Report copied. Paste it in a message.');
});
$('check-log').addEventListener('click', () => window.ba.open('log'));
// Their app's recent log, fetched over the relay (it comes back in a few pieces, up to 25 seconds).
$('their-log-get').addEventListener('click', async () => {
  $('their-log-get').disabled = true;
  $('their-log-get').textContent = 'Asking…';
  $('their-log-status').textContent = `Waiting for ${partner()}’s app…`;
  const r = await window.ba.theirLog();
  $('their-log-get').disabled = false;
  $('their-log-get').textContent = `Get ${partner()}’s log`;
  $('their-log-status').textContent = r.ok ? `Got it at ${new Date(r.at).toLocaleTimeString()}. ${r.note}` : r.error;
  $('their-log').hidden = $('their-log-copy').hidden = !r.ok;
  if (r.ok) {
    $('their-log').textContent = r.text;
    $('their-log').scrollTop = $('their-log').scrollHeight; // newest at the bottom
  }
});
// Tester only: asks their app to make a direct link in a hidden window and times it (up to 30 seconds).
$('link-test').addEventListener('click', async () => {
  $('link-test').disabled = true;
  $('link-test').textContent = 'Testing…';
  $('link-test-status').hidden = false;
  $('link-test-status').textContent = `Waiting for ${partner()}’s app…`;
  const r = await window.ba.linkTest();
  $('link-test').disabled = false;
  $('link-test').textContent = `Test the link with ${partner()}’s app`;
  $('link-test-status').textContent = r.text;
});
// Tester section: unlock with the code, then test candy games here or on their screen.
$('tester-unlock').addEventListener('click', async () => {
  const r = await window.ba.testerUnlock($('tester-code').value);
  $('tester-code').value = '';
  toast(r.ok ? 'Tester tools unlocked 🧪' : 'That’s not the code');
});
$('candy-dismiss').addEventListener('click', () => window.ba.candyDismiss());
$('tester-lock').addEventListener('click', async () => {
  await window.ba.testerLock();
  toast('Tester tools locked 🔒');
});
for (const [id, where] of [
  ['tester-here', 'here'],
  ['tester-there', 'there'],
]) {
  $(id).addEventListener('click', async () => {
    const r = await window.ba.testerCandy(where);
    if (!r.ok) return toast(`Couldn’t start it: ${r.error}`);
    toast(where === 'here' ? 'Test candy game coming up on this screen' : `Sent. When it’s done there, press Get ${partner()}’s log above`);
  });
}
$('their-log-copy').addEventListener('click', () => {
  navigator.clipboard.writeText($('their-log').textContent);
  toast('Log copied.');
});

// "Your computers": this one plus any other computer of mine the relay has heard from.
function renderDevices() {
  const others = Object.values(live?.myDevices || {});
  const row = (name, sub) => el('li', {}, el('span', { textContent: name }), el('span', { className: 'meta', textContent: sub }));
  $('devices').replaceChildren(
    row(`💻 ${data.deviceName}`, 'this computer'),
    ...others.map((d) => row(`💻 ${d.name}`, d.state === 'away' ? `away · ${ago(d.at)}` : `active ${ago(d.at)}`)),
  );
  $('devices-summary').textContent = `Your computers · ${1 + others.length}`;
}
$('copy-link').addEventListener('click', () => {
  navigator.clipboard.writeText($('link-code').textContent);
  toast('Copied. Paste it into your other computer’s setup.');
});
$('use-link').addEventListener('click', async () => {
  if (!confirm('Make this computer use your other computer’s name, bear and connection?')) return;
  const r = await window.ba.pair($('their-link').value);
  if (!r.ok) return toast(r.error);
  if (!r.linked) return toast('That was an invite, so you are now paired with them. For your own computers, use a link code.');
  $('their-link').value = '';
  await reload();
  toast('Linked! This computer now matches your other one 💻💻');
});
$('reset').addEventListener('click', async () => {
  if (!confirm('Make a brand-new code? You will need to pair again.')) return;
  await window.ba.resetPairing();
  await reload();
});
$('open-fda').addEventListener('click', () => window.ba.open('fda'));
$('check-update').addEventListener('click', async () => {
  const s = await window.ba.checkUpdate();
  if (s?.status === 'up-to-date') toast('You have the newest version 🐻');
});
async function saveUpdateKey(key) {
  const r = await window.ba.setUpdateKey(key);
  if (!r.ok) return toast(r.error);
  $('update-key').value = '';
  await reload();
  toast(key ? 'Key saved. Checking for updates…' : 'Key removed');
  if (key) window.ba.checkUpdate();
}
$('update-key-save').addEventListener('click', () => saveUpdateKey($('update-key').value.trim()));
$('update-key-remove').addEventListener('click', () => confirm('Remove the update key from this computer?') && saveUpdateKey(''));
$('auto-update').addEventListener('change', async () => {
  await window.ba.save({ autoUpdate: $('auto-update').checked });
  data.config.autoUpdate = $('auto-update').checked;
});
$('open-profile').addEventListener('click', () => window.ba.open('profile'));
// Bears tab → the Christmas demo: a pretend December on this computer only (tree.js draws its controls).
$('demo-open').addEventListener('click', async () => {
  const r = await window.ba.tree({ type: 'demo', on: true });
  if (r?.ok === false) return toast(r.error);
  // The Christmas room shows once the app says so: wait for that before going there.
  trView = 'calendar'; // tree.js: the demo starts on the calendar
  for (let i = 0; i < 20 && $('tree-tab').hidden; i++) await new Promise((res) => setTimeout(res, 100));
  showTab('tree');
});
$('open-gifs').addEventListener('click', () => window.ba.open('gifs'));

window.ba.onLive((l) => {
  live = l;
  if (!data) return;
  renderLive();
  if (document.body.classList.contains('setup')) setupOnLive();
});
setInterval(() => data && renderLive(), 30_000); // keeps "5m ago" fresh

reload().then(() => showTab(data.config.setupDone ? location.hash.slice(1) || 'send' : 'setup'));
