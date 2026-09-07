'use strict';
const { Registry, config } = require('../src/providers');
const registry = new Registry({ debug: process.argv.includes('--dancy-debug'), fakePath: process.env.DANCY_FAKE_SESSIONS });
let running = false;
async function poll() { if (running) return; running = true; try { await registry.poll(); } finally { running = false; } }
poll();
const timer = setInterval(poll, config.pollMs);
process.on('SIGINT', () => { clearInterval(timer); registry.close(); process.exit(); });
