'use strict';
const http = require('node:http');
const config = require('./config');
let checked = -Infinity, cached = [];
module.exports = { async detect(now = Date.now()) {
  if (now - checked < config.ollamaPollMs) return cached.map(s => ({ ...s, lastActivityMs: now }));
  checked = now;
  cached = await new Promise(resolve => {
    let settled = false;
    const done = data => { if (!settled) { settled = true; resolve(data); } };
    const request = http.get('http://127.0.0.1:11434/api/ps', response => {
      let body = '';
      response.on('data', chunk => { body += chunk; if (body.length > 262144) { request.destroy(); done([]); } });
      response.on('error', () => done([]));
      response.on('end', () => {
        try { const models = JSON.parse(body).models;
          done(response.statusCode === 200 && Array.isArray(models) && models.length ? [{
            id: 'ollama:local', provider: 'ollama', projectPath: '',
            projectName: String(models[0].name || models[0].model || 'local model'), lastActivityMs: now, alive: true,
          }] : []);
        } catch { done([]); }
      });
    });
    const timeout = setTimeout(() => { request.destroy(); done([]); }, 500);
    request.on('close', () => clearTimeout(timeout));
    request.on('error', () => done([]));
  });
  return cached;
} };
