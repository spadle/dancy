'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const config = require('./config');
const { pendingInTail, tail } = require('./attention');
const home = (...parts) => path.join(os.homedir(), ...parts);
const basename = value => String(value || '').replace(/[\\/]+$/, '').split(/[\\/]/).pop() || 'untitled';
const scratch = value => /(?:appdata[\\/-]+local[\\/-]+temp|temp[\\/-]+claude|[\\/]tmp[\\/])/i.test(value || '');
async function entries(dir) { try { return await fs.readdir(dir, { withFileTypes: true }); } catch { return []; } }
async function stat(file) { try { return await fs.stat(file); } catch { return null; } }
async function prefix(file) {
  let handle;
  try {
    handle = await fs.open(file, 'r');
    const buffer = Buffer.alloc(65536);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    return buffer.toString('utf8', 0, bytesRead);
  } catch { return ''; } finally { await handle?.close(); }
}
function metadata(text) {
  for (const line of text.split('\n')) {
    try { const data = JSON.parse(line); const cwd = data.cwd || data.payload?.cwd;
      if (typeof cwd === 'string') return cwd;
    } catch { /* Incomplete metadata is retried after the file changes. */ }
  }
  return '';
}
function fileDetector(provider, discover) {
  let files = [], discovered = -Infinity;
  const cache = new Map();
  return { async detect(now = Date.now()) {
    if (now - discovered >= config.discoveryMs) {
      files = await discover(now); discovered = now;
      const present = new Set(files.map(item => item.file));
      for (const key of cache.keys()) if (!present.has(key)) cache.delete(key);
    }
    const results = await Promise.all(files.map(async item => {
      const info = await stat(item.file);
      if (!info || now - info.mtimeMs > config.endedMs) return null;
      let saved = cache.get(item.file);
      if (!saved || (!saved.cwd && saved.size !== info.size)) {
        saved = { cwd: metadata(await prefix(item.file)), size: info.size };
        cache.set(item.file, saved);
      }
      const cwd = saved.cwd || item.projectPath || '';
      if (scratch(cwd) || (provider === 'claude' && scratch(item.file))) return null;
      const stamp = `${info.mtimeMs}:${info.size}`;
      if (['claude', 'codex'].includes(provider) && saved.stamp !== stamp) {
        saved.pending = pendingInTail(provider, await tail(item.file, info.size));
        saved.stamp = stamp;
      }
      // mtime is the activity source even on the first observation; merely discovering a file isn't work.
      return { id: `${provider}:${item.file}`, provider, projectPath: cwd,
        projectName: cwd ? basename(cwd) : item.projectName || 'untitled',
        lastActivityMs: info.mtimeMs, size: info.size, alive: true, pendingInput: !!saved.pending };
    }));
    return results.filter(Boolean);
  } };
}
module.exports = { home, basename, scratch, entries, stat, prefix, metadata, fileDetector };
