'use strict';
const fs = require('node:fs/promises');
const { home, stat, basename, scratch } = require('./files');
const config = require('./config');
let stamp = '', cached = [];
function pidAlive(pid) { try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; } }
module.exports = { async detect(now = Date.now()) {
  try {
    const file = home('.grok', 'active_sessions.json'), info = await stat(file);
    if (!info) return [];
    const next = `${info.mtimeMs}:${info.size}`;
    if (stamp !== next) { const value = JSON.parse(await fs.readFile(file, 'utf8')); cached = Array.isArray(value) ? value : []; stamp = next; }
    return cached.flatMap((entry, index) => {
      if (!entry || typeof entry !== 'object') return [];
      const cwd = entry.cwd || entry.projectPath || entry.workingDirectory;
      if (typeof cwd !== 'string' || scratch(cwd)) return [];
      const pid = Number(entry.pid || entry.processId);
      const raw = entry.lastActivityMs || entry.lastActivity || entry.updatedAt;
      const activity = typeof raw === 'number' ? (raw < 1e12 ? raw * 1000 : raw) : Date.parse(raw);
      const lastActivityMs = Number.isFinite(activity) ? activity : info.mtimeMs;
      if (now - lastActivityMs > config.endedMs || (Number.isInteger(pid) && pid > 0 && !pidAlive(pid))) return [];
      return [{ id: `grok:${entry.id || pid || index}`, provider: 'grok', projectPath: cwd,
        projectName: basename(cwd), lastActivityMs, alive: true }];
    });
  } catch { return []; }
} };
