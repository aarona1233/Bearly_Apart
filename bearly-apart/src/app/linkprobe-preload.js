const { contextBridge, ipcRenderer } = require('electron');

// The hidden link-test window's whole API. Channel names start with 'linkprobe:' so nothing else listens to them.
contextBridge.exposeInMainWorld('linkprobe', {
  onStart: (fn) => ipcRenderer.on('linkprobe:start', (_, o) => fn(o)), // { role, sdp? }
  onAnswer: (fn) => ipcRenderer.on('linkprobe:answer', (_, sdp) => fn(sdp)),
  sendSdp: (sdp) => ipcRenderer.send('linkprobe:sdp', sdp),
  report: (result) => ipcRenderer.send('linkprobe:result', result),
});
