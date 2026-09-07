'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { Registry, names, config } = require('../src/providers');
const { metadata, basename, scratch, fileDetector } = require('../src/providers/files');
const empty = () => Object.fromEntries(names.map(name => [name, { detect: async () => [] }]));
test('metadata supports both CLI formats and portable basenames', () => {
  assert.equal(metadata('{"payload":{"cwd":"/work/alpha"}}\n'), '/work/alpha');
  assert.equal(metadata('{"cwd":"/work/beta"}\npartial'), '/work/beta');
  assert.equal(basename('D:\\work\\project'), 'project');
  assert(scratch('D-AppData-Local-Temp-claude-task'));
  assert.equal(scratch('/work/project'), false);
});
test('activity boundaries, size growth, end-once, toggles and failure isolation', async () => {
  let record = { id: 'a', provider: 'claude', projectName: 'alpha', projectPath: '/work/alpha', alive: true, lastActivityMs: 100000, size: 10 };
  const sources = empty(); sources.claude.detect = async () => record ? [record] : [];
  sources.grok.detect = async () => { throw Error('unavailable'); };
  const registry = new Registry({ sources });
  assert.equal((await registry.poll({}, 100000))[0].state, 'working');
  assert.equal((await registry.poll({}, 120000))[0].state, 'idle');
  record.size++;
  assert.equal((await registry.poll({}, 121000))[0].state, 'working');
  assert.equal((await registry.poll({ claude: false }, 122000))[0].state, 'ended');
  assert.equal((await registry.poll({ claude: false }, 123000)).length, 0);
  await registry.poll({}, 124000); record = null;
  assert.equal((await registry.poll({}, 125000))[0].state, 'ended');
});
test('duplicate projects and total desks are bounded', async () => {
  const sources = empty(); sources.codex.detect = async () => Array.from({ length: 20 }, (_, i) => ({
    id: String(i), provider: 'codex', projectName: 'same', projectPath: '/work/same', alive: true, lastActivityMs: 100000 + i,
  }));
  assert.equal((await new Registry({ sources }).poll({}, 100100)).length, config.maxPerProject);
});
test('file discovery caches metadata, excludes stale files and fake watches atomic updates', async () => {
  const dir = await fs.mkdtemp(path.join(process.cwd(), '.verification', 'provider-test-'));
  try {
    const file = path.join(dir, 'session.jsonl');
    await fs.writeFile(file, '{"cwd":"/work/alpha"}\n');
    const detector = fileDetector('codex', async () => [{ file }]);
    assert.equal((await detector.detect())[0].projectName, 'alpha');
    await fs.writeFile(file, '{"cwd":"/work/other"}\n');
    assert.equal((await detector.detect())[0].projectName, 'alpha');
    assert.equal((await detector.detect(Date.now() + config.endedMs + 1000)).length, 0);
    const fake = require('../src/providers/fake')(file);
    await fs.writeFile(file, JSON.stringify([{ id: 'a', provider: 'codex', projectName: 'alpha', state: 'working' }]));
    assert.equal((await fake.detect())[0].state, 'working');
    await fs.writeFile(file, '[');
    assert.equal((await fake.detect())[0].state, 'working');
    await fs.writeFile(file, JSON.stringify([{ id: 'a', provider: 'codex', projectName: 'alpha', state: 'ended' }]));
    assert.equal((await fake.detect())[0].state, 'ended'); fake.close();
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});
