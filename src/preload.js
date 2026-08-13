const { contextBridge, ipcRenderer } = require('electron');

const SEND = ['ready', 'prop-ready', 'context-menu', 'drag-start', 'drag-end', 'set-ignore', 'status', 'tray-icon', 'audio-error'];
const RECV = ['settings', 'walk', 'walk-end', 'act', 'prop-state', 'water', 'munch', 'ball-motion', 'cursor', 'drag-swing', 'goal', 'holding'];

contextBridge.exposeInMainWorld('dancy', {
  send: (channel, data) => {
    if (SEND.includes(channel)) ipcRenderer.send(channel, data);
  },
  on: (channel, fn) => {
    if (RECV.includes(channel)) ipcRenderer.on(channel, (_e, data) => fn(data));
  },
});
