/*
 * ambience.js — what a place sounds like when nothing is going on: clocks that tick, fridges and machines that hum, strip lights and neon that buzz (as long as they're lit), a tap that drips, wood that creaks,
 * and under it all a very low hum indoors, a little air outside, now and then a bird by day or crickets at night. All of it quiet, and every bit of it comes from a thing that's really standing there.
 *   const A = Ambience.create({snd, near(x, y, r, cb), me(), roofed(x, y), day(), wind(), lit(e), many()});  A.step(dt)
 * The sounds are worked out here once (no files). Level: "Surroundings" in the sound settings.
 */
(function (global) {
  'use strict';
  const P2 = Math.PI * 2, R = Math.random, SR = 22050;
  const TICK = {'wall-clock': [1, 1], 'grandfather-clock': [0.62, 1.7], 'cuckoo-clock': [0.8, 0.7], 'alarm-clock': [1.45, 0.5]}, HUM = {fridge: 1, 'old-round-fridge': 0.86, 'fridge-with-notes': 1.04, 'double-fridge': 0.94, 'chest-freezer': 0.8, 'server-rack': 1.5, 'vending-machine': 1.12, 'air-conditioner': 1.32, 'water-cooler': 1.08, boiler: 0.62, generator: 0.55, 'air-compressor': 0.6, 'electricity-box': 1, 'fuse-box': 1.2, 'arcade-cabinet': 1.4, 'slot-machine': 1.42, 'cash-machine': 1.3, jukebox: 1.02, 'security-monitors': 1.6, 'old-computer': 1.7, 'computer-desk': 1.72},
    BUZZ = {'strip-light': 1, 'neon-sign': 1.18, 'street-lamp': 0.9, 'exit-sign': 1.3, 'ceiling-lamp': 0.96, 'desk-lamp': 1.1, 'string-lights': 1.24}, DRIP = {'kitchen-sink': 1, 'sink-full-of-dishes': 1, shower: 1.15, bathtub: 0.9, 'filled-bathtub': 0.8, boiler: 0.7};
  const base = k => k.replace(/@\d$/, '');
  function create(A) {
    let ready = false, scanT = 0, creakT = 9, outT = 6, bed = null, air = null; const on = new Map(), clocks = new Map(), S = A.snd; let T = 0;
    /** samples, worked out here, as a sound of the game's own. loop: the end is laid over the beginning, so it goes round without a seam */
    const jobs = []; const bake = (key, secs, f, loop) => { const n = Math.ceil(SR * secs), x = loop ? Math.ceil(SR * 0.4) : 0; jobs.push({key, secs, f, loop, n, x, raw: new Float32Array(n + x), st: {}, i: 0}); };
    /** a little of it in every picture: all at once would stop a slow computer for half a second */
    function work(ms) { const J = jobs[0]; if (!J) return; const t0 = performance.now(), R0 = J.raw; while (J.i < R0.length) { const e = Math.min(R0.length, J.i + 300); for (; J.i < e; J.i++) R0[J.i] = J.f(J.i / SR, J.st); if (performance.now() - t0 > ms) return; } jobs.shift(); done(J); }
    function done({key, secs, loop, n, x, raw}) {
      const ctx = S.ctx; if (loop) for (let i = 0; i < x; i++) { const k = i / x; raw[i] = raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k); }
      const pad = loop ? Math.round(SR * 0.02) : 0, end = loop ? Math.round(SR * 0.04) : 0, b = ctx.createBuffer(1, n + pad + end, SR), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = raw[((i - pad) % n + n) % n]; b.off = 0; b.cls = 'amb'; b.marks = null; b.dur = secs; S.buf[key] = b;          // (audio.js goes round from 0.02 s after the start to 0.04 s before the end)
    }
    const noise = (st, k, id = 'n') => st[id] = (st[id] || 0) + ((R() * 2 - 1) - (st[id] || 0)) * k, ping = (t, at, f, d) => t < at ? 0 : Math.sin(P2 * f * (t - at)) * Math.exp(-(t - at) / d);
    function make() {
      ready = true;
      bake('ambtick', 0.12, (t, s) => ping(t, 0, 2350, 0.006) * 0.5 + ping(t, 0, 1180, 0.012) * 0.35 + ping(t, 0.004, 3900, 0.003) * 0.25 + (t < 0.002 ? R() * 0.3 : 0)); bake('ambtock', 0.12, (t, s) => ping(t, 0, 1720, 0.008) * 0.5 + ping(t, 0, 860, 0.016) * 0.4 + (t < 0.002 ? R() * 0.25 : 0));
      bake('ambhum', 4, (t, s) => (Math.sin(P2 * 50 * t) * 0.55 + Math.sin(P2 * 100 * t) * 0.3 + Math.sin(P2 * 150 * t + 1) * 0.1 + Math.sin(P2 * 200 * t) * 0.05) * (0.85 + 0.15 * Math.sin(P2 * 0.5 * t)) + noise(s, 0.06) * 0.25, true);
      bake('ambbuzz', 3, (t, s) => { let v = 0; for (let k = 1; k < 22; k++) v += Math.sin(P2 * 100 * k * t + k * k) / Math.pow(k, 0.75); return v * 0.1 * (0.9 + 0.1 * Math.sin(P2 * 7 * t)) + noise(s, 0.7) * 0.03; }, true);
      bake('ambbad', 5, (t, s) => { if (t >= (s.next || 0)) { s.next = t + 0.03 + R() * (s.on ? 0.55 : 0.14); s.on = !s.on; } s.g = (s.g || 0) + ((s.on ? 1 : 0.05) - (s.g || 0)) * 0.03; let v = 0; for (let k = 1; k < 26; k++) v += Math.sin(P2 * 100 * k * t + k) / Math.pow(k, 0.6); return v * 0.1 * s.g + (R() < 0.0006 * s.g ? (R() - 0.5) * 1.6 : 0); }, true);
      bake('ambbed', 8, (t, s) => Math.sin(P2 * 43.5 * t) * 0.4 + Math.sin(P2 * 58 * t + 2) * 0.28 + Math.sin(P2 * 58.25 * t) * 0.24 + Math.sin(P2 * 87 * t) * 0.09 * (0.6 + 0.4 * Math.sin(P2 * 0.25 * t)) + noise(s, 0.015) * 1.1, true);
      bake('ambair', 9, (t, s) => { const a = noise(s, 0.05), b = noise(s, 0.012, 'm'); return (a - b) * 1.5 * (0.55 + 0.3 * Math.sin(P2 * t / 9) + 0.15 * Math.sin(P2 * t / 3 + 1)) + b * 1.2; }, true);
      bake('ambdrip', 0.35, (t, s) => Math.sin(P2 * (950 + 2600 * Math.min(t, 0.05)) * t) * Math.exp(-t / 0.028) * 0.6 + ping(t, 0.012, 2650, 0.02) * 0.2);
      for (let q = 0; q < 3; q++) { const f0 = 150 + q * 60, len = 0.7 + q * 0.25; bake('ambcreak' + q, len, (t, s) => { const u = t / len, f = f0 * (1 + 0.5 * Math.sin(P2 * (0.7 + q * 0.3) * u + q)) * (0.8 + 0.5 * u); s.p = (s.p || 0) + f / SR; const saw = s.p % 1 < 0.12 ? 1 : 0; s.a = (s.a || 0) + (saw - (s.a || 0)) * 0.35; s.b = (s.b || 0) + (s.a - (s.b || 0)) * 0.05; return (s.a - s.b) * Math.sin(Math.PI * u) * (0.5 + 0.5 * Math.sin(P2 * 9 * t + q)); }); }
      bake('ambknock', 0.8, (t, s) => ping(t, 0, 196, 0.12) * 0.5 + ping(t, 0, 523, 0.06) * 0.25 + ping(t, 0.24, 201, 0.12) * 0.32 + ping(t, 0.24, 530, 0.05) * 0.15);
      for (let q = 0; q < 3; q++) { const n = 3 + q, f = 2700 + q * 420; bake('ambbird' + q, 0.9, t => { let v = 0; for (let k = 0; k < n; k++) { const a = t - k * (0.13 + q * 0.03); if (a > 0 && a < 0.09) v += Math.sin(P2 * (f + (q % 2 ? 6000 : -5000) * a + 500 * Math.sin(P2 * 30 * a)) * a) * Math.sin(Math.PI * a / 0.09); } return v * 0.4; }); }
      bake('ambcricket', 1.4, t => { const c = t % 0.7, k = Math.floor(c / 0.045), a = c - k * 0.045; return k < 5 && a < 0.022 ? Math.sin(P2 * 4350 * t) * Math.sin(Math.PI * a / 0.022) * 0.35 : 0; });
    }
    const drop = (e, v) => { S.stop(v, 0.25); on.delete(e); }, level = (v, x) => { if (v && v.nodes[0]) try { v.nodes[0].gain.setTargetAtTime(x, S.ctx.currentTime, 0.7); } catch (e) { /* gone already */ } };
    /** the closest few things that make a noise */
    function scan(x, y) {
      const L = {tick: [], hum: [], buzz: [], drip: []}, add = (k, e, r, d) => { if (d < r) L[k].push([d, e]); };
      A.near(x, y, 140, e => { const k = e.bk || (e.bk = base(e.k)), d = Math.hypot(e.x - x, (e.y - y) * 1.1); if (TICK[k]) add('tick', e, 125, d); else if (HUM[k]) add('hum', e, 95, d); if (BUZZ[k] && !e.out && A.lit(e)) add('buzz', e, k === 'street-lamp' ? 70 : 85, d); if (DRIP[k] && (e.leak === undefined ? (e.leak = (Math.imul(e.x | 0, 73856093) ^ Math.imul(e.y | 0, 19349663)) % 100 / 100 > -0.2 && ((e.x * 7 + e.y * 13) | 0) % 5 < 2) : e.leak)) add('drip', e, 110, d); });
      for (const k in L) L[k].sort((a, b) => a[0] - b[0]); const few = A.many() ? 2 : 1, want = new Map(); L.hum.slice(0, few).forEach(([, e]) => want.set(e, 'hum')); L.buzz.slice(0, few).forEach(([, e]) => want.set(e, e.sick ? 'bad' : 'buzz'));
      for (const [e, v] of on) if (!want.has(e) || !S.playing(v)) drop(e, v); for (const [e, k] of want) if (!on.has(e)) { const v = S.play(k === 'hum' ? 'ambhum' : k === 'bad' ? 'ambbad' : 'ambbuzz', {x: e.x, y: e.y + 4, loop: true, follow: true, vary: 0, rate: k === 'hum' ? HUM[e.bk] : BUZZ[e.bk], offset: 0, vol: k === 'hum' ? 0.12 : e.bk === 'neon-sign' ? 0.22 : 0.16}); if (v) on.set(e, v); }
      const c = new Set(L.tick.slice(0, few).map(q => q[1])); for (const e of clocks.keys()) if (!c.has(e)) clocks.delete(e); for (const e of c) if (!clocks.has(e)) clocks.set(e, {t: R(), n: 0}); for (const [, e] of L.drip.slice(0, 1)) if (R() < 0.28) S.play('ambdrip', {x: e.x, y: e.y + 2, vol: 0.3, rate: DRIP[e.bk] * (0.92 + R() * 0.16)});
    }
    function step(dt) {
      if (!S.ctx || !S.ready || S.ctx.state !== 'running' || !S.buf) return; if (!ready) make(); if (jobs.length) work(1.2); T += dt; const w = A.me(); if (!w) return;
      if ((scanT -= dt) <= 0) { scanT = 0.5; scan(w.x, w.y); for (const [e, v] of on) S.move(v, e.x, e.y + 4); const inn = A.roofed(w.x, w.y); if (!bed || !S.playing(bed)) { bed = S.play('ambbed', {loop: true, follow: true, vol: 0.0025, cls: 'ambme', vary: 0}); } if (!air || !S.playing(air)) air = S.play('ambair', {loop: true, follow: true, vol: 0.0025, cls: 'ambme', vary: 0}); level(bed, inn ? 0.085 : 0.02); level(air, inn ? 0.006 : A.wind() ? 0 : 0.03); }
      for (const [e, c] of clocks) { const q = TICK[e.bk]; if ((c.t += dt * q[0] * 1.0) >= 1) { c.t %= 1; S.play(c.n++ % 2 ? 'ambtock' : 'ambtick', {x: e.x, y: e.y + 4, vol: 0.22 * q[1], rate: 1 / Math.pow(q[1], 0.35), vary: 0.01}); } }
      if ((creakT -= dt) <= 0) { creakT = 14 + R() * 32; if (A.roofed(w.x, w.y)) { const a = R() * P2, r = 40 + R() * 70, x = w.x + Math.cos(a) * r, y = w.y + Math.sin(a) * r; if (A.roofed(x, y)) S.play(R() < 0.7 ? 'ambcreak' + (R() * 3 | 0) : 'ambknock', {x, y, vol: 0.16 + R() * 0.12, rate: 0.8 + R() * 0.4}); } }
      if ((outT -= dt) <= 0) { const inn = A.roofed(w.x, w.y); outT = A.day() ? 8 + R() * 22 : 2.2 + R() * 4; if (!inn && !A.wind()) { const a = R() * P2, r = 90 + R() * 70; S.play(A.day() ? 'ambbird' + (R() * 3 | 0) : 'ambcricket', {x: w.x + Math.cos(a) * r, y: w.y + Math.sin(a) * r, vol: A.day() ? 0.2 : 0.14, rate: 0.9 + R() * 0.2}); } }
    }
    return {step, on, clocks, get bed() { return bed; }, clear() { for (const [e, v] of on) drop(e, v); clocks.clear(); }, make, get left() { return jobs.length; }, all() { if (!ready) make(); while (jobs.length) work(1e9); }};
  }
  global.Ambience = {create, TICK, HUM, BUZZ};
})(typeof window !== 'undefined' ? window : globalThis);
