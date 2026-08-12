// Generates a 24 s, 120 BPM test track (kick + snare + hats) as a 16-bit WAV.
// Usage: node scripts/make-test-beat.js [outPath] [bpm]
const fs = require('fs');
const path = require('path');

const out = process.argv[2] || path.join(__dirname, 'test-beat-120.wav');
const bpm = Number(process.argv[3]) || 120;

const SR = 44100;
const secs = 24;
const n = SR * secs;
const samples = new Float32Array(n);
const beat = 60 / bpm;

function addKick(t0) {
  const dur = 0.18;
  for (let i = 0; i < dur * SR; i++) {
    const t = i / SR;
    const idx = Math.floor((t0 + t) * SR);
    if (idx >= n) break;
    const freq = 120 * Math.exp(-t * 18) + 45;
    samples[idx] += Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 22) * 0.9;
  }
}
function addSnare(t0) {
  const dur = 0.12;
  for (let i = 0; i < dur * SR; i++) {
    const t = i / SR;
    const idx = Math.floor((t0 + t) * SR);
    if (idx >= n) break;
    samples[idx] += (Math.random() * 2 - 1) * Math.exp(-t * 30) * 0.4
      + Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 40) * 0.3;
  }
}
function addHat(t0) {
  const dur = 0.04;
  for (let i = 0; i < dur * SR; i++) {
    const t = i / SR;
    const idx = Math.floor((t0 + t) * SR);
    if (idx >= n) break;
    samples[idx] += (Math.random() * 2 - 1) * Math.exp(-t * 90) * 0.18;
  }
}

let b = 0;
for (let t = 0.1; t < secs - 0.5; t += beat, b++) {
  addKick(t);
  if (b % 2 === 1) addSnare(t);
  addHat(t + beat / 2);
}

// bass line for genre features
for (let i = 0; i < n; i++) {
  const t = i / SR;
  const bar = Math.floor(t / (beat * 4));
  const root = [55, 55, 65.4, 49][bar % 4];
  samples[i] += Math.sin(2 * Math.PI * root * t) * 0.12;
}

// clip + convert
const pcm = Buffer.alloc(n * 2);
for (let i = 0; i < n; i++) {
  let v = Math.max(-1, Math.min(1, samples[i] * 0.8));
  pcm.writeInt16LE((v * 32767) | 0, i * 2);
}

const header = Buffer.alloc(44);
header.write('RIFF', 0);
header.writeUInt32LE(36 + pcm.length, 4);
header.write('WAVE', 8);
header.write('fmt ', 12);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20);      // PCM
header.writeUInt16LE(1, 22);      // mono
header.writeUInt32LE(SR, 24);
header.writeUInt32LE(SR * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write('data', 36);
header.writeUInt32LE(pcm.length, 40);

fs.writeFileSync(out, Buffer.concat([header, pcm]));
console.log(`wrote ${out} (${bpm} BPM, ${secs}s)`);
