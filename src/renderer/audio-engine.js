/*
 * Dancy audio engine.
 * Captures system audio (WASAPI loopback via getDisplayMedia) or the microphone,
 * tracks an onset-strength envelope, estimates tempo by autocorrelation,
 * locks beat phase with a comb search, and roughly classifies genre + speech.
 */
class AudioEngine {
  constructor() {
    this.source = 'off';
    this.ctx = null;
    this.analyser = null;
    this.stream = null;
    this.srcNode = null;

    this.fftSize = 2048;
    this.freq = null;        // Float32Array of dB magnitudes
    this.prevMag = null;     // linear magnitudes from previous frame
    this.time = null;

    // onset envelope ring: { t, onset, energy }
    this.env = [];
    this.envMax = 700;       // ~11s at 60fps

    // rolling features
    this.level = 0;          // smoothed RMS
    this.silentSince = 0;
    this.loudSince = 0;
    this.bassAvg = 0.0001;
    this.midAvg = 0.0001;
    this.highAvg = 0.0001;
    this.fluxAvg = 0.0001;
    this.totalAvg = 0.0001;

    // tempo tracking
    this.bpm = 0;
    this.period = 0;         // seconds
    this.lastBeatTime = 0;   // in ctx time
    this.confidence = 0;
    this.bpmHistory = [];
    this.lockedAt = 0;
    this.lostAt = 0;
    this.tempoCounter = 0;

    // speech
    this.talkScore = 0;

    // genre
    this.genre = 'pop';
    this.genreVotes = {};
    this.genreCounter = 0;

    // mode with hysteresis
    this.mode = 'idle';      // idle | talking | reactive | locked
    this.modeCandidate = 'idle';
    this.modeCandidateSince = 0;

    this.out = {
      mode: 'idle', bpm: 0, phase: 0, beatIndex: 0,
      energy: 0, onset: 0, genre: '-', confidence: 0, level: 0,
    };
  }

  async setSource(source) {
    if (source === this.source && this.stream) return;
    this.stop();
    this.source = source;
    if (source === 'off') return;

    try {
      let stream;
      if (source === 'system') {
        stream = await navigator.mediaDevices.getDisplayMedia({
          audio: true,
          video: true, // required by the API; we ignore the track
        });
        for (const t of stream.getVideoTracks()) t.enabled = false;
        if (stream.getAudioTracks().length === 0) {
          throw new Error('no loopback audio track');
        }
      } else {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        });
      }
      this.stream = stream;
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.srcNode = this.ctx.createMediaStreamSource(stream);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = this.fftSize;
      this.analyser.smoothingTimeConstant = 0;
      this.srcNode.connect(this.analyser);
      this.freq = new Float32Array(this.analyser.frequencyBinCount);
      this.time = new Float32Array(this.fftSize);
      this.prevMag = null;
      this.env = [];
      this.resetTempo();
      console.log('audio source started: ' + source);
    } catch (err) {
      window.dancy.send('audio-error', `failed to start "${source}": ${err.message}`);
      this.stream = null;
      if (source === 'system') {
        // graceful fallback to mic
        console.log('system loopback failed, falling back to microphone');
        await this.setSource('mic');
      }
    }
  }

  stop() {
    if (this.stream) {
      for (const t of this.stream.getTracks()) t.stop();
      this.stream = null;
    }
    if (this.ctx) { this.ctx.close().catch(() => {}); this.ctx = null; }
    this.analyser = null;
    this.srcNode = null;
    this.resetTempo();
    this.mode = 'idle';
    this.out.mode = 'idle';
    this.out.bpm = 0;
  }

  resetTempo() {
    this.bpm = 0;
    this.period = 0;
    this.lastBeatTime = 0;
    this.confidence = 0;
    this.bpmHistory = [];
    this.talkScore = 0;
  }

  binHz() {
    return this.ctx.sampleRate / this.fftSize;
  }

  // called every animation frame
  update() {
    if (!this.analyser || !this.ctx) {
      this.out.mode = 'idle';
      this.out.energy *= 0.95;
      return this.out;
    }
    const now = this.ctx.currentTime;
    this.analyser.getFloatFrequencyData(this.freq);
    this.analyser.getFloatTimeDomainData(this.time);

    // RMS level
    let sum = 0;
    for (let i = 0; i < this.time.length; i += 4) sum += this.time[i] * this.time[i];
    const rms = Math.sqrt(sum / (this.time.length / 4));
    this.level += (rms - this.level) * 0.2;

    // linear magnitudes + band energies + spectral flux
    const hz = this.binHz();
    const n = Math.min(this.freq.length, Math.ceil(8000 / hz));
    let flux = 0, bass = 0, mid = 0, high = 0, total = 0;
    if (!this.prevMag || this.prevMag.length !== n) this.prevMag = new Float32Array(n);
    for (let i = 1; i < n; i++) {
      const db = this.freq[i];
      const m = db <= -100 ? 0 : Math.pow(10, db / 20);
      const f = i * hz;
      const d = m - this.prevMag[i];
      if (d > 0) flux += f < 180 ? d * 2.2 : d;
      this.prevMag[i] = m;
      const e = m * m;
      total += e;
      if (f < 180) bass += e;
      else if (f < 2200) mid += e;
      else high += e;
    }

    // adaptive normalization of onset strength
    this.fluxAvg += (flux - this.fluxAvg) * 0.01;
    const onset = this.fluxAvg > 1e-7 ? flux / (this.fluxAvg * 2.5) : 0;

    this.totalAvg += (total - this.totalAvg) * 0.02;
    this.bassAvg += (bass - this.bassAvg) * 0.02;
    this.midAvg += (mid - this.midAvg) * 0.02;
    this.highAvg += (high - this.highAvg) * 0.02;

    this.env.push({ t: now, o: onset, e: total });
    if (this.env.length > this.envMax) this.env.shift();

    // silence tracking
    const silent = this.level < 0.004;
    if (silent) {
      if (!this.silentSince) this.silentSince = now;
      this.loudSince = 0;
    } else {
      if (!this.loudSince) this.loudSince = now;
      this.silentSince = 0;
    }

    // periodic heavy work
    this.tempoCounter++;
    if (this.tempoCounter >= 30) {
      this.tempoCounter = 0;
      this.estimateTempo(now);
      this.updateSpeechScore(now);
    }
    this.genreCounter++;
    if (this.genreCounter >= 120) {
      this.genreCounter = 0;
      this.classifyGenre();
    }

    this.decideMode(now, silent);

    // outputs
    const energyNorm = Math.min(1, this.level * 18);
    this.out.energy += (energyNorm - this.out.energy) * 0.15;
    this.out.onset = Math.min(2, onset);
    this.out.level = this.level;
    this.out.bpm = this.bpm;
    this.out.confidence = this.confidence;
    this.out.genre = this.genre;
    this.out.mode = this.mode;
    if (this.period > 0 && this.lastBeatTime > 0) {
      const raw = (now - this.lastBeatTime) / this.period;
      this.out.beatIndex = Math.floor(raw);
      this.out.phase = raw - Math.floor(raw);
    } else {
      this.out.phase = 0;
      this.out.beatIndex = 0;
    }
    return this.out;
  }

  // resample onset envelope to a uniform 100 Hz grid over the last `secs`
  gridEnvelope(now, secs) {
    const rate = 100;
    const len = Math.floor(secs * rate);
    const grid = new Float32Array(len);
    const t0 = now - secs;
    let j = 0;
    const env = this.env;
    if (env.length < 10) return null;
    for (let i = 0; i < len; i++) {
      const t = t0 + i / rate;
      while (j < env.length - 1 && env[j + 1].t < t) j++;
      if (j >= env.length - 1) { grid[i] = env[env.length - 1].o; continue; }
      const a = env[j], b = env[j + 1];
      const span = b.t - a.t;
      grid[i] = span > 0 ? a.o + ((t - a.t) / span) * (b.o - a.o) : a.o;
    }
    // detrend: subtract 0.5 s moving average, half-wave rectify
    const w = 50;
    const out = new Float32Array(len);
    let acc = 0;
    for (let i = 0; i < len; i++) {
      acc += grid[i];
      if (i >= w) acc -= grid[i - w];
      const avg = acc / Math.min(i + 1, w);
      out[i] = Math.max(0, grid[i] - avg);
    }
    return out;
  }

  estimateTempo(now) {
    if (this.env.length < 200 || (this.env[this.env.length - 1].t - this.env[0].t) < 3.5) return;
    const rate = 100;
    const secs = Math.min(8, this.env[this.env.length - 1].t - this.env[0].t);
    const g = this.gridEnvelope(now, secs);
    if (!g) return;
    const len = g.length;

    // autocorrelation, lags for 60..180 BPM (period 0.333..1.0 s)
    const minLag = 33, maxLag = 100;
    const scores = new Float32Array(maxLag + 1);
    let mean = 0, count = 0;
    for (let lag = minLag; lag <= maxLag; lag++) {
      let r = 0, m = 0;
      for (let i = lag; i < len; i++) { r += g[i] * g[i - lag]; m++; }
      r = m > 0 ? r / m : 0;
      // harmonic support at double period
      const lag2 = lag * 2;
      if (lag2 < len - 10) {
        let r2 = 0, m2 = 0;
        for (let i = lag2; i < len; i++) { r2 += g[i] * g[i - lag2]; m2++; }
        r += 0.5 * (m2 > 0 ? r2 / m2 : 0);
      }
      // mild prior toward 90-150 BPM
      const bpm = 6000 / lag;
      const prior = Math.exp(-Math.pow(Math.log(bpm / 120) / 0.5, 2));
      scores[lag] = r * (0.6 + 0.4 * prior);
      mean += scores[lag]; count++;
    }
    mean /= count;
    let best = minLag, bestScore = -1;
    for (let lag = minLag; lag <= maxLag; lag++) {
      if (scores[lag] > bestScore) { bestScore = scores[lag]; best = lag; }
    }
    let sd = 0;
    for (let lag = minLag; lag <= maxLag; lag++) sd += Math.pow(scores[lag] - mean, 2);
    sd = Math.sqrt(sd / count);
    const peakiness = sd > 1e-9 ? (bestScore - mean) / sd : 0;

    // parabolic refinement
    let lag = best;
    if (best > minLag && best < maxLag) {
      const y0 = scores[best - 1], y1 = scores[best], y2 = scores[best + 1];
      const denom = y0 - 2 * y1 + y2;
      if (Math.abs(denom) > 1e-12) lag = best + 0.5 * (y0 - y2) / denom;
    }
    let bpm = 6000 / lag;

    // octave stabilization against history
    if (this.bpmHistory.length >= 3) {
      const med = median(this.bpmHistory);
      for (const mult of [2, 0.5]) {
        if (Math.abs(bpm * mult - med) / med < 0.06) { bpm *= mult; lag = 6000 / bpm; break; }
      }
    }
    this.bpmHistory.push(bpm);
    if (this.bpmHistory.length > 10) this.bpmHistory.shift();

    const med = median(this.bpmHistory);
    const spread = this.bpmHistory.reduce((a, v) => a + Math.abs(v - med), 0) / this.bpmHistory.length;
    const stable = this.bpmHistory.length >= 4 && spread / med < 0.04;

    this.confidence = Math.max(0, Math.min(1, (peakiness - 1.2) / 3)) * (stable ? 1 : 0.4);

    if (this.confidence > 0.25) {
      const newBpm = med;
      const newPeriod = 60 / newBpm;
      // phase: comb search over one period
      const K = 40;
      const beats = Math.min(8, Math.floor(secs / newPeriod));
      let bestOff = 0, bestSum = -1;
      for (let k = 0; k < K; k++) {
        const off = (k / K) * newPeriod;
        let s = 0, wsum = 0;
        for (let j = 0; j < beats; j++) {
          const t = now - off - j * newPeriod;
          const idx = Math.round((t - (now - secs)) * rate);
          if (idx < 1 || idx >= len - 1) continue;
          const w = Math.pow(0.88, j);
          s += w * (g[idx - 1] * 0.5 + g[idx] + g[idx + 1] * 0.5);
          wsum += w;
        }
        if (wsum > 0) s /= wsum;
        if (s > bestSum) { bestSum = s; bestOff = off; }
      }
      const newLastBeat = now - bestOff;
      if (this.period > 0 && Math.abs(newPeriod - this.period) / this.period < 0.1 && this.lastBeatTime > 0) {
        // already tracking: nudge phase gently (PLL style) to avoid visual jumps
        const predicted = this.lastBeatTime + Math.round((newLastBeat - this.lastBeatTime) / this.period) * this.period;
        let err = newLastBeat - predicted;
        if (err > newPeriod / 2) err -= newPeriod;
        if (err < -newPeriod / 2) err += newPeriod;
        this.lastBeatTime = predicted + err * 0.3;
        this.period += (newPeriod - this.period) * 0.3;
        this.bpm = 60 / this.period;
      } else {
        this.period = newPeriod;
        this.bpm = newBpm;
        this.lastBeatTime = newLastBeat;
      }
      this.lostAt = 0;
    } else if (this.period > 0) {
      // coast on the old tempo for a few seconds before giving up
      if (!this.lostAt) this.lostAt = now;
      if (now - this.lostAt > 4) this.resetTempo();
    }
  }

  updateSpeechScore(now) {
    if (this.level < 0.004) { this.talkScore *= 0.9; return; }
    const total = this.totalAvg;
    const voiceRatio = total > 1e-9 ? this.midAvg / total : 0;
    const bassRatio = total > 1e-9 ? this.bassAvg / total : 0;

    // amplitude-modulation depth of the last second (speech is very bursty)
    let m = 0, m2 = 0, c = 0;
    for (let i = this.env.length - 1; i >= 0 && c < 60; i--, c++) {
      m += this.env[i].e; m2 += this.env[i].e * this.env[i].e;
    }
    let modDepth = 0;
    if (c > 10) {
      m /= c; m2 /= c;
      const va = Math.max(0, m2 - m * m);
      modDepth = m > 1e-12 ? Math.sqrt(va) / m : 0;
    }

    const speechy = voiceRatio > 0.5 && bassRatio < 0.22 && modDepth > 0.55 && this.confidence < 0.3;
    this.talkScore = Math.max(0, Math.min(3, this.talkScore + (speechy ? 0.5 : -0.35)));
  }

  classifyGenre() {
    if (this.mode !== 'locked' && this.mode !== 'reactive') return;
    const total = this.totalAvg;
    if (total < 1e-9) return;
    const bassR = this.bassAvg / total;
    const highR = this.highAvg / total;
    const bpm = this.bpm || 0;
    const perc = this.confidence; // beat regularity as a percussiveness proxy

    let g = 'pop';
    if (perc < 0.2 && bassR < 0.35 && highR < 0.25) g = 'classical';
    else if (bpm >= 115 && bpm <= 140 && bassR > 0.4 && perc > 0.4) g = 'edm';
    else if ((bpm >= 140 || (highR > 0.32 && bpm >= 120)) && perc > 0.25) g = 'rock';
    else if (bpm >= 55 && bpm <= 105 && bassR > 0.42) g = 'hiphop';
    else if (bpm > 100 && bpm < 122 && highR > 0.2 && bassR > 0.3) g = 'funk';

    // hysteresis: need 2 consecutive votes to switch
    this.genreVotes[g] = (this.genreVotes[g] || 0) + 1;
    for (const k of Object.keys(this.genreVotes)) {
      if (k !== g) this.genreVotes[k] = 0;
    }
    if (this.genreVotes[g] >= 2) this.genre = g;
  }

  decideMode(now, silent) {
    let want;
    if (!this.stream || (this.silentSince && now - this.silentSince > 2)) {
      want = 'idle';
    } else if (this.talkScore > 1.5) {
      want = 'talking';
    } else if (this.confidence > 0.3 && this.period > 0) {
      want = 'locked';
    } else if (this.loudSince && now - this.loudSince > 0.6) {
      want = 'reactive';
    } else {
      want = this.mode === 'locked' ? 'locked' : 'idle';
    }
    // keep dancing through short dips once locked
    if (this.mode === 'locked' && want === 'reactive' && this.period > 0) want = 'locked';

    if (want !== this.modeCandidate) {
      this.modeCandidate = want;
      this.modeCandidateSince = now;
    }
    const delay = (want === 'locked' || this.mode === 'idle') ? 0.3 : 0.8;
    if (this.modeCandidate !== this.mode && now - this.modeCandidateSince > delay) {
      this.mode = this.modeCandidate;
    }
  }
}

function median(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

window.AudioEngine = AudioEngine;
