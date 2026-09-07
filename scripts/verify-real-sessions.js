'use strict';
// Read-only verification: use real discovered metadata, then advance the registry clock.
// This proves threshold behavior without touching a live CLI's session file.
const assert = require('node:assert/strict');
const { Registry, names, config } = require('../src/providers');
(async () => {
  const claude = (await require('../src/providers/claude').detect()).find(s => s.projectName === 'dancy');
  const codex = (await require('../src/providers/codex').detect()).find(s => s.projectPath.toLowerCase() === process.cwd().toLowerCase());
  assert(claude, 'Expected recent Claude project'); assert(codex, 'Expected this worktree Codex session');
  console.log('[verification] Real metadata, read-only timestamp replay; no session files modified.');
  for (const session of [claude, codex]) {
    const sources = Object.fromEntries(names.map(name => [name, { detect: async () => name === session.provider ? [session] : [] }]));
    const registry = new Registry({ sources, debug: process.argv.includes('--dancy-debug') });
    assert.equal((await registry.poll({}, session.lastActivityMs + 1))[0].state, 'working');
    assert.equal((await registry.poll({}, session.lastActivityMs + config.workingMs + 1))[0].state, 'idle');
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
