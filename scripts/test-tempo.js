// Offline check of the tempo estimator: builds an onset envelope from a WAV
// and runs the same autocorrelation + prior scoring as audio-engine.js.
// Usage: node scripts/test-tempo.js <wav>
const fs = require('fs');

const buf = fs.readFileSync(process.argv[2]);
const sr = buf.readUInt32LE(24);
const dataLen = buf.readUInt32LE(40);
const n = Math.floor(dataLen / 2);
const samples = new Float32Array(n);
for (let i = 0; i < n; i++) samples[i] = buf.readInt16LE(44 + i * 2) / 32768;

// onset envelope at 100 Hz: positive energy difference between 10 ms frames
const rate = 100;
const hop = Math.floor(sr / rate);
const frames = Math.floor(n / hop);
const env = new Float32Array(frames);
let prevE = 0;
for (let f = 0; f < frames; f++) {
  let e = 0;
  for (let i = f * hop; i < (f + 1) * hop; i++) e += samples[i] * samples[i];
  env[f] = Math.max(0, e - prevE);
  prevE = e;
}

// detrend with 0.5 s moving average (same as engine)
const w = 50;
const g = new Float32Array(frames);
let acc = 0;
for (let i = 0; i < frames; i++) {
  acc += env[i];
  if (i >= w) acc -= env[i - w];
  g[i] = Math.max(0, env[i] - acc / Math.min(i + 1, w));
}

// autocorrelation scoring (same as engine)
const minLag = 33, maxLag = 100;
let best = minLag, bestScore = -1;
for (let lag = minLag; lag <= maxLag; lag++) {
  let r = 0, m = 0;
  for (let i = lag; i < frames; i++) { r += g[i] * g[i - lag]; m++; }
  r = m > 0 ? r / m : 0;
  const lag2 = lag * 2;
  if (lag2 < frames - 10) {
    let r2 = 0, m2 = 0;
    for (let i = lag2; i < frames; i++) { r2 += g[i] * g[i - lag2]; m2++; }
    r += 0.5 * (m2 > 0 ? r2 / m2 : 0);
  }
  const bpm = 6000 / lag;
  const prior = Math.exp(-Math.pow(Math.log(bpm / 120) / 0.5, 2));
  const score = r * (0.6 + 0.4 * prior);
  if (score > bestScore) { bestScore = score; best = lag; }
}
console.log(`estimated BPM: ${(6000 / best).toFixed(1)} (lag ${best})`);
