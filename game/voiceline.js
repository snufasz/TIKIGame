/*
 * voiceline.js — voice on its own: whatever the game is doing (a screen opening, a town loading), nobody's voice waits for it. Loaded twice, never by the page itself:
 *
 *   as a worker       takes the line for voice between two computers (net.js, 'v'), or packets by way of the page if there's none; Opus in, Opus out
 *   in the sound thread   'voice-out', one for everybody who speaks: puts the pieces (20 ms each) in their places in time
 *
 * Straight from one to the other: microphone (voicedsp.js, voice-grab) -> worker -> line -> worker -> voice-out. The page only hears who is speaking and how loud.
 *   page -> worker   {ch} a line   {mic: port, rate}   {gate: [send, speaking, loud]}   {in: bytes}   {who: id, port, k}   {gone: id, k}   {ping}      (k: which outlet; the end of an old one is not the end of a new one)
 *   worker -> page   {ready: works}   {says: [id, speaking, loud, k of the outlet it has or 0]}   {out: bytes} no line of its own   {up: line open}   {pong, got: pieces that came by the line so far}   {oops}
 */
(function (global) {
  'use strict';
  const LEN = 960;
  if (typeof registerProcessor === 'function') {
    registerProcessor('voice-out', class extends AudioWorkletProcessor {
      constructor() {
        super(); this.L = Math.round(sampleRate / 50); this.hold = new Map(); this.top = -1; this.cur = 0; this.on = false; this.tail = new Float32Array(this.L); this.now = null; this.n = -1; this.fade = 0; this.miss = 0; this.win = []; this.often = 0; this.lateT = -99; this.cutT = 0; this.avg = 0; this.end = 0; this.dead = false; this.starved = false; this.st = {holes: 0, all: 0, late: 0, lost: 0, cut: 0, lead: 0};
        this.port.onmessage = e => { const m = e.data; if (m.port) { m.port.onmessage = q => this.piece(q.data[0], q.data[1], q.data[2]); this.from = m.port; } else if (m === 'stop') this.dead = true; else if (m === 'stat') { this.port.postMessage(this.st); this.st = {holes: 0, all: 0, late: 0, lost: 0, cut: 0, lead: this.st.lead}; } };
      }
      /** when the beginning of it all (piece 0) would have been played */
      get t0() { return currentTime - this.cur / sampleRate; }
      _to(n, wait) { this.cur = Math.round(n * this.L - wait * sampleRate); this.n = -1; this.fade = 1; this.miss = 0; }
      piece(n, d, talking) {
        const L = this.L, t = currentTime; if (d.length !== L) { const o = new Float32Array(L), k = d.length / L; for (let i = 0; i < L; i++) { const x = i * k, j = x | 0, f = x - j; o[i] = d[j] * (1 - f) + d[Math.min(d.length - 1, j + 1)] * f; } d = o; }
        let e = 0; for (let i = 0; i < L; i += 4) e += d[i] * d[i]; if (!(e < 1e9)) return;          // (one number that is none, and whatever comes after it stays silent for good)
        e = Math.sqrt(e * 4 / L); d.quiet = !talking || e < this.avg * 0.35; this.avg += (e - this.avg) * (e > this.avg ? 0.2 : 0.01);
        const lead = (n * L - this.cur) / sampleRate; if (!this.on || lead > 0.7 || lead < -3) { this.on = true; this.starved = false; this.hold.clear(); this.top = -1; this.win.length = 0; this._to(n, 0.05); }
        else if (this.starved && n * L >= this.cur - L || lead < 0.004 && !this.hold.size && n > this.top) {          // (he had fallen silent, or it was held up on the way: go on from here, with a bit more to spare each time it happens soon again)
          this.often = t - this.lateT < 4 ? Math.min(5, this.often + 1) : 0; if (t - this.end < 0.4) { this.lateT = t; this.st.late++; } this.starved = false; this._to(n, 0.02 + 0.012 * this.often);
        }
        if (n * L + L <= this.cur) return; this.hold.set(n, d); if (n > this.top) this.top = n; this.end = t;
        const W = this.win, sec = Math.floor(t), off = t - n * 0.02; if (W.length && W[W.length - 1][0] === sec) W[W.length - 1][1] = Math.max(W[W.length - 1][1], off); else { W.push([sec, off]); while (W[0][0] < sec - 12) W.shift(); } this.st.lead = this.st.lead * 0.98 + (n * L - this.cur) / sampleRate * 0.02;
      }
      /** the next piece: played, left out (if there's more to spare than the worst hold-up of the last dozen seconds needs), or made up from the one before if it never came */
      _next(n) {
        const t = currentTime; let d = this.hold.get(n); for (const k of this.hold.keys()) if (k < n) this.hold.delete(k);
        if (d) {
          let worst = -1e9; for (const [, v] of this.win) if (v > worst) worst = v; const spare = this.t0 - worst - 0.02 - 0.012 * (t - this.lateT < 12 ? this.often : 0);
          if (spare > 0.02 && t - this.cutT > (d.quiet ? 0.08 : 0.35) && (d.quiet || spare > 0.05) && this.hold.has(n + 1)) { this.hold.delete(n); this.cutT = t; this.st.cut++; this.cur += this.L; n++; d = this.hold.get(n); this.fade = 1; }
          if (this.miss) this.fade = 1; this.now = d; this.n = n; this.miss = 0; this.hold.delete(n); return true;
        }
        if (this.top > n) { this.miss++; this.st.lost++; this.n = n; return true; } this.starved = true; this.miss = 0; return false;
      }
      process(inputs, outputs) {
        const o = outputs[0][0], L = this.L; o.fill(0); if (!this.on) return !this.dead;
        for (let i = 0; i < o.length; i++) {
          if (this.starved) { const g = this.miss < 1 ? 1 - this.miss : 0; o[i] = g > 0 && this.now ? this.now[(this.miss * 3 * L | 0) % L] * g * g * 0.8 : 0; this.miss += 1 / (3 * L); if (currentTime - this.end < 0.4) this.st.holes++; if (currentTime - this.end < 0.4) this.st.all++; continue; }          // (nothing there: the last sound runs out, softly)
          if (this.cur < 0) { this.cur++; continue; } const n = Math.floor(this.cur / L); if (n !== this.n) { if (this.n < 0 && !this.hold.has(n) && this.top > n && this.cur < this.first(n) * L) { this.cur++; continue; } if (!this._next(n)) { i--; continue; } }
          const k = this.cur - this.n * L; let v = this.now ? this.now[k] : 0; if (this.miss) { v *= Math.pow(0.6, this.miss - 1 + k / L); if (this.miss > 4) v = 0; this.st.holes++; } if (!(v > -8 && v < 8)) v = 0; if (this.fade > 0) { v *= 1 - this.fade; this.fade = Math.max(0, this.fade - 1 / 144); } o[i] = v; this.st.all++; this.cur++;
        }
        for (let c = 1; c < outputs[0].length; c++) outputs[0][c].set(o); return !this.dead;
      }
      first(n) { let a = 1e9; for (const k of this.hold.keys()) if (k >= n && k < a) a = k; return a; }
    });
    return;
  }
  if (typeof importScripts !== 'function') return;
  // ---------------------------------------------------------------- the worker
  const lines = new Set(), who = new Map(), gate = {send: false, speaking: false, loud: 0}; let enc = null, mic = null, t = 0, line = null, got = 0;
  const works = typeof AudioEncoder === 'function' && typeof AudioDecoder === 'function', tell = (m, x) => postMessage(m, x || []); tell({ready: works});
  // ---- out: twenty milliseconds at a time, two to a packet, and the two before them once more, so that a lost packet costs nothing (voice.js has what a packet looks like)
  let old = [], cur = [], n0 = 0, oldN = -9; const order = [];
  function put(n, b) {
    if (cur.length && n !== n0 + cur.length) cur = []; if (!cur.length) n0 = n; cur.push(b); if (cur.length < 2) return; if (oldN + old.length !== n0) old = []; const L = [...old, ...cur], o = new Uint8Array(6 + L.reduce((a, q) => a + q.length + 2, 0)); o[0] = 4; o[1] = gate.speaking ? 1 : 0; o[2] = Math.round(Math.max(0, Math.min(1, gate.loud)) * 255); o[3] = n0 >> 8 & 255; o[4] = n0 & 255; o[5] = cur.length | old.length << 2; let at = 6; for (const q of L) { o[at] = q.length >> 8; o[at + 1] = q.length & 255; o.set(q, at + 2); at += q.length + 2; } old = cur; oldN = n0; cur = [];
    if (line && line.readyState === 'open' && line.bufferedAmount < 60000) try { line.send(o); return; } catch (e) { /* it's closing */ } tell({out: o.buffer}, [o.buffer]);
  }
  function talk(d) {
    t++; if (!gate.send || !works) return; if (!enc || enc.state !== 'configured') { order.length = 0; enc = new AudioEncoder({error: () => { enc = null; }, output: c => { const b = new Uint8Array(c.byteLength); c.copyTo(b); put(order.length ? order.shift() : t, b); }}); enc.configure({codec: 'opus', sampleRate: 48000, numberOfChannels: 1, bitrate: 26000, opus: {application: 'voip', frameDuration: 20000}}); }
    if (enc.encodeQueueSize > 25) return; if (d.length !== LEN) { const o = new Float32Array(LEN), k = d.length / LEN; for (let i = 0; i < LEN; i++) { const x = i * k, j = x | 0, f = x - j; o[i] = d[j] * (1 - f) + d[Math.min(d.length - 1, j + 1)] * f; } d = o; }
    const a = new AudioData({format: 'f32', sampleRate: 48000, numberOfFrames: LEN, numberOfChannels: 1, timestamp: t * 20000, data: d}); order.push(t); enc.encode(a); a.close();          // (t counts the time gone by, sent or not)
  }
  // ---- in: [4, whose, speaking, loud, packet]
  function said(b) {
    if (b.length < 7 || !works) return; const id = b[1], talking = !!(b[2] & 1), loud = b[3] / 255; b = b.subarray(4); let q = who.get(id);
    if (!q || !q.dec || q.dec.state === 'closed') { const port = q && q.port, pk = q && q.k || 0; q = {id, port: port || null, k: pk, wait: [], hold: new Map(), n: -1, top: -1, order: [], told: 0, late: 0, talking: false}; q.dec = new AudioDecoder({error: () => { q.dec = null; }, output: a => { const d = new Float32Array(a.numberOfFrames); a.copyTo(d, {planeIndex: 0, format: 'f32-planar'}); a.close(); const n = q.order.shift(); if (n === undefined) return; if (q.port) q.port.postMessage([n, d, q.talking], [d.buffer]); else { q.wait.push([n, d, q.talking]); if (q.wait.length > 25) q.wait.shift(); } }}); q.dec.configure({codec: 'opus', sampleRate: 48000, numberOfChannels: 1}); who.set(id, q); }
    q.talking = talking; const now = performance.now(); if (now - q.told > 90) { q.told = now; tell({says: [id, talking, loud, q.port ? q.k : 0]}); }
    const fresh = b[2] & 3, was = b[2] >> 2 & 3, first = b[0] << 8 | b[1]; let n = q.n < 0 ? first : q.n + ((first - q.n) << 16 >> 16), at = 3; if (q.n >= 0 && (n < q.n - 60 || n > q.n + 3000)) { q.n = q.top = -1; q.hold.clear(); }          // (he started again)
    n -= was; for (let k = 0; k < was + fresh; k++, n++) { const l = b[at] << 8 | b[at + 1], p = b.slice(at + 2, at + 2 + l); at += 2 + l; if (n <= q.n || q.n < 0 && k < was || !p.length || q.hold.has(n)) continue; if (q.n < 0) q.n = n - 1; q.hold.set(n, p); if (n > q.top) q.top = n; } onward(q);
  }
  /** give the decoder what's there, in order. One is missing: it may only have been overtaken, so wait for it, but not long */
  function onward(q, over) {
    while (q.hold.size) { const n = q.n + 1, b = q.hold.get(n); if (!b) { if (!over && q.top - n < 50) { if (!q.late) q.late = setTimeout(() => { q.late = 0; onward(q, true); }, 25); return; } q.n = n; if (q.top < n) { q.hold.clear(); return; } continue; } if (!q.dec || q.dec.state !== 'configured') return; over = false; q.hold.delete(n); q.n = n; q.order.push(n); q.dec.decode(new EncodedAudioChunk({type: 'key', timestamp: n * 20000, duration: 20000, data: b})); }
  }
  onmessage = e => { try { heed(e); } catch (x) { tell({oops: String(x && x.message || x)}); } };          // (one thing gone wrong is no reason for silence)
  function heed(e) {
    const m = e.data; if (m.ping) { tell({pong: m.ping, got}); return; } if (m.ch) { const c = m.ch; c.binaryType = 'arraybuffer'; lines.add(c); const go = () => { line = c; tell({up: true}); }; c.onmessage = q => { const b = new Uint8Array(q.data); if (b[0] === 4) { got++; try { said(b); } catch (x) { tell({oops: String(x && x.message || x)}); } } }; c.onclose = () => { lines.delete(c); if (line === c) { line = null; tell({up: false}); } }; if (c.readyState === 'open') go(); else c.onopen = go; }
    else if (m.mic) { if (mic) mic.close(); mic = m.mic; old = cur = []; mic.onmessage = q => { try { talk(q.data); } catch (x) { enc = null; tell({oops: String(x && x.message || x)}); } }; } else if (m.gate) [gate.send, gate.speaking, gate.loud] = m.gate; else if (m.in) said(new Uint8Array(m.in));
    else if (m.port) { const q = who.get(m.who); if (!q) { m.port.close(); return; } if (q.port) q.port.close(); q.port = m.port; q.k = m.k || 1; for (const p of q.wait) q.port.postMessage(p); q.wait = []; } else if (m.gone !== undefined) { const q = who.get(m.gone); if (q && (!m.k || !q.k || q.k === m.k)) { who.delete(m.gone); clearTimeout(q.late); try { q.dec.close(); } catch (x) { /* it is */ } if (q.port) q.port.close(); } }
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
