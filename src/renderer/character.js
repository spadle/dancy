/*
 * Dancy the character — multiple bodies, detailed rendering.
 * Geometry designed on a 96x96 grid, scaled by u = size/96.
 * Behaviors write target poses; the update loop smooths them; a body
 * renderer draws the result with gradients, outlines and face detail.
 *
 * Note on facing: draw() mirrors the whole canvas for facing=-1, so all
 * behavior values are authored in "local space" where +x is always the
 * direction the character faces (the leading arm is always armR).
 */

const DEFAULT_POSE = {
  y: 0,
  squash: 0,
  lean: 0,
  headTilt: 0,   // head rotates independently of the body (fixes the "sticker" look)
  bend: 0,       // upper-body bend at the waist (human/adult bodies)
  faceX: 0, faceY: 0,
  lookX: 0, lookY: 0,
  blink: 0,
  happy: 0,
  mouth: 0.15,
  smile: 0.7,
  armL: 0.45,
  armR: 0.45,
  footLX: 0, footLY: 0,
  footRX: 0, footRY: 0,
};

const RATES = {
  y: 30, squash: 18, lean: 10, headTilt: 10, bend: 9, faceX: 12, faceY: 16, lookX: 8, lookY: 8,
  blink: 28, happy: 10, mouth: 14, smile: 8, armL: 11, armR: 11,
  footLX: 14, footLY: 20, footRX: 14, footRY: 20,
};

const PRESETS = {
  dancy: {
    body: 'blob',
    colors: {
      top: '#ffe08a', mid: '#ffcb5c', bottom: '#ff9d3b', limb: '#ffb648', hand: '#ffd66b',
      foot: '#f2903a', hair: '#ff8f3d', lid: '#ffc95c', outline: 'rgba(133,66,18,0.4)',
      iris: '#8a5a2b',
    },
  },
  kiwi: {
    body: 'blob',
    colors: {
      top: '#dff29b', mid: '#b5e069', bottom: '#7ec850', limb: '#8fd058', hand: '#cdee6f',
      foot: '#5da83e', hair: '#69b545', lid: '#aede63', outline: 'rgba(52,94,28,0.4)',
      iris: '#4f7a2e',
    },
  },
  momo: {
    body: 'human', hairstyle: 'bob',
    colors: {
      skin: '#ffe0cb', skinShade: '#f7c6a8', hair: '#ff9dbd', hairDark: '#f27ba4', hairShine: '#ffc7da',
      outfit: '#a8c8ff', outfitDark: '#84a9ef', collar: '#ffffff', legs: '#fff4f6', shoe: '#e2688a',
      lid: '#ffe0cb', outline: 'rgba(122,66,60,0.35)', iris: '#b56a4e', blush: 'rgba(255,120,140,0.45)',
    },
  },
  dex: {
    body: 'human', hairstyle: 'spiky',
    colors: {
      skin: '#eec39a', skinShade: '#dcab7e', hair: '#463c38', hairDark: '#2f2825', hairShine: '#6b5c54',
      outfit: '#e25549', outfitDark: '#bc3f37', collar: '#f2ede4', legs: '#4a5578', shoe: '#33333d',
      lid: '#eec39a', outline: 'rgba(80,48,36,0.4)', iris: '#5d4630', blush: 'rgba(230,120,100,0.3)',
    },
  },
  bolt: {
    body: 'robot',
    colors: {
      shellHi: '#dbe4f2', shellMid: '#b3c1d8', shellLo: '#8b9cb8', limb: '#8fa0b8', dark: '#4c5a70',
      visor: '#232a38', led: '#54f1f7', core: '#7df1f7', antenna: '#ffd166',
      lid: '#232a38', outline: 'rgba(40,52,72,0.5)',
    },
  },
  mochi: {
    body: 'cat',
    colors: {
      top: '#fbf8f2', mid: '#f5efe3', bottom: '#e9dfcd', limb: '#f0e8d8', hand: '#faf7f1',
      foot: '#efe8db', earIn: '#f7b8c4', lid: '#f3ecdf', nose: '#e88a9c', patch: '#f4c07f',
      patch2: '#cabdae', outline: 'rgba(120,100,80,0.4)', iris: '#7aa85a',
    },
  },
  moku: {
    body: 'forest',
    colors: {
      top: '#a8b2ae', mid: '#94a09b', bottom: '#7d8a85', belly: '#e8e2cf', chevron: '#97a094',
      limb: '#8b9793', hand: '#a8b2ae', foot: '#75827d', leaf: '#6fae52', leafDark: '#578a3e',
      lid: '#94a09b', outline: 'rgba(58,70,64,0.45)', iris: '#3d3833',
    },
  },
  susu: {
    body: 'soot',
    colors: {
      core: '#4a443f', edge: '#2d2926', limb: '#26221f', sprout: '#7bc55e', sproutDark: '#5a9c42',
      lid: '#3a3531', outline: 'rgba(20,16,14,0.5)', iris: '#1c1917',
    },
  },
  yuna: {
    body: 'adult', hairstyle: 'long',
    colors: {
      skin: '#ffe3d0', skinShade: '#f2cbb2', hair: '#413430', hairDark: '#2c221f', hairShine: '#6b5850',
      outfit: '#d9c4a8', outfitDark: '#c0a888', legs: '#f7ddc9', shoe: '#7a4a3f',
      lip: '#d4707c', lid: '#ffe3d0', outline: 'rgba(110,70,55,0.38)', iris: '#5c4232',
      blush: 'rgba(240,140,130,0.28)',
    },
  },
  ara: {
    body: 'adult', hairstyle: 'ponytail',
    colors: {
      skin: '#f6d6b4', skinShade: '#e5bd95', hair: '#c9894a', hairDark: '#a86c34', hairShine: '#e8b078',
      outfit: '#6fc4b2', outfitDark: '#54a893', legs: '#474753', shoe: '#f2f2f5',
      lip: '#cd6f60', lid: '#f6d6b4', outline: 'rgba(95,70,45,0.38)', iris: '#6b4a2e',
      blush: 'rgba(235,130,110,0.28)',
    },
  },
  hana: {
    body: 'photo', dir: 'assets/photo/hana', fallback: 'yuna',
  },
  jina: {
    body: 'photo', dir: 'assets/photo/jina', fallback: 'ara',
  },
};

const PHOTO_PART_NAMES = ['head', 'torso', 'armL', 'armR', 'legL', 'legR'];
const PHOTO_ASSET_CACHE = new Map();

function loadPhotoJson(url) {
  return fetch(url).then((response) => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }).catch((fetchError) => new Promise((resolve, reject) => {
    // Chromium can reject fetch(file://) while still allowing a same-folder XHR.
    const request = new XMLHttpRequest();
    request.overrideMimeType('application/json');
    request.open('GET', url, true);
    request.onload = () => {
      if ((request.status === 0 || (request.status >= 200 && request.status < 300)) && request.responseText) {
        try { resolve(JSON.parse(request.responseText)); } catch (error) { reject(error); }
      } else {
        reject(fetchError);
      }
    };
    request.onerror = () => reject(fetchError);
    request.send();
  }));
}

function loadPhotoImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load ${url}`));
    image.src = url;
  });
}

function getPhotoAssets(presetName) {
  if (PHOTO_ASSET_CACHE.has(presetName)) return PHOTO_ASSET_CACHE.get(presetName);
  const preset = PRESETS[presetName];
  const record = { state: 'loading', meta: null, parts: null, error: null, promise: null };
  PHOTO_ASSET_CACHE.set(presetName, record);
  const baseUrl = new URL(`${preset.dir}/`, document.baseURI);
  record.promise = loadPhotoJson(new URL('meta.json', baseUrl).href)
    .then(async (meta) => {
      const entries = await Promise.all(PHOTO_PART_NAMES.map(async (partName) => {
        const image = await loadPhotoImage(new URL(meta[partName].file, baseUrl).href);
        return [partName, image];
      }));
      record.meta = meta;
      record.parts = Object.fromEntries(entries);
      record.state = 'ready';
      return record;
    })
    .catch((error) => {
      record.state = 'failed';
      record.error = error;
      console.error(`[photo:${presetName}] ${error.message}`);
      return record;
    });
  return record;
}

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function hash1(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

class Character {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.pose = { ...DEFAULT_POSE };
    this.target = { ...DEFAULT_POSE };
    this.behavior = 'idle';
    this.behaviorT = 0;      // seconds since the current behavior started
    this.style = 'bounce';
    this.facing = 1;
    this.t = 0;
    this.preset = PRESETS.dancy;
    this.presetName = 'dancy';
    this.photoAssets = null;

    this.pulse = 0;
    this.beatIndex = 0;
    this.phase = 0;
    this.bpm = 0;
    this.energy = 0;
    this.onset = 0;

    this.hair = 0;
    this.hairV = 0;
    this.prevLean = 0;
    this.prevY = 0;

    this.blinkTimer = 1 + Math.random() * 3;
    this.blinking = 0;

    this.glanceTimer = 2;
    this.glance = { x: 0, y: 0 };
    this.stretchTimer = 15 + Math.random() * 15;
    this.stretching = 0;

    this.nodTimer = 1.5;
    this.nodding = 0;
    this.tiltDir = 1;
    this.tiltTimer = 3;
    this.questionTimer = 5 + Math.random() * 6;
    this.question = 0;

    this.flipTimer = 4;
    this.flipAnim = 0;
    this.canScale = 0;       // watering can pull-out animation
    this.munchPhase = 0;     // cookie snack cycle
    this.crumbTimer = 0;

    this.celebrating = 0;
    this.spinPhase = 0;

    // interaction state
    this.reaction = null;      // { type: 'startle'|'giggle'|'wavehi', timeLeft }
    this.exclaim = 0;          // "!" bubble timer
    this.petTime = 0;          // petting glow
    this.petLean = 0;
    this.petHeartTimer = 0;
    this.cursorLook = null;    // {x, y} normalized gaze toward the user's cursor

    this.particles = [];
    this.zzzTimer = 0;

    this.setSize(canvas.clientWidth || 96);
  }

  setSize(px) {
    const dpr = window.devicePixelRatio || 1;
    this.size = px;
    this.u = px / 96;
    this.canvas.width = Math.round(px * dpr);
    this.canvas.height = Math.round(px * dpr);
    this.dpr = dpr;
  }

  setCharacter(name) {
    if (PRESETS[name] && name !== this.presetName) {
      this.presetName = name;
      this.preset = PRESETS[name];
      this.photoAssets = this.preset.body === 'photo' ? getPhotoAssets(name) : null;
    }
  }

  setBehavior(name) {
    if (this.behavior !== name) {
      this.behavior = name;
      this.behaviorT = 0;
      if (name === 'talking') { this.nodTimer = 0.8; this.questionTimer = 3 + Math.random() * 4; }
      if (name === 'read') this.flipTimer = 3;
      if (name === 'water') this.canScale = 0;
      if (name === 'snack') this.munchPhase = 0;
    }
  }

  setDance(style) { this.style = style; }

  onBeat(strength) {
    this.pulse = Math.min(1, 0.5 + strength * 0.5);
    if (this.energy > 0.25 && Math.random() < 0.5) this.spawnNote();
  }

  celebrate() {
    this.celebrating = 1.1;
    this.spinPhase = 0;
    for (let i = 0; i < 5; i++) this.spawnParticle('♥', '#ff6b8a');
  }

  poke() {
    const types = ['startle', 'giggle', 'wavehi'];
    const type = types[(Math.random() * types.length) | 0];
    this.reaction = { type, timeLeft: type === 'wavehi' ? 1.5 : 1 };
    if (type === 'startle') this.exclaim = 1.1;
  }

  pet(dir) {
    this.petTime = 1.2;
    this.petLean = clamp(dir, -1, 1);
  }

  setCursorLook(x, y) {
    this.cursorLook = { x: clamp(x, -1, 1), y: clamp(y, -1, 1) };
  }

  hitTest(x, y) {
    const u = this.u;
    const tall = this.preset.body === 'human' || this.preset.body === 'adult' || this.preset.body === 'photo';
    const cx = 48 * u;
    const cy = (tall ? 58 - this.pose.y : 62 - this.pose.y) * u;
    const rx = (tall ? 26 : 30) * u;
    const ry = 36 * u;
    const dx = (x - cx) / rx;
    const dy = (y - cy) / ry;
    return dx * dx + dy * dy < 1;
  }

  // ---------- particles ----------
  spawnNote() {
    const glyphs = ['♪', '♫', '♩'];
    const hues = ['#ffb3c6', '#a5d8ff', '#c3f5c9', '#ffe08a'];
    this.spawnParticle(glyphs[(Math.random() * glyphs.length) | 0], hues[(Math.random() * hues.length) | 0]);
  }

  spawnParticle(glyph, color, opts) {
    this.particles.push({
      x: (opts && opts.x != null) ? opts.x : 48 + (Math.random() * 30 - 15),
      y: (opts && opts.y != null) ? opts.y : 40 - this.pose.y,
      vx: (Math.random() - 0.5) * 8,
      vy: (opts && opts.vy != null) ? opts.vy : -22 - Math.random() * 12,
      life: (opts && opts.life) || 1.4,
      age: 0, glyph, color,
      size: (opts && opts.size) || 11,
      sway: Math.random() * Math.PI * 2,
    });
    if (this.particles.length > 16) this.particles.shift();
  }

  // ---------- behaviors ----------
  applyBehavior(dt) {
    const tp = this.target;
    Object.assign(tp, DEFAULT_POSE);
    this.showBack = false; // only 'turnaround' flips us away
    const t = this.t;

    switch (this.behavior) {
      case 'sleep': this.bSleep(tp, t); break;
      case 'talking': this.bTalking(tp, t, dt); break;
      case 'walk': this.bWalk(tp, t); break;
      case 'carry': this.bCarry(tp, t); break;
      case 'water': this.bWater(tp, t, dt); break;
      case 'kick': this.bKick(tp, t); break;
      case 'snack': this.bSnack(tp, t, dt); break;
      case 'poke': this.bPoke(tp, t); break;
      case 'shoot': this.bShoot(tp, t); break;
      case 'wave': this.bWave(tp, t); break;
      case 'flail': this.bFlail(tp, t); break;
      case 'dizzy': this.bDizzy(tp, t); break;
      case 'knock': this.bKnock(tp, t); break;
      case 'grabbed': this.bGrabbed(tp, t); break;
      case 'climb': this.bClimb(tp, t); break;
      case 'sit': this.bSit(tp, t); break;
      case 'sitread': this.bSit(tp, t); this.bReadOverlay(tp); break;
      case 'chase': this.bChase(tp, t); break;
      case 'admire': this.bAdmire(tp, t); break;
      case 'floorsit': this.bFloorsit(tp, t, dt); break;
      case 'turnaround': this.bTurnaround(tp, t); break;
      case 'lieDown': this.bLieDown(tp, t); break;
      case 'phone': this.bPhone(tp, t, dt); break;
      case 'exercise': this.bExercise(tp, t); break;
      case 'hum': this.bHum(tp, t); break;
      case 'dustOff': this.bDustOff(tp, t); break;
      case 'wipeSweat': this.bWipeSweat(tp, t); break;
      case 'read': this.bRead(tp, t, dt); break;
      case 'juggle': this.bJuggle(tp, t); break;
      case 'reactive': this.bReactive(tp, t); break;
      case 'dance': this.bDance(tp, t); break;
      default: this.bIdle(tp, t, dt); break;
    }

    // gaze follows the user's cursor when nothing exciting is happening
    if (this.cursorLook && ['idle', 'talking', 'read', 'reactive'].includes(this.behavior)) {
      const cx = this.cursorLook.x * this.facing;
      tp.lookX = clamp(tp.lookX * 0.3 + cx * 3.2, -3.5, 3.5);
      tp.lookY = clamp(tp.lookY * 0.3 + this.cursorLook.y * 2.6, -3, 3);
      tp.faceX += cx * 1.6;
    }

    // click reactions
    if (this.reaction) {
      const r = this.reaction;
      r.timeLeft -= dt;
      if (r.timeLeft <= 0) this.reaction = null;
      else if (r.type === 'startle') {
        const p = 1 - r.timeLeft / 1;
        tp.y = Math.max(tp.y, 9 * Math.sin(Math.PI * Math.min(1, p * 2.2)));
        tp.blink = 0;
        tp.mouth = 0.55;
        tp.smile = 0;
        tp.lookY = -2;
        tp.squash = -0.08;
      } else if (r.type === 'giggle') {
        tp.lean += Math.sin(this.t * 14) * 0.12;
        tp.happy = 1;
        tp.mouth = 0.35;
        tp.squash = 0.06;
      } else { // wavehi
        tp.armR = 2.7 + Math.sin(this.t * 8) * 0.3;
        tp.happy = 1;
        tp.mouth = 0.3;
        tp.smile = 1;
      }
    }

    // petting: melts into it
    if (this.petTime > 0) {
      this.petTime -= dt;
      tp.happy = 1;
      tp.smile = 1;
      tp.mouth = 0.12;
      tp.lean += 0.08 * this.petLean;
      tp.squash = Math.max(tp.squash, 0.06);
      this.petHeartTimer -= dt;
      if (this.petHeartTimer <= 0) {
        this.petHeartTimer = 0.4;
        this.spawnParticle('♥', '#ff8fa8', { life: 1.1 });
      }
    }

    // hands wrap around the held basketball (except mid-shot)
    if (this.holding && this.behavior !== 'shoot') {
      tp.armL = 1.35;
      tp.armR = 1.55;
      tp.lookY = Math.max(tp.lookY, 1.5); // eyes on the ball
    }

    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) { this.blinking = 0.14; this.blinkTimer = 1.6 + Math.random() * 3.5; }
    if (this.blinking > 0) { this.blinking -= dt; tp.blink = Math.max(tp.blink, 1); }

    if (this.celebrating > 0) {
      this.celebrating -= dt;
      this.spinPhase += dt * 6.5;
      tp.lean = Math.sin(this.spinPhase) * 0.6;
      tp.y = Math.max(tp.y, 8 * Math.abs(Math.sin(this.spinPhase * 0.5)));
      tp.happy = 1;
      tp.mouth = 0.5;
      tp.armL = 2.6; tp.armR = 2.6;
    }
  }

  bIdle(tp, t, dt) {
    tp.squash = 0.035 * Math.sin(t * 1.7);
    tp.mouth = 0.12;
    tp.smile = 0.7;
    tp.armL = 0.4 + 0.05 * Math.sin(t * 1.7 + 1);
    tp.armR = 0.4 + 0.05 * Math.sin(t * 1.7);

    this.glanceTimer -= dt;
    if (this.glanceTimer <= 0) {
      this.glance = { x: (Math.random() - 0.5) * 4, y: (Math.random() - 0.6) * 2.5 };
      this.glanceTimer = 1.5 + Math.random() * 3.5;
    }
    tp.lookX = this.glance.x;
    tp.lookY = this.glance.y;

    this.stretchTimer -= dt;
    if (this.stretchTimer <= 0) { this.stretching = 1.4; this.stretchTimer = 18 + Math.random() * 20; }
    if (this.stretching > 0) {
      this.stretching -= dt;
      const p = clamp(1 - this.stretching / 1.4, 0, 1);
      const env = Math.sin(Math.PI * p);
      tp.armL = lerp(tp.armL, 2.9, env);
      tp.armR = lerp(tp.armR, 2.9, env);
      tp.squash = -0.09 * env;
      tp.blink = Math.max(tp.blink, env > 0.5 ? 1 : 0);
      tp.mouth = 0.35 * env;
    }
  }

  bSleep(tp, t) {
    tp.blink = 1;
    tp.squash = 0.05 + 0.045 * Math.sin(t * 0.9);
    tp.lean = 0.08;
    tp.mouth = 0.25;
    tp.smile = 0.2;
    tp.armL = 0.3; tp.armR = 0.3;
    this.zzzTimer -= 1 / 60;
    if (this.zzzTimer <= 0) {
      this.spawnParticle('z', '#9db4d0');
      this.zzzTimer = 2.2;
    }
  }

  bTalking(tp, t, dt) {
    tp.squash = 0.03 * Math.sin(t * 2);
    tp.smile = 0.5;
    tp.mouth = 0.1 + clamp(this.onset * 0.15, 0, 0.25);
    tp.lookX = 0; tp.lookY = -1.5;
    tp.armL = 0.5; tp.armR = 0.5;

    this.tiltTimer -= dt;
    if (this.tiltTimer <= 0) { this.tiltDir *= -1; this.tiltTimer = 3.5 + Math.random() * 3.5; }
    tp.lean = 0.06 * this.tiltDir;
    tp.headTilt = 0.14 * this.tiltDir;
    tp.faceX = 2 * this.tiltDir;

    this.nodTimer -= dt;
    if (this.nodTimer <= 0) { this.nodding = 0.7; this.nodTimer = 1.8 + Math.random() * 2.2; }
    if (this.nodding > 0) {
      this.nodding -= dt;
      const p = clamp(1 - this.nodding / 0.7, 0, 1);
      tp.faceY = 3.2 * Math.abs(Math.sin(p * Math.PI * 2));
    }

    this.questionTimer -= dt;
    if (this.questionTimer <= 0) {
      this.question = 1.6;
      this.questionTimer = 7 + Math.random() * 8;
    }
    if (this.question > 0) {
      this.question -= dt;
      tp.lean = 0.22 * this.tiltDir;
      tp.faceX = 3.5 * this.tiltDir;
      tp.mouth = 0.3;
      tp.smile = 0.1;
      tp.armR = 2.6;
      tp.lookY = -2.5;
    }
  }

  bWalk(tp, t) {
    const ph = t * 2.8;
    const s = Math.sin(ph * Math.PI * 2);
    tp.y = 1.6 * Math.abs(s);
    tp.lean = 0.07;
    tp.faceX = 2.2;
    tp.lookX = 3;
    tp.mouth = 0.15;
    tp.footLY = -Math.max(0, s) * 3;
    tp.footRY = -Math.max(0, -s) * 3;
    tp.footLX = Math.sin(ph * Math.PI * 2) * 2;
    tp.footRX = -Math.sin(ph * Math.PI * 2) * 2;
    tp.armL = 0.5 + 0.25 * s;
    tp.armR = 0.5 - 0.25 * s;
  }

  bCarry(tp, t) {
    const ph = t * 2.8;
    const s = Math.sin(ph * Math.PI * 2);
    tp.y = 1.3 * Math.abs(s);
    tp.lean = 0.11;
    tp.faceX = 2.5;
    tp.lookX = 3;
    tp.lookY = 1;
    tp.mouth = 0.12;
    tp.smile = 0.4;
    tp.armL = 1.55 + 0.06 * s;
    tp.armR = 1.72 - 0.06 * s;
    tp.footLY = -Math.max(0, s) * 2.6;
    tp.footRY = -Math.max(0, -s) * 2.6;
    tp.footLX = Math.sin(ph * Math.PI * 2) * 1.8;
    tp.footRX = -Math.sin(ph * Math.PI * 2) * 1.8;
  }

  bWater(tp, t, dt) {
    // pull the can out first, then lean in and pour
    this.canScale = Math.min(1, this.canScale + dt * 3);
    const pouring = this.behaviorT > 0.8;
    tp.lean = pouring ? 0.16 : 0.05;
    tp.squash = 0.03 * Math.sin(t * 2.2);
    tp.armR = pouring ? 1.85 : 1.4;
    tp.armL = 0.5;
    tp.faceX = 2.5;
    tp.lookX = 3;
    tp.lookY = 2.5;
    tp.smile = 0.8;
    tp.mouth = 0.12;
  }

  bKick(tp, t) {
    const bt = this.behaviorT;
    tp.lookX = 3;
    tp.lookY = 1.5;
    tp.mouth = 0.2;
    tp.smile = 0.9;
    if (bt < 0.42) {
      // wind up
      const p = bt / 0.42;
      tp.lean = -0.13 * p;
      tp.footRX = -5 * p;
      tp.footRY = -2 * p;
      tp.armL = 0.4 + 0.7 * p;
      tp.armR = 0.4;
      tp.squash = 0.05 * p;
    } else if (bt < 0.62) {
      // swing!
      const p = (bt - 0.42) / 0.2;
      tp.lean = lerp(-0.13, 0.2, p);
      tp.footRX = lerp(-5, 8, p);
      tp.footRY = lerp(-2, -5, p);
      tp.armL = lerp(1.1, 0.3, p);
      tp.armR = lerp(0.4, 1.4, p);
      tp.y = 2.5 * p;
      tp.happy = 1;
    } else {
      // follow through
      const p = clamp((bt - 0.62) / 0.38, 0, 1);
      tp.lean = lerp(0.2, 0.04, p);
      tp.footRX = lerp(8, 0, p);
      tp.footRY = lerp(-5, 0, p);
      tp.armR = lerp(1.4, 0.5, p);
      tp.armL = lerp(0.3, 0.45, p);
      tp.y = 2.5 * (1 - p);
      tp.happy = 1;
      tp.mouth = 0.4;
    }
  }

  bSnack(tp, t, dt) {
    const bt = this.behaviorT;
    tp.smile = 0.9;
    if (bt < 1) {
      // reach into the jar
      tp.lean = 0.14;
      tp.armR = 1.7;
      tp.armL = 0.45;
      tp.lookX = 3; tp.lookY = 2.5;
      tp.mouth = 0.1;
    } else {
      // munch loop: hand to mouth, chew, repeat
      this.munchPhase += dt / 1.1;
      const m = this.munchPhase % 1;
      tp.lean = 0.03;
      tp.armL = 0.45;
      if (m < 0.35) {
        tp.armR = lerp(1.2, 2.15, m / 0.35); // raise cookie to mouth
        tp.mouth = 0.35;
      } else if (m < 0.75) {
        tp.armR = 2.15;
        const chew = Math.sin((m - 0.35) / 0.4 * Math.PI * 4);
        tp.mouth = 0.12 + 0.14 * Math.abs(chew);
        tp.happy = 1;
        this.crumbTimer -= dt;
        if (this.crumbTimer <= 0) {
          this.crumbTimer = 0.25;
          this.spawnParticle('·', '#a9754b', { x: 56, y: 58 - this.pose.y, vy: 26, life: 0.7, size: 9 });
        }
      } else {
        tp.armR = lerp(2.15, 1.2, (m - 0.75) / 0.25);
        tp.mouth = 0.08;
      }
      tp.lookY = 0.5;
    }
  }

  bPoke(tp, t) {
    const bt = this.behaviorT;
    const reach = clamp(bt / 0.5, 0, 1);
    tp.lean = 0.1 * reach;
    tp.armR = 0.45 + reach * 1.25;
    tp.armL = 0.45;
    tp.lookX = 3;
    tp.lookY = 1.5;
    tp.mouth = 0.1;
    tp.smile = 0.6;
  }

  bReadOverlay(tp) {
    // reading pose layered onto sitting (book drawn separately)
    tp.armL = 1.25; tp.armR = 1.25;
    tp.lookY = 2.8;
    tp.blink = 0.3;
    tp.headTilt = 0.08;
    tp.footLY = -6; tp.footRY = -6; // legs stay still while absorbed in the book
  }

  bChase(tp, t) {
    // sprinting after something exciting!
    const ph = t * 4.6;
    const s = Math.sin(ph * Math.PI * 2);
    tp.y = 2.4 * Math.abs(s);
    tp.lean = 0.17;
    tp.bend = 0.1;
    tp.headTilt = 0.08;
    tp.faceX = 3;
    tp.lookX = 3.5;
    tp.mouth = 0.45;
    tp.happy = 1;
    tp.footLY = -Math.max(0, s) * 4.5;
    tp.footRY = -Math.max(0, -s) * 4.5;
    tp.footLX = Math.sin(ph * Math.PI * 2) * 3;
    tp.footRX = -Math.sin(ph * Math.PI * 2) * 3;
    tp.armL = 0.6 + 0.45 * s;
    tp.armR = 0.6 - 0.45 * s;
  }

  bAdmire(tp, t) {
    // gazing at the flowers, hands clasped
    tp.lean = 0.06;
    tp.headTilt = 0.1 * Math.sin(t * 0.8);
    tp.armL = 1.15; tp.armR = 1.15;
    tp.lookX = 3;
    tp.lookY = 2;
    tp.happy = Math.sin(t * 0.7) > 0.2 ? 1 : 0;
    tp.smile = 1;
    tp.mouth = 0.1;
    if (Math.random() < 0.008) this.spawnParticle('♥', '#ffa8bc', { life: 1.2 });
  }

  bFloorsit(tp, t, dt) {
    // plopped down on the ground, legs out, leaning back on its hands
    tp.squash = 0.2;
    tp.footLX = 7 + Math.sin(t * 1.8) * 0.8;
    tp.footRX = 8 - Math.sin(t * 1.8) * 0.8;
    tp.footLY = 1; tp.footRY = 1;
    tp.armL = -0.25; tp.armR = -0.25; // arms planted behind
    tp.lean = -0.08;
    tp.headTilt = -0.06;
    tp.lookY = -2.5;                  // watching the sky
    tp.lookX = 2 * Math.sin(t * 0.5);
    tp.smile = 0.8;
    tp.mouth = 0.1;
    tp.blink = 0.15;
  }

  bTurnaround(tp, t) {
    // facing away, absorbed in something behind the screen...
    const peek = (this.behaviorT % 6) > 4.6; // every few seconds, a quick glance back
    this.showBack = !peek;
    tp.lean = 0.03 * Math.sin(t * 1.1);
    tp.squash = 0.02 * Math.sin(t * 1.6);
    tp.armL = 0.35; tp.armR = 0.35;
    if (peek) {
      tp.headTilt = -0.2;
      tp.faceX = -3;
      tp.lookX = -3.5;
      tp.mouth = 0.15;
      tp.smile = 0.6;
    } else {
      tp.footLX = Math.sin(t * 0.7) * 1.5;
      tp.footRX = -Math.sin(t * 0.7) * 1.5;
    }
  }

  bLieDown(tp, t) {
    const bt = this.behaviorT;
    const dur = this.actDur || 15;
    const settle = clamp(bt / 0.9, 0, 1);
    const getUp = clamp((dur - bt) / 0.9, 0, 1);
    const down = Math.min(settle, getUp);
    tp.lean = -1.35 * down;          // rolls over onto its back
    tp.y = -2 * down;
    tp.armL = 0.3 + down * 1.2;
    tp.armR = 0.3 + down * 1.2;
    tp.footLY = down * (-3 + Math.sin(t * 2.2) * 2.5);
    tp.footRY = down * (-3 - Math.sin(t * 2.2) * 2.5);
    tp.smile = 0.9;
    tp.mouth = 0.1;
    tp.blink = down * 0.4;
    tp.lookY = -3 * down;
  }

  bPhone(tp, t, dt) {
    // scrolling on a little phone, occasionally chuckling
    tp.armR = 1.45;
    tp.armL = 0.4;
    tp.headTilt = 0.14;
    tp.faceY = 2;
    tp.lookX = 2;
    tp.lookY = 3;
    tp.blink = 0.25;
    tp.smile = 0.6;
    const giggle = (this.behaviorT % 7) > 6.2;
    if (giggle) {
      tp.squash = 0.05 + Math.sin(t * 16) * 0.03;
      tp.happy = 1;
      tp.mouth = 0.3;
    }
  }

  bExercise(tp, t) {
    // jumping jacks!
    const ph = t * 2.2;
    const s = (Math.sin(ph * Math.PI * 2) + 1) / 2; // 0..1
    tp.y = 4 * Math.abs(Math.sin(ph * Math.PI * 2));
    tp.armL = 0.4 + s * 2.4;
    tp.armR = 0.4 + s * 2.4;
    tp.footLX = -s * 3;
    tp.footRX = s * 3;
    tp.mouth = 0.3;
    tp.smile = 0.9;
    tp.squash = (1 - s) * 0.06;
    if (this.behaviorT > 7) { // worn out
      tp.y = 0;
      tp.armL = 0.2; tp.armR = 0.2;
      tp.bend = 0.15;
      tp.headTilt = 0.1;
      tp.squash = 0.08 + Math.sin(t * 5) * 0.03; // panting
      tp.mouth = 0.4;
      tp.blink = 0.5;
    }
  }

  bHum(tp, t) {
    // swaying and humming a little tune
    const s = Math.sin(t * 1.4);
    tp.lean = 0.09 * s;
    tp.headTilt = 0.12 * Math.sin(t * 1.4 + 0.6);
    tp.squash = 0.03 * Math.sin(t * 2.8);
    tp.armL = 0.5 + 0.15 * s;
    tp.armR = 0.5 - 0.15 * s;
    tp.blink = 0.4;
    tp.smile = 0.9;
    tp.mouth = 0.12 + 0.06 * Math.sin(t * 6);
    if (Math.random() < 0.012) this.spawnNote();
  }

  bDustOff(tp, t) {
    // patting the dust off
    const ph = t * 5;
    tp.bend = 0.12;
    tp.headTilt = 0.1;
    tp.lookY = 3;
    tp.armR = 0.9 + Math.abs(Math.sin(ph * Math.PI)) * 0.5;
    tp.armL = 0.4;
    tp.mouth = 0.08;
    if (Math.random() < 0.05) {
      this.spawnParticle('·', '#c9c2b8', { x: 58, y: 66 - this.pose.y, vy: 10, life: 0.6, size: 8 });
    }
  }

  bWipeSweat(tp, t) {
    // phew! wiping the forehead after a good dance
    const p = clamp(this.behaviorT / 1.6, 0, 1);
    tp.armR = 2.5 - Math.sin(p * Math.PI) * 0.5;
    tp.armL = 0.3;
    tp.headTilt = -0.08;
    tp.blink = 0.6;
    tp.mouth = 0.3;
    tp.smile = 0.8;
    tp.squash = 0.05 + Math.sin(t * 5) * 0.02;
    if (this.behaviorT < 0.2 && this.particles.length < 6) {
      this.spawnParticle('·', '#8fc9ff', { x: 58, y: 40, vy: 18, life: 0.8, size: 9 });
    }
  }

  bGrabbed(tp, t) {
    // dangling from the user's cursor, swinging with the drag
    this.grabVx = this.grabVx || 0;
    const swing = clamp(-this.grabVx / 900, -0.5, 0.5);
    tp.lean = swing + Math.sin(t * 5) * 0.04;
    tp.headTilt = -swing * 0.5; // head lags behind the swing
    tp.squash = -0.12;               // stretched out
    tp.armL = 0.15; tp.armR = 0.15;  // limp arms
    tp.footLY = -2 + Math.sin(t * 6) * 1.5;
    tp.footRY = -2 - Math.sin(t * 6) * 1.5;
    tp.footLX = Math.sin(t * 4) * 1.5;
    tp.footRX = -Math.sin(t * 4) * 1.5;
    tp.blink = 0;
    tp.mouth = 0.35;
    tp.smile = 0;
    tp.lookY = -2.5;                 // looking up at the hand
    tp.faceY = -2;
  }

  bClimb(tp, t) {
    // scaling the screen edge, paw over paw
    const ph = t * 3;
    const s = Math.sin(ph * Math.PI * 2);
    tp.lean = 0.13;
    tp.faceX = 2.5;
    tp.faceY = -2.5;                 // eyes on the summit
    tp.lookX = 2;
    tp.lookY = -3;
    tp.mouth = 0.2;
    tp.smile = 0.7;
    tp.armR = 2.5 + s * 0.35;        // reaching up alternately
    tp.armL = 2.15 - s * 0.35;
    tp.footRY = -Math.max(0, s) * 4;
    tp.footLY = -Math.max(0, -s) * 4;
    tp.footRX = 2 + s;
    tp.footLX = 2 - s;
    tp.y = 0.8 * Math.abs(s);
  }

  bSit(tp, t) {
    // perched up somewhere comfy, legs swinging
    tp.squash = 0.1;
    tp.armL = 0.25; tp.armR = 0.25;
    tp.footLY = -6 + Math.sin(t * 2.6) * 2.2;
    tp.footRY = -6 - Math.sin(t * 2.6) * 2.2;
    tp.footLX = 1.5;
    tp.footRX = 1.5;
    tp.smile = 0.9;
    tp.mouth = 0.1;
    tp.blink = 0.2;
    tp.lookX = 2.5 * Math.sin(t * 0.7);
    tp.lean = 0.03 * Math.sin(t * 1.3);
    if (Math.random() < 0.006) this.spawnNote(); // humming to itself
  }

  bShoot(tp, t) {
    // crouch, spring up, release at the top
    const bt = this.behaviorT;
    tp.lookX = 3;
    tp.lookY = -3;
    tp.mouth = 0.25;
    if (bt < 0.35) {
      const p = bt / 0.35;
      tp.squash = 0.16 * p;
      tp.bend = 0.1 * p;
      tp.armL = 1.3; tp.armR = 1.3;
    } else if (bt < 0.7) {
      const p = (bt - 0.35) / 0.35;
      tp.y = 7 * Math.sin(Math.PI * p);
      tp.squash = -0.08;
      tp.armL = 2.9; tp.armR = 2.9;
      tp.headTilt = -0.1;
      tp.happy = 1;
    } else {
      const p = clamp((bt - 0.7) / 0.5, 0, 1);
      tp.armL = lerp(2.9, 0.6, p);
      tp.armR = lerp(2.9, 0.8, p);
      tp.lookY = -3; // watching the arc...
      tp.mouth = 0.35;
    }
  }

  bWave(tp, t) {
    tp.armR = 2.7 + Math.sin(t * 8) * 0.3;
    tp.armL = 0.45;
    tp.y = 1.2 * Math.abs(Math.sin(t * 4));
    tp.happy = 1;
    tp.smile = 1;
    tp.mouth = 0.35;
    tp.lookY = -1.5;
  }

  bFlail(tp, t) {
    // airborne panic: arms windmill, everything wobbles
    tp.armL = Math.PI / 2 + Math.sin(t * 11) * 1.2;
    tp.armR = Math.PI / 2 + Math.sin(t * 11 + Math.PI) * 1.2;
    tp.lean = Math.sin(t * 9) * 0.22;
    tp.blink = 0;
    tp.mouth = 0.6;
    tp.smile = 0;
    tp.lookY = -2.5;
    tp.footLY = -3; tp.footRY = -3;
    tp.footLX = Math.sin(t * 13) * 2.5;
    tp.footRX = -Math.sin(t * 13) * 2.5;
  }

  bDizzy(tp, t) {
    tp.lean = Math.sin(t * 3) * 0.13;
    tp.lookX = 2.6 * Math.cos(t * 8);
    tp.lookY = 2.6 * Math.sin(t * 8);
    tp.mouth = 0.2;
    tp.smile = -0.3;
    tp.faceX = Math.sin(t * 2.3) * 2;
    tp.squash = 0.05;
    if (Math.random() < 0.03) this.spawnParticle('✦', '#ffd166', { life: 1 });
  }

  bKnock(tp, t) {
    // knocks on the inside of your screen
    const bt = this.behaviorT;
    tp.lean = 0.14;
    tp.faceX = 2.5;
    tp.lookX = 3;
    tp.mouth = 0.15;
    tp.smile = 0.8;
    tp.armL = 0.45;
    const tapAt = (t0) => {
      const p = (bt - t0) / 0.18;
      return p >= 0 && p <= 1 ? Math.sin(Math.PI * p) : 0;
    };
    const tap = Math.max(tapAt(0.45), tapAt(0.75), tapAt(1.5), tapAt(1.8));
    tp.armR = 1.35 + tap * 0.55;
    if ((Math.abs(bt - 0.55) < 0.02 || Math.abs(bt - 0.85) < 0.02 || Math.abs(bt - 1.6) < 0.02 || Math.abs(bt - 1.9) < 0.02)) {
      if (Math.random() < 0.5) this.spawnParticle('✦', '#cfd8ff', { x: 70, y: 55 - this.pose.y, life: 0.5, size: 8, vy: -6 });
    }
  }

  bRead(tp, t, dt) {
    tp.squash = 0.02 * Math.sin(t * 1.5);
    tp.armL = 1.25; tp.armR = 1.25;
    tp.lookY = 2.8;
    tp.blink = 0.3;
    tp.smile = 0.5;
    tp.mouth = 0.05;

    this.flipTimer -= dt;
    if (this.flipTimer <= 0) { this.flipAnim = 0.4; this.flipTimer = 4 + Math.random() * 3.5; }
    if (this.flipAnim > 0) {
      this.flipAnim -= dt;
      const p = clamp(1 - this.flipAnim / 0.4, 0, 1);
      tp.armR = 1.25 + Math.sin(Math.PI * p) * 0.5;
    }
  }

  bJuggle(tp, t) {
    const f = 1.9;
    tp.armL = 1.45 + 0.45 * Math.sin(2 * Math.PI * f * t);
    tp.armR = 1.45 + 0.45 * Math.sin(2 * Math.PI * f * t + Math.PI);
    tp.y = 1 + Math.abs(Math.sin(2 * Math.PI * f * t)) * 1.2;
    tp.lookY = -2;
    tp.happy = 0.6;
    tp.smile = 1;
    tp.mouth = 0.25;
  }

  bReactive(tp, t) {
    const e = this.energy;
    const bob = clamp(this.onset - 0.6, 0, 1.4);
    tp.y = bob * 5 * (0.4 + e);
    tp.squash = 0.05 * Math.sin(t * 4) + bob * 0.06;
    tp.lean = 0.09 * Math.sin(t * 2.1);
    tp.armL = 0.6 + 0.3 * Math.sin(t * 3.1);
    tp.armR = 0.6 + 0.3 * Math.sin(t * 3.1 + Math.PI);
    tp.mouth = 0.2 + e * 0.2;
    tp.smile = 0.8;
    tp.lookX = 2 * Math.sin(t * 1.3);
  }

  bDance(tp, t) {
    const φ = this.phase, B = this.beatIndex, e = this.energy, pulse = this.pulse;
    const fn = DANCES[this.style] || DANCES.bounce;
    fn(tp, φ, B, t, e, pulse, this);
    tp.squash += 0.1 * pulse;
  }

  // ---------- update ----------
  update(dt, music) {
    this.t += dt;
    this.behaviorT += dt;
    if (music) {
      this.energy = music.energy;
      this.onset = music.onset;
      this.bpm = music.bpm;
      if (this.behavior === 'dance') {
        this.phase = music.phase;
        this.beatIndex = music.beatIndex;
      }
    }
    this.pulse *= Math.exp(-dt * 5);

    this.applyBehavior(dt);

    const p = this.pose, tp = this.target;
    const snap = this.style === 'robot' && this.behavior === 'dance' ? 2.2 : 1;
    for (const k of Object.keys(RATES)) {
      const a = 1 - Math.exp(-RATES[k] * snap * dt);
      p[k] += (tp[k] - p[k]) * a;
    }

    const leanV = (p.lean - this.prevLean) / Math.max(dt, 1e-4);
    const yV = (p.y - this.prevY) / Math.max(dt, 1e-4);
    this.prevLean = p.lean; this.prevY = p.y;
    const input = -leanV * 0.25 - yV * 0.012;
    const k = 90, c = 9;
    this.hairV += (input - k * this.hair - c * this.hairV) * dt;
    this.hair = clamp(this.hair + this.hairV * dt, -0.9, 0.9);

    for (const pt of this.particles) {
      pt.age += dt;
      pt.x += (pt.vx + Math.sin(pt.sway + pt.age * 3) * 6) * dt;
      pt.y += pt.vy * dt;
      pt.vy *= Math.pow(0.6, dt);
    }
    this.particles = this.particles.filter((pt) => pt.age < pt.life);
  }

  // ---------- draw ----------
  draw() {
    const g = this.g, u = this.u * this.dpr, p = this.pose;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(u, 0, 0, u, 0, 0);
    g.lineCap = 'round';
    g.lineJoin = 'round';

    const groundY = 88;
    const lift = p.y;

    // soft radial shadow
    const shScale = clamp(1 - lift / 34, 0.45, 1);
    const sh = g.createRadialGradient(48, groundY + 1.5, 1, 48, groundY + 1.5, 18 * shScale);
    sh.addColorStop(0, `rgba(20,16,28,${0.28 * shScale})`);
    sh.addColorStop(1, 'rgba(20,16,28,0)');
    g.fillStyle = sh;
    g.save();
    g.translate(48, groundY + 1.5);
    g.scale(1, 0.24);
    g.beginPath();
    g.arc(0, 0, 18 * shScale, 0, Math.PI * 2);
    g.fill();
    g.restore();

    g.save();
    g.translate(48, 0); g.scale(this.facing, 1); g.translate(-48, 0);
    g.translate(48, groundY - lift);
    g.rotate(p.lean);
    g.scale(1 + p.squash, 1 - p.squash);
    g.translate(-48, -(groundY - lift));
    const oy = -lift;

    switch (this.preset.body) {
      case 'human': this.drawHuman(g, oy, p); break;
      case 'adult': this.drawAdult(g, oy, p); break;
      case 'photo': this.drawPhoto(g, oy, p); break;
      case 'robot': this.drawRobot(g, oy, p); break;
      case 'cat': this.drawCat(g, oy, p); break;
      case 'forest': this.drawForest(g, oy, p); break;
      case 'soot': this.drawSoot(g, oy, p); break;
      default: this.drawBlob(g, oy, p); break;
    }

    if (this.behavior === 'read' || this.behavior === 'sitread') this.drawBook(g, oy);
    if (this.behavior === 'juggle') this.drawJuggleBalls(g, oy);
    if (this.behavior === 'water' && this.canScale > 0.05) this.drawWateringCan(g, oy);
    if (this.behavior === 'snack' && this.behaviorT > 1) this.drawCookie(g, oy);
    if (this.behavior === 'phone') this.drawPhone(g, oy);
    g.restore();

    this.drawParticles(g);
    if (this.question > 0) this.drawBubble(g, lift, '?', this.question);
    if (this.exclaim > 0) { this.exclaim -= 1 / 60; this.drawBubble(g, lift, '!', this.exclaim); }
  }

  // ===== photo body =====
  drawPhoto(g, oy, p) {
    const assets = this.photoAssets || getPhotoAssets(this.presetName);
    this.photoAssets = assets;
    if (assets.state === 'loading') {
      this.drawPhotoFallback(g, oy, p, 'dancy', 'drawBlob');
      return;
    }
    if (assets.state !== 'ready') {
      const fallbackName = this.preset.fallback || 'yuna';
      this.drawPhotoFallback(g, oy, p, fallbackName, 'drawAdult');
      return;
    }

    const meta = assets.meta;
    for (const [partName, dx, dy] of [
      ['legL', p.footLX, p.footLY],
      ['legR', p.footRX, p.footRY],
    ]) {
      const spec = meta[partName];
      const length = spec.lengthGrid || 48;
      const targetLength = Math.max(4, length + dy);
      const angle = -Math.atan2(dx, targetLength);
      const stretch = clamp(Math.hypot(dx, targetLength) / length, 0.82, 1.18);
      g.save();
      g.translate(spec.hipGridX, spec.hipGridY + oy);
      g.rotate(angle);
      g.scale(1, stretch);
      this.drawPhotoPart(g, assets, partName);
      g.restore();
    }

    const waist = meta.torso;
    g.save();
    g.translate(waist.gridX, waist.gridY + oy);
    g.rotate(p.bend);
    g.translate(-waist.gridX, -(waist.gridY + oy));

    this.drawPhotoPartAt(g, assets, 'torso', oy);

    for (const [partName, side, angle] of [
      ['armL', -1, p.armL],
      ['armR', 1, p.armR],
    ]) {
      const spec = meta[partName];
      g.save();
      g.translate(spec.shoulderGridX, spec.shoulderGridY + oy);
      g.rotate(-side * angle);
      this.drawPhotoPart(g, assets, partName);
      g.restore();
    }

    const head = meta.head;
    g.save();
    g.translate(head.gridX + p.faceX * 0.12, head.gridY + oy + p.faceY * 0.12);
    g.rotate(p.headTilt);
    this.drawPhotoPart(g, assets, 'head');
    g.restore();
    g.restore();
  }

  drawPhotoPartAt(g, assets, partName, oy) {
    const spec = assets.meta[partName];
    g.save();
    g.translate(spec.gridX, spec.gridY + oy);
    this.drawPhotoPart(g, assets, partName);
    g.restore();
  }

  drawPhotoPart(g, assets, partName) {
    const spec = assets.meta[partName];
    const image = assets.parts[partName];
    const scale = assets.meta.scale;
    g.drawImage(
      image,
      -spec.anchorX / scale,
      -spec.anchorY / scale,
      image.naturalWidth / scale,
      image.naturalHeight / scale,
    );
  }

  drawPhotoFallback(g, oy, p, presetName, rendererName) {
    const currentPreset = this.preset;
    this.preset = PRESETS[presetName];
    try { this[rendererName](g, oy, p); } finally { this.preset = currentPreset; }
  }

  // ===== blob =====
  drawBlob(g, oy, p) {
    const C = this.preset.colors;
    this.drawBlobFeet(g, oy, p, C);
    this.drawArmPair(g, oy, p, { shoulderX: 19.5, shoulderY: 62, len: 11.5, width: 7, color: C.limb, hand: C.hand, handR: 3.4, outline: C.outline });

    const body = new Path2D();
    body.moveTo(48, 37 + oy);
    body.bezierCurveTo(64, 37 + oy, 69, 50 + oy, 68.5, 63 + oy);
    body.bezierCurveTo(68, 77 + oy, 60, 84.5 + oy, 48, 84.5 + oy);
    body.bezierCurveTo(36, 84.5 + oy, 28, 77 + oy, 27.5, 63 + oy);
    body.bezierCurveTo(27, 50 + oy, 32, 37 + oy, 48, 37 + oy);
    body.closePath();

    const grad = g.createLinearGradient(48, 37 + oy, 48, 85 + oy);
    grad.addColorStop(0, C.top);
    grad.addColorStop(0.5, C.mid);
    grad.addColorStop(1, C.bottom);
    g.fillStyle = grad;
    g.fill(body);
    // belly sheen
    const sheen = g.createRadialGradient(42, 50 + oy, 2, 42, 52 + oy, 22);
    sheen.addColorStop(0, 'rgba(255,255,255,0.35)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    g.save();
    g.clip(body);
    g.fillStyle = sheen;
    g.fillRect(20, 34 + oy, 56, 40);
    g.restore();
    g.strokeStyle = C.outline;
    g.lineWidth = 1.6;
    g.stroke(body);

    // hair sprigs
    for (let i = -1; i <= 1; i++) {
      const bx = 48 + i * 5.5;
      const by = 38.5 + oy + Math.abs(i) * 0.8;
      g.fillStyle = C.hair;
      g.beginPath();
      g.moveTo(bx - 2.4, by + 1);
      g.quadraticCurveTo(bx + i * 1.5 + this.hair * 6, by - 7, bx + 2.4, by + 1);
      g.closePath();
      g.fill();
      g.strokeStyle = C.outline;
      g.lineWidth = 1;
      g.stroke();
    }

    if (!this.showBack) {
      this.drawCuteFace(g, 48 + p.faceX + p.headTilt * 14, 55 + oy + p.faceY, p, {
        scale: 1, lid: C.lid, iris: C.iris, blush: 'rgba(255,120,120,0.45)',
      });
    }
  }

  drawBlobFeet(g, oy, p, C) {
    for (const side of [-1, 1]) {
      const fx = 48 + side * 7.5 + (side < 0 ? p.footLX : p.footRX);
      const fy = 85.5 + oy + (side < 0 ? p.footLY : p.footRY);
      g.fillStyle = C.foot;
      g.beginPath();
      g.ellipse(fx, fy, 6, 3.6, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = C.outline;
      g.lineWidth = 1.1;
      g.stroke();
    }
  }

  // ===== human =====
  drawHuman(g, oy, p) {
    const C = this.preset.colors;
    // legs
    for (const side of [-1, 1]) {
      const fx = 48 + side * 6.5 + (side < 0 ? p.footLX : p.footRX);
      const fy = 83.5 + oy + (side < 0 ? p.footLY : p.footRY);
      g.strokeStyle = C.legs;
      g.lineWidth = 5.5;
      g.beginPath();
      g.moveTo(48 + side * 5, 71 + oy);
      g.lineTo(fx, fy);
      g.stroke();
      // shoe with a sole
      g.fillStyle = C.shoe;
      g.beginPath();
      g.ellipse(fx + side * 1.2, fy + 2, 5, 3, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = C.outline;
      g.lineWidth = 1;
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.75)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(fx - 3.6 + side * 1.2, fy + 3.6);
      g.lineTo(fx + 3.6 + side * 1.2, fy + 3.6);
      g.stroke();
    }
    // arms (two segments, elbow bend)
    this.drawArm2Pair(g, oy, p, C);
    // torso / outfit
    const hs = this.preset.hairstyle;
    if (hs === 'bob') this.drawDress(g, oy, C);
    else this.drawHoodie(g, oy, C);

    // head (tilts independently around the neck)
    const hx = 48 + p.faceX * 0.9;
    const hy = 40 + oy + p.faceY * 0.9;
    g.save();
    g.translate(48, 50 + oy);
    g.rotate(p.headTilt);
    g.translate(-48, -(50 + oy));
    g.fillStyle = C.skin;
    g.beginPath();
    g.arc(hx, hy, 14, 0, Math.PI * 2);
    g.fill();
    // chin shade
    g.fillStyle = C.skinShade;
    g.beginPath();
    g.ellipse(hx, hy + 11, 8, 3.4, 0, 0, Math.PI);
    g.fill();
    g.strokeStyle = C.outline;
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(hx, hy, 14, 0, Math.PI * 2);
    g.stroke();

    if (this.showBack) {
      // back of the head: hair all around
      g.fillStyle = C.hair;
      g.beginPath();
      g.arc(hx, hy, 14.4, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = C.hairShine;
      g.lineWidth = 1.8;
      g.beginPath();
      g.arc(hx, hy - 1, 10, Math.PI * 1.2, Math.PI * 1.7);
      g.stroke();
    } else {
      if (hs === 'bob') this.drawBobHair(g, hx, hy, C);
      else this.drawSpikyHair(g, hx, hy, C);
      this.drawHumanFace(g, hx, hy + 3, p, C, hs === 'bob');
    }
    g.restore();
  }

  drawDress(g, oy, C) {
    // A-line dress with a flared skirt
    const grad = g.createLinearGradient(48, 52 + oy, 48, 76 + oy);
    grad.addColorStop(0, C.outfit);
    grad.addColorStop(1, C.outfitDark);
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(40, 53 + oy);
    g.lineTo(56, 53 + oy);
    g.quadraticCurveTo(58, 62 + oy, 62, 73 + oy);
    g.quadraticCurveTo(55, 76.5 + oy, 48, 76.5 + oy);
    g.quadraticCurveTo(41, 76.5 + oy, 34, 73 + oy);
    g.quadraticCurveTo(38, 62 + oy, 40, 53 + oy);
    g.closePath();
    g.fill();
    g.strokeStyle = C.outline;
    g.lineWidth = 1.3;
    g.stroke();
    // hem wave
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(36, 72 + oy);
    g.quadraticCurveTo(42, 74.5 + oy, 48, 74 + oy);
    g.quadraticCurveTo(54, 74.5 + oy, 60, 72 + oy);
    g.stroke();
    // collar
    g.fillStyle = C.collar;
    g.beginPath();
    g.ellipse(44.5, 54 + oy, 3.6, 2.4, 0.4, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(51.5, 54 + oy, 3.6, 2.4, -0.4, 0, Math.PI * 2);
    g.fill();
    // buttons
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath(); g.arc(48, 59 + oy, 1.1, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(48, 63.5 + oy, 1.1, 0, Math.PI * 2); g.fill();
  }

  drawHoodie(g, oy, C) {
    const grad = g.createLinearGradient(48, 52 + oy, 48, 76 + oy);
    grad.addColorStop(0, C.outfit);
    grad.addColorStop(1, C.outfitDark);
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(38.5, 53 + oy);
    g.lineTo(57.5, 53 + oy);
    g.quadraticCurveTo(60.5, 64 + oy, 59.5, 74.5 + oy);
    g.quadraticCurveTo(48, 77 + oy, 36.5, 74.5 + oy);
    g.quadraticCurveTo(35.5, 64 + oy, 38.5, 53 + oy);
    g.closePath();
    g.fill();
    g.strokeStyle = C.outline;
    g.lineWidth = 1.3;
    g.stroke();
    // hood behind neck
    g.fillStyle = C.outfitDark;
    g.beginPath();
    g.moveTo(40, 54 + oy);
    g.quadraticCurveTo(48, 58.5 + oy, 56, 54 + oy);
    g.quadraticCurveTo(48, 51 + oy, 40, 54 + oy);
    g.closePath();
    g.fill();
    // pocket
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(42, 68 + oy);
    g.quadraticCurveTo(48, 71.5 + oy, 54, 68 + oy);
    g.stroke();
    // zipper + drawstrings
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.beginPath(); g.moveTo(48, 55 + oy); g.lineTo(48, 74 + oy); g.stroke();
    g.strokeStyle = C.collar;
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(45.5, 56 + oy); g.quadraticCurveTo(45, 60 + oy, 45.8, 62.5 + oy); g.stroke();
    g.beginPath(); g.moveTo(50.5, 56 + oy); g.quadraticCurveTo(51, 60 + oy, 50.2, 62.5 + oy); g.stroke();
  }

  drawBobHair(g, hx, hy, C) {
    const f = this.hair * 3;
    // back layer
    g.fillStyle = C.hairDark;
    g.beginPath();
    g.moveTo(hx - 15.5, hy - 1);
    g.quadraticCurveTo(hx - 17, hy + 10, hx - 12.5, hy + 14);
    g.lineTo(hx - 10, hy - 4);
    g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(hx + 15.5, hy - 1);
    g.quadraticCurveTo(hx + 17, hy + 10, hx + 12.5, hy + 14);
    g.lineTo(hx + 10, hy - 4);
    g.closePath();
    g.fill();
    // cap
    g.fillStyle = C.hair;
    g.beginPath();
    g.arc(hx, hy - 0.5, 14.6, Math.PI * 0.96, Math.PI * 2.04);
    g.closePath();
    g.fill();
    // side locks
    g.beginPath();
    g.moveTo(hx - 14.6, hy - 0.5);
    g.quadraticCurveTo(hx - 15.8, hy + 9, hx - 11.5, hy + 12.5);
    g.quadraticCurveTo(hx - 10.5, hy + 5, hx - 11, hy - 3);
    g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(hx + 14.6, hy - 0.5);
    g.quadraticCurveTo(hx + 15.8, hy + 9, hx + 11.5, hy + 12.5);
    g.quadraticCurveTo(hx + 10.5, hy + 5, hx + 11, hy - 3);
    g.closePath();
    g.fill();
    // fringe scallops
    g.beginPath();
    g.moveTo(hx - 11, hy - 3.5);
    for (let i = 0; i < 3; i++) {
      const x0 = hx - 11 + (i + 0.5) * 7.3 + f;
      g.quadraticCurveTo(x0, hy - 8.5, hx - 11 + (i + 1) * 7.3, hy - 3.5);
    }
    g.lineTo(hx + 11, hy - 9);
    g.arc(hx, hy - 0.5, 14.6, -0.6, Math.PI + 0.6, true);
    g.closePath();
    g.fill();
    // shine band
    g.strokeStyle = C.hairShine;
    g.lineWidth = 2.2;
    g.beginPath();
    g.arc(hx, hy - 1, 11.5, Math.PI * 1.25, Math.PI * 1.6);
    g.stroke();
    g.strokeStyle = C.outline;
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(hx, hy - 0.5, 14.6, Math.PI * 0.96, Math.PI * 2.04);
    g.stroke();
  }

  drawSpikyHair(g, hx, hy, C) {
    // under-layer
    g.fillStyle = C.hairDark;
    g.beginPath();
    g.arc(hx, hy - 2.5, 14, Math.PI * 1.0, Math.PI * 2.0);
    g.closePath();
    g.fill();
    // spikes
    g.fillStyle = C.hair;
    for (let i = -2; i <= 2; i++) {
      const a = -Math.PI / 2 + i * 0.4;
      const bx = hx + Math.cos(a) * 12;
      const by = hy - 2.5 + Math.sin(a) * 12;
      const tipX = hx + Math.cos(a) * 19.5 + this.hair * 3 + i * 1.2;
      const tipY = hy - 2.5 + Math.sin(a) * 19.5;
      g.beginPath();
      g.moveTo(bx - 3.4, by + 1.5);
      g.quadraticCurveTo(tipX, tipY, bx + 3.4, by - 1.5);
      g.closePath();
      g.fill();
    }
    // cap over forehead
    g.beginPath();
    g.arc(hx, hy - 2, 13.6, Math.PI * 1.02, Math.PI * 1.98);
    g.closePath();
    g.fill();
    // shine
    g.strokeStyle = C.hairShine;
    g.lineWidth = 1.8;
    g.beginPath();
    g.arc(hx, hy - 2.5, 10.5, Math.PI * 1.3, Math.PI * 1.55);
    g.stroke();
  }

  drawHumanFace(g, fx, fy, p, C, feminine) {
    // blush
    g.fillStyle = C.blush;
    g.beginPath(); g.ellipse(fx - 9.5, fy + 4.5, 3, 1.9, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(fx + 9.5, fy + 4.5, 3, 1.9, 0, 0, Math.PI * 2); g.fill();

    for (const side of [-1, 1]) {
      const ex = fx + side * 5.6;
      const ey = fy - 1.5;
      // brow
      g.strokeStyle = feminine ? C.hairDark : C.hair;
      g.lineWidth = 1.3;
      g.beginPath();
      if (feminine) g.arc(ex, ey - 3.2, 4, Math.PI * 1.25, Math.PI * 1.75);
      else {
        g.moveTo(ex - 3.2, ey - 5.5 + side * 0.4);
        g.lineTo(ex + 3.2, ey - 6 - side * 0.4);
      }
      g.stroke();

      if (p.happy > 0.5) {
        g.strokeStyle = '#39302c';
        g.lineWidth = 1.8;
        g.beginPath();
        g.arc(ex, ey + 1.2, 3, Math.PI * 1.15, Math.PI * 1.85);
        g.stroke();
        continue;
      }
      // eye white
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(ex, ey, 4.1, feminine ? 5 : 4.4, 0, 0, Math.PI * 2);
      g.fill();
      // iris + pupil + highlights
      const lx = clamp(p.lookX, -3, 3) * 0.45;
      const ly = clamp(p.lookY, -3, 3) * 0.45;
      const irisGrad = g.createRadialGradient(ex + lx, ey + ly, 0.4, ex + lx, ey + ly, 2.8);
      irisGrad.addColorStop(0, C.iris);
      irisGrad.addColorStop(1, shade(C.iris, -50));
      g.fillStyle = irisGrad;
      g.beginPath(); g.arc(ex + lx, ey + ly + 0.4, 2.7, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#22201e';
      g.beginPath(); g.arc(ex + lx, ey + ly + 0.4, 1.3, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(ex + lx - 1, ey + ly - 0.9, 0.9, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 0.65;
      g.beginPath(); g.arc(ex + lx + 1, ey + ly + 1.3, 0.5, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1;
      // lashes
      if (feminine) {
        g.strokeStyle = '#39302c';
        g.lineWidth = 1.1;
        g.beginPath();
        g.moveTo(ex + side * 3.6, ey - 2.6);
        g.lineTo(ex + side * 5.2, ey - 3.8);
        g.stroke();
      }
      // eyelid
      if (p.blink > 0.05) {
        g.fillStyle = C.lid;
        const lid = clamp(p.blink, 0, 1);
        g.beginPath();
        g.ellipse(ex, ey - 5 + 5 * lid, 4.5, 5.2 * lid, 0, 0, Math.PI * 2);
        g.fill();
      }
    }

    // nose hint
    g.strokeStyle = C.skinShade;
    g.lineWidth = 1.1;
    g.beginPath();
    g.arc(fx + 0.5, fy + 3.6, 1.2, Math.PI * 0.2, Math.PI * 0.8);
    g.stroke();

    // mouth
    const my = fy + 6.8;
    const open = clamp(p.mouth, 0, 1);
    const smile = clamp(p.smile, -1, 1);
    if (open > 0.22) {
      g.fillStyle = '#8c4038';
      g.beginPath();
      g.ellipse(fx, my + 0.8, 2.6 + open * 1.6, 1.2 + open * 3.2, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ff9184';
      g.beginPath();
      g.ellipse(fx, my + 1.8 + open * 1.6, 1.8, 1 + open * 1.2, 0, 0, Math.PI * 2);
      g.fill();
    } else {
      g.strokeStyle = '#8c4038';
      g.lineWidth = 1.5;
      g.beginPath();
      if (smile >= 0) g.arc(fx, my - 1.4 + smile * 0.8, 2.9, 0.25 * Math.PI, 0.75 * Math.PI);
      else g.arc(fx, my + 3.4, 2.9, 1.25 * Math.PI, 1.75 * Math.PI);
      g.stroke();
    }
  }

  drawArm2Pair(g, oy, p, C) {
    for (const side of [-1, 1]) {
      const angle = side < 0 ? p.armL : p.armR;
      const sx = 48 + side * 10.5;
      const sy = 57.5 + oy;
      const len = 14.5;
      const hx = sx + side * Math.sin(angle) * len;
      const hy = sy + Math.cos(angle) * len;
      // elbow bows outward
      const mx = (sx + hx) / 2, my = (sy + hy) / 2;
      const dx = hx - sx, dy = hy - sy;
      const dist = Math.hypot(dx, dy) || 1;
      const ex = mx + (-dy / dist) * side * 2.6;
      const ey = my + (dx / dist) * side * 2.6;
      // sleeve (upper)
      g.strokeStyle = C.outfitDark;
      g.lineWidth = 5.4;
      g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.stroke();
      // forearm (skin)
      g.strokeStyle = C.skin;
      g.lineWidth = 4.4;
      g.beginPath(); g.moveTo(ex, ey); g.lineTo(hx, hy); g.stroke();
      // hand
      g.fillStyle = C.skin;
      g.beginPath(); g.arc(hx, hy, 2.9, 0, Math.PI * 2); g.fill();
      g.strokeStyle = C.outline;
      g.lineWidth = 0.9;
      g.stroke();
    }
  }

  // ===== adult woman =====
  drawAdult(g, oy, p) {
    const C = this.preset.colors;
    const back = this.showBack;
    const heels = this.preset.hairstyle === 'long';

    // long legs with a soft knee curve
    for (const side of [-1, 1]) {
      const hipX = 48 + side * 4.3, hipY = 63 + oy;
      const fx = 48 + side * 5 + (side < 0 ? p.footLX : p.footRX);
      const fy = 84.5 + oy + (side < 0 ? p.footLY : p.footRY);
      const kneeX = (hipX + fx) / 2 + side * 1.3;
      const kneeY = (hipY + fy) / 2 + 1;
      g.strokeStyle = C.legs;
      g.lineWidth = 4.2;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(hipX, hipY);
      g.quadraticCurveTo(kneeX, kneeY, fx, fy);
      g.stroke();
      g.fillStyle = C.shoe;
      if (heels) {
        g.beginPath();
        g.ellipse(fx + 0.6, fy + 1.6, 3.6, 1.7, -0.1, 0, Math.PI * 2);
        g.fill();
        g.fillRect(fx - 2.6, fy + 1.6, 1.6, 2.6); // heel
      } else {
        g.beginPath();
        g.ellipse(fx + side * 0.6, fy + 1.9, 4.1, 2.3, 0, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.8)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(fx - 3, fy + 3.3);
        g.lineTo(fx + 3.8, fy + 3.3);
        g.stroke();
      }
    }

    // hip: A-line skirt (Yuna) or fitted leggings top (Ara)
    if (heels) {
      const grad = g.createLinearGradient(48, 56 + oy, 48, 71 + oy);
      grad.addColorStop(0, C.outfit);
      grad.addColorStop(1, C.outfitDark);
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(43, 57 + oy);
      g.lineTo(53, 57 + oy);
      g.quadraticCurveTo(56, 64 + oy, 58.5, 70.5 + oy);
      g.quadraticCurveTo(48, 73 + oy, 37.5, 70.5 + oy);
      g.quadraticCurveTo(40, 64 + oy, 43, 57 + oy);
      g.closePath();
      g.fill();
      g.strokeStyle = C.outline;
      g.lineWidth = 1.1;
      g.stroke();
    } else {
      g.fillStyle = C.legs;
      g.beginPath();
      g.ellipse(48, 62 + oy, 7.2, 4.6, 0, 0, Math.PI * 2);
      g.fill();
    }

    // upper body bends at the waist; head tilts on its own
    g.save();
    g.translate(48, 58 + oy);
    g.rotate(p.bend);
    g.translate(-48, -(58 + oy));

    // slim two-segment arms (behind the torso)
    for (const side of [-1, 1]) {
      const angle = side < 0 ? p.armL : p.armR;
      const sx = 48 + side * 6.9;
      const sy = 46.5 + oy;
      const len = 15;
      const hx2 = sx + side * Math.sin(angle) * len;
      const hy2 = sy + Math.cos(angle) * len;
      const mx = (sx + hx2) / 2, myy = (sy + hy2) / 2;
      const dx = hx2 - sx, dy = hy2 - sy;
      const dist = Math.hypot(dx, dy) || 1;
      const ex = mx + (-dy / dist) * side * 2.1;
      const ey = myy + (dx / dist) * side * 2.1;
      g.strokeStyle = C.outfitDark;
      g.lineWidth = 3.4;
      g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.stroke();
      g.strokeStyle = C.skin;
      g.lineWidth = 2.9;
      g.beginPath(); g.moveTo(ex, ey); g.lineTo(hx2, hy2); g.stroke();
      g.fillStyle = C.skin;
      g.beginPath(); g.arc(hx2, hy2, 2.1, 0, Math.PI * 2); g.fill();
    }

    // torso with a waistline
    const tGrad = g.createLinearGradient(48, 43 + oy, 48, 58 + oy);
    tGrad.addColorStop(0, C.outfit);
    tGrad.addColorStop(1, C.outfitDark);
    g.fillStyle = tGrad;
    g.beginPath();
    g.moveTo(40.6, 45 + oy);
    g.quadraticCurveTo(48, 42.5 + oy, 55.4, 45 + oy);
    g.quadraticCurveTo(54.6, 52 + oy, 53.2, 58 + oy);
    g.lineTo(42.8, 58 + oy);
    g.quadraticCurveTo(41.4, 52 + oy, 40.6, 45 + oy);
    g.closePath();
    g.fill();
    g.strokeStyle = C.outline;
    g.lineWidth = 1.1;
    g.stroke();
    if (!heels) {
      // sporty crop-top seam
      g.strokeStyle = 'rgba(255,255,255,0.5)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(43, 53.5 + oy);
      g.lineTo(53, 53.5 + oy);
      g.stroke();
    }

    // neck
    g.strokeStyle = C.skin;
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(48, 44.5 + oy);
    g.lineTo(48, 40 + oy);
    g.stroke();

    // head group (independent tilt around the neck)
    const hx = 48 + p.faceX * 0.5;
    const hy = 33 + oy + p.faceY * 0.5;
    g.save();
    g.translate(48, 41 + oy);
    g.rotate(p.headTilt);
    g.translate(-48, -(41 + oy));

    if (this.preset.hairstyle === 'ponytail') {
      // swinging high ponytail (behind the head)
      const swing = this.hair * 12;
      g.strokeStyle = C.hair;
      g.lineWidth = 4.6;
      g.beginPath();
      g.moveTo(hx - 1, hy - 7.5);
      g.quadraticCurveTo(hx - 7 + swing * 0.4, hy - 2, hx - 6.5 + swing, hy + 9);
      g.stroke();
      g.strokeStyle = C.hairDark;
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(hx - 5 + swing * 0.7, hy + 4);
      g.quadraticCurveTo(hx - 6.5 + swing, hy + 7, hx - 6 + swing, hy + 9.5);
      g.stroke();
    } else {
      // long hair falling behind the shoulders
      const sway = this.hair * 5;
      g.fillStyle = C.hair;
      g.beginPath();
      g.moveTo(hx - 8.2, hy - 2);
      g.quadraticCurveTo(hx - 10 + sway, hy + 12, hx - 8.5 + sway, hy + 24);
      g.quadraticCurveTo(hx - 5, hy + 21, hx - 5.8, hy + 6);
      g.closePath();
      g.fill();
      g.beginPath();
      g.moveTo(hx + 8.2, hy - 2);
      g.quadraticCurveTo(hx + 10 + sway, hy + 12, hx + 8.5 + sway, hy + 24);
      g.quadraticCurveTo(hx + 5, hy + 21, hx + 5.8, hy + 6);
      g.closePath();
      g.fill();
    }

    // face / head
    g.fillStyle = C.skin;
    g.beginPath();
    g.arc(hx, hy, 8, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = C.outline;
    g.lineWidth = 1;
    g.stroke();

    if (back) {
      // back of the head: full hair
      g.fillStyle = C.hair;
      g.beginPath();
      g.arc(hx, hy, 8.3, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = C.hairShine;
      g.lineWidth = 1.4;
      g.beginPath();
      g.arc(hx, hy - 1, 5.5, Math.PI * 1.2, Math.PI * 1.7);
      g.stroke();
    } else {
      // front hair
      g.fillStyle = C.hair;
      if (this.preset.hairstyle === 'ponytail') {
        g.beginPath();
        g.arc(hx, hy - 1.2, 8.3, Math.PI * 0.98, Math.PI * 2.02);
        g.closePath();
        g.fill();
        g.strokeStyle = C.hairShine;
        g.lineWidth = 1.2;
        g.beginPath();
        g.arc(hx, hy - 1.5, 6, Math.PI * 1.25, Math.PI * 1.6);
        g.stroke();
      } else {
        // side-parted bangs
        g.beginPath();
        g.arc(hx, hy - 0.8, 8.3, Math.PI * 0.95, Math.PI * 2.05);
        g.closePath();
        g.fill();
        g.fillStyle = C.hairDark;
        g.beginPath();
        g.moveTo(hx - 8, hy - 1);
        g.quadraticCurveTo(hx - 3, hy - 6.5, hx + 3, hy - 4.2);
        g.quadraticCurveTo(hx - 1.5, hy - 3.4, hx - 4.5, hy + 1);
        g.closePath();
        g.fill();
      }
      this.drawAdultFace(g, hx, hy, p, C);
    }
    g.restore(); // head tilt
    g.restore(); // waist bend
  }

  drawAdultFace(g, hx, hy, p, C) {
    // subtle blush
    g.fillStyle = C.blush;
    g.beginPath(); g.ellipse(hx - 5, hy + 3, 1.8, 1.1, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(hx + 5, hy + 3, 1.8, 1.1, 0, 0, Math.PI * 2); g.fill();

    for (const side of [-1, 1]) {
      const ex = hx + side * 3.3;
      const ey = hy + 0.2;
      // thin brow
      g.strokeStyle = C.hairDark;
      g.lineWidth = 0.9;
      g.beginPath();
      g.arc(ex, ey - 1.6, 2.4, Math.PI * 1.25, Math.PI * 1.75);
      g.stroke();
      if (p.happy > 0.5) {
        g.strokeStyle = '#3a2f2a';
        g.lineWidth = 1.2;
        g.beginPath();
        g.arc(ex, ey + 0.8, 1.8, Math.PI * 1.15, Math.PI * 1.85);
        g.stroke();
        continue;
      }
      // almond eye
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(ex, ey, 2.2, 2.5, 0, 0, Math.PI * 2);
      g.fill();
      const lx = clamp(p.lookX, -3, 3) * 0.28;
      const ly = clamp(p.lookY, -3, 3) * 0.28;
      g.fillStyle = C.iris;
      g.beginPath(); g.arc(ex + lx, ey + ly + 0.2, 1.4, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#241d18';
      g.beginPath(); g.arc(ex + lx, ey + ly + 0.2, 0.7, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(ex + lx - 0.5, ey + ly - 0.5, 0.45, 0, Math.PI * 2); g.fill();
      // lash line
      g.strokeStyle = '#3a2f2a';
      g.lineWidth = 0.9;
      g.beginPath();
      g.arc(ex, ey - 0.4, 2.3, Math.PI * 1.1, Math.PI * 1.9);
      g.stroke();
      g.beginPath();
      g.moveTo(ex + side * 2, ey - 1.2);
      g.lineTo(ex + side * 3, ey - 1.9);
      g.stroke();
      if (p.blink > 0.05) {
        g.fillStyle = C.lid;
        const lid = clamp(p.blink, 0, 1);
        g.beginPath();
        g.ellipse(ex, ey - 2.5 + 2.5 * lid, 2.5, 2.7 * lid, 0, 0, Math.PI * 2);
        g.fill();
      }
    }

    // delicate nose
    g.strokeStyle = C.skinShade;
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(hx + 0.3, hy + 2);
    g.lineTo(hx + 0.9, hy + 3.2);
    g.stroke();

    // lips
    const my = hy + 4.8;
    const open = clamp(p.mouth, 0, 1);
    if (open > 0.25) {
      g.fillStyle = '#8c4038';
      g.beginPath();
      g.ellipse(hx, my + 0.3, 1.6 + open, 0.8 + open * 1.6, 0, 0, Math.PI * 2);
      g.fill();
    } else {
      g.fillStyle = C.lip;
      g.beginPath();
      g.ellipse(hx, my, 1.9, 0.9 + clamp(p.smile, 0, 1) * 0.3, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(120,50,50,0.5)';
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(hx - 1.7, my);
      g.quadraticCurveTo(hx, my + 0.8 * clamp(p.smile, -1, 1), hx + 1.7, my);
      g.stroke();
    }
  }

  drawPhone(g, oy) {
    // a little phone in the leading hand
    const px = 57, py = 56 + oy;
    g.save();
    g.translate(px, py);
    g.rotate(-0.35);
    g.fillStyle = '#2d2b33';
    roundRect(g, -3, -5, 6, 10, 1.6);
    g.fill();
    g.fillStyle = 'rgba(160,200,255,0.9)';
    roundRect(g, -2.3, -4.2, 4.6, 8.4, 1.2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.65)';
    g.fillRect(-1.6, -3.4, 3.2, 1.1);
    g.fillRect(-1.6, -1.6, 2.2, 0.8);
    g.fillRect(-1.6, 0, 3, 0.8);
    g.restore();
  }

  // ===== robot =====
  drawRobot(g, oy, p) {
    const C = this.preset.colors;
    const shell = g.createLinearGradient(48, 30 + oy, 48, 80 + oy);
    shell.addColorStop(0, C.shellHi);
    shell.addColorStop(0.55, C.shellMid);
    shell.addColorStop(1, C.shellLo);

    // feet
    for (const side of [-1, 1]) {
      const fx = 48 + side * 8 + (side < 0 ? p.footLX : p.footRX);
      const fy = 80.5 + oy + (side < 0 ? p.footLY : p.footRY);
      g.fillStyle = C.dark;
      roundRect(g, fx - 6.5, fy, 13, 6.5, 3);
      g.fill();
      g.strokeStyle = C.outline;
      g.lineWidth = 1;
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.25)';
      g.beginPath(); g.moveTo(fx - 4, fy + 1.6); g.lineTo(fx + 4, fy + 1.6); g.stroke();
      // leg with knee joint
      g.strokeStyle = C.limb;
      g.lineWidth = 5;
      g.beginPath(); g.moveTo(48 + side * 6, 71 + oy); g.lineTo(fx, fy + 1); g.stroke();
      g.fillStyle = C.dark;
      g.beginPath(); g.arc(48 + side * 6.8, 76 + oy, 2, 0, Math.PI * 2); g.fill();
    }

    // arms: two segments with joint balls and claws
    for (const side of [-1, 1]) {
      const angle = side < 0 ? p.armL : p.armR;
      const sx = 48 + side * 16.5;
      const sy = 56 + oy;
      const len = 13.5;
      const hx = sx + side * Math.sin(angle) * len;
      const hy = sy + Math.cos(angle) * len;
      const mx = (sx + hx) / 2, my = (sy + hy) / 2;
      const dx = hx - sx, dy = hy - sy;
      const dist = Math.hypot(dx, dy) || 1;
      const ex = mx + (-dy / dist) * side * 2.4;
      const ey = my + (dx / dist) * side * 2.4;
      g.strokeStyle = C.limb;
      g.lineWidth = 4.8;
      g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.stroke();
      g.lineWidth = 4;
      g.beginPath(); g.moveTo(ex, ey); g.lineTo(hx, hy); g.stroke();
      g.fillStyle = C.dark;
      g.beginPath(); g.arc(ex, ey, 2.2, 0, Math.PI * 2); g.fill();
      // claw
      g.strokeStyle = C.dark;
      g.lineWidth = 2.2;
      g.beginPath();
      g.arc(hx, hy, 3, Math.PI * 0.2, Math.PI * 1.4);
      g.stroke();
      // shoulder cap
      g.fillStyle = shell;
      g.beginPath(); g.arc(sx, sy - 0.5, 3.6, 0, Math.PI * 2); g.fill();
      g.strokeStyle = C.outline;
      g.lineWidth = 1;
      g.stroke();
    }

    // torso
    g.fillStyle = shell;
    roundRect(g, 32, 50 + oy, 32, 24, 7);
    g.fill();
    g.strokeStyle = C.outline;
    g.lineWidth = 1.5;
    g.stroke();
    // chest core with glow
    g.save();
    g.shadowColor = C.core;
    g.shadowBlur = 6;
    g.fillStyle = C.core;
    g.beginPath(); g.arc(48, 61 + oy, 4, 0, Math.PI * 2); g.fill();
    g.restore();
    g.strokeStyle = C.dark;
    g.lineWidth = 1.4;
    g.beginPath(); g.arc(48, 61 + oy, 4, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(48, 61 + oy, 6, 0, Math.PI * 2); g.stroke();
    // panel seams + rivets
    g.strokeStyle = 'rgba(60,75,95,0.4)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(34, 69 + oy); g.lineTo(62, 69 + oy); g.stroke();
    g.fillStyle = 'rgba(60,75,95,0.6)';
    for (const [rx, ry] of [[35.5, 52.5], [60.5, 52.5], [35.5, 71], [60.5, 71]]) {
      g.beginPath(); g.arc(rx, ry + oy, 0.9, 0, Math.PI * 2); g.fill();
    }

    // head
    const hx = 48 + p.faceX * 0.8;
    const hy = 38 + oy + p.faceY * 0.8;
    g.fillStyle = shell;
    roundRect(g, hx - 14, hy - 10.5, 28, 21, 7);
    g.fill();
    g.strokeStyle = C.outline;
    g.lineWidth = 1.5;
    g.stroke();
    // ear bolts
    for (const side of [-1, 1]) {
      g.fillStyle = C.dark;
      roundRect(g, hx + side * 14 - (side > 0 ? 0 : 2), hy - 3, 2, 6, 1);
      g.fill();
    }
    // antenna
    g.strokeStyle = C.limb;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(hx, hy - 10.5);
    g.quadraticCurveTo(hx + this.hair * 5, hy - 16, hx + this.hair * 8, hy - 18.5);
    g.stroke();
    g.save();
    g.shadowColor = C.antenna;
    g.shadowBlur = 5;
    g.fillStyle = C.antenna;
    g.beginPath();
    g.arc(hx + this.hair * 8, hy - 19, 2.6, 0, Math.PI * 2);
    g.fill();
    g.restore();

    if (this.showBack) {
      // back panel instead of a face
      g.strokeStyle = 'rgba(60,75,95,0.45)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(hx - 9, hy - 3); g.lineTo(hx + 9, hy - 3); g.stroke();
      g.beginPath(); g.moveTo(hx - 9, hy + 2); g.lineTo(hx + 9, hy + 2); g.stroke();
      g.fillStyle = 'rgba(60,75,95,0.6)';
      g.beginPath(); g.arc(hx, hy + 6, 1.2, 0, Math.PI * 2); g.fill();
      return;
    }
    // visor
    g.fillStyle = C.visor;
    roundRect(g, hx - 11.5, hy - 6.5, 23, 10.5, 5);
    g.fill();
    // visor gloss
    g.fillStyle = 'rgba(255,255,255,0.14)';
    g.beginPath();
    g.moveTo(hx - 10, hy - 6);
    g.lineTo(hx - 2, hy - 6);
    g.lineTo(hx - 6.5, hy + 3.5);
    g.lineTo(hx - 11, hy + 1);
    g.closePath();
    g.fill();
    // LED eyes inside the visor
    for (const side of [-1, 1]) {
      const ex = hx + side * 5.5;
      const ey = hy - 1 + clamp(p.lookY, -3, 3) * 0.3;
      const lx = clamp(p.lookX, -3, 3) * 0.35;
      g.save();
      g.shadowColor = C.led;
      g.shadowBlur = 5;
      if (p.happy > 0.5) {
        g.strokeStyle = C.led;
        g.lineWidth = 1.8;
        g.beginPath();
        g.arc(ex, ey + 1.2, 2.8, Math.PI * 1.15, Math.PI * 1.85);
        g.stroke();
      } else if (p.blink > 0.6) {
        g.fillStyle = C.led;
        g.fillRect(ex - 2.8 + lx, ey - 0.7, 5.6, 1.4);
      } else {
        g.fillStyle = C.led;
        roundRect(g, ex - 2.5 + lx, ey - 2.5, 5, 5, 1.6);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,0.8)';
        g.fillRect(ex - 1.4 + lx, ey - 1.6, 1.4, 1.4);
      }
      g.restore();
    }
    // mouth grill
    g.strokeStyle = C.dark;
    g.lineWidth = 1.3;
    const mw = 5 + clamp(p.mouth, 0, 1) * 5;
    g.beginPath();
    g.moveTo(hx - mw / 2, hy + 7);
    g.lineTo(hx + mw / 2, hy + 7);
    g.stroke();
    for (let i = -1; i <= 1; i++) {
      g.beginPath();
      g.moveTo(hx + i * mw / 3, hy + 5.9);
      g.lineTo(hx + i * mw / 3, hy + 8.1);
      g.stroke();
    }
  }

  // ===== cat =====
  drawCat(g, oy, p) {
    const C = this.preset.colors;
    this.drawBlobFeet(g, oy, p, C);
    // tail with striped tip
    const wag = Math.sin(this.t * 2.2) * 6 + this.hair * 8;
    const tipX = 73 + wag * 0.4;
    const tipY = 56 + oy + Math.abs(wag) * 0.3;
    g.strokeStyle = C.top;
    g.lineWidth = 5.5;
    g.beginPath();
    g.moveTo(64, 76 + oy);
    g.quadraticCurveTo(76, 70 + oy, tipX, tipY);
    g.stroke();
    g.strokeStyle = C.patch;
    g.lineWidth = 5.5;
    g.beginPath();
    g.moveTo(tipX - (tipX - 76) * 0.3, tipY + (70 + oy - tipY) * 0.25);
    g.lineTo(tipX, tipY);
    g.stroke();

    this.drawArmPair(g, oy, p, { shoulderX: 19, shoulderY: 63, len: 10.5, width: 6.5, color: C.limb, hand: C.hand, handR: 3.2, outline: C.outline });

    // body
    const body = new Path2D();
    body.moveTo(48, 39 + oy);
    body.bezierCurveTo(63, 39 + oy, 68, 51 + oy, 67.5, 63 + oy);
    body.bezierCurveTo(67, 77 + oy, 59.5, 84.5 + oy, 48, 84.5 + oy);
    body.bezierCurveTo(36.5, 84.5 + oy, 29, 77 + oy, 28.5, 63 + oy);
    body.bezierCurveTo(28, 51 + oy, 33, 39 + oy, 48, 39 + oy);
    body.closePath();
    const grad = g.createLinearGradient(48, 39 + oy, 48, 85 + oy);
    grad.addColorStop(0, C.top);
    grad.addColorStop(0.5, C.mid);
    grad.addColorStop(1, C.bottom);
    g.fillStyle = grad;
    g.fill(body);
    // calico patches (clipped to the body)
    g.save();
    g.clip(body);
    g.fillStyle = C.patch;
    g.beginPath();
    g.ellipse(60, 46 + oy, 9, 7, 0.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = C.patch2;
    g.beginPath();
    g.ellipse(33, 72 + oy, 7, 5.5, -0.4, 0, Math.PI * 2);
    g.fill();
    g.restore();
    g.strokeStyle = C.outline;
    g.lineWidth = 1.5;
    g.stroke(body);

    // cheek tufts
    g.fillStyle = C.top;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 2; i++) {
        const ty = 60 + oy + i * 4;
        g.beginPath();
        g.moveTo(48 + side * 18.5, ty);
        g.lineTo(48 + side * 23.5, ty + 1.5);
        g.lineTo(48 + side * 18, ty + 3.5);
        g.closePath();
        g.fill();
      }
    }

    // ears
    for (const side of [-1, 1]) {
      const bx = 48 + side * 9;
      const by = 42 + oy;
      const tipX2 = bx + side * 4 + this.hair * 5;
      const tipY2 = by - 11;
      g.fillStyle = side > 0 ? C.patch : C.top;
      g.beginPath();
      g.moveTo(bx - 4.8, by + 1);
      g.lineTo(tipX2, tipY2);
      g.lineTo(bx + 4.8, by);
      g.closePath();
      g.fill();
      g.strokeStyle = C.outline;
      g.lineWidth = 1.1;
      g.stroke();
      g.fillStyle = C.earIn;
      g.beginPath();
      g.moveTo(bx - 2, by - 0.5);
      g.lineTo(tipX2, tipY2 + 3.5);
      g.lineTo(bx + 2.6, by - 1);
      g.closePath();
      g.fill();
    }

    // face
    if (this.showBack) return;
    const fx = 48 + p.faceX + p.headTilt * 14;
    const fy = 55 + oy + p.faceY;
    g.fillStyle = 'rgba(255,120,120,0.32)';
    g.beginPath(); g.ellipse(fx - 13, fy + 6.5, 3.2, 2, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(fx + 13, fy + 6.5, 3.2, 2, 0, 0, Math.PI * 2); g.fill();
    for (const side of [-1, 1]) {
      const ex = fx + side * 8;
      const ey = fy - 1.5;
      if (p.happy > 0.5) {
        g.strokeStyle = '#4a4038';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(ex, ey + 1.5, 3.4, Math.PI * 1.15, Math.PI * 1.85);
        g.stroke();
        continue;
      }
      g.fillStyle = '#ffffff';
      g.beginPath(); g.ellipse(ex, ey, 5, 5.8, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = C.outline;
      g.lineWidth = 0.9;
      g.stroke();
      const lx = clamp(p.lookX, -3, 3) * 0.55;
      const ly = clamp(p.lookY, -3, 3) * 0.55;
      const irisGrad = g.createRadialGradient(ex + lx, ey + ly, 0.4, ex + lx, ey + ly, 3.4);
      irisGrad.addColorStop(0, C.iris);
      irisGrad.addColorStop(1, shade(C.iris, -55));
      g.fillStyle = irisGrad;
      g.beginPath(); g.ellipse(ex + lx, ey + ly + 0.3, 3, 3.6, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#22201c';
      g.beginPath(); g.ellipse(ex + lx, ey + ly + 0.3, 1.3, 2.6, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(ex + lx - 1, ey + ly - 1.2, 0.9, 0, Math.PI * 2); g.fill();
      if (p.blink > 0.05) {
        g.fillStyle = C.lid;
        const lid = clamp(p.blink, 0, 1);
        g.beginPath();
        g.ellipse(ex, ey - 5.8 + 5.8 * lid, 5.4, 6 * lid, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
    // nose + mouth + whiskers
    g.fillStyle = C.nose;
    g.beginPath();
    g.moveTo(fx - 2, fy + 5);
    g.lineTo(fx + 2, fy + 5);
    g.lineTo(fx, fy + 7.2);
    g.closePath();
    g.fill();
    g.strokeStyle = '#8a7462';
    g.lineWidth = 1.4;
    const open = clamp(p.mouth, 0, 1);
    g.beginPath();
    g.arc(fx - 2.6, fy + 8.2, 2.6, 0.15 * Math.PI, 0.85 * Math.PI);
    g.stroke();
    g.beginPath();
    g.arc(fx + 2.6, fy + 8.2, 2.6, 0.15 * Math.PI, 0.85 * Math.PI);
    g.stroke();
    if (open > 0.3) {
      g.fillStyle = '#b06a75';
      g.beginPath();
      g.ellipse(fx, fy + 10.5, 2.2, 1.2 + open * 1.6, 0, 0, Math.PI * 2);
      g.fill();
      // tiny fang
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.moveTo(fx - 2, fy + 9.2);
      g.lineTo(fx - 1, fy + 9.2);
      g.lineTo(fx - 1.5, fy + 10.6);
      g.closePath();
      g.fill();
    }
    g.strokeStyle = 'rgba(120,105,90,0.55)';
    g.lineWidth = 1;
    for (const side of [-1, 1]) {
      for (let i = -1; i <= 1; i++) {
        g.beginPath();
        g.moveTo(fx + side * 12, fy + 4 + i * 1.6);
        g.quadraticCurveTo(fx + side * 16, fy + 3.2 + i * 2.2, fx + side * 19.5, fy + 2.6 + i * 3);
        g.stroke();
      }
    }
  }

  // ===== shared pieces =====
  drawArmPair(g, oy, p, spec) {
    for (const side of [-1, 1]) {
      const angle = side < 0 ? p.armL : p.armR;
      const sx = 48 + side * spec.shoulderX;
      const sy = spec.shoulderY + oy;
      const hx = sx + side * Math.sin(angle) * spec.len;
      const hy = sy + Math.cos(angle) * spec.len;
      g.strokeStyle = spec.color;
      g.lineWidth = spec.width;
      g.beginPath();
      g.moveTo(sx, sy);
      g.lineTo(hx, hy);
      g.stroke();
      g.fillStyle = spec.hand;
      g.beginPath();
      g.arc(hx, hy, spec.handR, 0, Math.PI * 2);
      g.fill();
      if (spec.outline) {
        g.strokeStyle = spec.outline;
        g.lineWidth = 1;
        g.stroke();
      }
    }
  }

  drawCuteFace(g, fx, fy, p, opts) {
    const s = opts.scale || 1;
    g.fillStyle = opts.blush;
    g.beginPath(); g.ellipse(fx - 13.5 * s, fy + 7 * s, 3.4 * s, 2.2 * s, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(fx + 13.5 * s, fy + 7 * s, 3.4 * s, 2.2 * s, 0, 0, Math.PI * 2); g.fill();

    for (const side of [-1, 1]) {
      const ex = fx + side * 8 * s;
      const ey = fy - 1 * s;
      if (p.happy > 0.5) {
        g.strokeStyle = '#332b3a';
        g.lineWidth = 2 * s;
        g.beginPath();
        g.arc(ex, ey + 1.5 * s, 3.4 * s, Math.PI * 1.15, Math.PI * 1.85);
        g.stroke();
        continue;
      }
      g.fillStyle = '#ffffff';
      g.beginPath(); g.ellipse(ex, ey, 5.4 * s, 6.2 * s, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.12)';
      g.lineWidth = 1 * s;
      g.stroke();
      const lx = clamp(p.lookX, -3, 3) * 0.55 * s;
      const ly = clamp(p.lookY, -3, 3) * 0.55 * s;
      const irisGrad = g.createRadialGradient(ex + lx, ey + ly, 0.5, ex + lx, ey + ly, 3.2 * s);
      irisGrad.addColorStop(0, opts.iris);
      irisGrad.addColorStop(1, shade(opts.iris, -55));
      g.fillStyle = irisGrad;
      g.beginPath(); g.arc(ex + lx, ey + ly + 0.5 * s, 3 * s, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#26221f';
      g.beginPath(); g.arc(ex + lx, ey + ly + 0.5 * s, 1.6 * s, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(ex + lx - 1.1 * s, ey + ly - 0.8 * s, 1 * s, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 0.6;
      g.beginPath(); g.arc(ex + lx + 1.2 * s, ey + ly + 1.6 * s, 0.55 * s, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1;
      if (p.blink > 0.05) {
        g.fillStyle = opts.lid;
        const lid = clamp(p.blink, 0, 1);
        g.beginPath();
        g.ellipse(ex, ey - 6.2 * s + 6.2 * s * lid, 5.8 * s, 6.4 * s * lid, 0, 0, Math.PI * 2);
        g.fill();
      }
    }

    const my = fy + 8.5 * s;
    const open = clamp(p.mouth, 0, 1);
    const smile = clamp(p.smile, -1, 1);
    if (open > 0.22) {
      g.fillStyle = '#7a3b2e';
      g.beginPath();
      g.ellipse(fx, my + 1 * s, (3.2 + open * 2) * s, (1.5 + open * 4) * s, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ff8f7a';
      g.beginPath();
      g.ellipse(fx, my + (2.2 + open * 2) * s, 2.2 * s, (1.2 + open * 1.5) * s, 0, 0, Math.PI * 2);
      g.fill();
    } else {
      g.strokeStyle = '#7a3b2e';
      g.lineWidth = 1.8 * s;
      g.beginPath();
      if (smile >= 0) g.arc(fx, my - 1.5 * s + smile * s, 3.5 * s, 0.25 * Math.PI, 0.75 * Math.PI);
      else g.arc(fx, my + 4 * s, 3.5 * s, 1.25 * Math.PI, 1.75 * Math.PI);
      g.stroke();
    }
  }

  // ===== held items =====
  drawWateringCan(g, oy) {
    const pouring = this.behaviorT > 0.8;
    const cx = 66, cy = 62 + oy;
    g.save();
    g.translate(cx, cy);
    g.scale(this.canScale, this.canScale);
    g.rotate(pouring ? 0.5 : 0.1);
    // body
    g.fillStyle = '#7fb6c9';
    roundRect(g, -7, -5, 12, 10, 3);
    g.fill();
    g.strokeStyle = 'rgba(40,80,95,0.5)';
    g.lineWidth = 1.2;
    g.stroke();
    // spout
    g.strokeStyle = '#7fb6c9';
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(4, -2);
    g.lineTo(11, -7);
    g.stroke();
    g.fillStyle = '#6da7ba';
    g.beginPath();
    g.arc(11.5, -7.3, 1.8, 0, Math.PI * 2);
    g.fill();
    // top handle
    g.strokeStyle = '#6da7ba';
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(-1, -6, 3.4, Math.PI, Math.PI * 2);
    g.stroke();
    g.restore();

    if (pouring) {
      // water stream arcs from the spout to the actual pot rim
      // (main sends the rim position in our local 96-grid via act.tx/ty)
      const tx = (this.actData && this.actData.tx != null) ? this.actData.tx : 88;
      const ty = (this.actData && this.actData.ty != null) ? this.actData.ty : 78;
      const sx0 = cx + 10, sy0 = cy - 9;
      const mx = (sx0 + tx) / 2;
      const myy = Math.min(sy0, ty) - 10;
      g.fillStyle = 'rgba(110,180,255,0.8)';
      const streamT = this.t * 6;
      for (let i = 0; i < 6; i++) {
        const pph = ((streamT + i * 0.19) % 1);
        const inv = 1 - pph;
        const px = inv * inv * sx0 + 2 * inv * pph * mx + pph * pph * tx;
        const py = inv * inv * sy0 + 2 * inv * pph * myy + pph * pph * ty;
        g.beginPath();
        g.ellipse(px, py, 1.1, 1.9, 0.4, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  drawCookie(g, oy) {
    // held in the leading hand; approximate hand spot from the munch cycle
    const m = this.munchPhase % 1;
    let hx = 62, hy = 60 + oy;
    if (m < 0.35) { hx = lerp(62, 55, m / 0.35); hy = lerp(60 + oy, 52 + oy, m / 0.35); }
    else if (m < 0.75) { hx = 55; hy = 52 + oy; }
    else { hx = lerp(55, 62, (m - 0.75) / 0.25); hy = lerp(52 + oy, 60 + oy, (m - 0.75) / 0.25); }
    g.fillStyle = '#d8a05e';
    g.beginPath();
    g.arc(hx, hy, 4, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(140,90,40,0.6)';
    g.lineWidth = 1;
    g.stroke();
    g.fillStyle = '#7a4a26';
    for (const [dx, dy] of [[-1.4, -0.8], [1.2, 0.4], [-0.2, 1.6]]) {
      g.beginPath();
      g.arc(hx + dx, hy + dy, 0.8, 0, Math.PI * 2);
      g.fill();
    }
  }

  drawBook(g, oy) {
    const bx = 48, by = 66 + oy;
    g.fillStyle = '#f6f1e5';
    g.strokeStyle = '#c9bda4';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(bx - 12, by - 5);
    g.quadraticCurveTo(bx - 6, by - 8, bx, by - 5.5);
    g.quadraticCurveTo(bx + 6, by - 8, bx + 12, by - 5);
    g.lineTo(bx + 11, by + 4);
    g.quadraticCurveTo(bx + 5, by + 1.5, bx, by + 4);
    g.quadraticCurveTo(bx - 5, by + 1.5, bx - 11, by + 4);
    g.closePath();
    g.fill();
    g.stroke();
    g.strokeStyle = '#b9ad94';
    g.beginPath();
    g.moveTo(bx, by - 5.5);
    g.lineTo(bx, by + 4);
    g.stroke();
    g.strokeStyle = 'rgba(150,140,120,0.6)';
    g.lineWidth = 0.8;
    for (const side of [-1, 1]) {
      for (let i = 1; i <= 2; i++) {
        g.beginPath();
        g.moveTo(bx + side * 2.5, by - 4 + i * 2.4);
        g.lineTo(bx + side * 9, by - 3.4 + i * 2.4);
        g.stroke();
      }
    }
  }

  drawJuggleBalls(g, oy) {
    const colors = ['#ff8fa3', '#8fd0ff', '#ffe08a'];
    const f = 1.9;
    for (let i = 0; i < 3; i++) {
      const ph = (this.t * f + i / 3) % 1;
      const bx = 48 + 13 * Math.sin(2 * Math.PI * ph);
      const by = 48 + oy - 17 * (4 * ph * (1 - ph));
      g.fillStyle = colors[i];
      g.beginPath();
      g.arc(bx, by, 3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.7)';
      g.beginPath();
      g.arc(bx - 1, by - 1, 0.9, 0, Math.PI * 2);
      g.fill();
    }
  }

  drawBubble(g, lift, glyph, timer) {
    const x = 68, y = 30 - lift * 0.5;
    const a = clamp(timer / 0.3, 0, 1);
    g.globalAlpha = a;
    g.fillStyle = '#ffffff';
    g.strokeStyle = 'rgba(60,50,70,0.25)';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(x, y, 8.5, 0, Math.PI * 2);
    g.fill(); g.stroke();
    g.beginPath();
    g.arc(x - 6, y + 8, 2.2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = glyph === '!' ? '#d9576b' : '#5b4a6b';
    g.font = 'bold 11px "Segoe UI", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(glyph, x, y + 0.5);
    g.globalAlpha = 1;
  }

  // ===== forest spirit (Ghibli-inspired original) =====
  drawForest(g, oy, p) {
    const C = this.preset.colors;
    // big round feet
    for (const side of [-1, 1]) {
      const fx = 48 + side * 9 + (side < 0 ? p.footLX : p.footRX);
      const fy = 85 + oy + (side < 0 ? p.footLY : p.footRY);
      g.fillStyle = C.foot;
      g.beginPath();
      g.ellipse(fx, fy, 7.5, 4, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = C.outline;
      g.lineWidth = 1.1;
      g.stroke();
    }
    this.drawArmPair(g, oy, p, { shoulderX: 22, shoulderY: 60, len: 11, width: 8, color: C.limb, hand: C.hand, handR: 3.6, outline: C.outline });

    // wide pear body
    const body = new Path2D();
    body.moveTo(48, 33 + oy);
    body.bezierCurveTo(66, 33 + oy, 73, 48 + oy, 73, 63 + oy);
    body.bezierCurveTo(73, 78 + oy, 62, 85.5 + oy, 48, 85.5 + oy);
    body.bezierCurveTo(34, 85.5 + oy, 23, 78 + oy, 23, 63 + oy);
    body.bezierCurveTo(23, 48 + oy, 30, 33 + oy, 48, 33 + oy);
    body.closePath();
    const grad = g.createLinearGradient(48, 33 + oy, 48, 86 + oy);
    grad.addColorStop(0, C.top);
    grad.addColorStop(0.5, C.mid);
    grad.addColorStop(1, C.bottom);
    g.fillStyle = grad;
    g.fill(body);
    // pale belly
    g.save();
    g.clip(body);
    g.fillStyle = C.belly;
    g.beginPath();
    g.ellipse(48, 68 + oy, 17.5, 15.5, 0, 0, Math.PI * 2);
    g.fill();
    // chevron markings on the belly
    g.strokeStyle = C.chevron;
    g.lineWidth = 1.8;
    for (let i = -2; i <= 2; i++) {
      const mx = 48 + i * 6.5;
      g.beginPath();
      g.moveTo(mx - 2.4, 60.5 + oy);
      g.lineTo(mx, 63.5 + oy);
      g.lineTo(mx + 2.4, 60.5 + oy);
      g.stroke();
    }
    g.restore();
    g.strokeStyle = C.outline;
    g.lineWidth = 1.6;
    g.stroke(body);

    // tall pointed ears
    for (const side of [-1, 1]) {
      const bx = 48 + side * 11;
      const by = 36 + oy;
      const tipX = bx + side * 3 + this.hair * 4;
      const tipY = by - 13;
      g.fillStyle = C.top;
      g.beginPath();
      g.moveTo(bx - 4, by + 2);
      g.quadraticCurveTo(tipX - side * 1.5, tipY + 2, tipX, tipY);
      g.quadraticCurveTo(tipX + side * 2.5, tipY + 4, bx + 4, by + 1);
      g.closePath();
      g.fill();
      g.strokeStyle = C.outline;
      g.lineWidth = 1.2;
      g.stroke();
    }

    // little leaf resting on top
    g.save();
    g.translate(48, 31 + oy);
    g.rotate(0.25 + this.hair * 0.5);
    g.fillStyle = C.leaf;
    g.beginPath();
    g.ellipse(3.5, 0, 6.5, 3, 0.2, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = C.leafDark;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(-3, 1);
    g.quadraticCurveTo(3, -0.5, 9.5, -1);
    g.stroke();
    g.restore();

    // small wide-set eyes, tiny nose — quiet forest-spirit face
    if (this.showBack) return;
    const fx = 48 + p.faceX + p.headTilt * 14;
    const fy = 48 + oy + p.faceY;
    for (const side of [-1, 1]) {
      const ex = fx + side * 10;
      const ey = fy;
      if (p.happy > 0.5) {
        g.strokeStyle = '#3a352f';
        g.lineWidth = 1.8;
        g.beginPath();
        g.arc(ex, ey + 1, 2.6, Math.PI * 1.15, Math.PI * 1.85);
        g.stroke();
        continue;
      }
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(ex, ey, 3.4, 0, Math.PI * 2); g.fill();
      g.strokeStyle = C.outline;
      g.lineWidth = 0.9;
      g.stroke();
      const lx = clamp(p.lookX, -3, 3) * 0.35;
      const ly = clamp(p.lookY, -3, 3) * 0.35;
      g.fillStyle = C.iris;
      g.beginPath(); g.arc(ex + lx, ey + ly, 1.7, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(ex + lx - 0.6, ey + ly - 0.6, 0.55, 0, Math.PI * 2); g.fill();
      if (p.blink > 0.05) {
        g.fillStyle = C.lid;
        const lid = clamp(p.blink, 0, 1);
        g.beginPath();
        g.ellipse(ex, ey - 3.4 + 3.4 * lid, 3.7, 3.6 * lid, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
    // tiny nose
    g.fillStyle = '#3a352f';
    g.beginPath();
    g.ellipse(fx, fy + 3.5, 1.6, 1.1, 0, 0, Math.PI * 2);
    g.fill();
    // calm little mouth (grows into a big grin when excited)
    const open = clamp(p.mouth, 0, 1);
    g.strokeStyle = '#3a352f';
    g.lineWidth = 1.4;
    if (open > 0.3) {
      g.fillStyle = '#4a3f38';
      g.beginPath();
      g.moveTo(fx - 8 * open, fy + 6.5);
      g.quadraticCurveTo(fx, fy + 6.5 + 7 * open, fx + 8 * open, fy + 6.5);
      g.closePath();
      g.fill();
    } else {
      g.beginPath();
      g.arc(fx, fy + 5.6, 2.6, 0.3 * Math.PI, 0.7 * Math.PI);
      g.stroke();
    }
  }

  // ===== soot sprite (Ghibli-inspired original) =====
  drawSoot(g, oy, p) {
    const C = this.preset.colors;
    const cx = 48, cy = 62 + oy;
    const baseR = 21;

    // stick legs
    g.strokeStyle = C.limb;
    g.lineWidth = 2;
    for (const side of [-1, 1]) {
      const fx = 48 + side * 7 + (side < 0 ? p.footLX : p.footRX);
      const fy = 87 + oy + (side < 0 ? p.footLY : p.footRY);
      g.beginPath();
      g.moveTo(cx + side * 5, cy + baseR * 0.75);
      g.lineTo(fx, fy);
      g.stroke();
      g.fillStyle = C.limb;
      g.beginPath();
      g.ellipse(fx, fy, 3, 1.6, 0, 0, Math.PI * 2);
      g.fill();
    }
    // stick arms
    for (const side of [-1, 1]) {
      const angle = side < 0 ? p.armL : p.armR;
      const sx = cx + side * baseR * 0.88;
      const sy = cy - 2;
      const hx = sx + side * Math.sin(angle) * 11;
      const hy = sy + Math.cos(angle) * 11;
      g.strokeStyle = C.limb;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(sx, sy);
      g.lineTo(hx, hy);
      g.stroke();
      g.fillStyle = C.limb;
      g.beginPath();
      g.arc(hx, hy, 2, 0, Math.PI * 2);
      g.fill();
    }

    // fluffy body: spiky fur ring
    const fluff = 1 + this.pulse * 0.25 + Math.abs(this.hair) * 0.3;
    g.fillStyle = C.edge;
    g.beginPath();
    const spikes = 26;
    for (let i = 0; i <= spikes; i++) {
      const a = (i / spikes) * Math.PI * 2;
      const wob = hash1(i * 3.7) * 2.2;
      const rOut = baseR + (3.2 + wob) * fluff;
      const rIn = baseR - 1;
      const aMid = a + Math.PI / spikes;
      if (i === 0) g.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
      g.quadraticCurveTo(
        cx + Math.cos(aMid) * rOut, cy + Math.sin(aMid) * rOut,
        cx + Math.cos(a + (Math.PI * 2) / spikes) * rIn, cy + Math.sin(a + (Math.PI * 2) / spikes) * rIn,
      );
    }
    g.closePath();
    g.fill();
    // soft core
    const coreGrad = g.createRadialGradient(cx - 4, cy - 5, 2, cx, cy, baseR);
    coreGrad.addColorStop(0, C.core);
    coreGrad.addColorStop(1, C.edge);
    g.fillStyle = coreGrad;
    g.beginPath();
    g.arc(cx, cy, baseR, 0, Math.PI * 2);
    g.fill();

    // sprout on top
    g.save();
    g.translate(cx, cy - baseR - 2);
    g.rotate(this.hair * 0.6);
    g.strokeStyle = C.sproutDark;
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(0, 3);
    g.quadraticCurveTo(0.5, -2, 0, -4);
    g.stroke();
    g.fillStyle = C.sprout;
    g.beginPath();
    g.ellipse(-3.4, -4.5, 4, 1.9, -0.5, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(3.4, -4.5, 4, 1.9, 0.5, 0, Math.PI * 2);
    g.fill();
    g.restore();

    // huge sparkly eyes
    if (this.showBack) return;
    const fx = cx + p.faceX * 0.7 + p.headTilt * 12;
    const fy = cy - 2 + p.faceY * 0.7;
    for (const side of [-1, 1]) {
      const ex = fx + side * 7.5;
      const ey = fy;
      if (p.happy > 0.5) {
        g.strokeStyle = '#dcd6cd';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(ex, ey + 1.5, 3.6, Math.PI * 1.15, Math.PI * 1.85);
        g.stroke();
        continue;
      }
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(ex, ey, 6, 0, Math.PI * 2); g.fill();
      const lx = clamp(p.lookX, -3, 3) * 0.6;
      const ly = clamp(p.lookY, -3, 3) * 0.6;
      g.fillStyle = C.iris;
      g.beginPath(); g.arc(ex + lx, ey + ly, 2.9, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(ex + lx - 1, ey + ly - 1, 1, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 0.7;
      g.beginPath(); g.arc(ex + lx + 1.2, ey + ly + 1.4, 0.6, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1;
      if (p.blink > 0.05) {
        g.fillStyle = C.lid;
        const lid = clamp(p.blink, 0, 1);
        g.beginPath();
        g.ellipse(ex, ey - 6 + 6 * lid, 6.3, 6.2 * lid, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
    // tiny mouth only when open
    const open = clamp(p.mouth, 0, 1);
    if (open > 0.25) {
      g.fillStyle = '#6e3a3a';
      g.beginPath();
      g.ellipse(fx, fy + 8.5, 2 + open * 1.6, 1.4 + open * 2.4, 0, 0, Math.PI * 2);
      g.fill();
    }
  }

  drawParticles(g) {
    for (const pt of this.particles) {
      const a = clamp(1 - pt.age / pt.life, 0, 1);
      g.globalAlpha = a * 0.9;
      g.fillStyle = pt.color;
      g.font = `${pt.glyph === 'z' ? 9 : pt.size}px "Segoe UI", sans-serif`;
      g.textAlign = 'center';
      g.fillText(pt.glyph, pt.x, pt.y);
    }
    g.globalAlpha = 1;
  }
}

// ---------- helpers ----------
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) + amt, 0, 255);
  const gr = clamp(((n >> 8) & 255) + amt, 0, 255);
  const b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${gr},${b})`;
}

// 32px tray icon of the current character's head
function drawTrayIcon(canvas, presetName, onPhotoReady) {
  const preset = PRESETS[presetName] || PRESETS.dancy;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 32, 32);
  g.lineCap = 'round';

  if (preset.body === 'photo') {
    const assets = getPhotoAssets(presetName);
    if (assets.state === 'ready') {
      const image = assets.parts.head;
      const fit = Math.min(30 / image.naturalWidth, 30 / image.naturalHeight);
      const width = image.naturalWidth * fit;
      const height = image.naturalHeight * fit;
      g.drawImage(image, (32 - width) / 2, (32 - height) / 2, width, height);
    } else {
      drawTrayIcon(canvas, preset.fallback || 'yuna');
      if (assets.state === 'loading' && onPhotoReady) {
        assets.promise.then(() => {
          if (assets.state === 'ready') {
            drawTrayIcon(canvas, presetName);
            onPhotoReady();
          }
        });
      }
    }
    return;
  }

  const C = preset.colors;

  const face = () => {
    for (const s of [-1, 1]) {
      g.fillStyle = '#fff';
      g.beginPath(); g.ellipse(16 + s * 5.5, 15.5, 4, 4.6, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = C.iris || '#332b3a';
      g.beginPath(); g.arc(16 + s * 5.5, 16.1, 2.2, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#26221f';
      g.beginPath(); g.arc(16 + s * 5.5, 16.1, 1.1, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff';
      g.beginPath(); g.arc(16 + s * 5.5 - 0.8, 15.3, 0.7, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = '#7a3b2e';
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(16, 21.5, 3.5, 0.2 * Math.PI, 0.8 * Math.PI);
    g.stroke();
  };

  if (preset.body === 'blob' || preset.body === 'cat') {
    const grad = g.createLinearGradient(0, 4, 0, 30);
    grad.addColorStop(0, C.top);
    grad.addColorStop(1, C.bottom);
    if (preset.body === 'cat') {
      for (const s of [-1, 1]) {
        g.fillStyle = s > 0 ? C.patch : C.top;
        g.beginPath();
        g.moveTo(16 + s * 4, 7);
        g.lineTo(16 + s * 11, 0.5);
        g.lineTo(16 + s * 11.5, 9);
        g.closePath();
        g.fill();
      }
    }
    g.fillStyle = grad;
    g.beginPath();
    g.ellipse(16, 17, 13, 13.5, 0, 0, Math.PI * 2);
    g.fill();
    if (preset.body === 'blob') {
      g.fillStyle = C.hair;
      for (let i = -1; i <= 1; i++) {
        g.beginPath();
        g.moveTo(16 + i * 5 - 2, 5.5);
        g.quadraticCurveTo(16 + i * 6, -1, 16 + i * 5 + 2, 5.5);
        g.closePath();
        g.fill();
      }
    }
    face();
    if (preset.body === 'cat') {
      g.fillStyle = C.nose;
      g.beginPath();
      g.moveTo(14.5, 19); g.lineTo(17.5, 19); g.lineTo(16, 20.8);
      g.closePath(); g.fill();
    }
    } else if (preset.body === 'human' || preset.body === 'adult') {
    g.fillStyle = C.skin;
    g.beginPath();
    g.arc(16, 17, 12.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = C.hair;
    g.beginPath();
    g.arc(16, 15.5, 13, Math.PI * 0.98, Math.PI * 2.02);
    g.closePath();
    g.fill();
    if (preset.hairstyle === 'long') {
      g.beginPath();
      g.moveTo(3, 15); g.quadraticCurveTo(1, 26, 5, 30); g.lineTo(7, 14); g.closePath(); g.fill();
      g.beginPath();
      g.moveTo(29, 15); g.quadraticCurveTo(31, 26, 27, 30); g.lineTo(25, 14); g.closePath(); g.fill();
    } else if (preset.hairstyle === 'ponytail') {
      g.strokeStyle = C.hair;
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(20, 5);
      g.quadraticCurveTo(28, 8, 27, 18);
      g.stroke();
    } else if (preset.hairstyle === 'spiky') {
      for (let i = -2; i <= 2; i++) {
        const a = -Math.PI / 2 + i * 0.42;
        g.beginPath();
        g.moveTo(16 + Math.cos(a) * 11 - 2.5, 15.5 + Math.sin(a) * 11);
        g.lineTo(16 + Math.cos(a) * 17, 15.5 + Math.sin(a) * 17);
        g.lineTo(16 + Math.cos(a) * 11 + 2.5, 15.5 + Math.sin(a) * 11);
        g.closePath();
        g.fill();
      }
    } else {
      g.beginPath();
      g.moveTo(3, 15.5); g.quadraticCurveTo(2, 24, 6, 26); g.lineTo(6.5, 15); g.closePath(); g.fill();
      g.beginPath();
      g.moveTo(29, 15.5); g.quadraticCurveTo(30, 24, 26, 26); g.lineTo(25.5, 15); g.closePath(); g.fill();
    }
    face();
  } else if (preset.body === 'forest') {
    g.fillStyle = C.top;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(16 + s * 5, 8);
      g.lineTo(16 + s * 10, 0.5);
      g.lineTo(16 + s * 11, 9);
      g.closePath();
      g.fill();
    }
    const grad = g.createLinearGradient(0, 6, 0, 30);
    grad.addColorStop(0, C.top);
    grad.addColorStop(1, C.bottom);
    g.fillStyle = grad;
    g.beginPath();
    g.ellipse(16, 18, 13, 12.5, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = C.belly;
    g.beginPath();
    g.ellipse(16, 23, 8.5, 6.5, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = C.chevron;
    g.lineWidth = 1.2;
    for (let i = -1; i <= 1; i++) {
      g.beginPath();
      g.moveTo(16 + i * 5 - 1.6, 21);
      g.lineTo(16 + i * 5, 23);
      g.lineTo(16 + i * 5 + 1.6, 21);
      g.stroke();
    }
    for (const s of [-1, 1]) {
      g.fillStyle = '#fff';
      g.beginPath(); g.arc(16 + s * 5.5, 14, 2.6, 0, Math.PI * 2); g.fill();
      g.fillStyle = C.iris;
      g.beginPath(); g.arc(16 + s * 5.5, 14.3, 1.3, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = C.leaf;
    g.beginPath();
    g.ellipse(19, 4.5, 5, 2.2, 0.3, 0, Math.PI * 2);
    g.fill();
  } else if (preset.body === 'soot') {
    g.fillStyle = C.edge;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      g.beginPath();
      g.moveTo(16 + Math.cos(a - 0.2) * 11, 17 + Math.sin(a - 0.2) * 11);
      g.lineTo(16 + Math.cos(a) * 15, 17 + Math.sin(a) * 15);
      g.lineTo(16 + Math.cos(a + 0.2) * 11, 17 + Math.sin(a + 0.2) * 11);
      g.closePath();
      g.fill();
    }
    const coreGrad = g.createRadialGradient(13, 14, 1, 16, 17, 12);
    coreGrad.addColorStop(0, C.core);
    coreGrad.addColorStop(1, C.edge);
    g.fillStyle = coreGrad;
    g.beginPath();
    g.arc(16, 17, 12, 0, Math.PI * 2);
    g.fill();
    for (const s of [-1, 1]) {
      g.fillStyle = '#fff';
      g.beginPath(); g.arc(16 + s * 4.5, 16, 3.8, 0, Math.PI * 2); g.fill();
      g.fillStyle = C.iris;
      g.beginPath(); g.arc(16 + s * 4.5, 16.4, 1.9, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff';
      g.beginPath(); g.arc(16 + s * 4.5 - 0.7, 15.6, 0.6, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = C.sprout;
    g.beginPath();
    g.ellipse(13.5, 2.5, 3.2, 1.5, -0.4, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(18.5, 2.5, 3.2, 1.5, 0.4, 0, Math.PI * 2);
    g.fill();
  } else {
    const grad = g.createLinearGradient(0, 4, 0, 28);
    grad.addColorStop(0, C.shellHi);
    grad.addColorStop(1, C.shellLo);
    g.fillStyle = grad;
    roundRect(g, 3, 7, 26, 21, 6);
    g.fill();
    g.fillStyle = C.visor;
    roundRect(g, 6, 12, 20, 9, 4);
    g.fill();
    g.strokeStyle = C.limb;
    g.lineWidth = 1.8;
    g.beginPath(); g.moveTo(16, 7); g.lineTo(16, 3); g.stroke();
    g.fillStyle = C.antenna;
    g.beginPath(); g.arc(16, 2.5, 2.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = C.led;
    roundRect(g, 9, 14, 5, 5, 1.5); g.fill();
    roundRect(g, 18, 14, 5, 5, 1.5); g.fill();
    g.strokeStyle = C.dark;
    g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(12, 24.5); g.lineTo(20, 24.5); g.stroke();
  }
}

// ---------- dance styles ----------
const DANCES = {
  bounce(tp, φ, B, t, e, pulse) {
    const jump = 4 * φ * (1 - φ);
    tp.y = jump * (5 + 8 * e);
    tp.squash = (φ < 0.14 ? 0.16 * (1 - φ / 0.14) : 0) - 0.07 * jump;
    const left = B % 2 === 0;
    tp.armL = left ? 2.7 : 0.5;
    tp.armR = left ? 0.5 : 2.7;
    tp.faceY = -jump * 1.5;
    tp.mouth = 0.2 + e * 0.3;
    tp.smile = 1;
    tp.happy = e > 0.55 ? 1 : 0;
    tp.lookX = left ? 1.5 : -1.5;
  },

  groove(tp, φ, B, t, e) {
    const c = ((B % 2) + φ) / 2;
    const s = Math.sin(2 * Math.PI * c);
    tp.lean = 0.2 * s;
    tp.y = 1.6 * Math.abs(s);
    const nod = Math.max(0, 1 - φ * 4.5);
    tp.faceY = 3 * nod;
    tp.faceX = 2.5 * s;
    tp.headTilt = 0.13 * s;
    tp.bend = 0.05 * s;
    tp.armL = 0.55 + 0.35 * s;
    tp.armR = 0.55 - 0.35 * s;
    tp.footLY = -Math.max(0, s) * 2;
    tp.footRY = -Math.max(0, -s) * 2;
    tp.blink = 0.35;
    tp.smile = 0.6;
    tp.mouth = 0.1;
    tp.lookX = 2 * s;
  },

  rave(tp, φ, B, t, e, pulse) {
    const jump = 4 * φ * (1 - φ);
    tp.y = jump * (7 + 9 * e);
    tp.squash = (φ < 0.12 ? 0.18 * (1 - φ / 0.12) : 0) - 0.08 * jump;
    const pump = 2.65 + 0.35 * Math.cos(2 * Math.PI * φ);
    tp.armL = pump;
    tp.armR = pump;
    tp.mouth = 0.5;
    tp.happy = 1;
    if (B % 8 === 7) tp.lean = 2 * Math.PI * φ;
    tp.faceY = -jump * 2;
  },

  headbang(tp, φ, B, t, e, pulse) {
    const bang = φ < 0.32 ? Math.sin(Math.PI * φ / 0.32) : 0;
    tp.lean = 0.18 * bang;
    tp.bend = 0.3 * bang;      // the headbang comes from the waist now
    tp.headTilt = 0.28 * bang;
    tp.faceY = 5.5 * bang;
    tp.squash = 0.08 * bang;
    tp.armL = 2.75; tp.armR = 2.75;
    tp.blink = bang > 0.4 ? 1 : 0;
    tp.mouth = 0.45;
    tp.smile = 0.9;
    tp.y = 1.2 * Math.abs(Math.sin(Math.PI * φ));
  },

  shuffle(tp, φ, B, t, e) {
    const k = B % 4;
    const jump = 4 * φ * (1 - φ);
    tp.y = jump * 2.5;
    const slide = Math.sin(2 * Math.PI * (((B % 2) + φ) / 2));
    tp.footLX = 3 * slide;
    tp.footRX = -3 * slide;
    tp.footLY = -Math.max(0, slide) * 2.5;
    tp.footRY = -Math.max(0, -slide) * 2.5;
    tp.lean = 0.12 * slide;
    tp.faceX = 3 * slide;
    if (k === 0) { tp.armR = 2.45; tp.armL = 0.35; tp.blink = 0; }
    else if (k === 2) { tp.armL = 2.45; tp.armR = 0.35; }
    else { tp.armL = 0.7; tp.armR = 0.7; }
    tp.smile = 1;
    tp.mouth = 0.15;
    tp.lookX = 2.5 * slide;
  },

  sway(tp, φ, B, t, e) {
    const bar = ((B % 4) + φ) / 4;
    const s = Math.sin(2 * Math.PI * bar);
    tp.lean = 0.17 * s;
    tp.headTilt = 0.15 * s;
    tp.bend = 0.05 * Math.sin(2 * Math.PI * bar + 0.8);
    tp.faceX = 3 * s;
    tp.armL = 0.7 + 0.4 * s;
    tp.armR = 0.7 - 0.4 * s;
    tp.squash = 0.03 * Math.sin(4 * Math.PI * bar);
    tp.blink = 0.3;
    tp.smile = 0.8;
    tp.mouth = 0.08;
    tp.lookX = 2 * s;
    tp.footLY = -Math.max(0, s) * 1.2;
    tp.footRY = -Math.max(0, -s) * 1.2;
  },

  robot(tp, φ, B, t) {
    const step = B * 2 + (φ >= 0.5 ? 1 : 0);
    const r = (i) => hash1(step * 7 + i);
    const angles = [0.2, Math.PI / 2, Math.PI * 0.85, Math.PI / 3];
    tp.armL = angles[(r(1) * angles.length) | 0];
    tp.armR = angles[(r(2) * angles.length) | 0];
    tp.faceX = ((r(3) * 3) | 0) * 3 - 3;
    tp.lean = (((r(4) * 3) | 0) - 1) * 0.09;
    tp.lookX = tp.faceX;
    tp.mouth = 0.05;
    tp.smile = 0;
    tp.squash = r(5) > 0.7 ? 0.06 : 0;
    tp.y = r(6) > 0.8 ? 3 : 0;
  },
};

window.Character = Character;
window.drawTrayIcon = drawTrayIcon;
