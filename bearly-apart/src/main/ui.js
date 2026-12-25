// The app window (Send / Animations / Settings) and the tray/menu-bar menu, plus the IPC between them.
const path = require('path');
const fs = require('fs');
const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage, shell, clipboard, nativeTheme, screen } = require('electron');
const { fitBounds } = require('./window-bounds');
const { findPairingCode } = require('./store');
const { STATUSES, SENDABLES, GIFTS, SCENES: SCENE_ORDER, sceneInfo } = require('./catalog');

const SRC = path.join(__dirname, '..');
const ICONS = path.join(__dirname, '..', '..', 'assets', 'icons');
// The kitchen window's size to start with, and the smallest it goes.
const KITCHEN_SIZE = { width: 1280, height: 860, minWidth: 900, minHeight: 620 };
const IS_MAC = process.platform === 'darwin';
const FDA_URL = 'x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles';

// Why bears are waiting, in words (keys come from Guard.check()).
const PAUSE_REASONS = {
  snoozed: 'snoozed',
  locked: 'the screen is locked',
  'quiet-hours': 'quiet hours',
  away: 'nobody is at the computer',
  focus: 'a Focus / Do Not Disturb is on',
  'screen-share': 'the screen is being shared',
  fullscreen: 'a full-screen app is in front',
};
function pauseText(reason) {
  if (!reason) return '';
  return PAUSE_REASONS[reason] || (reason.startsWith('app:') ? `${reason.slice(4)} is in front` : reason);
}

function ago(ms) {
  const m = Math.round((Date.now() - ms) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
}

class UI {
  constructor({ stores, log, sceneNames, getScene, liveState, pairingCode, linkCode, deviceName, actions }) {
    this.linkCode = linkCode;
    this.deviceName = deviceName;
    this.stores = stores;
    this.log = log;
    this.sceneNames = sceneNames;
    this.getScene = getScene;
    this.liveState = liveState;
    this.pairingCode = pairingCode;
    this.actions = actions;
    this.tray = null;
    this.win = null;
    this.refreshTimer = null;
  }

  start() {
    this.setupIpc();
    const icon = nativeImage.createFromPath(path.join(ICONS, IS_MAC ? 'trayTemplate.png' : 'tray.png'));
    if (IS_MAC) icon.setTemplateImage(true);
    this.tray = new Tray(icon);
    // Left click opens the app (Windows/Linux); the menu is a right click away. The Mac shows the menu.
    if (!IS_MAC) this.tray.on('click', () => this.openWindow());
    this.refreshNow();
    setInterval(() => this.refreshNow(), 60_000); // keeps "5m ago" fresh
  }

  // Coalesces bursts of changes (a relay message updates state several times) into one redraw.
  refresh() {
    if (this.refreshTimer) return;
    this.refreshTimer = setTimeout(() => this.refreshNow(), 80);
  }

  refreshNow() {
    clearTimeout(this.refreshTimer);
    this.refreshTimer = null;
    if (this.tray) {
      const st = this.stores.state.data;
      const status = st.partnerStatus && STATUSES[st.partnerStatus.name];
      if (IS_MAC) this.tray.setTitle(status ? status.emoji : '');
      this.tray.setToolTip(`Bearly Apart${status ? ` — ${this.stores.config.data.partner.name} ${status.label}` : ''}`);
      this.tray.setContextMenu(this.buildMenu());
    }
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send('live', this.liveState());
  }

  // The draft game has its own channel: the window redraws it only when the game changes.
  sendDraft() {
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send('draft', this.actions.draftView());
  }

  sendBooth() {
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send('booth', this.actions.boothView());
  }

  sendTree() {
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send('tree', this.actions.treeView());
  }

  sendYard() {
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send('yard', this.actions.yardView());
  }

  sendFight() {
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send('fight', this.actions.fightView());
  }

  sendFightSignal(sig) {
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send('fight-signal', sig);
  }

  // The kitchen's view goes to both windows: the kitchen window plays, the main window's Kitchen tab shows a card.
  sendKitchen() {
    const view = this.actions.kitchenView();
    for (const w of [this.win, this.kitchenWin]) if (w && !w.isDestroyed()) w.webContents.send('kitchen', view);
  }

  // The link's offer and answer: only the kitchen window makes the link.
  sendKitchenSignal(sig) {
    if (this.kitchenWin && !this.kitchenWin.isDestroyed()) this.kitchenWin.webContents.send('kitchen-signal', sig);
  }

  kitchenOpen() {
    return !!this.kitchenWin && !this.kitchenWin.isDestroyed();
  }

  sendBoothNote(text) {
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send('booth-note', text);
  }

  sendDraftNote(text) {
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send('draft-note', text);
  }

  // ---------- window -------------------------------------------------------

  openWindow(tab) {
    // A menu-bar app (no Dock icon) isn't brought to the front by itself, so the window could open behind others.
    if (IS_MAC) app.focus({ steal: true });
    if (this.win && !this.win.isDestroyed()) {
      if (tab) this.win.webContents.send('show-tab', tab);
      if (this.win.isMinimized()) this.win.restore();
      this.win.show();
      return this.win.focus();
    }
    this.win = new BrowserWindow({
      width: 560,
      height: 780,
      minWidth: 420,
      minHeight: 500,
      fullscreenable: false,
      title: 'Bearly Apart',
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#221715' : '#fffaf5',
      autoHideMenuBar: true,
      webPreferences: { preload: path.join(SRC, 'app', 'preload.js'), sandbox: true, contextIsolation: true },
    });
    this.win.loadFile(path.join(SRC, 'app', 'index.html'), tab ? { hash: tab } : undefined);
    if (IS_MAC) app.dock?.show();
    this.win.on('closed', () => {
      this.win = null;
      this.letterBounds = null;
      this.actions.fightWindowClosed();
      if (IS_MAC && !this.kitchenOpen()) app.dock?.hide();
    });
  }

  // The Christmas letter plays in the window: as tall as the screen allows while it's on, then back to how it was.
  letterStage(on) {
    const win = this.win;
    if (!win || win.isDestroyed()) return;
    if (on && !this.letterBounds && !win.isMaximized()) {
      const b = win.getBounds();
      const area = screen.getDisplayMatching(b).workArea;
      const width = Math.min(area.width, Math.max(b.width, Math.round(area.height * 0.62)));
      const x = Math.round(Math.max(area.x, Math.min(area.x + area.width - width, b.x + (b.width - width) / 2)));
      this.letterBounds = b;
      win.setBounds({ x, y: area.y, width, height: area.height }, true);
    } else if (!on && this.letterBounds) {
      win.setBounds(this.letterBounds, true);
      this.letterBounds = null;
    }
  }

  // The cookie kitchen's own window (kitchen.html), big enough to see the cookies close up. Only it runs the bake;
  // closing it leaves the bake (main's kitchenWindowClosed), as leaving the kitchen always has. It opens where it was
  // last time (state.json's kitchenBounds) if that's still on a screen.
  openKitchen() {
    if (IS_MAC) app.focus({ steal: true });
    if (this.kitchenOpen()) {
      const w = this.kitchenWin;
      if (w.isMinimized()) w.restore();
      w.show();
      w.focus();
      return;
    }
    const areas = [screen.getPrimaryDisplay(), ...screen.getAllDisplays()].map((d) => d.workArea);
    const bounds = fitBounds(this.stores.state.data.kitchenBounds, areas, KITCHEN_SIZE);
    const win = new BrowserWindow({
      ...bounds,
      minWidth: KITCHEN_SIZE.minWidth,
      minHeight: KITCHEN_SIZE.minHeight,
      title: 'Cookie kitchen',
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#221715' : '#fffaf5',
      autoHideMenuBar: true,
      webPreferences: { preload: path.join(SRC, 'app', 'preload.js'), sandbox: true, contextIsolation: true },
    });
    this.kitchenWin = win;
    win.loadFile(path.join(SRC, 'app', 'kitchen.html'));
    if (IS_MAC) app.dock?.show();
    // Where it is, kept as it moves (a close from the page itself can skip 'close'), and saved when it closes.
    let last = win.getNormalBounds();
    let saveTimer = null;
    const save = () => this.stores.state.set({ kitchenBounds: last });
    const keep = () => {
      if (win.isDestroyed() || win.isMinimized() || win.isFullScreen()) return;
      last = win.getNormalBounds();
      clearTimeout(saveTimer);
      saveTimer = setTimeout(save, 500);
    };
    win.on('resize', keep);
    win.on('move', keep);
    win.on('close', keep);
    win.on('closed', () => {
      clearTimeout(saveTimer);
      save();
      if (this.kitchenWin === win) this.kitchenWin = null;
      this.actions.kitchenWindowClosed();
      this.sendKitchen();
      if (IS_MAC && !(this.win && !this.win.isDestroyed())) app.dock?.hide();
    });
    win.webContents.once('did-finish-load', () => this.sendKitchen());
  }

  // ---------- tray / menu-bar menu -----------------------------------------

  buildMenu() {
    const cfg = this.stores.config.data;
    const st = this.stores.state.data;
    const live = this.liveState();
    const partner = cfg.partner.name || 'your love';
    const paired = live.paired;
    const status = st.partnerStatus && STATUSES[st.partnerStatus.name];
    const items = [];
    items.push({
      label: paired
        ? `💞 ${partner}${st.partnerPresence?.state === 'away' ? `  💤 away ${ago(st.partnerPresence.at).replace(' ago', '')}` : st.partnerPresence ? '  🟢 here' : ''}${status ? `  ${status.emoji} ${status.short}` : ''}`
        : '💞 Not paired yet — open Bearly Apart',
      enabled: false,
    });
    items.push({ label: live.connected ? '● Connected' : '○ Connecting…', enabled: false });
    if (live.paused) items.push({ label: `⏸ Bears are waiting: ${pauseText(live.paused)}`, enabled: false });
    if (IS_MAC && cfg.imessage.enabled) {
      if (live.imessage === 'no-access') items.push({ label: '⚠️ iMessage: grant Full Disk Access…', click: () => shell.openExternal(FDA_URL) });
      else if (live.imessage === 'missing') items.push({ label: '⚠️ iMessage: sign in to Messages on this Mac', enabled: false });
      else if (live.imessage === 'ok' && !cfg.partner.imessageHandles.length) items.push({ label: '⚠️ iMessage: add their number in Settings', click: () => this.openWindow('settings') });
      else if (live.imessage === 'ok') items.push({ label: '✓ Watching iMessage', enabled: false });
    }
    if (live.draftTurn && live.draftOpen) items.push({ label: '🎲  Your move in Draft…', click: () => this.openWindow('draft') });
    if (live.booth?.open) items.push({ label: live.booth.needsMe ? '📸  The photo booth is waiting for you…' : '📸  Photo booth…', click: () => this.openWindow('booth') });
    if (live.tree?.tab) items.push({ label: live.tree.needsMe ? '🎄  The tree is waiting for you…' : '🎄  Christmas tree…', click: () => this.openWindow('tree') });
    if (live.yard?.tab) items.push({ label: live.yard.needsMe ? '⛄  A snowman is waiting for you…' : '⛄  Snowman yard…', click: () => this.openWindow('yard') });
    items.push({ type: 'separator' });
    for (const [type, s] of Object.entries(SENDABLES)) {
      items.push({ label: `${s.emoji}  Send ${s.short.toLowerCase()}`, enabled: paired, click: () => this.actions.sendEvent(type, {}, { notify: true }) });
    }
    // Halloween: ask for candy (their screen gets your bear trick-or-treating), and the Halloween gifts.
    if (live.halloween) items.push({ label: '🍬  I want candy', enabled: paired, click: () => this.actions.sendEvent('candy', {}, { notify: true }) });
    items.push({
      label: '✨  Send more…',
      enabled: paired,
      submenu: Object.entries(GIFTS)
        .filter(([, g]) => !g.season || (g.season === 'halloween' && live.halloween))
        .map(([gift, g]) => ({ label: `${g.emoji}  ${g.label}`, click: () => this.actions.sendEvent('gift', { gift }, { notify: true }) })),
    });
    const mine = st.myStatus?.name;
    items.push({
      label: `📣  My status${mine && STATUSES[mine] ? `: ${STATUSES[mine].emoji} ${STATUSES[mine].short}` : ''}`,
      enabled: paired,
      submenu: [
        ...Object.entries(STATUSES).map(([name, s]) => ({
          label: `${s.emoji}  ${s.short}`,
          type: 'checkbox',
          checked: name === mine,
          click: () => this.actions.sendEvent('status', { status: name }, { notify: true }),
        })),
        { type: 'separator' },
        { label: 'Clear my status', enabled: !!mine, click: () => this.actions.sendEvent('status', { status: 'clear' }, { notify: true }) },
      ],
    });
    items.push({ label: '💌  Write a love note…', enabled: paired, click: () => this.openWindow('send') });
    items.push({ type: 'separator' });
    // On by itself for Halloween (Oct 30 23:59 → Oct 31 15:59); switch it on or off here any time.
    if (live.halloweenOpen) items.push({ label: '🎃  Halloween mode', type: 'checkbox', checked: !!live.halloween, click: () => this.actions.toggleHoliday('halloween') });
    items.push(
      live.snoozedUntil
        ? { label: `🔕 Snoozed until ${new Date(live.snoozedUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} — resume`, click: () => this.actions.snooze(0) }
        : {
            label: '🔕  Snooze bears',
            submenu: [
              { label: '30 minutes', click: () => this.actions.snooze(30) },
              { label: '1 hour', click: () => this.actions.snooze(60) },
              { label: '3 hours', click: () => this.actions.snooze(180) },
              { label: 'Until tomorrow morning', click: () => this.actions.snoozeUntilMorning() },
            ],
          },
    );
    items.push({ label: '🐻  Open Bearly Apart…', click: () => this.openWindow() });
    items.push({
      label: '🩺  Check that everything works…',
      click: () => {
        this.openWindow('check');
        this.actions.runChecks({ partner: true });
      },
    });
    const up = live.update;
    if (up && up.status !== 'off') {
      const busy = ['checking', 'downloading', 'installing'].includes(up.status);
      items.push({
        label: up.status === 'downloading' ? '⬇️  Downloading an update…' : up.status === 'installing' ? '⬆️  Installing an update…' : `Check for updates (${app.getVersion()})`,
        enabled: !busy,
        click: () => this.actions.checkForUpdates(),
      });
    }
    items.push({ type: 'separator' });
    items.push({ label: 'Quit Bearly Apart', click: () => app.quit() }); // no role: its Ctrl+Q accelerator makes GTK complain without a tray
    return Menu.buildFromTemplate(items);
  }

  // Animations tab: friendly name, when it plays, and the first bear as a thumbnail.
  sceneList() {
    const c = this.stores.config.data;
    const order = Object.keys(SCENE_ORDER);
    const rank = (n) => (order.includes(n) ? order.indexOf(n) : n.startsWith('status-') ? order.length : order.length + 1);
    return this.sceneNames()
      .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
      .map((name) => {
        const asset = this.getScene(name)?.actors?.[0]?.asset || '';
        const file = asset.replace(/\{pc\}/g, c.partner.character).replace(/\{mc\}/g, c.me.character);
        return { ...sceneInfo(name), thumb: file ? `ba://asset/${encodeURIComponent(file)}` : '', asset };
      });
  }

  // ---------- IPC for the window -------------------------------------------

  setupIpc() {
    const { actions } = this;
    ipcMain.handle('app:get', () => ({
      // The update key stays in the main process: the window only learns whether there is one.
      config: { ...this.stores.config.data, updateToken: this.stores.config.data.updateToken ? 'set' : '' },
      pairing: this.pairingCode(),
      linkCode: this.linkCode(),
      deviceName: this.deviceName,
      platform: process.platform,
      profileDir: app.getPath('userData'),
      statuses: STATUSES,
      sendables: SENDABLES,
      gifts: GIFTS,
      scenes: this.sceneList(),
      pauseReasons: PAUSE_REASONS,
      live: this.liveState(),
    }));
    ipcMain.handle('app:send', (_, { type, status, gift }) => {
      if (type === 'status') return actions.sendEvent(type, { status: String(status) });
      if (type === 'gift') return GIFTS[gift] ? actions.sendEvent(type, { gift }) : { ok: false, error: 'unknown gift' };
      return SENDABLES[type] || type === 'candy' ? actions.sendEvent(type) : { ok: false, error: 'unknown type' };
    });
    ipcMain.handle('app:note', (_, { text, later }) => {
      const t = String(text || '').trim().slice(0, 2000);
      if (!t) return { ok: false, error: 'write something first' };
      return actions.sendEvent(later ? 'jar' : 'note', { text: t });
    });
    ipcMain.handle('app:preview', (_, name) => actions.preview(String(name)));
    ipcMain.handle('app:snooze', (_, mins) => actions.snooze(Number(mins) || 0));
    ipcMain.handle('app:save', (_, patch) => actions.saveSettings(patch));
    ipcMain.handle('app:pair', (_, code) => {
      try {
        const r = actions.pair(code);
        return { ok: true, linked: !!r.linked };
      } catch (err) {
        return { ok: false, error: err.message };
      }
    });
    ipcMain.handle('app:reset-pairing', () => actions.resetPairing());
    ipcMain.handle('app:check-update', () => actions.checkForUpdates());
    ipcMain.handle('app:update-key', (_, key) => actions.setUpdateKey(key));
    ipcMain.handle('app:clipboard-code', () => findPairingCode(clipboard.readText()));
    ipcMain.handle('app:setup', (_, step) => {
      if (step === 'texts') return actions.checkTextAccess();
      if (step === 'relaunch') return actions.relaunch();
      if (step === 'in-apps') return !IS_MAC || app.isInApplicationsFolder();
    });
    ipcMain.handle('app:open', (_, what) => {
      if (what === 'fda') shell.openExternal(FDA_URL);
      if (what === 'gifs') {
        fs.mkdirSync(actions.userAssetsDir(), { recursive: true });
        shell.openPath(actions.userAssetsDir());
      }
      if (what === 'profile') shell.openPath(app.getPath('userData'));
      if (what === 'log' && actions.logFile()) shell.showItemInFolder(actions.logFile());
    });
    // The Check tab: run every check (optionally asking their app too), and the report to copy.
    ipcMain.handle('app:check', async (_, { partner = true } = {}) => {
      const r = await actions.runChecks({ partner: !!partner });
      return { ...r, report: actions.checkReport() };
    });
    ipcMain.handle('app:check-report', () => actions.checkReport());
    ipcMain.handle('app:their-log', () => actions.fetchPartnerLog());
    ipcMain.handle('app:link-test', () => (this.stores.state.data.testerUnlocked ? actions.runLinkTest() : { ok: false, text: 'Tester only.' }));
    ipcMain.handle('app:tester-unlock', (_, code) => actions.unlockTester(code));
    ipcMain.handle('app:tester-lock', () => actions.lockTester());
    ipcMain.handle('app:candy-dismiss', () => actions.dismissCandyRecap());
    ipcMain.handle('app:draft', (_, action) => actions.draftAction(action));
    ipcMain.handle('app:draft-get', () => actions.draftView());
    ipcMain.handle('app:booth', (_, action) => actions.boothAction(action));
    ipcMain.handle('app:booth-get', () => actions.boothView());
    ipcMain.handle('app:booth-photos', (_, sid) => actions.boothPhotos(String(sid)));
    ipcMain.handle('app:booth-assets', () => actions.boothAssets());
    ipcMain.handle('app:tree', (_, action) => actions.treeAction(action));
    ipcMain.handle('app:tree-get', () => actions.treeView());
    ipcMain.handle('app:letter-stage', (_, on) => this.letterStage(!!on));
    ipcMain.handle('app:yard', (_, action) => actions.yardAction(action));
    ipcMain.handle('app:yard-get', () => actions.yardView());
    ipcMain.handle('app:fight', (_, action) => actions.fightAction(action));
    ipcMain.handle('app:fight-get', () => actions.fightView());
    ipcMain.handle('app:kitchen', (_, action) => actions.kitchenAction(action));
    ipcMain.handle('app:kitchen-get', () => actions.kitchenView());
    ipcMain.handle('app:kitchen-open', () => {
      this.openKitchen();
      return { ok: true };
    });
    ipcMain.handle('app:tester-candy', (_, where) => actions.testCandy(where === 'there' ? 'there' : 'here'));
    // From the overlay: someone clicked a bear.
    ipcMain.on('poke-back', () => actions.sendEvent('poke'));
  }
}

module.exports = { UI, pauseText, ago };
