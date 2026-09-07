'use strict';
const config = require('./config');
const names = ['claude', 'codex', 'gemini', 'grok', 'ollama'];
const detectors = Object.fromEntries(names.map(name => [name, require(`./${name}`)]));
class Registry {
  constructor({ fakePath, debug = false, sources = detectors } = {}) {
    this.fake = fakePath ? require('./fake')(fakePath) : null;
    this.sources = sources; this.debug = debug; this.previous = new Map(); this.observed = new Map();
  }
  async poll(enabled = {}, now = Date.now()) {
    const groups = this.fake ? [await this.fake.detect(now)] : await Promise.all(names.map(async name => {
      if (enabled[name] === false) return [];
      try { return await this.sources[name].detect(now); } catch { return []; }
    }));
    const counts = new Map();
    const sessions = groups.flat().filter(s => enabled[s.provider] !== false).map(s => {
      const before = this.observed.get(s.id);
      let activity = s.lastActivityMs;
      if (before && s.size !== undefined && s.size !== before.size) activity = now;
      else if (before) activity = Math.max(activity, before.activity);
      this.observed.set(s.id, { size: s.size, activity });
      return { ...s, lastActivityMs: activity, state: s.state || (!s.alive || now - activity >= config.endedMs ? 'ended' :
        s.pendingInput && now - activity >= config.needsInputMs ? 'needs-input' :
          now - activity < config.workingMs ? 'working' : 'idle') };
    }).sort((a, b) => Number(b.state === 'needs-input') - Number(a.state === 'needs-input') || b.lastActivityMs - a.lastActivityMs).filter(s => {
      if (s.state === 'ended') return false;
      const key = `${s.provider}:${(s.projectPath || s.projectName).toLowerCase()}`;
      const count = counts.get(key) || 0; counts.set(key, count + 1);
      return count < config.maxPerProject;
    }).slice(0, config.maxSessions);
    const current = new Map(sessions.map(s => [s.id, s]));
    for (const [id, old] of this.previous) if (!current.has(id)) sessions.push({ ...old, state: 'ended', alive: false });
    if (this.debug) for (const s of sessions) {
      const old = this.previous.get(s.id)?.state || 'new';
      // Deliberately log no full paths, prompts, session IDs or usernames.
      console.log(`[sync] ${s.provider} project=${JSON.stringify(s.projectName)} state=${s.state}${old !== s.state ? ` transition=${old}->${s.state}` : ''}`);
    }
    this.previous = current;
    for (const key of this.observed.keys()) if (!current.has(key)) this.observed.delete(key);
    return sessions;
  }
  close() { this.fake?.close(); }
}
module.exports = { Registry, names, config };
