'use strict';
const fs = require('node:fs');
const path = require('node:path');
const providers = new Set(['claude', 'codex', 'gemini', 'grok', 'ollama']);
module.exports = function fake(file) {
  let dirty = true, stamp = '', cached = [], watcher;
  try { watcher = fs.watch(path.dirname(path.resolve(file)), (_event, name) => {
    if (!name || String(name) === path.basename(file)) dirty = true;
  }); watcher.unref(); } catch { /* Stat polling remains available. */ }
  return { async detect(now = Date.now()) {
    try {
      const info = fs.statSync(file), next = `${info.mtimeMs}:${info.size}`;
      if (dirty || next !== stamp) {
        const data = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (!Array.isArray(data)) return cached;
        cached = data.filter(s => s && typeof s.id === 'string' && providers.has(s.provider) &&
          typeof s.projectName === 'string' && ['working', 'idle', 'ended', 'needs-input'].includes(s.state))
          .map(s => ({ id: s.id, provider: s.provider, projectName: s.projectName.slice(0, 100),
            projectPath: '', state: s.state, alive: s.state !== 'ended', lastActivityMs: now }));
        dirty = false; stamp = next;
      }
    } catch { /* Keep last complete snapshot during atomic replacement / partial writes. */ }
    return cached;
  }, close() { watcher?.close(); } };
};
