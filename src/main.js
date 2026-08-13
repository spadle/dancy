const { app, BrowserWindow, Tray, Menu, ipcMain, screen, nativeImage, session, desktopCapturer } = require('electron');
const path = require('path');
const fs = require('fs');

const DEBUG = process.argv.includes('--dancy-debug');

// a desktop buddy should never spam error dialogs; log instead
process.on('uncaughtException', (err) => {
  console.error('[uncaught]', err.stack || err.message);
});
process.on('unhandledRejection', (reason) => {
  console.error('[unhandled rejection]', reason);
});

const SIZES = { tiny: 64, nail: 96, small: 132, big: 180 };
const STYLES = ['auto', 'bounce', 'groove', 'rave', 'headbang', 'shuffle', 'sway', 'robot'];
const STYLE_LABELS = {
  auto: 'Auto (match the music)',
  bounce: 'Bounce (pop)',
  groove: 'Groove (hip-hop)',
  rave: 'Rave (EDM)',
  headbang: 'Headbang (rock)',
  shuffle: 'Shuffle (funk/disco)',
  sway: 'Sway (classical/chill)',
  robot: 'Robot',
};
const CHARACTERS = ['dancy', 'kiwi', 'momo', 'dex', 'bolt', 'mochi', 'moku', 'susu', 'yuna', 'ara', 'hana', 'jina'];
const CHARACTER_LABELS = {
  dancy: 'Dancy (orange blob)',
  kiwi: 'Kiwi (green blob)',
  momo: 'Momo (human)',
  dex: 'Dex (human)',
  bolt: 'Bolt (robot)',
  mochi: 'Mochi (cat)',
  moku: 'Moku (forest spirit)',
  susu: 'Susu (soot sprite)',
  yuna: 'Yuna (woman, long hair)',
  ara: 'Ara (woman, ponytail)',
  hana: 'Hana (photo, office)',
  jina: 'Jina (photo, casual)',
};
const PROP_TYPES = ['plant', 'lamp', 'ball', 'boombox', 'cookies', 'bench', 'hoop', 'bball', 'bball2'];
// basketballs belong to the hoop and are hidden from the Stuff menu
const MENU_PROPS = ['plant', 'lamp', 'ball', 'boombox', 'cookies', 'bench', 'hoop'];
// rim center relative to the hoop window (must match the drawing in prop.js)
const RIM_OFF = { x: 0.74, y: 0.3125 };
const PROP_LABELS = {
  plant: 'Plant pot',
  lamp: 'Light stand',
  ball: 'Beach ball',
  boombox: 'Boombox',
  cookies: 'Cookie jar',
  bench: 'Park bench',
  hoop: 'Basketball hoop',
  bball: 'Basketball',
  bball2: 'Basketball',
};
const PROP_SIZES = {
  plant: { w: 76, h: 92 },
  lamp: { w: 64, h: 132 },
  ball: { w: 44, h: 44 },
  boombox: { w: 88, h: 64 },
  cookies: { w: 56, h: 54 },
  bench: { w: 124, h: 66 },
  hoop: { w: 100, h: 160 },
  bball: { w: 34, h: 34 },
  bball2: { w: 34, h: 34 },
};

// full plant growth takes ~6 hours of app uptime (faster while idle, lamp helps)
const GROWTH_SECONDS = process.env.DANCY_GROW_FAST ? 120 : 6 * 3600;

let win = null;
let tray = null;
const propWins = {};

let settings = {
  source: 'system',
  style: 'auto',
  size: 'nail',
  character: 'dancy',
  wander: true,
  alwaysOnTop: true,
  openAtLogin: false,
  props: {
    plant: { enabled: false, x: null, y: null, stage: 0, progress: 0 },
    lamp: { enabled: false, x: null, y: null, on: false },
    ball: { enabled: false, x: null, y: null },
    boombox: { enabled: false, x: null, y: null, on: false },
    cookies: { enabled: false, x: null, y: null },
    bench: { enabled: false, x: null, y: null },
    hoop: { enabled: false, x: null, y: null },
    bball: { enabled: false, x: null, y: null },
    bball2: { enabled: false, x: null, y: null },
  },
};
let status = { mode: 'idle', bpm: 0, genre: '-', style: '-' };

const dragState = new Map();
let walking = false;
let walkTimer = null;
let wanderTimeout = null;
let choreo = null;

// ball physics
let ballTimer = null;
let ballVel = { vx: 0, vy: 0 };
let ballGame = null; // { kicksLeft }

// character toss physics (when the user flings Dancy)
let tossTimer = null;
let tossVel = { vx: 0, vy: 0 };

// cursor awareness
let lastCursor = null;
let cursorStillSince = Date.now();
let wasAway = false;

// ---------- settings ----------
function settingsPath() { return path.join(app.getPath('userData'), 'settings.json'); }
function loadSettings() {
  try {
    const data = JSON.parse(fs.readFileSync(settingsPath(), 'utf8'));
    const props = {};
    for (const t of PROP_TYPES) {
      props[t] = { ...settings.props[t], ...((data.props || {})[t] || {}) };
    }
    settings = { ...settings, ...data, props };
    if (!SIZES[settings.size]) settings.size = 'nail';
    if (!STYLES.includes(settings.style)) settings.style = 'auto';
    if (!CHARACTERS.includes(settings.character)) settings.character = 'dancy';
  } catch (_) { /* first run */ }
}
function saveSettings() {
  try { fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 2)); } catch (_) {}
}

// test-only override; kept out of `settings` so it never gets persisted
const FORCED_SOURCE = process.env.DANCY_FORCE_SOURCE || null;
function effectiveSettings() {
  return FORCED_SOURCE ? { ...settings, source: FORCED_SOURCE } : settings;
}

// ---------- windows ----------
function baseWindowOpts(w, h, x, y) {
  return {
    width: w, height: h, x, y,
    transparent: true, frame: false, resizable: false, hasShadow: false,
    alwaysOnTop: settings.alwaysOnTop, skipTaskbar: true,
    fullscreenable: false, maximizable: false, minimizable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  };
}

function createWindow() {
  const s = SIZES[settings.size];
  const wa = screen.getPrimaryDisplay().workArea;
  win = new BrowserWindow(baseWindowOpts(s, s, wa.x + wa.width - s - 64, wa.y + wa.height - s - 6));
  if (settings.alwaysOnTop) win.setAlwaysOnTop(true, 'screen-saver');
  win.setMenu(null);
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  if (DEBUG) {
    win.webContents.on('console-message', (_e, _l, message) => console.log('[renderer]', message));
    const shotPath = process.env.DANCY_SHOT_PATH;
    if (shotPath) {
      setInterval(() => {
        const dir = path.dirname(shotPath);
        if (win) win.webContents.capturePage().then((img) => fs.writeFileSync(shotPath, img.toPNG())).catch(() => {});
        for (const t of PROP_TYPES) {
          if (propWins[t]) {
            propWins[t].webContents.capturePage()
              .then((img) => fs.writeFileSync(path.join(dir, `prop-${t}.png`), img.toPNG())).catch(() => {});
          }
        }
      }, 3000);
    }
  }
  win.on('closed', () => { win = null; });
}

function createPropWindow(type, x, y) {
  if (propWins[type]) return propWins[type];
  const { w, h } = PROP_SIZES[type];
  const pw = new BrowserWindow(baseWindowOpts(w, h, Math.round(x), Math.round(y)));
  if (settings.alwaysOnTop) pw.setAlwaysOnTop(true, 'screen-saver');
  pw.setMenu(null);
  pw.loadFile(path.join(__dirname, 'renderer', 'prop.html'), { query: { type } });
  if (DEBUG) pw.webContents.on('console-message', (_e, _l, m) => console.log(`[prop:${type}]`, m));
  pw.on('closed', () => { propWins[type] = null; });
  propWins[type] = pw;
  return pw;
}

function sendPropState(type) {
  const pw = propWins[type];
  if (!pw) return;
  pw.webContents.send('prop-state', { ...settings.props[type], type });
}

function clampToWorkArea(w) {
  const target = w || win;
  if (!target) return;
  const b = target.getBounds();
  const wa = screen.getDisplayMatching(b).workArea;
  const x = Math.min(Math.max(b.x, wa.x - Math.floor(b.width / 2)), wa.x + wa.width - Math.ceil(b.width / 2));
  const y = Math.min(Math.max(b.y, wa.y - 8), wa.y + wa.height - b.height + 4);
  if (x !== b.x || y !== b.y) target.setPosition(x, y);
}

function applySize(sizeKey) {
  if (!win || !SIZES[sizeKey]) return;
  const b = win.getBounds();
  const s = SIZES[sizeKey];
  win.setBounds({ x: Math.round(b.x + (b.width - s) / 2), y: Math.round(b.y + (b.height - s)), width: s, height: s });
  clampToWorkArea();
}

// ---------- menus ----------
function buildMenuTemplate(fromTray) {
  const radio = (label, checked, click) => ({ label, type: 'radio', checked, click });
  const check = (label, checked, click) => ({ label, type: 'checkbox', checked, click });

  const template = [
    { label: 'Dancy', enabled: false },
    { type: 'separator' },
    {
      label: 'Character',
      submenu: CHARACTERS.map((c) => radio(CHARACTER_LABELS[c], settings.character === c, () => setSetting('character', c))),
    },
    {
      label: 'Listen to',
      submenu: [
        radio('System audio', settings.source === 'system', () => setSetting('source', 'system')),
        radio('Microphone', settings.source === 'mic', () => setSetting('source', 'mic')),
        radio('Nothing (just vibe)', settings.source === 'off', () => setSetting('source', 'off')),
      ],
    },
    {
      label: 'Dance style',
      submenu: STYLES.map((st) => radio(STYLE_LABELS[st], settings.style === st, () => setSetting('style', st))),
    },
    {
      label: 'Stuff',
      submenu: MENU_PROPS.map((t) => check(PROP_LABELS[t], settings.props[t].enabled, () => toggleProp(t))),
    },
    {
      label: 'Size',
      submenu: [
        radio('Tiny', settings.size === 'tiny', () => setSetting('size', 'tiny')),
        radio('Nail (default)', settings.size === 'nail', () => setSetting('size', 'nail')),
        radio('Small', settings.size === 'small', () => setSetting('size', 'small')),
        radio('Big', settings.size === 'big', () => setSetting('size', 'big')),
      ],
    },
    { type: 'separator' },
    check('Wander around', settings.wander, () => setSetting('wander', !settings.wander)),
    check('Always on top', settings.alwaysOnTop, () => setSetting('alwaysOnTop', !settings.alwaysOnTop)),
    check('Start at login', settings.openAtLogin, () => setSetting('openAtLogin', !settings.openAtLogin)),
    { type: 'separator' },
  ];

  if (fromTray) {
    template.push({
      label: win && win.isVisible() ? 'Hide Dancy' : 'Show Dancy',
      click: () => { if (!win) return; win.isVisible() ? hideAll() : showAll(); refreshTrayMenu(); },
    });
    template.push({
      label: 'Bring Dancy back here',
      click: () => bringBack(),
    });
  } else {
    template.push({ label: 'Hide (bring back from tray)', click: () => { hideAll(); refreshTrayMenu(); } });
  }
  template.push({ label: 'Quit', click: () => app.quit() });
  return template;
}

function buildPropMenu(type) {
  const items = [];
  if (type === 'plant') {
    items.push({ label: 'Dancy, water it', click: () => startTendPlant(true) });
    const st = settings.props.plant;
    items.push({ label: `Growth: stage ${st.stage} of 5 (${Math.round(st.progress * 100)}%)`, enabled: false });
  }
  if (type === 'lamp') {
    items.push({ label: settings.props.lamp.on ? 'Switch light off' : 'Switch light on', click: () => toggleLampLight() });
  }
  if (type === 'ball') {
    items.push({ label: 'Dancy, play ball', click: () => startBallPlay(true) });
  }
  if (type === 'boombox') {
    items.push({
      label: settings.props.boombox.on ? 'Stop the music' : 'Play some music',
      click: () => toggleBoombox(),
    });
  }
  if (type === 'cookies') {
    items.push({ label: 'Dancy, have a cookie', click: () => startSnack(true) });
  }
  if (type === 'bench') {
    items.push({ label: 'Dancy, take a seat', click: () => startBenchTime() });
  }
  if (type === 'hoop') {
    items.push({ label: 'Dancy, shoot some hoops', click: () => startHoopPlay(true) });
  }
  if (type === 'bball' || type === 'bball2') {
    items.push({ label: 'Dancy, shoot some hoops', click: () => startHoopPlay(true) });
    items.push({ type: 'separator' });
    items.push({ label: 'Put the hoop away', click: () => { if (settings.props.hoop.enabled) toggleProp('hoop'); } });
    return items;
  }
  items.push({ type: 'separator' });
  items.push({ label: 'Put away', click: () => toggleProp(type) });
  return items;
}

// rescue: character (or props) wandered off every visible screen
function bringBack() {
  if (!win) return;
  endChoreo();
  stopWalk(false);
  clearInterval(tossTimer);
  tossTimer = null;
  const wa = screen.getPrimaryDisplay().workArea;
  const b = win.getBounds();
  safePos(win, wa.x + wa.width - b.width - 64, wa.y + wa.height - b.height - 6, 'bring-back');
  showAll();
  for (const t of PROP_TYPES) if (propWins[t]) clampToWorkArea(propWins[t]);
  if (win) win.webContents.send('act', { type: 'wave' });
  setTimeout(() => { if (win && !busyWithChoreo()) win.webContents.send('act', { type: 'none' }); }, 2000);
  scheduleWander();
  refreshTrayMenu();
}

function hideAll() {
  if (win) win.hide();
  for (const t of PROP_TYPES) if (propWins[t]) propWins[t].hide();
}
function showAll() {
  if (win) win.show();
  for (const t of PROP_TYPES) if (propWins[t]) propWins[t].show();
}

function refreshTrayMenu() {
  if (tray) tray.setContextMenu(Menu.buildFromTemplate(buildMenuTemplate(true)));
}

function setSetting(key, value) {
  settings[key] = value;
  saveSettings();
  if (key === 'size') applySize(value);
  if (key === 'alwaysOnTop') {
    if (win) win.setAlwaysOnTop(value, value ? 'screen-saver' : 'normal');
    for (const t of PROP_TYPES) if (propWins[t]) propWins[t].setAlwaysOnTop(value, value ? 'screen-saver' : 'normal');
  }
  if (key === 'openAtLogin') app.setLoginItemSettings({ openAtLogin: value, path: process.execPath });
  if (key === 'wander') { if (value) scheduleWander(); else cancelWander(); }
  if (win) win.webContents.send('settings', effectiveSettings());
  refreshTrayMenu();
}

// ---------- props ----------
function toggleProp(type) {
  const p = settings.props[type];
  p.enabled = !p.enabled;
  saveSettings();
  refreshTrayMenu();
  if (!p.enabled) {
    if (type === 'ball') stopBallSim();
    if (type === 'hoop') {
      // the basketballs go away with the hoop
      for (const bt of ['bball', 'bball2']) {
        stopBBallSim(bt);
        settings.props[bt].enabled = false;
        if (propWins[bt]) propWins[bt].close();
      }
      heldBall = null;
      setHolding(false);
      saveSettings();
    }
    if (propWins[type]) propWins[type].close();
    return;
  }
  if (p.x != null && p.y != null) {
    createPropWindow(type, p.x, p.y);
    if (type === 'hoop') placeBasketballs();
  } else {
    startFetchProp(type);
  }
}

function placeBasketballs() {
  if (!propWins.hoop) return;
  const hb = propWins.hoop.getBounds();
  const wa = screen.getDisplayMatching(hb).workArea;
  const floor = wa.y + wa.height;
  ['bball', 'bball2'].forEach((bt, i) => {
    const p = settings.props[bt];
    p.enabled = true;
    if (p.x == null || p.y == null) {
      p.x = Math.min(hb.x + hb.width + 10 + i * 30, wa.x + wa.width - 40);
      p.y = floor - PROP_SIZES[bt].h;
    }
    createPropWindow(bt, p.x, p.y);
  });
  saveSettings();
}

function toggleLampLight() {
  settings.props.lamp.on = !settings.props.lamp.on;
  saveSettings();
  sendPropState('lamp');
}

function toggleBoombox() {
  settings.props.boombox.on = !settings.props.boombox.on;
  saveSettings();
  sendPropState('boombox');
}

// preferred spot for a prop: the lamp wants to stand beside the plant,
// the hoop belongs at the left edge of the screen (rim points inward)
function propTargetSpot(type, charBounds, wa) {
  const { w: pw, h: ph } = PROP_SIZES[type];
  if (type === 'hoop') {
    return { x: wa.x + 16, y: wa.y + wa.height - ph + 4 };
  }
  if (type === 'lamp' && settings.props.plant.enabled && propWins.plant) {
    const pb = propWins.plant.getBounds();
    let x = pb.x - pw - 6;
    if (x < wa.x + 4) x = pb.x + pb.width + 6;
    return { x: Math.min(x, wa.x + wa.width - pw - 4), y: pb.y + pb.height - ph };
  }
  const side = charBounds.x - wa.x > wa.width / 2 ? -1 : 1;
  let x = side < 0 ? charBounds.x - pw - 10 : charBounds.x + charBounds.width + 10;
  x = Math.min(Math.max(x, wa.x + 4), wa.x + wa.width - pw - 4);
  return { x, y: charBounds.y + charBounds.height - ph };
}

// ---------- choreography engine ----------
function busyWithChoreo() { return choreo !== null; }

// setPosition rejects non-finite/overflow values with a cryptic TypeError;
// guard every animated position through here
function safePos(w, x, y, tag) {
  if (!w || !Number.isFinite(x) || !Number.isFinite(y)) {
    if (DEBUG) console.log(`[pos-guard] ${tag || '?'} rejected x=${x} y=${y}`);
    return;
  }
  // | 0 also normalizes negative zero, which setPosition rejects
  try { w.setPosition(Math.round(x) | 0, Math.round(y) | 0); } catch (err) {
    if (DEBUG) console.log(`[pos-guard] ${tag || '?'} threw for x=${x} y=${y}: ${err.message}`);
  }
}

function endChoreo() {
  if (!choreo) return;
  clearInterval(choreo.timer);
  choreo = null;
  if (win) { win.webContents.send('act', { type: 'none' }); win.webContents.send('walk-end'); }
  scheduleWander();
}

function animateWindows(steps, done) {
  if (win) win.moveTop(); // the character acts in front of its props
  let idx = -1;
  let t0 = 0;
  const next = () => {
    idx++;
    if (idx >= steps.length) { clearInterval(choreo.timer); choreo.timer = null; done(); return; }
    t0 = Date.now();
    if (steps[idx].begin) steps[idx].begin();
  };
  choreo.timer = setInterval(() => {
    if (!win) return endChoreo();
    const step = steps[idx];
    if (!step) return;
    let p = (Date.now() - t0) / step.dur;
    if (p > 1) p = 1;
    const ease = step.linear ? p : p * p * (3 - 2 * p);
    if (step.tick) step.tick(ease);
    if (p >= 1) next();
  }, 16);
  next();
}

function startFetchProp(type) {
  if (!win || busyWithChoreo()) return placePropQuietly(type);
  cancelWander();
  stopWalk(false);

  const b = win.getBounds();
  const wa = screen.getDisplayMatching(b).workArea;
  const { w: pw, h: ph } = PROP_SIZES[type];
  const fromLeft = (b.x - wa.x) < (wa.x + wa.width - (b.x + b.width));
  const dir = fromLeft ? -1 : 1;
  const homeX = b.x;
  const edgeX = fromLeft ? wa.x - Math.round(b.width * 0.7) : wa.x + wa.width - Math.round(b.width * 0.3);
  const propEdgeX = fromLeft ? wa.x - pw : wa.x + wa.width;
  const spot = propTargetSpot(type, b, wa);

  if (DEBUG) console.log(`[fetch] ${type} from ${fromLeft ? 'left' : 'right'} edge -> ${spot.x},${spot.y}`);
  choreo = { type: `fetch-${type}`, timer: null };
  let propWin = null;

  animateWindows([
    {
      dur: Math.max(800, Math.abs(edgeX - homeX) / 0.09),
      begin: () => win.webContents.send('walk', { dir }),
      tick: (p) => safePos(win, homeX + (edgeX - homeX) * p, b.y, 'fetch-walk'),
    },
    { dur: 700 },
    {
      dur: Math.max(1200, Math.abs(spot.x - propEdgeX) / 0.055),
      begin: () => {
        propWin = createPropWindow(type, propEdgeX, spot.y);
        win.webContents.send('act', { type: 'carry', facing: -dir });
      },
      tick: (p) => {
        const px = propEdgeX + (spot.x - propEdgeX) * p;
        // the character stays right behind the prop, pushing it
        const cx = fromLeft ? px + pw + 2 : px - b.width - 2;
        safePos(win, cx, b.y, 'fetch-carry');
        if (propWin) safePos(propWin, px, spot.y, 'fetch-prop');
      },
    },
  ], () => {
    settings.props[type].x = spot.x;
    settings.props[type].y = spot.y;
    saveSettings();
    sendPropState(type);
    if (type === 'hoop') placeBasketballs();
    win.webContents.send('act', { type: 'cheer' });
    setTimeout(() => { if (win && !busyWithChoreo()) win.webContents.send('act', { type: 'none' }); }, 1500);
    endChoreo();
  });
}

function placePropQuietly(type) {
  if (!win) return;
  const b = win.getBounds();
  const wa = screen.getDisplayMatching(b).workArea;
  const spot = propTargetSpot(type, b, wa);
  settings.props[type].x = spot.x;
  settings.props[type].y = spot.y;
  saveSettings();
  createPropWindow(type, spot.x, spot.y);
  if (type === 'hoop') setTimeout(placeBasketballs, 400);
}

// walk the character next to a prop window, then hold an action pose there.
// gap < 0 makes the character overlap the prop (e.g. leaning over the pot).
function walkToProp(type, act, arrive, holdMs, gap) {
  if (!win || !propWins[type] || busyWithChoreo()) return false;
  cancelWander();
  stopWalk(false);
  if (gap == null) gap = 4;
  const b = win.getBounds();
  const pb = propWins[type].getBounds();
  const wa = screen.getDisplayMatching(b).workArea;
  let targetX = b.x + b.width / 2 < pb.x + pb.width / 2 ? pb.x - b.width - gap : pb.x + pb.width + gap;
  if (targetX < wa.x || targetX + b.width > wa.x + wa.width) {
    targetX = pb.x < b.x ? pb.x + pb.width + gap : pb.x - b.width - gap;
  }
  const targetY = pb.y + pb.height - b.height;
  const facing = targetX < pb.x ? 1 : -1;
  const dir = targetX > b.x ? 1 : -1;
  const dist = Math.abs(targetX - b.x);

  choreo = { type: `${act}-${type}`, timer: null };
  animateWindows([
    {
      dur: Math.max(400, dist / 0.07),
      begin: () => { if (dist > 12) win.webContents.send('walk', { dir }); },
      tick: (p) => safePos(win, b.x + (targetX - b.x) * p, b.y + (targetY - b.y) * p, 'walkToProp'),
    },
    {
      dur: holdMs,
      begin: () => {
        win.webContents.send('walk-end');
        win.webContents.send('act', { type: act, facing });
        if (arrive) arrive();
      },
    },
  ], () => endChoreo());
  return true;
}

function idleish() { return ['idle', 'talking', 'sleep'].includes(status.mode); }

function startTendPlant(force) {
  if (!settings.props.plant.enabled || !propWins.plant) return;
  if (!force && !idleish()) return;
  const ok = walkToProp('plant', 'water', () => {
    // aim the pour exactly at the pot rim (in the character's local 96-grid)
    if (!win || !propWins.plant) return;
    const cb = win.getBounds();
    const pb = propWins.plant.getBounds();
    const facing = cb.x + cb.width / 2 < pb.x + pb.width / 2 ? 1 : -1;
    const scale = 96 / cb.width;
    const rimX = pb.x + pb.width / 2;
    const rimY = pb.y + pb.height * 0.56;
    let tx = (rimX - cb.x) * scale;
    if (facing < 0) tx = 96 - tx; // draw() mirrors for facing, so mirror the target too
    const ty = (rimY - cb.y) * scale;
    win.webContents.send('act', { type: 'water', facing, tx, ty });
    setTimeout(() => {
      if (propWins.plant) propWins.plant.webContents.send('water', { from: facing });
    }, 900);
    const p = settings.props.plant;
    p.progress = Math.min(1, p.progress + 0.01);
    updatePlantStage();
  }, 5000, -Math.round(PROP_SIZES.plant.w * 0.3)); // lean over the pot
  if (DEBUG && ok) console.log('[activity] watering the plant');
}

function startLampVisit() {
  if (!settings.props.lamp.enabled || !propWins.lamp) return;
  const ok = walkToProp('lamp', 'poke', () => {
    setTimeout(() => toggleLampLight(), 900);
  }, 2200);
  if (DEBUG && ok) console.log('[activity] flipping the lamp switch');
}

function startBoomboxVisit() {
  if (!settings.props.boombox.enabled || !propWins.boombox) return;
  const ok = walkToProp('boombox', 'poke', () => {
    setTimeout(() => toggleBoombox(), 900);
  }, 2200);
  if (DEBUG && ok) console.log('[activity] pressing play on the boombox');
}

function startSnack(force) {
  if (!settings.props.cookies.enabled || !propWins.cookies) return;
  if (!force && !idleish()) return;
  const ok = walkToProp('cookies', 'snack', () => {
    setTimeout(() => { if (propWins.cookies) propWins.cookies.webContents.send('munch'); }, 700);
  }, 6500);
  if (DEBUG && ok) console.log('[activity] cookie break');
}

// ---------- ball play ----------
function startBallPlay(force) {
  if (!settings.props.ball.enabled || !propWins.ball) return;
  if (!force && !idleish()) return;
  if (ballGame || busyWithChoreo()) return;
  ballGame = { kicksLeft: 2 + Math.floor(Math.random() * 3) };
  if (DEBUG) console.log('[activity] ball time!');
  kickOnce();
}

function kickOnce() {
  if (!ballGame || !propWins.ball || !win || busyWithChoreo()) { ballGame = null; return; }
  const ok = walkToProp('ball', 'kick', () => {
    setTimeout(launchBall, 420); // the swing lands mid-pose
  }, 1000);
  if (!ok) ballGame = null;
}

function launchBall() {
  const bw = propWins.ball;
  if (!bw || !win) return;
  const cb = win.getBounds();
  const bb = bw.getBounds();
  const dir = bb.x + bb.width / 2 >= cb.x + cb.width / 2 ? 1 : -1;
  ballVel.vx = dir * (240 + Math.random() * 200);
  ballVel.vy = -(160 + Math.random() * 180);
  startBallSim();
}

function startBallSim() {
  clearInterval(ballTimer);
  let last = Date.now();
  ballTimer = setInterval(() => {
    const bw = propWins.ball;
    if (!bw) return stopBallSim();
    const now = Date.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const b = bw.getBounds();
    const wa = screen.getDisplayMatching(b).workArea;
    const floorY = wa.y + wa.height - b.height;

    ballVel.vy += 900 * dt;
    let x = b.x + ballVel.vx * dt;
    let y = b.y + ballVel.vy * dt;

    if (y >= floorY) {
      y = floorY;
      if (Math.abs(ballVel.vy) > 60) ballVel.vy = -Math.abs(ballVel.vy) * 0.55;
      else ballVel.vy = 0;
      ballVel.vx *= 0.88;
    }
    if (x <= wa.x) { x = wa.x; ballVel.vx = Math.abs(ballVel.vx) * 0.7; }
    if (x >= wa.x + wa.width - b.width) { x = wa.x + wa.width - b.width; ballVel.vx = -Math.abs(ballVel.vx) * 0.7; }
    if (y === floorY) ballVel.vx *= Math.exp(-dt * 1.1); // rolling friction

    safePos(bw, x, y, 'ball');
    bw.webContents.send('ball-motion', { vx: ballVel.vx, onFloor: y === floorY });

    if (y === floorY && Math.abs(ballVel.vx) < 14 && Math.abs(ballVel.vy) < 30) {
      stopBallSim();
      settings.props.ball.x = Math.round(x);
      settings.props.ball.y = Math.round(y);
      saveSettings();
      if (ballGame) {
        ballGame.kicksLeft--;
        if (ballGame.kicksLeft > 0) setTimeout(kickOnce, 500 + Math.random() * 700);
        else { ballGame = null; scheduleWander(); }
      }
    }
  }, 16);
}

function stopBallSim() {
  clearInterval(ballTimer);
  ballTimer = null;
  ballVel = { vx: 0, vy: 0 };
  if (propWins.ball) propWins.ball.webContents.send('ball-motion', { vx: 0, onFloor: true });
}

// ---------- the user flings Dancy across the screen ----------
function startCharToss(vx, vy) {
  if (!win) return;
  cancelWander();
  endChoreo();
  stopWalk(false);
  tossVel.vx = Math.max(-2400, Math.min(2400, vx));
  tossVel.vy = Math.max(-2400, Math.min(2400, vy));
  win.webContents.send('act', { type: 'flail', facing: tossVel.vx >= 0 ? 1 : -1 });
  if (DEBUG) console.log(`[toss] wheee! v=(${Math.round(tossVel.vx)}, ${Math.round(tossVel.vy)})`);

  clearInterval(tossTimer);
  let last = Date.now();
  tossTimer = setInterval(() => {
    if (!win || dragState.has(win)) { clearInterval(tossTimer); tossTimer = null; return; }
    const now = Date.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const b = win.getBounds();
    const wa = screen.getDisplayMatching(b).workArea;
    const floorY = wa.y + wa.height - b.height + 4;

    tossVel.vy += 1400 * dt;
    let x = b.x + tossVel.vx * dt;
    let y = b.y + tossVel.vy * dt;

    if (y >= floorY) {
      y = floorY;
      if (Math.abs(tossVel.vy) > 120) tossVel.vy = -Math.abs(tossVel.vy) * 0.45;
      else tossVel.vy = 0;
      tossVel.vx *= 0.8;
    }
    if (y < wa.y) { y = wa.y; tossVel.vy = Math.abs(tossVel.vy) * 0.5; }
    if (x <= wa.x) { x = wa.x; tossVel.vx = Math.abs(tossVel.vx) * 0.6; }
    if (x >= wa.x + wa.width - b.width) { x = wa.x + wa.width - b.width; tossVel.vx = -Math.abs(tossVel.vx) * 0.6; }
    if (y === floorY) tossVel.vx *= Math.exp(-dt * 2);

    safePos(win, x, y, 'toss');

    // flying dunk: if Dancy carries a basketball through the rim, that's a GOAL
    if (heldBall) {
      attachBallToChar(heldBall);
      const rim = rimCenter();
      if (rim && propWins[heldBall] && tossVel.vy > -50) {
        const ballB = propWins[heldBall].getBounds();
        const bcx = ballB.x + ballB.width / 2;
        const bcy = ballB.y + ballB.height / 2;
        if (Math.abs(bcx - rim.x) < 20 && Math.abs(bcy - rim.y) < 16) {
          const dunked = heldBall;
          heldBall = null;
          setHolding(false);
          scoreGoal(dunked); // GOAL! (also makes Dancy cheer mid-air)
        }
      }
    }

    if (y === floorY && Math.abs(tossVel.vx) < 20 && Math.abs(tossVel.vy) < 40) {
      clearInterval(tossTimer);
      tossTimer = null;
      if (heldBall) {
        // landed still holding the ball: just drop it
        const dropped = heldBall;
        heldBall = null;
        setHolding(false);
        startBBallSim(dropped, (Math.random() - 0.5) * 80, 60);
      }
      win.webContents.send('act', { type: 'dizzy' });
      setTimeout(() => {
        if (win && !busyWithChoreo()) win.webContents.send('act', { type: 'none' });
        scheduleWander();
      }, 2300);
    }
  }, 16);
}

// ---------- bench time ----------
function startBenchTime() {
  if (!win || !propWins.bench || busyWithChoreo()) return;
  cancelWander();
  stopWalk(false);
  const b = win.getBounds();
  const pb = propWins.bench.getBounds();
  // seat: somewhere along the bench, character's feet at seat height
  const seatX = Math.round(pb.x + pb.width * (0.22 + Math.random() * 0.35));
  const seatY = Math.round(pb.y + pb.height * 0.42 - b.height + b.height * 0.2);
  const sideX = b.x < pb.x ? pb.x - b.width - 2 : pb.x + pb.width + 2;
  const groundY = pb.y + pb.height - b.height;
  const pose = Math.random() < 0.55 ? 'sitread' : 'sit'; // sometimes reads on the bench
  if (DEBUG) console.log(`[activity] bench time (${pose})`);
  choreo = { type: 'bench', timer: null };
  const hop = (x0, y0, x1, y1, up) => ({
    dur: 520, linear: true,
    tick: (p) => {
      const x = x0 + (x1 - x0) * p;
      const y = y0 + (y1 - y0) * p - up * Math.sin(Math.PI * p);
      safePos(win, x, y, 'hop');
    },
  });
  animateWindows([
    {
      dur: Math.max(300, Math.abs(sideX - b.x) / 0.07),
      begin: () => { if (Math.abs(sideX - b.x) > 12) win.webContents.send('walk', { dir: sideX > b.x ? 1 : -1 }); },
      tick: (p) => safePos(win, b.x + (sideX - b.x) * p, b.y + (groundY - b.y) * p, 'bench-walk'),
    },
    { ...hop(sideX, groundY, seatX, seatY, 40), begin: () => win.webContents.send('walk-end') },
    { dur: 16000 + Math.random() * 14000, begin: () => win.webContents.send('act', { type: pose }) },
    { ...hop(seatX, seatY, sideX, groundY, 36), begin: () => win.webContents.send('act', { type: 'none' }) },
  ], () => {
    clampToWorkArea(win);
    endChoreo();
  });
}

// ---------- a stray cat wanders by ----------
let strayWin = null;
let lastStrayAt = 0;

function startStrayCat() {
  if (!win || strayWin || busyWithChoreo()) return;
  const cooldown = process.env.DANCY_WANDER_FAST ? 20 * 1000 : 8 * 60 * 1000;
  if (Date.now() - lastStrayAt < cooldown) return;
  lastStrayAt = Date.now();

  const b = win.getBounds();
  const wa = screen.getDisplayMatching(b).workArea;
  const sw = 62, sh = 44;
  const fromLeft = Math.random() < 0.5;
  const dir = fromLeft ? 1 : -1;
  let sx = fromLeft ? wa.x - sw : wa.x + wa.width;
  const sy = wa.y + wa.height - sh + 2;

  strayWin = new BrowserWindow(baseWindowOpts(sw, sh, Math.round(sx), sy));
  if (settings.alwaysOnTop) strayWin.setAlwaysOnTop(true, 'screen-saver');
  strayWin.setMenu(null);
  strayWin.setIgnoreMouseEvents(true); // just passing through, not interactive
  strayWin.loadFile(path.join(__dirname, 'renderer', 'prop.html'), { query: { type: 'stray', dir: String(dir) } });
  strayWin.on('closed', () => { strayWin = null; });
  if (DEBUG) console.log('[activity] a stray cat wanders by...');

  let speed = 65; // px/s, bolts to ~170 when chased
  let chasing = false;
  let last = Date.now();
  const timer = setInterval(() => {
    if (!strayWin || !win) { clearInterval(timer); return; }
    const now = Date.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    sx += dir * speed * dt;
    try { strayWin.setPosition(Math.round(sx), sy); } catch (_) { clearInterval(timer); return; }

    // Dancy spots the cat and gives chase!
    if (!chasing && idleish() && !busyWithChoreo() && dragState.size === 0) {
      const cb = win.getBounds();
      if (Math.abs((sx + sw / 2) - (cb.x + cb.width / 2)) < wa.width * 0.45) {
        chasing = true;
        speed = 170;
        cancelWander();
        stopWalk(false);
        choreo = { type: 'chase', timer: null };
        win.webContents.send('act', { type: 'chase', facing: dir });
        let lastC = Date.now();
        choreo.timer = setInterval(() => {
          if (!win || !strayWin || dragState.size > 0) return endChoreo();
          const nowC = Date.now();
          const dtC = Math.min(0.05, (nowC - lastC) / 1000);
          lastC = nowC;
          const cb2 = win.getBounds();
          let nx = cb2.x + dir * 130 * dtC; // fast, but never quite fast enough
          nx = Math.min(Math.max(nx, wa.x + 4), wa.x + wa.width - cb2.width - 4);
          safePos(win, nx, cb2.y, 'chase');
        }, 16);
      }
    }

    // cat escapes off-screen
    if (sx < wa.x - sw - 10 || sx > wa.x + wa.width + 10) {
      clearInterval(timer);
      if (strayWin) strayWin.close();
      if (chasing) {
        endChoreo(); // Dancy stops, looks around, wanders off
      }
    }
  }, 16);
}

// ---------- admiring the flowers ----------
function startAdmirePlant() {
  if (!settings.props.plant.enabled || !propWins.plant) return;
  if (settings.props.plant.stage < 4) return;
  const ok = walkToProp('plant', 'admire', null, 6000 + Math.random() * 5000);
  if (DEBUG && ok) console.log('[activity] admiring the flowers');
}

// ---------- edge climbing ----------
function startEdgeClimb() {
  if (!win || busyWithChoreo()) return;
  cancelWander();
  stopWalk(false);
  const b = win.getBounds();
  const wa = screen.getDisplayMatching(b).workArea;
  const fromLeft = (b.x - wa.x) < (wa.x + wa.width - (b.x + b.width));
  const dir = fromLeft ? -1 : 1;
  const wallX = fromLeft ? wa.x - Math.round(b.width * 0.16) : wa.x + wa.width - Math.round(b.width * 0.84);
  const groundY = b.y;
  const climbH = Math.min(300, Math.round(wa.height * 0.32));
  const topY = groundY - climbH;
  if (DEBUG) console.log('[activity] climbing the screen edge');
  choreo = { type: 'climb', timer: null };
  animateWindows([
    {
      dur: Math.max(400, Math.abs(wallX - b.x) / 0.07),
      begin: () => { if (Math.abs(wallX - b.x) > 12) win.webContents.send('walk', { dir }); },
      tick: (p) => safePos(win, b.x + (wallX - b.x) * p, groundY, 'climb-walk'),
    },
    {
      dur: climbH / 0.045, linear: true, // steady ~45 px/s climb
      begin: () => {
        win.webContents.send('walk-end');
        win.webContents.send('act', { type: 'climb', facing: dir });
      },
      tick: (p) => safePos(win, wallX, groundY - climbH * p, 'climb-up'),
    },
    { dur: 1100 }, // hang at the top, look around
    {
      dur: Math.max(300, Math.sqrt((2 * climbH) / 2600) * 1000), linear: true,
      begin: () => win.webContents.send('act', { type: 'flail', facing: -dir }),
      tick: (p) => safePos(win, wallX, topY + climbH * p * p, 'climb-fall'),
    },
  ], () => {
    win.webContents.send('act', { type: 'none' });
    clampToWorkArea(win);
    endChoreo();
  });
}

// ---------- peekaboo at the screen edge ----------
function startPeekaboo() {
  if (!win || busyWithChoreo()) return;
  cancelWander();
  stopWalk(false);
  const b = win.getBounds();
  const wa = screen.getDisplayMatching(b).workArea;
  const fromLeft = (b.x - wa.x) < (wa.x + wa.width - (b.x + b.width));
  const dir = fromLeft ? -1 : 1;
  const edgeX = fromLeft ? wa.x : wa.x + wa.width - b.width;
  const hideX = fromLeft ? wa.x - Math.round(b.width * 0.8) : wa.x + wa.width - Math.round(b.width * 0.2);
  const peekX = fromLeft ? wa.x - Math.round(b.width * 0.55) : wa.x + wa.width - Math.round(b.width * 0.45);
  const homeX = b.x;
  if (DEBUG) console.log('[activity] peekaboo!');
  choreo = { type: 'peekaboo', timer: null };
  const slide = (x0, x1, speed) => ({
    dur: Math.max(250, Math.abs(x1 - x0) / speed),
    tick: (p) => safePos(win, x0 + (x1 - x0) * p, b.y, 'peekaboo'),
  });
  animateWindows([
    { ...slide(homeX, edgeX, 0.07), begin: () => win.webContents.send('walk', { dir }) },
    slide(edgeX, hideX, 0.06),                                    // vanish behind the edge
    { dur: 1300, begin: () => win.webContents.send('walk-end') }, // ...silence...
    slide(hideX, peekX, 0.05),                                    // peek out
    { dur: 900 },
    { ...slide(peekX, homeX, 0.09), begin: () => win.webContents.send('walk', { dir: -dir }) },
  ], () => {
    win.webContents.send('act', { type: 'cheer' });
    setTimeout(() => { if (win && !busyWithChoreo()) win.webContents.send('act', { type: 'none' }); }, 1400);
    endChoreo();
  });
}

// ---------- sitting on top of the boombox ----------
function startSitOnBoombox() {
  if (!win || !propWins.boombox || busyWithChoreo()) return;
  cancelWander();
  stopWalk(false);
  const b = win.getBounds();
  const pb = propWins.boombox.getBounds();
  const seatX = Math.round(pb.x + (pb.width - b.width) / 2);
  const seatY = Math.round(pb.y - b.height + b.height * 0.14);
  const sideX = b.x < pb.x ? pb.x - b.width - 2 : pb.x + pb.width + 2;
  const groundY = pb.y + pb.height - b.height;
  if (DEBUG) console.log('[activity] sitting on the boombox');
  choreo = { type: 'sit-boombox', timer: null };
  const hop = (x0, y0, x1, y1, up) => ({
    dur: 520, linear: true,
    tick: (p) => {
      const x = x0 + (x1 - x0) * p;
      const y = y0 + (y1 - y0) * p - up * Math.sin(Math.PI * p);
      safePos(win, x, y, 'hop');
    },
  });
  animateWindows([
    {
      dur: Math.max(300, Math.abs(sideX - b.x) / 0.07),
      begin: () => { if (Math.abs(sideX - b.x) > 12) win.webContents.send('walk', { dir: sideX > b.x ? 1 : -1 }); },
      tick: (p) => safePos(win, b.x + (sideX - b.x) * p, b.y + (groundY - b.y) * p, 'boombox-walk'),
    },
    { ...hop(sideX, groundY, seatX, seatY, 46), begin: () => win.webContents.send('walk-end') },
    { dur: 12000 + Math.random() * 8000, begin: () => win.webContents.send('act', { type: 'sit' }) },
    { ...hop(seatX, seatY, sideX, groundY, 40), begin: () => win.webContents.send('act', { type: 'none' }) },
  ], () => {
    clampToWorkArea(win);
    endChoreo();
  });
}

// ---------- following the mouse around ----------
function startFollowMouse() {
  if (!win || busyWithChoreo()) return;
  cancelWander();
  stopWalk(false);
  const until = Date.now() + 25000 + Math.random() * 20000;
  let followDir = 0;
  if (DEBUG) console.log('[activity] following the mouse');
  choreo = { type: 'follow', timer: null };
  let lastT = Date.now();
  choreo.timer = setInterval(() => {
    if (!win || dragState.size > 0 || Date.now() > until || !idleish()) return endChoreo();
    let cur;
    try { cur = screen.getCursorScreenPoint(); } catch (_) { return; }
    const b = win.getBounds();
    const wa = screen.getDisplayMatching(b).workArea;
    const now = Date.now();
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    const dx = cur.x - (b.x + b.width / 2);
    if (Math.abs(dx) > 95) {
      const dir = dx > 0 ? 1 : -1;
      if (dir !== followDir) { followDir = dir; win.webContents.send('walk', { dir }); }
      let nx = b.x + dir * 88 * dt;
      nx = Math.min(Math.max(nx, wa.x + 4), wa.x + wa.width - b.width - 4);
      safePos(win, nx, b.y, 'follow');
    } else if (followDir !== 0) {
      followDir = 0;
      win.webContents.send('walk-end'); // caught up: stop and gaze up at the cursor
    }
  }, 16);
}

// ---------- knock-on-the-screen antic ----------
function startKnock() {
  if (!win || busyWithChoreo()) return;
  if (DEBUG) console.log('[activity] knock knock');
  win.webContents.send('act', { type: 'knock', facing: 1 });
  const jiggle = () => {
    if (!win) return;
    const b = win.getBounds();
    let n = 0;
    const j = setInterval(() => {
      if (!win || ++n > 5) { clearInterval(j); if (win) win.setPosition(b.x, b.y); return; }
      win.setPosition(b.x + (n % 2 ? 2 : -2), b.y);
    }, 30);
  };
  setTimeout(jiggle, 500);
  setTimeout(jiggle, 1550);
  setTimeout(() => { if (win && !busyWithChoreo()) win.webContents.send('act', { type: 'none' }); }, 2600);
}

// ---------- cursor awareness: gaze + welcome-back wave ----------
setInterval(() => {
  if (!win || !win.isVisible() || dragState.size > 0) return;
  let cur;
  try { cur = screen.getCursorScreenPoint(); } catch (_) { return; }
  const now = Date.now();
  if (lastCursor && (Math.abs(cur.x - lastCursor.x) > 6 || Math.abs(cur.y - lastCursor.y) > 6)) {
    if (wasAway && idleish() && !busyWithChoreo()) {
      // user came back after a while: wave hello!
      win.webContents.send('act', { type: 'wave' });
      setTimeout(() => { if (win && !busyWithChoreo()) win.webContents.send('act', { type: 'none' }); }, 2200);
      if (DEBUG) console.log('[activity] welcome-back wave');
    }
    wasAway = false;
    cursorStillSince = now;
  } else if (now - cursorStillSince > 4 * 60 * 1000) {
    wasAway = true;
  }
  lastCursor = cur;

  // gaze direction relative to the character's face
  const b = win.getBounds();
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height * 0.55;
  win.webContents.send('cursor', {
    x: Math.max(-1, Math.min(1, (cur.x - cx) / 400)),
    y: Math.max(-1, Math.min(1, (cur.y - cy) / 400)),
  });
}, 160);

// ---------- basketball ----------
let heldBall = null;           // basketball type currently in the character's hands
const bballSims = {};          // type -> { timer, vx, vy }

function rimCenter() {
  if (!propWins.hoop) return null;
  const hb = propWins.hoop.getBounds();
  return { x: hb.x + hb.width * RIM_OFF.x, y: hb.y + hb.height * RIM_OFF.y };
}

function attachBallToChar(type) {
  const bw = propWins[type];
  if (!bw || !win) return;
  const cb = win.getBounds();
  // held in the hands: in front of the body at arm height, not at the feet
  safePos(bw, cb.x + cb.width / 2 - PROP_SIZES[type].w / 2, cb.y + Math.round(cb.height * 0.52), 'held-ball');
}

function setHolding(v) {
  if (win) win.webContents.send('holding', { holding: !!v });
}

function stopBBallSim(type) {
  const sim = bballSims[type];
  if (sim) clearInterval(sim.timer);
  delete bballSims[type];
  if (propWins[type]) propWins[type].webContents.send('ball-motion', { vx: 0, onFloor: true });
}

function scoreGoal(type) {
  const rim = rimCenter();
  if (!rim || !propWins[type]) return;
  stopBBallSim(type);
  if (DEBUG) console.log('[hoop] GOAL!');
  if (propWins.hoop) propWins.hoop.webContents.send('goal');
  // ball snaps to the rim and drops through the net
  const bw = propWins[type];
  const half = PROP_SIZES[type].w / 2;
  safePos(bw, rim.x - half, rim.y - half + 2, 'goal-snap');
  let step = 0;
  const netDrop = setInterval(() => {
    if (!propWins[type]) { clearInterval(netDrop); return; }
    step++;
    const b = propWins[type].getBounds();
    safePos(propWins[type], b.x, b.y + 7, 'net-drop');
    if (step >= 6) {
      clearInterval(netDrop);
      startBBallSim(type, (Math.random() - 0.5) * 60, 120); // gentle bounce out below
    }
  }, 45);
  // celebration!
  if (win) {
    win.webContents.send('act', { type: 'cheer' });
    setTimeout(() => { if (win && !busyWithChoreo()) win.webContents.send('act', { type: 'none' }); }, 1800);
  }
}

function startBBallSim(type, vx, vy) {
  const bw = propWins[type];
  if (!bw) return;
  stopBBallSim(type);
  const sim = { vx, vy, timer: null };
  bballSims[type] = sim;
  let last = Date.now();
  let scored = false;
  sim.timer = setInterval(() => {
    const w = propWins[type];
    if (!w) return stopBBallSim(type);
    const now = Date.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const b = w.getBounds();
    const wa = screen.getDisplayMatching(b).workArea;
    const floorY = wa.y + wa.height - b.height;

    sim.vy += 1500 * dt;
    let x = b.x + sim.vx * dt;
    let y = b.y + sim.vy * dt;

    // goal check while falling through the rim
    const rim = rimCenter();
    if (!scored && rim && sim.vy > 0) {
      const cx = x + b.width / 2;
      const cy = y + b.height / 2;
      if (Math.abs(cx - rim.x) < 14 && Math.abs(cy - rim.y) < 11) {
        scored = true;
        scoreGoal(type);
        return;
      }
    }

    if (y >= floorY) {
      y = floorY;
      if (Math.abs(sim.vy) > 90) sim.vy = -Math.abs(sim.vy) * 0.62; // bouncy!
      else sim.vy = 0;
      sim.vx *= 0.92;
    }
    if (x <= wa.x) { x = wa.x; sim.vx = Math.abs(sim.vx) * 0.75; }
    if (x >= wa.x + wa.width - b.width) { x = wa.x + wa.width - b.width; sim.vx = -Math.abs(sim.vx) * 0.75; }
    if (y === floorY) sim.vx *= Math.exp(-dt * 1.3);

    safePos(w, x, y, 'bball');
    w.webContents.send('ball-motion', { vx: sim.vx, onFloor: y === floorY });

    if (y === floorY && Math.abs(sim.vx) < 12 && Math.abs(sim.vy) < 30) {
      stopBBallSim(type);
      settings.props[type].x = Math.round(x);
      settings.props[type].y = Math.round(y);
      saveSettings();
    }
  }, 16);
}

// Dancy plays basketball on its own: grab a ball, dribble over, shoot
function startHoopPlay(force) {
  if (!propWins.hoop || busyWithChoreo() || !win) return;
  if (!force && !idleish()) return;
  const ballType = ['bball', 'bball2'].find((t) => propWins[t] && !bballSims[t]);
  if (!ballType) return;
  cancelWander();
  stopWalk(false);
  const b = win.getBounds();
  const bb = propWins[ballType].getBounds();
  const hb = propWins.hoop.getBounds();
  const wa = screen.getDisplayMatching(b).workArea;
  const groundY = wa.y + wa.height - b.height + 4;
  // stand a free-throw distance to the right of the hoop
  let shootX = hb.x + hb.width + 55 + Math.random() * 70;
  shootX = Math.min(shootX, wa.x + wa.width - b.width - 8);
  const ballSideX = bb.x + bb.width / 2 < b.x + b.width / 2 ? bb.x - b.width + 10 : bb.x + bb.width - 10;
  if (DEBUG) console.log('[activity] shooting some hoops');
  choreo = { type: 'hoop-play', timer: null };
  let carrying = false;

  animateWindows([
    { // walk to the ball
      dur: Math.max(300, Math.abs(ballSideX - b.x) / 0.07),
      begin: () => { if (Math.abs(ballSideX - b.x) > 12) win.webContents.send('walk', { dir: ballSideX > b.x ? 1 : -1 }); },
      tick: (p) => safePos(win, b.x + (ballSideX - b.x) * p, b.y + (groundY - b.y) * p, 'hoop-walk1'),
    },
    { // pick it up
      dur: 600,
      begin: () => {
        win.webContents.send('walk-end');
        win.webContents.send('act', { type: 'poke', facing: bb.x > b.x ? 1 : -1 });
        carrying = true;
      },
    },
    { // carry it to the shooting spot
      dur: Math.max(400, Math.abs(shootX - ballSideX) / 0.06),
      begin: () => {
        win.webContents.send('act', { type: 'carry', facing: shootX > ballSideX ? 1 : -1 });
        setHolding(true);
      },
      tick: (p) => {
        safePos(win, ballSideX + (shootX - ballSideX) * p, groundY, 'hoop-walk2');
        if (carrying) attachBallToChar(ballType);
      },
    },
    { // shoot!
      dur: 1500,
      begin: () => {
        win.webContents.send('act', { type: 'shoot', facing: -1 });
        setTimeout(() => {
          if (!propWins[ballType] || !win) return;
          carrying = false;
          setHolding(false);
          const rim = rimCenter();
          if (!rim) return;
          const ballB = propWins[ballType].getBounds();
          const bx = ballB.x + ballB.width / 2;
          const by = ballB.y + ballB.height / 2;
          const make = Math.random() < 0.45; // random shot outcome
          const err = make ? 0 : (Math.random() < 0.5 ? -1 : 1) * (16 + Math.random() * 20);
          const T = 0.75;
          const tx = rim.x + err;
          const ty = rim.y - 6;
          const vx = (tx - bx) / T;
          const vy = (ty - by - 0.5 * 1500 * T * T) / T;
          startBBallSim(ballType, vx, vy);
        }, 550);
      },
    },
  ], () => endChoreo());
}

// ---------- lamp follows the plant ----------
function lampMisplaced() {
  if (!settings.props.lamp.enabled || !propWins.lamp) return false;
  if (!settings.props.plant.enabled || !propWins.plant) return false;
  const lb = propWins.lamp.getBounds();
  const pb = propWins.plant.getBounds();
  const gap = Math.min(
    Math.abs((lb.x + lb.width) - pb.x),
    Math.abs(lb.x - (pb.x + pb.width)),
  );
  const bottomDiff = Math.abs((lb.y + lb.height) - (pb.y + pb.height));
  return gap > 150 || bottomDiff > 80;
}

function startRelocateLamp() {
  if (!lampMisplaced() || busyWithChoreo() || !win) return;
  cancelWander();
  stopWalk(false);
  const lampWin = propWins.lamp;
  const b = win.getBounds();
  const lb = lampWin.getBounds();
  const pb = propWins.plant.getBounds();
  const wa = screen.getDisplayMatching(pb).workArea;

  // lamp goes on whichever side of the plant is closer to where the lamp is now
  let lampX = lb.x + lb.width / 2 < pb.x + pb.width / 2 ? pb.x - lb.width - 6 : pb.x + pb.width + 6;
  if (lampX < wa.x + 4) lampX = pb.x + pb.width + 6;
  if (lampX + lb.width > wa.x + wa.width - 4) lampX = pb.x - lb.width - 6;
  const lampY = pb.y + pb.height - lb.height;

  // character stands on the far side of the lamp and pushes it toward the target
  const pushDir = lampX > lb.x ? 1 : -1;
  const standX = pushDir > 0 ? lb.x - b.width - 2 : lb.x + lb.width + 2;
  const walkDist = Math.abs(standX - b.x);
  const lx0 = lb.x, ly0 = lb.y;

  if (DEBUG) console.log(`[lamp] relocating to the plant (${lampX},${lampY})`);
  choreo = { type: 'relocate-lamp', timer: null };
  animateWindows([
    {
      dur: Math.max(400, walkDist / 0.07),
      begin: () => { if (walkDist > 12) win.webContents.send('walk', { dir: standX > b.x ? 1 : -1 }); },
      tick: (p) => safePos(win, b.x + (standX - b.x) * p, b.y + (lampY + lb.height - b.height - b.y) * p, 'lamp-walk'),
    },
    {
      dur: Math.max(900, Math.abs(lampX - lx0) / 0.055),
      begin: () => win.webContents.send('act', { type: 'carry', facing: pushDir }),
      tick: (p) => {
        const px = lx0 + (lampX - lx0) * p;
        const py = ly0 + (lampY - ly0) * p;
        safePos(lampWin, px, py, 'lamp-push');
        const cx = pushDir > 0 ? px - b.width - 2 : px + lb.width + 2;
        safePos(win, cx, py + lb.height - b.height, 'lamp-pusher');
      },
    },
  ], () => {
    settings.props.lamp.x = lampX;
    settings.props.lamp.y = lampY;
    saveSettings();
    endChoreo();
  });
}

// ---------- wander & idle activity picker ----------
function cancelWander() {
  clearTimeout(wanderTimeout);
  wanderTimeout = null;
  stopWalk(false);
}

function scheduleWander() {
  clearTimeout(wanderTimeout);
  if (!settings.wander) return;
  const delay = process.env.DANCY_WANDER_FAST ? 2500 : 14000 + Math.random() * 26000;
  wanderTimeout = setTimeout(pickIdleActivity, delay);
}

function pickIdleActivity() {
  if (!win || busyWithChoreo() || walking || ballGame || !settings.wander || !win.isVisible()) return scheduleWander();
  if (!idleish()) return scheduleWander();

  const options = [
    { fn: startWander, weight: 5 },
    { fn: startKnock, weight: 1.2 },
    { fn: startFollowMouse, weight: 2 },
    { fn: startEdgeClimb, weight: 1.6 },
    { fn: startPeekaboo, weight: 1.4 },
    { fn: startStrayCat, weight: 1.6 },
  ];
  if (lampMisplaced()) options.push({ fn: startRelocateLamp, weight: 10 });
  if (settings.props.boombox.enabled && propWins.boombox) options.push({ fn: startSitOnBoombox, weight: 1.8 });
  if (settings.props.bench.enabled && propWins.bench) options.push({ fn: startBenchTime, weight: 3.5 });
  if (settings.props.hoop.enabled && propWins.hoop) options.push({ fn: () => startHoopPlay(false), weight: 3 });
  if (settings.props.plant.enabled && propWins.plant && settings.props.plant.stage >= 4) {
    options.push({ fn: startAdmirePlant, weight: 1.5 });
  }
  if (settings.props.plant.enabled && propWins.plant) options.push({ fn: () => startTendPlant(false), weight: 3 });
  if (settings.props.ball.enabled && propWins.ball) options.push({ fn: () => startBallPlay(false), weight: 3 });
  if (settings.props.cookies.enabled && propWins.cookies) options.push({ fn: () => startSnack(false), weight: 2 });
  if (settings.props.lamp.enabled && propWins.lamp) {
    const h = new Date().getHours();
    const wantOn = h >= 18 || h < 7;
    if (settings.props.lamp.on !== wantOn) options.push({ fn: startLampVisit, weight: 4 });
  }
  if (settings.props.boombox.enabled && propWins.boombox && !settings.props.boombox.on
      && settings.source !== 'off' && Math.random() < 0.5) {
    options.push({ fn: startBoomboxVisit, weight: 1.5 });
  }
  const total = options.reduce((a, o) => a + o.weight, 0);
  let roll = Math.random() * total;
  for (const o of options) {
    roll -= o.weight;
    if (roll <= 0) { o.fn(); break; }
  }
  if (!busyWithChoreo() && !walking) scheduleWander();
}

function startWander() {
  if (!win || walking || busyWithChoreo()) return;
  const b = win.getBounds();
  const wa = screen.getDisplayMatching(b).workArea;
  const minX = wa.x + 8;
  const maxX = wa.x + wa.width - b.width - 8;
  if (maxX <= minX) return;

  let target = 0;
  for (let i = 0; i < 8; i++) {
    target = minX + Math.random() * (maxX - minX);
    if (Math.abs(target - b.x) > 70) break;
  }
  const dist = Math.abs(target - b.x);
  if (dist < 40) return;

  const dir = target > b.x ? 1 : -1;
  const dur = (dist / 55) * 1000;
  if (DEBUG) console.log(`[wander] ${b.x} -> ${Math.round(target)} (${Math.round(dur)}ms)`);
  const x0 = b.x;
  const t0 = Date.now();
  walking = true;
  win.webContents.send('walk', { dir, dur });

  clearInterval(walkTimer);
  walkTimer = setInterval(() => {
    if (!win || dragState.has(win)) return stopWalk(true);
    let p = (Date.now() - t0) / dur;
    if (p > 1) p = 1;
    const ease = p * p * (3 - 2 * p);
    safePos(win, x0 + (target - x0) * ease, b.y, 'wander');
    if (p >= 1) stopWalk(true);
  }, 16);
}

function stopWalk(reschedule) {
  clearInterval(walkTimer);
  walkTimer = null;
  if (walking) {
    walking = false;
    if (win) win.webContents.send('walk-end');
  }
  if (reschedule) scheduleWander();
}

// ---------- plant growth ----------
function updatePlantStage() {
  const p = settings.props.plant;
  const newStage = Math.min(5, Math.floor(p.progress * 6));
  if (newStage !== p.stage) {
    p.stage = newStage;
    if (DEBUG) console.log(`[plant] grew to stage ${newStage}`);
    if (win && idleish() && !busyWithChoreo()) {
      win.webContents.send('act', { type: 'cheer' });
      setTimeout(() => { if (win && !busyWithChoreo()) win.webContents.send('act', { type: 'none' }); }, 1500);
    }
  }
  saveSettings();
  sendPropState('plant');
}

setInterval(() => {
  const p = settings.props.plant;
  if (!p.enabled || !propWins.plant || p.progress >= 1) return;
  const idleMult = idleish() ? 1 : 0.35;
  const lampMult = settings.props.lamp.enabled && settings.props.lamp.on && !lampMisplaced() ? 1.5 : 1;
  p.progress = Math.min(1, p.progress + (5 / GROWTH_SECONDS) * idleMult * lampMult);
  updatePlantStage();
}, 5000);

// ---------- app lifecycle ----------
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { win.show(); win.focus(); } });
  app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

  app.whenReady().then(() => {
    loadSettings();

    session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
      desktopCapturer.getSources({ types: ['screen'] }).then((sources) => {
        callback({ video: sources[0], audio: 'loopback' });
      }).catch((err) => {
        console.error('loopback source error:', err.message);
        callback({});
      });
    });

    createWindow();
    for (const t of PROP_TYPES) {
      const p = settings.props[t];
      if (p.enabled && p.x != null && p.y != null) createPropWindow(t, p.x, p.y);
      else if (p.enabled) placePropQuietly(t); // enabled but position lost: re-place
    }
    if (settings.props.hoop.enabled && propWins.hoop) setTimeout(placeBasketballs, 600);
    scheduleWander();
    screen.on('display-metrics-changed', () => clampToWorkArea());

    if (process.env.DANCY_TOSS_TEST) {
      setTimeout(() => startCharToss(1300, -700), 6000);
    }
    if (process.env.DANCY_FETCH_NOW && PROP_TYPES.includes(process.env.DANCY_FETCH_NOW)) {
      const t = process.env.DANCY_FETCH_NOW;
      setTimeout(() => {
        settings.props[t].enabled = true;
        settings.props[t].x = null;
        startFetchProp(t);
      }, 4000);
    }
  });

  app.on('window-all-closed', () => app.quit());
}

// ---------- ipc ----------
function senderWindow(e) { return BrowserWindow.fromWebContents(e.sender); }
function senderPropType(e) {
  const w = senderWindow(e);
  for (const t of PROP_TYPES) if (propWins[t] === w) return t;
  return null;
}

ipcMain.on('ready', () => { if (win) win.webContents.send('settings', effectiveSettings()); });

ipcMain.on('prop-ready', (e, type) => {
  if (PROP_TYPES.includes(type)) sendPropState(type);
});

ipcMain.on('context-menu', (e) => {
  const w = senderWindow(e);
  const propType = senderPropType(e);
  const template = propType ? buildPropMenu(propType) : buildMenuTemplate(false);
  const menu = Menu.buildFromTemplate(template);
  menu.popup({ window: w, callback: () => { if (propType && win) win.moveTop(); } });
});

ipcMain.on('drag-start', (e) => {
  const w = senderWindow(e);
  if (!w) return;
  if (w === win) {
    stopWalk(false);
    endChoreo();
    clearInterval(tossTimer);
    tossTimer = null;
  }
  const propType = senderPropType(e);
  if (propType === 'ball') { stopBallSim(); ballGame = null; }
  if (propType === 'bball' || propType === 'bball2') stopBBallSim(propType);
  const b = w.getBounds();
  const cur = screen.getCursorScreenPoint();
  const offX = b.x - cur.x;
  const offY = b.y - cur.y;
  const hist = []; // recent cursor samples for release velocity
  let swingTick = 0;
  clearInterval((dragState.get(w) || {}).timer);
  dragState.set(w, {
    hist,
    timer: setInterval(() => {
      let c;
      try { c = screen.getCursorScreenPoint(); w.setPosition(c.x + offX, c.y + offY); } catch (_) { return; }
      hist.push({ x: c.x, y: c.y, t: Date.now() });
      if (hist.length > 8) hist.shift();
      // dangling-swing physics for the character while being carried
      if (w === win && ++swingTick % 4 === 0 && hist.length >= 2) {
        const a = hist[Math.max(0, hist.length - 5)];
        const bb = hist[hist.length - 1];
        const dt = (bb.t - a.t) / 1000;
        if (dt > 0.01) win.webContents.send('drag-swing', { vx: (bb.x - a.x) / dt });
      }
      // carrying the character over a basketball picks it up
      if (w === win) {
        if (heldBall) {
          attachBallToChar(heldBall);
        } else {
          const cb = w.getBounds();
          for (const bt of ['bball', 'bball2']) {
            if (!propWins[bt] || bballSims[bt]) continue;
            const ballB = propWins[bt].getBounds();
            const dx = (cb.x + cb.width / 2) - (ballB.x + ballB.width / 2);
            const dy = (cb.y + cb.height) - (ballB.y + ballB.height / 2);
            if (Math.abs(dx) < 34 && Math.abs(dy) < 46) {
              heldBall = bt;
              setHolding(true);
              if (DEBUG) console.log(`[hoop] picked up ${bt}`);
              break;
            }
          }
        }
      }
    }, 10),
  });
});

ipcMain.on('drag-end', (e) => {
  const w = senderWindow(e);
  const st = dragState.get(w);
  if (st) clearInterval(st.timer);
  dragState.delete(w);
  if (!w) return;

  // release velocity (px/s) from the last few drag samples
  let vx = 0, vy = 0;
  if (st && st.hist.length >= 2) {
    const a = st.hist[0];
    const b2 = st.hist[st.hist.length - 1];
    const dt = (b2.t - a.t) / 1000;
    if (dt > 0.015) {
      vx = (b2.x - a.x) / dt;
      vy = (b2.y - a.y) / dt;
    }
  }
  const speed = Math.hypot(vx, vy);
  const propType = senderPropType(e);

  if (w === win && speed > 800) {
    // Dancy got flung! (possibly holding a basketball — the toss sim scores it)
    startCharToss(vx, vy);
    return;
  }
  if (w === win && heldBall) {
    // set down gently: drop the ball right here
    const dropped = heldBall;
    heldBall = null;
    setHolding(false);
    startBBallSim(dropped, vx * 0.3, Math.max(60, vy * 0.3));
  }
  if (propType === 'ball' && speed > 500) {
    ballVel.vx = Math.max(-2000, Math.min(2000, vx));
    ballVel.vy = Math.max(-2000, Math.min(2000, vy));
    startBallSim();
    return;
  }
  if ((propType === 'bball' || propType === 'bball2') && speed > 400) {
    startBBallSim(propType, Math.max(-2000, Math.min(2000, vx)), Math.max(-2000, Math.min(2000, vy)));
    return;
  }

  clampToWorkArea(w);
  if (propType) {
    if (win) win.moveTop(); // clicking a prop raised it above the character
    const b = w.getBounds();
    settings.props[propType].x = b.x;
    settings.props[propType].y = b.y;
    saveSettings();
    // if the plant (or lamp) moved, Dancy notices and fixes the lighting later
    if ((propType === 'plant' || propType === 'lamp') && lampMisplaced()) {
      setTimeout(() => { if (idleish()) startRelocateLamp(); }, 6000 + Math.random() * 6000);
    }
  } else {
    scheduleWander();
  }
});

ipcMain.on('set-ignore', (e, ignore) => {
  const w = senderWindow(e);
  if (!w || dragState.has(w)) return;
  w.setIgnoreMouseEvents(!!ignore, { forward: true });
});

ipcMain.on('status', (_e, s) => {
  status = { ...status, ...s };
  if (tray) {
    const bpmPart = status.bpm ? ` — ${Math.round(status.bpm)} BPM` : '';
    const modePart = status.mode === 'locked' ? ` (${status.genre} → ${status.style})` :
      status.mode === 'talking' ? ' (listening to you)' :
      status.mode === 'reactive' ? ' (feeling it out...)' : '';
    tray.setToolTip(`Dancy${bpmPart}${modePart}`);
  }
  if (DEBUG) console.log('[status]', JSON.stringify(status));
  if (walking && !busyWithChoreo() && !['idle', 'talking', 'sleep', 'busy'].includes(status.mode)) stopWalk(true);
});

ipcMain.on('audio-error', (_e, msg) => console.error('[audio]', msg));

ipcMain.on('tray-icon', (_e, dataUrl) => {
  try {
    const img = nativeImage.createFromDataURL(dataUrl);
    if (!tray) {
      tray = new Tray(img);
      tray.setToolTip('Dancy');
      tray.on('click', () => {
        if (!win) return;
        win.isVisible() ? hideAll() : showAll();
        refreshTrayMenu();
      });
      refreshTrayMenu();
    } else {
      tray.setImage(img);
    }
  } catch (err) {
    console.error('tray icon error:', err.message);
  }
});
