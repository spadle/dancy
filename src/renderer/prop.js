/*
 * Dancy props: plant pot, light stand, beach ball, boombox, cookie jar.
 * Each prop lives in its own tiny transparent window, draggable and
 * right-clickable like the character. Rendering is low-rate (12 fps).
 */

const TYPE = new URLSearchParams(location.search).get('type') || 'plant';
const canvas = document.getElementById('stage');
const g = canvas.getContext('2d');
const dpr = window.devicePixelRatio || 1;

let W = 0, H = 0;
function fit() {
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
}
window.addEventListener('resize', fit);
fit();

let state = { stage: 0, progress: 0, on: false };
let t = 0;

let drops = [];
let sparkles = [];
let lastStage = -1;

// ball
let ballAngle = 0;
let ballVx = 0;

// cookies
let cookieCount = 3;
let lidAnim = 0;
let crumbs = [];
let respawnTimer = 40;

// boombox music
let musicCtx = null;
let musicTimer = null;
let musicNextTime = 0;
let musicBeat = 0;
let lastKickAt = -10;
const MUSIC_BPM = 118;

window.dancy.on('prop-state', (s) => {
  if (TYPE === 'plant' && lastStage >= 0 && s.stage > lastStage) spawnSparkles();
  if (TYPE === 'plant') lastStage = s.stage;
  const wasOn = state.on;
  state = { ...state, ...s };
  if (TYPE === 'boombox') {
    if (state.on && !wasOn) startMusic();
    if (!state.on && wasOn) stopMusic();
  }
});

window.dancy.on('water', (opts) => {
  // the pour comes in from the side the character is standing on
  const from = (opts && opts.from) || 0; // +1: character on the left, pouring rightward
  for (let i = 0; i < 26; i++) {
    drops.push({
      x: W * 0.5 - from * W * 0.12 + (Math.random() - 0.5) * W * 0.3,
      y: -14 - Math.random() * 26,
      vx: from * (14 + Math.random() * 14),
      vy: 55 + Math.random() * 35,
      delay: Math.random() * 1.8,
    });
  }
});

window.dancy.on('ball-motion', ({ vx }) => {
  ballVx = vx;
});

window.dancy.on('munch', () => {
  lidAnim = 1.2;
  setTimeout(() => {
    if (cookieCount > 0) cookieCount--;
    for (let i = 0; i < 6; i++) {
      crumbs.push({
        x: W / 2 + (Math.random() - 0.5) * 16,
        y: H * 0.45,
        vx: (Math.random() - 0.5) * 30,
        vy: -20 - Math.random() * 20,
        age: 0, life: 0.9,
      });
    }
  }, 500);
});

function spawnSparkles() {
  for (let i = 0; i < 10; i++) {
    sparkles.push({
      x: W * 0.5 + (Math.random() - 0.5) * W * 0.7,
      y: H * 0.35 + (Math.random() - 0.5) * H * 0.4,
      age: 0,
      life: 0.8 + Math.random() * 0.6,
    });
  }
}

function groundShadow(cx, cy, rx) {
  g.fillStyle = 'rgba(20,16,28,0.2)';
  g.beginPath();
  g.ellipse(cx, cy, rx, rx * 0.16, 0, 0, Math.PI * 2);
  g.fill();
}

// ---------- plant ----------
function drawPlant() {
  const u = W / 76;
  const potTop = H - 34 * u;
  const cx = W / 2;

  groundShadow(cx, H - 3 * u, 26 * u);

  const stageF = Math.min(5, state.stage + (state.progress * 6 - state.stage));
  const sway = Math.sin(t * 0.9) * 0.05;
  drawGreens(cx, potTop + 2 * u, u, stageF, sway);

  const pw = 44 * u, ph = 28 * u;
  const grad = g.createLinearGradient(cx - pw / 2, potTop, cx + pw / 2, potTop);
  grad.addColorStop(0, '#b96a3e');
  grad.addColorStop(0.35, '#d0784a');
  grad.addColorStop(1, '#9c5128');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(cx - pw / 2, potTop);
  g.lineTo(cx + pw / 2, potTop);
  g.lineTo(cx + pw * 0.36, potTop + ph);
  g.lineTo(cx - pw * 0.36, potTop + ph);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(90,45,15,0.5)';
  g.lineWidth = 1.2;
  g.stroke();
  // rim
  g.fillStyle = '#dd8757';
  const rw = pw * 1.12, rh = 7 * u;
  g.beginPath();
  g.moveTo(cx - rw / 2, potTop - rh);
  g.lineTo(cx + rw / 2, potTop - rh);
  g.lineTo(cx + rw / 2 - 2 * u, potTop);
  g.lineTo(cx - rw / 2 + 2 * u, potTop);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(90,45,15,0.5)';
  g.stroke();
  // soil
  g.fillStyle = '#5d4230';
  g.beginPath();
  g.ellipse(cx, potTop - rh / 2, rw / 2 - 3 * u, 2.6 * u, 0, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = 'rgba(110,180,255,0.85)';
  for (const d of drops) {
    if (d.delay > 0) continue;
    g.beginPath();
    g.ellipse(d.x, d.y, 1.4 * u, 2.2 * u, 0, 0, Math.PI * 2);
    g.fill();
  }

  for (const s of sparkles) {
    const a = Math.max(0, 1 - s.age / s.life);
    g.globalAlpha = a;
    g.fillStyle = '#ffe08a';
    g.font = `${Math.round(8 * u)}px "Segoe UI", sans-serif`;
    g.textAlign = 'center';
    g.fillText('✦', s.x, s.y);
  }
  g.globalAlpha = 1;
}

function drawGreens(cx, soilY, u, stageF, sway) {
  if (stageF <= 0.05) return;
  g.save();
  g.translate(cx, soilY - 4 * u);
  g.rotate(sway);

  const growth = Math.min(1, stageF / 5);
  const stemH = (6 + 40 * growth) * u;

  g.strokeStyle = '#4e8c3f';
  g.lineWidth = Math.max(1.5, 2.6 * u * (0.5 + growth * 0.5));
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(sway * 40 * u, -stemH * 0.6, sway * 60 * u, -stemH);
  g.stroke();

  const leafCount = Math.min(6, Math.floor(stageF * 1.6));
  for (let i = 0; i < leafCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const hFrac = 0.25 + (i / 6) * 0.6;
    const ly = -stemH * hFrac;
    const lx = sway * 50 * u * hFrac;
    const size = (7 + 6 * growth) * u * (1 - i * 0.08);
    g.fillStyle = i % 2 ? '#66a852' : '#579646';
    g.save();
    g.translate(lx, ly);
    g.rotate(side * (0.9 + Math.sin(t * 0.9 + i) * 0.06));
    g.beginPath();
    g.ellipse(side * size * 0.55, 0, size * 0.62, size * 0.3, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(50,90,40,0.4)';
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(side * size * 1.05, 0);
    g.stroke();
    g.restore();
  }

  if (stageF >= 4.2) {
    const bloom = Math.min(1, (stageF - 4.2) / 0.8);
    const fx = sway * 60 * u;
    const fy = -stemH;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + t * 0.15;
      g.fillStyle = '#ff9fb5';
      g.beginPath();
      g.ellipse(fx + Math.cos(a) * 4.5 * u * bloom, fy + Math.sin(a) * 4.5 * u * bloom,
        3.4 * u * bloom, 2.2 * u * bloom, a, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#ffd166';
    g.beginPath();
    g.arc(fx, fy, 2.6 * u * bloom, 0, Math.PI * 2);
    g.fill();
    if (bloom > 0.6) {
      g.fillStyle = '#f79ab0';
      g.beginPath();
      g.arc(-10 * u, -stemH * 0.55, 2.4 * u, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.restore();
}

// ---------- lamp ----------
function drawLamp() {
  const u = W / 64;
  const cx = W / 2;
  const baseY = H - 6 * u;

  groundShadow(cx, H - 3 * u, 20 * u);

  const headX = cx - 8 * u;
  const headY = 22 * u;

  if (state.on) {
    const flicker = 0.92 + Math.sin(t * 40) * 0.008 + Math.sin(t * 7) * 0.02;
    const coneGrad = g.createLinearGradient(headX, headY, headX - 14 * u, baseY);
    coneGrad.addColorStop(0, `rgba(255, 226, 150, ${0.4 * flicker})`);
    coneGrad.addColorStop(1, 'rgba(255, 226, 150, 0)');
    g.fillStyle = coneGrad;
    g.beginPath();
    g.moveTo(headX - 5 * u, headY + 3 * u);
    g.lineTo(headX + 7 * u, headY + 2 * u);
    g.lineTo(headX + 8 * u, baseY);
    g.lineTo(headX - 26 * u, baseY);
    g.closePath();
    g.fill();
    g.fillStyle = `rgba(255, 226, 150, ${0.22 * flicker})`;
    g.beginPath();
    g.ellipse(headX - 9 * u, baseY, 20 * u, 3.5 * u, 0, 0, Math.PI * 2);
    g.fill();
  }

  g.fillStyle = '#6b6470';
  g.beginPath();
  g.ellipse(cx + 4 * u, baseY, 13 * u, 3.4 * u, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#847c8c';
  g.lineWidth = 3 * u;
  g.beginPath();
  g.moveTo(cx + 4 * u, baseY);
  g.quadraticCurveTo(cx + 6 * u, H * 0.45, cx + 2 * u, 26 * u);
  g.quadraticCurveTo(cx, 22 * u, headX + 4 * u, headY - u);
  g.stroke();

  g.save();
  g.translate(headX, headY);
  g.rotate(-0.5);
  const shadeGrad = g.createLinearGradient(0, -8 * u, 0, 6 * u);
  shadeGrad.addColorStop(0, '#e5c9a8');
  shadeGrad.addColorStop(1, '#c9a87f');
  g.fillStyle = shadeGrad;
  g.beginPath();
  g.moveTo(-7 * u, 5 * u);
  g.lineTo(-4.5 * u, -7 * u);
  g.lineTo(4.5 * u, -7 * u);
  g.lineTo(7 * u, 5 * u);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(90,70,45,0.4)';
  g.lineWidth = 1;
  g.stroke();
  if (state.on) {
    g.fillStyle = 'rgba(255,235,170,0.95)';
    g.beginPath();
    g.ellipse(0, 5.5 * u, 6.2 * u, 2 * u, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();

  g.fillStyle = state.on ? '#ffd166' : '#4e4653';
  g.beginPath();
  g.arc(cx + 8 * u, H * 0.6, 2 * u, 0, Math.PI * 2);
  g.fill();
}

// ---------- beach ball ----------
function drawBall() {
  const cx = W / 2, cy = H / 2;
  const r = W * 0.42;
  groundShadow(cx, H - 2, r * 0.9);

  g.save();
  g.translate(cx, cy);
  g.rotate(ballAngle);
  const colors = ['#ff6b6b', '#ffffff', '#4dabf7', '#ffffff', '#ffd43b', '#ffffff'];
  for (let i = 0; i < 6; i++) {
    g.fillStyle = colors[i];
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, r, (i / 6) * Math.PI * 2, ((i + 1) / 6) * Math.PI * 2);
    g.closePath();
    g.fill();
  }
  // polar caps
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(0, 0, r * 0.22, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.18)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.stroke();
  g.restore();

  // fixed highlight (stays up-left regardless of spin)
  const hl = g.createRadialGradient(cx - r * 0.4, cy - r * 0.45, 1, cx - r * 0.4, cy - r * 0.45, r * 0.5);
  hl.addColorStop(0, 'rgba(255,255,255,0.65)');
  hl.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = hl;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fill();
}

// ---------- boombox ----------
function drawBoombox() {
  const u = W / 88;
  const cx = W / 2;
  const bodyW = 78 * u, bodyH = 42 * u;
  const bx = cx - bodyW / 2, by = H - bodyH - 4 * u;

  groundShadow(cx, H - 2 * u, 36 * u);

  // kick pulse for the speaker cones
  const sincePulse = musicCtx ? musicCtx.currentTime - lastKickAt : 10;
  const pulse = state.on ? Math.max(0, 1 - sincePulse * 5) : 0;

  // handle
  g.strokeStyle = '#4e4653';
  g.lineWidth = 3.5 * u;
  g.beginPath();
  g.moveTo(bx + 10 * u, by + 2 * u);
  g.quadraticCurveTo(cx, by - 16 * u, bx + bodyW - 10 * u, by + 2 * u);
  g.stroke();

  // body
  const grad = g.createLinearGradient(cx, by, cx, by + bodyH);
  grad.addColorStop(0, '#8d84e8');
  grad.addColorStop(1, '#6459c9');
  g.fillStyle = grad;
  rr(bx, by, bodyW, bodyH, 6 * u);
  g.fill();
  g.strokeStyle = 'rgba(40,30,80,0.5)';
  g.lineWidth = 1.4;
  g.stroke();

  // speakers
  for (const side of [-1, 1]) {
    const sx = cx + side * 26 * u;
    const sy = by + bodyH / 2 + 3 * u;
    const sr = (13 + pulse * 1.6) * u;
    g.fillStyle = '#332e4e';
    g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#4c4670';
    g.beginPath(); g.arc(sx, sy, sr * 0.62, 0, Math.PI * 2); g.fill();
    g.fillStyle = state.on ? '#c0b9ff' : '#6c6591';
    g.beginPath(); g.arc(sx, sy, sr * 0.24, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.15)';
    g.lineWidth = 1;
    g.beginPath(); g.arc(sx, sy, sr * 0.82, 0, Math.PI * 2); g.stroke();
  }

  // cassette deck + buttons
  g.fillStyle = '#c9c4f2';
  rr(cx - 12 * u, by + 6 * u, 24 * u, 11 * u, 2 * u);
  g.fill();
  g.fillStyle = '#332e4e';
  g.beginPath(); g.arc(cx - 5 * u, by + 11.5 * u, 2.2 * u, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(cx + 5 * u, by + 11.5 * u, 2.2 * u, 0, Math.PI * 2); g.fill();
  // spinning reels when on
  if (state.on) {
    for (const rx of [cx - 5 * u, cx + 5 * u]) {
      g.strokeStyle = '#c9c4f2';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(rx, by + 11.5 * u);
      g.lineTo(rx + Math.cos(t * 6) * 2 * u, by + 11.5 * u + Math.sin(t * 6) * 2 * u);
      g.stroke();
    }
  }
  g.fillStyle = state.on ? '#7bf1a8' : '#a39ccf';
  rr(cx - 10 * u, by + 21 * u, 6 * u, 3.4 * u, 1.5 * u); g.fill();
  g.fillStyle = '#a39ccf';
  rr(cx - 2 * u, by + 21 * u, 6 * u, 3.4 * u, 1.5 * u); g.fill();
  rr(cx + 6 * u, by + 21 * u, 6 * u, 3.4 * u, 1.5 * u); g.fill();

  // little notes when playing
  if (state.on && Math.random() < 0.06) {
    sparkles.push({ x: bx + Math.random() * bodyW, y: by - 6 * u, age: 0, life: 1.2, note: true });
  }
  for (const s of sparkles) {
    const a = Math.max(0, 1 - s.age / s.life);
    g.globalAlpha = a;
    g.fillStyle = '#d3ccff';
    g.font = `${Math.round(9 * u)}px "Segoe UI", sans-serif`;
    g.textAlign = 'center';
    g.fillText(s.note ? '♪' : '✦', s.x, s.y - s.age * 18 * u);
  }
  g.globalAlpha = 1;
}

// simple synthesized groove so Dancy has something to dance to
function startMusic() {
  if (musicCtx) return;
  musicCtx = new AudioContext();
  musicNextTime = musicCtx.currentTime + 0.1;
  musicBeat = 0;
  musicTimer = setInterval(scheduleMusic, 120);
}

function stopMusic() {
  clearInterval(musicTimer);
  musicTimer = null;
  if (musicCtx) { musicCtx.close().catch(() => {}); musicCtx = null; }
}

function scheduleMusic() {
  if (!musicCtx) return;
  const eighth = 60 / MUSIC_BPM / 2;
  while (musicNextTime < musicCtx.currentTime + 0.45) {
    scheduleStep(musicNextTime, musicBeat);
    musicNextTime += eighth;
    musicBeat++;
  }
}

function scheduleStep(when, i8) {
  const ctx = musicCtx;
  const onBeat = i8 % 2 === 0;
  const beat = Math.floor(i8 / 2);

  if (onBeat) {
    // kick
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(140, when);
    osc.frequency.exponentialRampToValueAtTime(48, when + 0.09);
    gain.gain.setValueAtTime(0.5, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + 0.16);
    osc.connect(gain).connect(ctx.destination);
    osc.start(when); osc.stop(when + 0.18);
    if (when >= ctx.currentTime) lastKickAt = when;
    // snare on 2 & 4
    if (beat % 4 === 1 || beat % 4 === 3) {
      const len = 0.1;
      const buf = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / data.length * 8);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const sg = ctx.createGain();
      sg.gain.value = 0.22;
      src.connect(sg).connect(ctx.destination);
      src.start(when);
    }
    // bass line
    const notes = [55, 55, 65.4, 49];
    const bosc = ctx.createOscillator();
    bosc.type = 'square';
    bosc.frequency.value = notes[Math.floor(beat / 4) % 4];
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.09, when);
    bg.gain.exponentialRampToValueAtTime(0.001, when + 0.4);
    bosc.connect(bg).connect(ctx.destination);
    bosc.start(when); bosc.stop(when + 0.42);
  } else {
    // hats
    const len = 0.03;
    const buf = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / data.length * 12);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hg = ctx.createGain();
    hg.gain.value = 0.08;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6000;
    src.connect(hp).connect(hg).connect(ctx.destination);
    src.start(when);
  }
}

// ---------- cookie jar ----------
function drawCookies() {
  const u = W / 56;
  const cx = W / 2;
  const jarW = 40 * u, jarH = 34 * u;
  const jx = cx - jarW / 2, jy = H - jarH - 4 * u;

  groundShadow(cx, H - 2 * u, 22 * u);

  // jar glass
  const grad = g.createLinearGradient(jx, jy, jx + jarW, jy);
  grad.addColorStop(0, 'rgba(200,225,240,0.75)');
  grad.addColorStop(0.5, 'rgba(230,245,252,0.55)');
  grad.addColorStop(1, 'rgba(180,210,228,0.75)');
  g.fillStyle = grad;
  rr(jx, jy, jarW, jarH, 7 * u);
  g.fill();
  g.strokeStyle = 'rgba(110,140,160,0.7)';
  g.lineWidth = 1.4;
  g.stroke();

  // cookies inside
  for (let i = 0; i < cookieCount; i++) {
    const px = cx + (i - 1) * 11 * u + (i % 2) * 3 * u;
    const py = jy + jarH - 9 * u - (i > 1 ? 7 * u : 0);
    g.fillStyle = '#d8a05e';
    g.beginPath();
    g.arc(px, py, 6.5 * u, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(140,90,40,0.5)';
    g.lineWidth = 1;
    g.stroke();
    g.fillStyle = '#7a4a26';
    for (const [dx, dy] of [[-2, -1.4], [1.8, 0.6], [-0.3, 2.4]]) {
      g.beginPath();
      g.arc(px + dx * u, py + dy * u, 1.2 * u, 0, Math.PI * 2);
      g.fill();
    }
  }

  // glass shine
  g.strokeStyle = 'rgba(255,255,255,0.7)';
  g.lineWidth = 2 * u;
  g.beginPath();
  g.moveTo(jx + 5 * u, jy + 6 * u);
  g.quadraticCurveTo(jx + 4 * u, jy + jarH * 0.5, jx + 6 * u, jy + jarH - 6 * u);
  g.stroke();

  // lid (tilts when Dancy grabs a cookie)
  const lift = Math.sin(Math.min(1, lidAnim) * Math.PI) * 8 * u;
  const tilt = Math.sin(Math.min(1, lidAnim) * Math.PI) * 0.3;
  g.save();
  g.translate(cx, jy - 1 * u - lift);
  g.rotate(tilt);
  g.fillStyle = '#e2688a';
  rr(-jarW / 2 - 2 * u, -4 * u, jarW + 4 * u, 6 * u, 3 * u);
  g.fill();
  g.strokeStyle = 'rgba(140,50,80,0.5)';
  g.lineWidth = 1.2;
  g.stroke();
  g.fillStyle = '#c9536f';
  g.beginPath();
  g.arc(0, -5 * u, 3 * u, 0, Math.PI * 2);
  g.fill();
  g.restore();

  // crumbs
  g.fillStyle = '#a9754b';
  for (const c of crumbs) {
    const a = Math.max(0, 1 - c.age / c.life);
    g.globalAlpha = a;
    g.beginPath();
    g.arc(c.x, c.y, 1.3 * u, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

// ---------- basketball hoop ----------
let goalTimer = 0;

window.dancy.on('goal', () => {
  goalTimer = 2.2;
  playFanfare();
});

function drawHoop() {
  const u = W / 100;
  // rim protrudes from the FRONT (right face) of the backboard, court-side
  const rimCX = 74 * u, rimCY = 50 * u; // must match RIM_OFF in main.js
  const bbX = 22 * u, bbY = 10 * u, bbW = 40 * u, bbH = 46 * u;

  groundShadow(40 * u, H - 2 * u, 32 * u);

  // pole + base + arm up to the backboard's back
  g.strokeStyle = '#5a616e';
  g.lineWidth = 6 * u;
  g.beginPath();
  g.moveTo(12 * u, H - 4 * u);
  g.lineTo(12 * u, 26 * u);
  g.quadraticCurveTo(12 * u, 20 * u, 18 * u, 20 * u);
  g.lineTo(bbX + 2 * u, 20 * u);
  g.stroke();
  g.fillStyle = '#4a5058';
  rr(2 * u, H - 8 * u, 22 * u, 6 * u, 2 * u);
  g.fill();

  // backboard (portrait, pole side)
  const flash = goalTimer > 0 ? 0.5 + Math.sin(t * 20) * 0.15 : 0;
  g.fillStyle = 'rgba(240,244,248,0.95)';
  rr(bbX, bbY, bbW, bbH, 3 * u);
  g.fill();
  g.strokeStyle = goalTimer > 0 ? `rgba(230,60,60,${0.8 + flash * 0.2})` : '#8b95a3';
  g.lineWidth = 2 * u;
  g.stroke();
  // shooter square, low on the board just above rim height
  g.strokeStyle = '#c04a3e';
  g.lineWidth = 1.6 * u;
  g.strokeRect(bbX + bbW - 16 * u, rimCY - 16 * u, 13 * u, 13 * u);

  // GOAL! on the backboard
  if (goalTimer > 0) {
    g.save();
    g.globalAlpha = Math.min(1, goalTimer / 0.3);
    g.fillStyle = '#e03c3c';
    g.font = `bold ${Math.round(12 * u)}px "Segoe UI", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = 'rgba(224,60,60,0.7)';
    g.shadowBlur = 6 * u;
    g.fillText('GOAL!', bbX + bbW / 2, bbY + 12 * u + Math.sin(t * 14) * 1.2 * u);
    g.restore();
  }

  // bracket from the board's front face out to the rim
  g.strokeStyle = '#b8502a';
  g.lineWidth = 2.4 * u;
  g.beginPath();
  g.moveTo(bbX + bbW, rimCY - 1.5 * u);
  g.lineTo(rimCX - 11 * u, rimCY);
  g.stroke();

  // rim: side-view ellipse hanging in front of the board
  g.strokeStyle = goalTimer > 0 ? '#ff8438' : '#e8622e';
  g.lineWidth = 3 * u;
  g.beginPath();
  g.ellipse(rimCX, rimCY, 12 * u, 2.6 * u, 0, 0, Math.PI * 2);
  g.stroke();

  // net hanging from the rim (criss-cross, tapering)
  g.strokeStyle = 'rgba(235,238,242,0.85)';
  g.lineWidth = 1 * u;
  const netTop = rimCY + 2.4 * u, netBot = rimCY + 20 * u;
  for (let i = 0; i <= 4; i++) {
    const fx = rimCX - 11 * u + i * 5.5 * u;
    const bx2 = rimCX - 6.5 * u + i * 3.25 * u;
    g.beginPath();
    g.moveTo(fx, netTop);
    g.quadraticCurveTo((fx + bx2) / 2 + 1.5 * u, (netTop + netBot) / 2, bx2, netBot);
    g.stroke();
    const fx2 = rimCX + 11 * u - i * 5.5 * u;
    const bx3 = rimCX + 6.5 * u - i * 3.25 * u;
    g.beginPath();
    g.moveTo(fx2, netTop);
    g.quadraticCurveTo((fx2 + bx3) / 2 - 1.5 * u, (netTop + netBot) / 2, bx3, netBot);
    g.stroke();
  }
}

// ---------- basketball ----------
function drawBBall() {
  const cx = W / 2, cy = H / 2;
  const r = W * 0.44;
  g.save();
  g.translate(cx, cy);
  g.rotate(ballAngle);
  const grad = g.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.2, 0, 0, r);
  grad.addColorStop(0, '#f09045');
  grad.addColorStop(1, '#cf6a24');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#5f3416';
  g.lineWidth = 1.4;
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.stroke();
  g.beginPath(); g.moveTo(0, -r); g.lineTo(0, r); g.stroke();
  g.beginPath(); g.arc(-r * 1.15, 0, r * 0.85, -Math.PI * 0.32, Math.PI * 0.32); g.stroke();
  g.beginPath(); g.arc(r * 1.15, 0, r * 0.85, Math.PI * 0.68, Math.PI * 1.32); g.stroke();
  g.restore();
}

// a quick brass fanfare for goals
function playFanfare() {
  try {
    const ctx = new AudioContext();
    const notes = [
      { f: 392, t: 0, d: 0.14 }, { f: 392, t: 0.16, d: 0.14 }, { f: 392, t: 0.32, d: 0.14 },
      { f: 523.25, t: 0.5, d: 0.55 },
    ];
    for (const n of notes) {
      for (const detune of [0, 4]) {
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.value = n.f;
        osc.detune.value = detune;
        const gain = ctx.createGain();
        const t0 = ctx.currentTime + n.t;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(0.16, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + n.d);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + n.d + 0.05);
      }
    }
    setTimeout(() => ctx.close().catch(() => {}), 1800);
  } catch (_) { /* no audio available */ }
}

// ---------- park bench ----------
function drawBench() {
  const u = W / 124;
  const cx = W / 2;
  const seatY = H * 0.42;
  const wood = g.createLinearGradient(0, seatY, 0, seatY + 8 * u);
  wood.addColorStop(0, '#b58453');
  wood.addColorStop(1, '#8f6238');

  groundShadow(cx, H - 2 * u, 52 * u);

  // legs (cast iron)
  g.strokeStyle = '#4a4448';
  g.lineWidth = 4 * u;
  for (const side of [-1, 1]) {
    const lx = cx + side * 46 * u;
    g.beginPath();
    g.moveTo(lx, seatY + 4 * u);
    g.lineTo(lx, H - 4 * u);
    g.stroke();
    g.beginPath();
    g.moveTo(lx - 6 * u, H - 4 * u);
    g.lineTo(lx + 6 * u, H - 4 * u);
    g.stroke();
  }

  // backrest slats
  for (let i = 0; i < 2; i++) {
    g.fillStyle = wood;
    rr(cx - 52 * u, seatY - (16 - i * 7) * u, 104 * u, 5 * u, 2 * u);
    g.fill();
    g.strokeStyle = 'rgba(90,55,25,0.5)';
    g.lineWidth = 1;
    g.stroke();
  }
  // backrest posts
  g.strokeStyle = '#4a4448';
  g.lineWidth = 3 * u;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(cx + side * 46 * u, seatY - 18 * u);
    g.lineTo(cx + side * 46 * u, seatY + 4 * u);
    g.stroke();
  }
  // seat slats
  for (let i = 0; i < 2; i++) {
    g.fillStyle = wood;
    rr(cx - 54 * u, seatY + i * 6 * u, 108 * u, 5 * u, 2 * u);
    g.fill();
    g.strokeStyle = 'rgba(90,55,25,0.5)';
    g.lineWidth = 1;
    g.stroke();
  }
}

// ---------- stray cat passing through ----------
const STRAY_DIR = Number(new URLSearchParams(location.search).get('dir') || 1);
function drawStray() {
  const u = W / 62;
  const cx = W / 2, groundY = H - 4 * u;
  const ph = t * 4.2;

  g.save();
  g.translate(cx, 0);
  g.scale(STRAY_DIR, 1); // face the walking direction
  g.translate(-cx, 0);

  // shadow
  g.fillStyle = 'rgba(20,16,28,0.18)';
  g.beginPath();
  g.ellipse(cx, groundY + 2 * u, 20 * u, 2.6 * u, 0, 0, Math.PI * 2);
  g.fill();

  // trotting legs
  g.strokeStyle = '#d98b3f';
  g.lineWidth = 3 * u;
  g.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const phase = ph * Math.PI * 2 + i * Math.PI * 0.55;
    const lx = cx - 10 * u + i * 7 * u;
    const lift = Math.max(0, Math.sin(phase)) * 3 * u;
    const swing = Math.cos(phase) * 2.4 * u;
    g.beginPath();
    g.moveTo(lx, groundY - 9 * u);
    g.lineTo(lx + swing, groundY - lift);
    g.stroke();
  }

  // body
  const bob = Math.abs(Math.sin(ph * Math.PI * 2)) * 1.2 * u;
  g.fillStyle = '#e39a4d';
  g.beginPath();
  g.ellipse(cx, groundY - 12 * u - bob, 15 * u, 7.5 * u, 0, 0, Math.PI * 2);
  g.fill();
  // stripes
  g.strokeStyle = '#c47a2e';
  g.lineWidth = 1.6 * u;
  for (let i = -1; i <= 1; i++) {
    g.beginPath();
    g.arc(cx + i * 5 * u, groundY - 16 * u - bob, 4 * u, Math.PI * 0.15, Math.PI * 0.85);
    g.stroke();
  }
  // tail (upright, flicking)
  g.strokeStyle = '#e39a4d';
  g.lineWidth = 2.6 * u;
  g.beginPath();
  g.moveTo(cx - 14 * u, groundY - 15 * u - bob);
  g.quadraticCurveTo(cx - 20 * u, groundY - 26 * u, cx - 17 * u + Math.sin(t * 3) * 2 * u, groundY - 30 * u - bob);
  g.stroke();
  // head
  const hx = cx + 15 * u, hy = groundY - 17 * u - bob;
  g.fillStyle = '#e39a4d';
  g.beginPath();
  g.arc(hx, hy, 6.5 * u, 0, Math.PI * 2);
  g.fill();
  // ears
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(hx + s * 4.5 * u, hy - 4 * u);
    g.lineTo(hx + s * 6.5 * u, hy - 9 * u);
    g.lineTo(hx + s * 1 * u, hy - 6 * u);
    g.closePath();
    g.fill();
  }
  // face (side-ish)
  g.fillStyle = '#3b332c';
  g.beginPath(); g.arc(hx + 2.5 * u, hy - 1 * u, 1 * u, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#e88a9c';
  g.beginPath();
  g.moveTo(hx + 5.5 * u, hy + 1 * u);
  g.lineTo(hx + 7 * u, hy + 1.8 * u);
  g.lineTo(hx + 5.5 * u, hy + 2.6 * u);
  g.closePath();
  g.fill();
  g.restore();
}

function rr(x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// ---------- loop ----------
let last = performance.now();
setInterval(() => {
  const now = performance.now();
  const dt = Math.min(0.2, (now - last) / 1000);
  last = now;
  t += dt;

  for (const d of drops) {
    if (d.delay > 0) { d.delay -= dt; continue; }
    d.x += (d.vx || 0) * dt;
    d.y += d.vy * dt;
  }
  drops = drops.filter((d) => d.y < H * 0.72);
  for (const s of sparkles) s.age += dt;
  sparkles = sparkles.filter((s) => s.age < s.life);
  for (const c of crumbs) {
    c.age += dt;
    c.vy += 160 * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
  }
  crumbs = crumbs.filter((c) => c.age < c.life);
  if (lidAnim > 0) lidAnim -= dt * 1.2;
  if (TYPE === 'cookies' && cookieCount < 3) {
    respawnTimer -= dt;
    if (respawnTimer <= 0) { cookieCount++; respawnTimer = 40; }
  }
  // ball spin from horizontal velocity
  if ((TYPE === 'ball' || TYPE === 'bball' || TYPE === 'bball2') && Math.abs(ballVx) > 0.5) {
    ballAngle += (ballVx / (W * 0.42)) * dt;
  }
  if (goalTimer > 0) goalTimer -= dt;

  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  if (TYPE === 'plant') drawPlant();
  else if (TYPE === 'lamp') drawLamp();
  else if (TYPE === 'ball') drawBall();
  else if (TYPE === 'boombox') drawBoombox();
  else if (TYPE === 'bench') drawBench();
  else if (TYPE === 'stray') drawStray();
  else if (TYPE === 'hoop') drawHoop();
  else if (TYPE === 'bball' || TYPE === 'bball2') drawBBall();
  else drawCookies();
}, 83);

// ---------- interaction ----------
let ignoring = false;
let dragCandidate = null;
let dragging = false;

function setIgnore(v) {
  if (ignoring !== v) {
    ignoring = v;
    window.dancy.send('set-ignore', v);
  }
}

function hitTest(x, y) {
  if (TYPE === 'ball') {
    const dx = x - W / 2, dy = y - H / 2;
    return dx * dx + dy * dy < (W * 0.46) * (W * 0.46);
  }
  return y > H * 0.15 && x > W * 0.06 && x < W * 0.94;
}

canvas.addEventListener('pointermove', (e) => {
  const hit = hitTest(e.clientX, e.clientY);
  if (!dragging && !dragCandidate) setIgnore(!hit);
  canvas.style.cursor = hit ? 'grab' : 'default';
  if (dragCandidate && !dragging) {
    const dx = e.screenX - dragCandidate.x;
    const dy = e.screenY - dragCandidate.y;
    if (dx * dx + dy * dy > 16) {
      dragging = true;
      canvas.style.cursor = 'grabbing';
      window.dancy.send('drag-start');
    }
  }
});

canvas.addEventListener('pointerdown', (e) => {
  if (e.button === 0 && hitTest(e.clientX, e.clientY)) {
    dragCandidate = { x: e.screenX, y: e.screenY };
    canvas.setPointerCapture(e.pointerId);
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (e.button === 0) {
    if (dragging) {
      window.dancy.send('drag-end');
      dragging = false;
      canvas.style.cursor = 'grab';
    }
    dragCandidate = null;
  }
});

window.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  window.dancy.send('context-menu');
});

document.addEventListener('mouseleave', () => {
  if (!dragging) setIgnore(true);
});

if (TYPE !== 'stray') {
  // the stray cat is scenery: permanently click-through, no interaction
  ignoring = true;
  window.dancy.send('set-ignore', true);
  window.dancy.send('prop-ready', TYPE);
}
console.log(`prop ${TYPE} up`);
