'use strict';
const path = require('node:path');
const { home, entries, fileDetector } = require('./files');
module.exports = fileDetector('codex', async now => {
  const folders = new Set();
  // Include local and UTC day boundaries: CLI versions differ in their date convention.
  for (const offset of [0, 86400000]) {
    const date = new Date(now - offset);
    folders.add(date.toISOString().slice(0, 10).replaceAll('-', '/'));
    folders.add(`${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}`);
  }
  const groups = await Promise.all([...folders].map(async day => {
    const dir = home('.codex', 'sessions', ...day.split('/'));
    return (await entries(dir)).filter(e => e.isFile() && /^rollout-.*\.jsonl$/.test(e.name))
      .map(e => ({ file: path.join(dir, e.name) }));
  }));
  return groups.flat();
});
