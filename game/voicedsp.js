/*
 * voicedsp.js — cleans up a microphone. Runs in the sound thread (as an AudioWorklet module) and, where a page may not
 * start one, in the page itself; the code is the same.
 *
 *   noise     the sound is cut into short pieces (10 ms, overlapping) and each into its pitches. What is always there at a
 *             pitch (fans, hum, hiss) is learned from its quietest moment in the last six seconds and turned down, never
 *             off, and less so while somebody speaks: rather a little noise than a word with a hole in it
 *   no gate   everything goes through, always. .speaking and .loud are only for the icon and for who hears you
 *   level     quiet and loud microphones are brought to the same level, slowly, so that a whisper is still quieter
 *             than a shout
 *
 *   new VoiceDSP(sampleRate); .nr = true; .run(input, output)   any block length; .speaking, .loud (0 whisper .. 1 shout), .level
 */
(function (global) {
  'use strict';
  const N = 512, H = 256, B = N / 2 + 1, SUB = 12, PART = 94;
  class VoiceDSP {
    constructor(sr) {
      this.sr = sr; this.nr = true; this.speaking = false; this.loud = 0; this.level = 0; this.snr = 0;
      this.win = new Float32Array(N); for (let i = 0; i < N; i++) this.win[i] = Math.sqrt(0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
      this.inb = new Float32Array(N); this.ola = new Float32Array(N); this.fill = 0; this.outq = new Float32Array(H); this.re = new Float32Array(N); this.im = new Float32Array(N);
      this.S = new Float32Array(B); this.min = new Float32Array(B).fill(1e9); this.sub = Array.from({length: SUB}, () => new Float32Array(B).fill(1e9)); this.subAt = 0; this.noise = new Float32Array(B); this.prev = new Float32Array(B); this.G = new Float32Array(B).fill(1); this.frames = 0;
      this.hold = 0; this.up = 0; this.sure = 0; this.avg = 0.03; this.gain = 1; this.lim = 1;
      this.lo = Math.ceil(85 * N / sr); this.v0 = Math.round(200 * N / sr); this.v1 = Math.round(3800 * N / sr); this.hz = sr / H;
      const rev = this.rev = new Uint16Array(N); for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < 9; b++) if (i & (1 << b)) r |= 256 >> b; rev[i] = r; }
      this.cs = new Float32Array(N / 2); this.sn = new Float32Array(N / 2); for (let i = 0; i < N / 2; i++) { this.cs[i] = Math.cos(2 * Math.PI * i / N); this.sn[i] = Math.sin(2 * Math.PI * i / N); }
    }
    fft(re, im, inv) {
      const rev = this.rev; for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
      for (let L = 2; L <= N; L <<= 1) { const h = L >> 1, st = N / L; for (let i = 0; i < N; i += L) for (let k = 0; k < h; k++) { const c = this.cs[k * st], s = inv ? this.sn[k * st] : -this.sn[k * st], a = i + k, b = a + h, x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } }
      if (inv) for (let i = 0; i < N; i++) { re[i] /= N; im[i] /= N; }
    }
    frame() {
      const re = this.re, im = this.im, W = this.win, S = this.S, Z = this.noise, G = this.G, f = this.frames++;
      for (let i = 0; i < N; i++) { re[i] = this.inb[i] * W[i]; im[i] = 0; } this.fft(re, im, false);
      // the quietest it has been at every pitch in the last six seconds, kept in half seconds: a long held vowel isn't noise
      if (f && f % PART === 0) { this.subAt = (this.subAt + 1) % SUB; this.sub[this.subAt].fill(1e9); this.min.fill(1e9); for (const q of this.sub) for (let k = 0; k < B; k++) if (q[k] < this.min[k]) this.min[k] = q[k]; }
      const sub = this.sub[this.subAt], low = 0.2 + 0.22 * this.sure; let sum = 0, n = 0;
      for (let k = 0; k < B; k++) {
        const p = re[k] * re[k] + im[k] * im[k] + 1e-12; S[k] = f ? S[k] * 0.86 + p * 0.14 : p;
        if (f > 24 && S[k] > 1e-7) { if (S[k] < this.min[k]) this.min[k] = S[k]; if (S[k] < sub[k]) sub[k] = S[k]; }     // (not the dead silence before the microphone is really running)
        const want = Math.max(this.min[k] * 4.2, 1e-9); Z[k] = f < 20 ? S[k] : want < Z[k] ? Z[k] + (want - Z[k]) * 0.2 : Math.min(want, Z[k] * 1.012);
        const post = p / Z[k], xi = 0.95 * this.prev[k] / Z[k] + 0.05 * Math.max(0, post - 1), g = xi / (1 + xi); this.prev[k] = g * g * p;
        G[k] = k < this.lo ? 0 : this.nr ? low + (1 - low) * Math.pow(g, 0.8) : 1; if (k >= this.v0 && k <= this.v1) { sum += Math.log(Math.min(1e4, Math.max(1, S[k] / Z[k]))); n++; }
      }
      const snr = this.snr = sum / n, on = f > 24 && snr > (this.speaking ? 0.4 : 0.66); this.sure += ((on ? 1 : 0) - this.sure) * (on ? 0.25 : 0.02); this.up = on ? this.up + 1 : 0;                // (how far the speech pitches stand out, on average)
      for (let k = 0; k < B; k++) { const a = G[Math.max(0, k - 1)], b = G[Math.min(B - 1, k + 1)], g = (a + 2 * G[k] + b) / 4; re[k] *= g; im[k] *= g; if (k && k < N / 2) { re[N - k] = re[k]; im[N - k] = -im[k]; } }
      im[0] = im[N / 2] = 0; this.fft(re, im, true); let e = 0; for (let i = 0; i < N; i++) { const v = re[i] * W[i]; e += v * v; this.ola[i] += v; }
      const rms = Math.sqrt(e / N * 1.6); this.level = Math.max(rms, this.level * 0.93);
      if (on && this.up >= 3) { this.speaking = true; this.hold = 0.28 * this.hz; } else if (this.hold > 0) this.hold--; else this.speaking = false;
      if (this.speaking && on && rms > this.avg * 0.04) { this.avg += (rms - this.avg) * (rms > this.avg ? 0.006 : 0.004); this.avg = Math.max(0.002, this.avg); }                              // (what your speaking usually measures)
      const L = this.speaking ? Math.max(0, Math.min(1, 0.38 + 20 * Math.log10(Math.max(1e-5, rms) / this.avg) / 26)) : 0; this.loud += (L - this.loud) * (L > this.loud ? 0.12 : 0.025);
      this.gain += (Math.min(14, Math.max(0.4, 0.11 / this.avg)) - this.gain) * 0.02;
      const out = this.outq; for (let i = 0; i < H; i++) {
        const v = this.ola[i] * this.gain * 1.4; out[i] = v > 0.6 || v < -0.6 ? Math.sign(v) * (0.6 + 0.38 * Math.tanh((Math.abs(v) - 0.6) / 0.38)) : v;
      }
      this.ola.copyWithin(0, H); this.ola.fill(0, H);
    }
    run(input, output) {
      for (let i = 0; i < output.length; i++) { this.inb[H + this.fill] = input ? input[i] : 0; output[i] = this.outq[this.fill]; if (++this.fill === H) { this.frame(); this.inb.copyWithin(0, H); this.fill = 0; } }
    }
  }
  global.VoiceDSP = VoiceDSP;
  // (what goes over the network: the cleaned voice in pieces of a fiftieth of a second)
  if (typeof registerProcessor === 'function') registerProcessor('voice-grab', class extends AudioWorkletProcessor {
    constructor() { super(); this.n = Math.round(sampleRate / 50); this.b = new Float32Array(this.n); this.k = 0; this.dead = false; this.to = this.port; this.port.onmessage = e => { if (e.data && e.data.port) this.to = e.data.port; else this.dead = true; }; }          // (to: straight to the thread that sends it, voiceline.js)
    process(inputs) { const i = inputs[0] && inputs[0][0]; for (let q = 0; q < 128; q++) { this.b[this.k++] = i ? i[q] : 0; if (this.k === this.n) { this.to.postMessage(this.b, [this.b.buffer]); this.b = new Float32Array(this.n); this.k = 0; } } return !this.dead; }
  });
  if (typeof registerProcessor === 'function') registerProcessor('voice-dsp', class extends AudioWorkletProcessor {
    constructor() { super(); this.d = new VoiceDSP(sampleRate); this.n = 0; this.dead = false; this.port.onmessage = e => { if (e.data === 'stop') this.dead = true; else this.d.nr = !!e.data.nr; }; }
    process(inputs, outputs) {
      const o = outputs[0], i = inputs[0]; this.d.run(i && i[0], o[0]); for (let c = 1; c < o.length; c++) o[c].set(o[0]);
      if (++this.n % 6 === 0) this.port.postMessage([this.d.speaking, this.d.loud, this.d.level]); return !this.dead;
    }
  });
})(typeof globalThis !== 'undefined' ? globalThis : self);
