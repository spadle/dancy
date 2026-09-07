'use strict';
const path = require('node:path');
const { home, entries, fileDetector } = require('./files');
module.exports = fileDetector('claude', async () => {
  const root = home('.claude', 'projects');
  const groups = await Promise.all((await entries(root)).filter(e => e.isDirectory()).map(async dir =>
    (await entries(path.join(root, dir.name))).filter(e => e.isFile() && e.name.endsWith('.jsonl'))
      .map(e => ({ file: path.join(root, dir.name, e.name), projectName: dir.name.split('-').filter(Boolean).slice(-2).join('-') }))));
  return groups.flat();
});
