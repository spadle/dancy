'use strict';
const path = require('node:path');
const { home, entries, prefix, basename, fileDetector } = require('./files');
// Only session/chat artifacts count; auth, settings, caches and project directory mtimes don't.
module.exports = fileDetector('gemini', async () => {
  const found = [];
  async function visit(dir, projectName, projectPath, depth) {
    for (const entry of await entries(dir)) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory() && depth > 0) await visit(file, projectName, projectPath, depth - 1);
      else if (entry.isFile() && /^(session-.*\.json|.*\.jsonl)$/.test(entry.name))
        found.push({ file, projectName, projectPath });
    }
  }
  for (const rootName of ['tmp', 'history']) {
    const root = home('.gemini', rootName);
    for (const dir of await entries(root)) if (dir.isDirectory()) {
      const cwd = (await prefix(path.join(root, dir.name, '.project_root'))).trim();
      const name = cwd ? basename(cwd) : /^[a-f0-9]{32,}$/i.test(dir.name) ? 'gemini-project' : dir.name;
      await visit(path.join(root, dir.name), name, cwd, 2);
    }
  }
  return found;
});
