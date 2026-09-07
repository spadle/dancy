'use strict';
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, nativeImage } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { Registry, names, config } = require('./providers');
const DEBUG = process.argv.includes('--dancy-debug');
process.on('uncaughtException', error => console.error('[uncaught]', error.message));
process.on('unhandledRejection', error => console.error('[unhandled]', error?.message || 'Unknown rejection'));
let settings = { scale: 1, layoutVersion: 2, opacity: 100, sounds: false, alwaysOnTop: true, openAtLogin: false,
  providers: Object.fromEntries(names.map(name => [name, true])) };
let win, tray, registry, pollTimer, shotTimer, resizeTimer, dragTimer;
let latest = [], busy = false, desks = 0, attentionDesks = 0, ignored = true;
const settingsPath = () => path.join(app.getPath('userData'), 'settings.json');
function loadSettings() {
  try {
    const value = JSON.parse(fs.readFileSync(settingsPath(), 'utf8'));
    if (value.layoutVersion === 2 && [1, 2, 3].includes(value.scale)) settings.scale = value.scale;
    if ([100, 85, 70].includes(value.opacity)) settings.opacity = value.opacity;
    for (const key of ['sounds', 'alwaysOnTop', 'openAtLogin']) if (typeof value[key] === 'boolean') settings[key] = value[key];
    for (const name of names) if (typeof value.providers?.[name] === 'boolean') settings.providers[name] = value.providers[name];
  } catch { /* Defaults for a new install or invalid settings. */ }
}
function saveSettings() {
  try { fs.mkdirSync(app.getPath('userData'), { recursive: true }); fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 2)); }
  catch (error) { console.error('[settings]', error.code); }
}
const integer = value => Math.round(value) | 0;
function safePos(x, y) { if (win && Number.isFinite(x) && Number.isFinite(y)) win.setPosition(integer(x), integer(y)); }
function area() { return win ? screen.getDisplayMatching(win.getBounds()).workArea : screen.getPrimaryDisplay().workArea; }
function dimensions(work = area()) {
  const logicalWidth = 112 + Math.max(1, desks) * 66 + attentionDesks * 42;
  const scale = Math.max(1, Math.min(settings.scale, Math.floor((work.width - 24) / logicalWidth), Math.floor((work.height - 24) / 82)));
  return { width: integer(Math.min(logicalWidth, Math.floor((work.width - 24) / scale)) * scale), height: 82 * scale, scale };
}
function publish() {
  if (win && !win.webContents.isLoading()) win.webContents.send('office-state', {
    settings: { ...settings, effectiveScale: dimensions().scale }, sessions: latest.map(s => ({
      id: s.id, provider: s.provider, projectName: s.projectName, state: s.state,
    })), config: { graceMs: config.graceMs, exitMs: config.exitMs }, debug: DEBUG,
  });
}
function resizeOffice(immediate = false) {
  if (!win) return;
  clearInterval(resizeTimer);
  const from = win.getBounds(), work = area(), size = dimensions(work);
  const right = Math.max(work.x + size.width, Math.min(from.x + from.width, work.x + work.width));
  const bottom = Math.max(work.y + size.height, Math.min(from.y + from.height, work.y + work.height));
  const start = Date.now();
  function frame() {
    const p = immediate ? 1 : Math.min(1, (Date.now() - start) / 320), ease = 1 - (1 - p) ** 3;
    const width = integer(from.width + (size.width - from.width) * ease);
    const height = integer(from.height + (size.height - from.height) * ease);
    win.setBounds({ x: integer(right - width), y: integer(bottom - height), width, height });
    if (p === 1) {
      clearInterval(resizeTimer); resizeTimer = null;
      if (DEBUG) console.log(`[window] desks=${desks} width=${width} height=${height} bottom=${bottom}`);
      publish();
    }
  }
  if (immediate) frame(); else resizeTimer = setInterval(frame, 16);
}
function rescue() {
  const work = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea, size = dimensions(work);
  win.setBounds({ x: integer(work.x + work.width - size.width - 12), y: integer(work.y + work.height - size.height - 4), width: size.width, height: size.height });
  win.showInactive(); publish(); refreshMenu();
}
function change(key, value) {
  settings[key] = value; saveSettings();
  if (key === 'alwaysOnTop') win.setAlwaysOnTop(value, value ? 'screen-saver' : 'normal');
  if (key === 'opacity') win.setOpacity(value / 100);
  if (key === 'scale') resizeOffice();
  if (key === 'openAtLogin') app.setLoginItemSettings({ openAtLogin: value, path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath });
  publish(); refreshMenu();
}
function menu() {
  const check = (label, checked, click) => ({ label, type: 'checkbox', checked, click });
  const radio = (label, checked, click) => ({ label, type: 'radio', checked, click });
  return Menu.buildFromTemplate([
    { label: 'Dancy - Agent Office', enabled: false },
    { label: win.isVisible() ? 'Hide office' : 'Show office', click: () => { win.isVisible() ? win.hide() : win.showInactive(); refreshMenu(); } },
    { type: 'separator' },
    { label: 'Providers', submenu: names.map(name => check(name[0].toUpperCase() + name.slice(1), settings.providers[name], () => {
      settings.providers[name] = !settings.providers[name]; saveSettings(); refreshMenu(); poll();
    })) },
    { label: 'Scale', submenu: [1, 2, 3].map((value, i) => radio(['Small - 1x', 'Medium - 2x', 'Large - 3x'][i], settings.scale === value, () => change('scale', value))) },
    { label: 'Opacity', submenu: [100, 85, 70].map(value => radio(`${value}%`, settings.opacity === value, () => change('opacity', value))) },
    check('Keyboard sounds', settings.sounds, () => change('sounds', !settings.sounds)),
    check('Always on top', settings.alwaysOnTop, () => change('alwaysOnTop', !settings.alwaysOnTop)),
    check('Start at login', settings.openAtLogin, () => change('openAtLogin', !settings.openAtLogin)),
    { label: 'Bring office back here', click: rescue },
    { type: 'separator' }, { label: 'Quit', click: () => app.quit() },
  ]);
}
function refreshMenu() { if (tray) tray.setContextMenu(menu()); }
// Main-process integration harness uses the same menu callbacks as the native tray.
module.exports = { buildMenu: menu };
function trayIcon() {
  const bytes = Buffer.alloc(32 * 32 * 4);
  function rect(x, y, w, h, color) { for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
    const i = (yy * 32 + xx) * 4; bytes[i] = color[2]; bytes[i + 1] = color[1]; bytes[i + 2] = color[0]; bytes[i + 3] = 255;
  } }
  rect(2, 26, 28, 4, [121, 75, 52]); rect(7, 10, 18, 13, [229, 139, 80]);
  rect(2, 9, 5, 8, [249, 174, 98]); rect(25, 9, 5, 8, [249, 174, 98]);
  rect(10, 13, 3, 3, [44, 39, 44]); rect(19, 13, 3, 3, [44, 39, 44]);
  rect(9, 23, 4, 3, [229, 139, 80]); rect(19, 23, 4, 3, [229, 139, 80]);
  return nativeImage.createFromBitmap(bytes, { width: 32, height: 32 });
}
async function poll() {
  if (busy || !registry) return; busy = true;
  try { latest = await registry.poll(settings.providers); publish(); } finally { busy = false; }
}
function trusted(event) { return win && event.sender === win.webContents && event.senderFrame === win.webContents.mainFrame; }
ipcMain.on('ready', event => { if (trusted(event)) publish(); });
ipcMain.on('desk-count', (event, counts) => {
  if (!trusted(event) || !counts || !Number.isInteger(counts.desks) || !Number.isInteger(counts.attention) ||
    counts.desks < 0 || counts.desks > config.maxSessions || counts.attention < 0 || counts.attention > counts.desks) return;
  if (counts.desks === desks && counts.attention === attentionDesks) return;
  desks = counts.desks; attentionDesks = counts.attention; resizeOffice();
});
ipcMain.on('set-ignore', (event, value) => {
  if (!trusted(event) || dragTimer || typeof value !== 'boolean' || value === ignored) return;
  ignored = value; win.setIgnoreMouseEvents(value, { forward: true });
});
ipcMain.on('context-menu', event => { if (trusted(event)) menu().popup({ window: win }); });
ipcMain.on('drag-start', event => {
  if (!trusted(event) || dragTimer) return;
  clearInterval(resizeTimer);
  const bounds = win.getBounds(), cursor = screen.getCursorScreenPoint();
  dragTimer = setInterval(() => { const point = screen.getCursorScreenPoint(); safePos(bounds.x + point.x - cursor.x, bounds.y + point.y - cursor.y); }, 16);
});
ipcMain.on('drag-end', event => { if (trusted(event)) { clearInterval(dragTimer); dragTimer = null; resizeOffice(true); } });
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) rescue(); });
  app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
  app.whenReady().then(async () => {
    loadSettings(); registry = new Registry({ debug: DEBUG, fakePath: process.env.DANCY_FAKE_SESSIONS });
    const work = screen.getPrimaryDisplay().workArea, size = dimensions(work);
    win = new BrowserWindow({ width: size.width, height: size.height,
      x: integer(work.x + work.width - size.width - 12), y: integer(work.y + work.height - size.height - 4),
      transparent: true, frame: false, resizable: false, hasShadow: false, skipTaskbar: true,
      alwaysOnTop: settings.alwaysOnTop, fullscreenable: false, maximizable: false, minimizable: false, show: false,
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false,
        sandbox: true, backgroundThrottling: false },
    });
    win.setMenu(null); win.setOpacity(settings.opacity / 100); win.setIgnoreMouseEvents(true, { forward: true });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', event => event.preventDefault());
    win.webContents.on('console-message', (_event, level, message) => { if (DEBUG || level >= 2) console.log('[renderer]', message); });
    win.webContents.on('render-process-gone', (_event, detail) => console.error('[renderer-gone]', detail.reason));
    win.once('ready-to-show', () => { win.showInactive(); if (settings.alwaysOnTop) win.setAlwaysOnTop(true, 'screen-saver'); });
    tray = new Tray(trayIcon()); tray.setToolTip('Dancy - Agent Office');
    tray.on('click', () => { win.isVisible() ? win.hide() : win.showInactive(); refreshMenu(); }); refreshMenu();
    await win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
    await poll(); pollTimer = setInterval(poll, config.pollMs);
    if (process.env.DANCY_SHOT_PATH) shotTimer = setInterval(async () => {
      try { const image = await win.webContents.capturePage(); fs.writeFileSync(process.env.DANCY_SHOT_PATH, image.toPNG()); } catch (error) { if (DEBUG) console.log('[capture]', error.code || error.message); }
    }, 3000);
    screen.on('display-metrics-changed', () => resizeOffice(true)); screen.on('display-removed', rescue);
  });
  app.on('before-quit', () => { for (const timer of [pollTimer, shotTimer, resizeTimer, dragTimer]) clearInterval(timer); registry?.close(); tray?.destroy(); });
  app.on('window-all-closed', () => app.quit());
}
