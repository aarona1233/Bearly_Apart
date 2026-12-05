// The silent link test: a hidden window that makes one direct WebRTC link, measures it and goes away. It is never
// shown, so the other computer sees nothing. The host's offer goes out through onSdp, the answer comes back in as a
// promise (onAnswer); a guest is handed the offer in `sdp`. Resolves { ok, kind, rttMs, ms, error? }.
const path = require('path');
const { BrowserWindow, ipcMain } = require('electron');

const SRC = path.join(__dirname, '..');
const HARD_LIMIT_MS = 30_000;

function runProbe({ role, sdp, onSdp, onAnswer }) {
  return new Promise((resolve) => {
    const win = new BrowserWindow({
      show: false,
      skipTaskbar: true,
      webPreferences: { preload: path.join(SRC, 'app', 'linkprobe-preload.js'), sandbox: true, contextIsolation: true, backgroundThrottling: false },
    });
    const wc = win.webContents;
    let answered = !onAnswer;
    let finished = false;
    const finish = (r) => {
      if (finished) return;
      finished = true;
      clearTimeout(limit);
      ipcMain.removeListener('linkprobe:sdp', onSdpMsg);
      ipcMain.removeListener('linkprobe:result', onResult);
      if (!win.isDestroyed()) win.destroy();
      resolve(r);
    };
    const onSdpMsg = (e, s) => { if (e.sender === wc) onSdp(String(s)); };
    const onResult = (e, r) => { if (e.sender === wc) finish(r || { ok: false, error: 'no result' }); };
    ipcMain.on('linkprobe:sdp', onSdpMsg);
    ipcMain.on('linkprobe:result', onResult);
    const limit = setTimeout(() => finish({ ok: false, error: answered ? 'timeout' : 'no-answer' }), HARD_LIMIT_MS);
    wc.once('did-finish-load', () => wc.send('linkprobe:start', { role, sdp }));
    wc.once('render-process-gone', () => finish({ ok: false, error: 'the test window crashed' }));
    if (onAnswer) {
      onAnswer.then((a) => {
        answered = true;
        if (!finished && !wc.isDestroyed()) wc.send('linkprobe:answer', a);
      });
    }
    win.loadFile(path.join(SRC, 'app', 'linkprobe.html'));
  });
}

module.exports = { runProbe, HARD_LIMIT_MS };
