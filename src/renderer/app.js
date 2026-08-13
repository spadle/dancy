/* Dancy renderer glue: audio → character → screen, plus all interaction. */

const canvas = document.getElementById('stage');
const character = new Character(canvas);
const audio = new AudioEngine();

const GENRE_TO_STYLE = {
  edm: 'rave',
  hiphop: 'groove',
  rock: 'headbang',
  classical: 'sway',
  funk: 'shuffle',
  pop: 'bounce',
};

let settings = { source: 'system', style: 'auto', size: 'nail', character: 'dancy' };

// solo idle activities: a big pool, weighted by time of day
const LOCAL_ACTS = [
  { type: 'read', min: 22, max: 37, w: 2 },
  { type: 'juggle', min: 9, max: 16, w: 1.5 },
  { type: 'floorsit', min: 15, max: 30, w: 2 },
  { type: 'turnaround', min: 8, max: 14, w: 1.5 },
  { type: 'lieDown', min: 12, max: 22, w: 1.5, night: 2.5 },
  { type: 'phone', min: 15, max: 25, w: 2 },
  { type: 'exercise', min: 8, max: 12, w: 1, morning: 3 },
  { type: 'hum', min: 10, max: 16, w: 1.5 },
  { type: 'dustOff', min: 4, max: 6, w: 1 },
  { type: 'sneeze', min: 3, max: 3.5, w: 0.8 },
  { type: 'shadowbox', min: 7, max: 12, w: 1.2, morning: 2 },
  { type: 'balance', min: 8, max: 14, w: 1.2 },
  { type: 'daydream', min: 12, max: 22, w: 1.5, night: 1.8 },
  { type: 'spinTrick', min: 3, max: 3.5, w: 1 },
  { type: 'moonwalk', min: 7, max: 12, w: 1.2 },
];

function pickLocalActivity() {
  const h = new Date().getHours();
  const morning = h >= 7 && h < 10;
  const night = h >= 22 || h < 6;
  const weighted = LOCAL_ACTS.map((a) => ({
    a,
    w: a.w * (morning && a.morning ? a.morning : 1) * (night && a.night ? a.night : 1),
  }));
  const total = weighted.reduce((s, x) => s + x.w, 0);
  let roll = Math.random() * total;
  for (const x of weighted) {
    roll -= x.w;
    if (roll <= 0) return x.a;
  }
  return LOCAL_ACTS[0];
}

let prevMusicish = false;
let walking = false;
let act = null;              // main-driven choreography: {type, facing}
let localActivity = null;    // renderer-driven idle activity: {type, until}
let activityTimer = 18;      // seconds until we consider a local activity
let sleepAt = 0;
let lastBeatIndex = -1;
let statusTimer = 0;
let lastNow = performance.now();

// ---------- events from main ----------
window.dancy.on('settings', (s) => {
  const sourceChanged = s.source !== settings.source;
  const characterChanged = s.character !== settings.character;
  settings = s;
  if (sourceChanged || !audio.stream) {
    if (s.source === 'off') audio.stop();
    else audio.setSource(s.source);
  }
  if (characterChanged) {
    character.setCharacter(s.character);
    makeTrayIcon();
  }
});

window.dancy.on('walk', ({ dir }) => {
  walking = true;
  localActivity = null;
  character.facing = dir;
  character.setBehavior('walk');
});

window.dancy.on('walk-end', () => {
  walking = false;
});

window.dancy.on('act', (a) => {
  localActivity = null;
  if (!a || a.type === 'none') {
    act = null;
  } else if (a.type === 'cheer') {
    act = null;
    character.celebrate();
  } else {
    act = a;
    character.actData = a;
    if (a.facing) character.facing = a.facing;
  }
});

window.dancy.on('cursor', ({ x, y }) => {
  character.setCursorLook(x, y);
});

window.dancy.on('drag-swing', ({ vx }) => {
  character.grabVx = (character.grabVx || 0) * 0.6 + vx * 0.4;
});

window.dancy.on('holding', ({ holding }) => {
  character.holding = holding;
});

// ---------- resize ----------
function fitCanvas() {
  character.setSize(window.innerWidth);
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// ---------- main loop ----------
function frame(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;

  const a = audio.update();
  const musicish = a.mode === 'locked' || a.mode === 'reactive';

  // just finished dancing: wipe that brow
  if (prevMusicish && !musicish && !act && !walking && !draggingWin && a.mode !== 'talking') {
    character.actDur = 2.2;
    localActivity = { type: 'wipeSweat', until: now + 2200 };
  }
  prevMusicish = musicish;

  if (draggingWin) {
    // being carried by the user's cursor
    character.setBehavior('grabbed');
    sleepAt = 0;
  } else if (act) {
    // main is running a choreography (carrying a prop, watering, climbing...)
    character.setBehavior(act.type);
    if (act.facing) character.facing = act.facing;
    sleepAt = 0;
  } else if (walking) {
    character.setBehavior('walk');
  } else if (a.mode === 'locked' && !a.bpm) {
    character.setBehavior('reactive');
    sleepAt = 0;
  } else if (a.mode === 'locked') {
    const style = settings.style === 'auto'
      ? (GENRE_TO_STYLE[a.genre] || 'bounce')
      : settings.style;
    character.setDance(style);
    character.setBehavior('dance');
    sleepAt = 0;
  } else if (a.mode === 'reactive') {
    character.setBehavior('reactive');
    sleepAt = 0;
  } else if (a.mode === 'talking') {
    character.setBehavior('talking');
    sleepAt = 0;
  } else {
    // quiet: maybe do a little solo activity (read a book, juggle)
    if (localActivity && now < localActivity.until) {
      character.setBehavior(localActivity.type);
    } else {
      if (localActivity) localActivity = null;
      if (!sleepAt) sleepAt = now;
      const asleep = now - sleepAt > 90000;
      character.setBehavior(asleep ? 'sleep' : 'idle');
      if (!asleep) {
        activityTimer -= dt;
        if (activityTimer <= 0) {
          activityTimer = 22 + Math.random() * 30;
          if (Math.random() < 0.65) {
            const pick = pickLocalActivity();
            const durSec = pick.min + Math.random() * (pick.max - pick.min);
            character.actDur = durSec;
            localActivity = { type: pick.type, until: now + durSec * 1000 };
          }
        }
      }
    }
  }
  if (!walking && !act) character.facing = 1;
  if (musicish) localActivity = null;

  if (a.mode === 'locked' && a.bpm) {
    if (a.beatIndex !== lastBeatIndex) {
      character.onBeat(Math.min(1, a.onset));
      lastBeatIndex = a.beatIndex;
    }
  } else {
    lastBeatIndex = -1;
  }

  character.update(dt, a);
  character.draw();

  statusTimer += dt;
  if (statusTimer > 1) {
    statusTimer = 0;
    const mode = act ? 'busy'
      : character.behavior === 'sleep' ? 'sleep'
      : a.mode;
    window.dancy.send('status', {
      mode,
      bpm: Math.round(a.bpm || 0),
      genre: a.genre,
      style: character.behavior === 'dance' ? character.style : '-',
      confidence: +(a.confidence || 0).toFixed(2),
    });
  }

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- pointer interaction ----------
let ignoring = false;
let dragCandidate = null;
let draggingWin = false;

function setIgnore(v) {
  if (ignoring !== v) {
    ignoring = v;
    window.dancy.send('set-ignore', v);
  }
}

// petting: rubbing back and forth over the character
let petLastX = null;
let petDir = 0;
let petScore = 0;
let petDecay = null;

canvas.addEventListener('pointermove', (e) => {
  const hit = character.hitTest(e.clientX, e.clientY);
  if (!draggingWin && !dragCandidate) setIgnore(!hit);
  canvas.style.cursor = hit ? 'grab' : 'default';

  if (hit && !draggingWin && !dragCandidate && petLastX != null) {
    const dx = e.clientX - petLastX;
    if (Math.abs(dx) > 2) {
      const dir = Math.sign(dx);
      if (petDir !== 0 && dir !== petDir) {
        petScore += 1;
        if (petScore >= 3) {
          character.pet(dir);
          petScore = 2; // keep it going while rubbing continues
        }
      }
      petDir = dir;
    }
  }
  petLastX = hit ? e.clientX : null;
  clearTimeout(petDecay);
  petDecay = setTimeout(() => { petScore = 0; petDir = 0; }, 900);

  if (dragCandidate && !draggingWin) {
    const dx = e.screenX - dragCandidate.x;
    const dy = e.screenY - dragCandidate.y;
    if (dx * dx + dy * dy > 16) {
      draggingWin = true;
      canvas.style.cursor = 'grabbing';
      window.dancy.send('drag-start');
    }
  }
});

canvas.addEventListener('pointerdown', (e) => {
  if (e.button === 0 && character.hitTest(e.clientX, e.clientY)) {
    dragCandidate = { x: e.screenX, y: e.screenY };
    canvas.setPointerCapture(e.pointerId);
  }
});

let pokeTimer = null;

canvas.addEventListener('pointerup', (e) => {
  if (e.button === 0) {
    if (draggingWin) {
      window.dancy.send('drag-end');
      draggingWin = false;
      canvas.style.cursor = 'grab';
    } else if (dragCandidate && character.hitTest(e.clientX, e.clientY)) {
      // plain click: poke reaction (deferred so a double-click can win)
      clearTimeout(pokeTimer);
      pokeTimer = setTimeout(() => character.poke(), 260);
    }
    dragCandidate = null;
  }
});

canvas.addEventListener('dblclick', (e) => {
  clearTimeout(pokeTimer);
  if (character.hitTest(e.clientX, e.clientY)) character.celebrate();
});

window.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  window.dancy.send('context-menu');
});

document.addEventListener('mouseleave', () => {
  if (!draggingWin) setIgnore(true);
});

// ---------- tray icon (current character's head) ----------
function makeTrayIcon() {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 32;
  const send = () => window.dancy.send('tray-icon', c.toDataURL('image/png'));
  drawTrayIcon(c, settings.character, send);
  send();
}

makeTrayIcon();
window.dancy.send('ready');
ignoring = true;
window.dancy.send('set-ignore', true);
console.log('Dancy renderer up');
