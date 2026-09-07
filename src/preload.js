'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const send = new Set(['ready', 'desk-count', 'set-ignore', 'context-menu', 'drag-start', 'drag-end']);
contextBridge.exposeInMainWorld('dancy', {
  send(channel, data) { if (send.has(channel)) ipcRenderer.send(channel, data); },
  on(channel, callback) {
    if (channel !== 'office-state' || typeof callback !== 'function') return;
    const listener = (_event, data) => callback(data);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
});
