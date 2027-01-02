/*
 * stdview.js — what you see and hear of Standard mode: the gas over the picture and on the map, the line at the start of a day, Total War (the banner, the song, the shooting far off), how long until they come.
 *   V = StdView.create(screen, {view() -> [w, h, scale], cam() -> [left, top], me() -> {x, y}, shot(name, vol, pan, rate), tune: Music, covered() -> is a menu over it})
 *   V.state(q)  // standard.js: state(), or null: no Standard here      V.frame(dt)      V.q  V.gas(x, y) -> how far into the gas that is (px, below 0: out of it)      V.map(g, X, Y, z, w, h)  // on the paper map: X, Y where its corner is, z screen dots to a tile
 *   V.banner(day)
 */
(function (global) {
  'use strict';
  const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s !== undefined) e.textContent = s; return e; }, cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, back = k => { const c = 2.2; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
  const CSS = `
.stdgas,.stdwar{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;image-rendering:pixelated}.stdgas{z-index:3}.stdwar{z-index:46}.stdgas[hidden],.stdwar[hidden],.stdline[hidden],.stdclock[hidden]{display:none}
.stdline{position:absolute;left:0;right:0;top:9%;text-align:center;z-index:47;pointer-events:none;font:400 20px/1.3 Silkscreen,monospace;color:#f4f4f0;text-shadow:0 2px 0 #000,2px 0 0 #000,-2px 0 0 #000,0 -2px 0 #000}
.stdclock{position:absolute;left:0;right:0;top:6px;display:flex;flex-direction:column;align-items:center;gap:5px;z-index:7;pointer-events:none;font:400 14px/1 Silkscreen,monospace;color:#f4f4f0}.stdclock .p{display:grid;grid-template-columns:auto auto;align-items:center;column-gap:10px;row-gap:5px;padding:6px 12px 6px 9px;background:rgba(12,15,16,.92);box-shadow:0 0 0 3px #000,4px 4px 0 3px rgba(0,0,0,.35)}.stdclock canvas{width:40px;height:26px;grid-row:1/3;image-rendering:pixelated;box-shadow:0 0 0 2px #000}.stdclock em{font-style:normal;font-size:12px;color:#b6beb9;display:flex;gap:10px;justify-content:space-between}.stdclock em b{font-weight:400;font-size:15px;color:#f4f4f0;line-height:.8}.stdclock .d{display:flex;gap:3px}.stdclock .d i{width:15px;height:5px;background:#39423e;position:relative;overflow:hidden}.stdclock .d i.on{background:#8f9c70}.stdclock .d i.war{background:#6e2b20}.stdclock .d i.war.on{background:#b8432c}.stdclock .d i u{position:absolute;left:0;top:0;bottom:0;background:#ffcf6a}
.stdclock s{text-decoration:none;text-shadow:0 2px 0 #000,2px 0 0 #000,-2px 0 0 #000,0 -2px 0 #000}.stdclock s[hidden]{display:none}.stdclock .g{color:#e2d45a}.stdclock .g.in{color:#ff6a50;animation:stdbl .9s steps(2) infinite}@keyframes stdbl{50%{color:#ffd0c0}}@media (max-width:760px){.stdclock .p{transform:scale(.8);transform-origin:top}}`;
  // ---------------------------------------------------------------- the look of the gas: dots of two game pixels, four shades, two layers of the same cloud drifting over each other
  const N = 128, PAL = [[70, 62, 38], [106, 96, 44], [152, 138, 58], [194, 182, 88]], noise = new Uint8Array(N * N);
  (function () { let s = 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, f = new Float32Array(N * N); for (const [step, k] of [[32, 1], [16, 0.6], [8, 0.32], [4, 0.16]]) { const n = N / step, g = Array.from({length: n * n}, r), q = t => t * t * (3 - 2 * t); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const X = x / step, Y = y / step, i = X | 0, j = Y | 0, u = q(X - i), v = q(Y - j), a = (a, b) => g[(b % n) * n + a % n]; f[y * N + x] += k * ((a(i, j) * (1 - u) + a(i + 1, j) * u) * (1 - v) + (a(i, j + 1) * (1 - u) + a(i + 1, j + 1) * u) * v); } } let lo = 9, hi = 0; for (const v of f) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let i = 0; i < f.length; i++) noise[i] = 255 * (f[i] - lo) / (hi - lo); })();
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function create(screen, H) {
    if (!document.getElementById('stdcss')) { const s = el('style'); s.id = 'stdcss'; s.textContent = CSS; document.head.append(s); }
    const S = global.Standard, gasC = el('canvas', 'stdgas'), warC = el('canvas', 'stdwar'), line = el('div', 'stdline'), clock = el('div', 'stdclock'); for (const e of [gasC, warC, line, clock]) { e.hidden = true; screen.append(e); } const gg = gasC.getContext('2d'), wg = warC.getContext('2d'); let img = null, gT = 0, time = 0, lineT = 0, ban = null, art = null, shotT = 3, songT = 0, puff = 0;
    /** the panel at the top: what time it is (and a bit of sky), how far the six days have come, and how near the gas is */
    const cP = el('div', 'p'), cS = el('canvas'), cT = el('em'), cD = el('div', 'd'), cM = el('s', 'm'), cO = el('s', 'o'), cG = el('s', 'g'), sg = cS.getContext('2d'), dN = el('span'), hN = el('b'); cS.width = 20; cS.height = 13; cT.append(dN, hN); cP.append(cS, cT, cD); clock.append(cP, cO, cM, cG); cO.hidden = cM.hidden = cG.hidden = true; let skyAt = -1, pipAt = '', warD = 0;
    const sky = h => { const k = Math.round(h * 20); if (k === skyAt) return; skyAt = k; const day = h > 6 && h < 20, low = h >= 5 && h < 7.5 || h > 18 && h <= 20.5, C = low ? ['#5a3a58', '#a8554a', '#e89a4a'] : day ? ['#3f7fae', '#5f9fc6', '#8fc3da'] : ['#0e1428', '#16203a', '#22304c']; C.forEach((c, i) => { sg.fillStyle = c; sg.fillRect(0, i * 4, 20, 5); }); if (!day && !low) { sg.fillStyle = '#aab8d8'; for (const [x, y] of [[3, 2], [8, 5], [15, 1], [17, 6], [11, 2]]) sg.fillRect(x, y, 1, 1); } const u = day ? (h - 5) / 15.5 : ((h + 24 - 19.5) % 24) / 11, x = Math.round(1 + u * 15), y = Math.round(8 - Math.sin(cl(u) * Math.PI) * 7); sg.fillStyle = day ? '#ffe27a' : '#e8ecf4'; sg.fillRect(x, y + 1, 4, 2); sg.fillRect(x + 1, y, 2, 4); if (!day) { sg.fillStyle = '#16203a'; sg.fillRect(x + 2, y, 2, 2); } sg.fillStyle = day && !low ? '#2f4a38' : '#0c1410'; sg.fillRect(0, 11, 20, 2); for (const [a, b, c] of [[2, 3, 3], [7, 4, 5], [13, 3, 2], [16, 3, 4]]) sg.fillRect(a, 11 - c, b, c); };
    function panel(q, more) {
      const t = S.clockAt(q.t), n = q.last || 6; if (q.war === 1) warD = q.day; else if (q.day === 1) warD = 0; if (hN.textContent !== t) { hN.textContent = t; const [h, m] = t.split(':').map(Number); sky(h + m / 60); } const d = 'Day ' + q.day; if (dN.textContent !== d) dN.textContent = d;
      const w = Math.round(cl(q.t / q.len) * 15), k = q.day + '/' + w + '/' + n + '/' + warD; if (k !== pipAt) { pipAt = k; cD.textContent = ''; for (let i = 1; i <= n; i++) { const e = el('i', (i < q.day ? 'on' : '') + (i === warD ? ' war' : '')); if (i === q.day) { const u = el('u'); u.style.width = w + 'px'; e.append(u); } cD.append(e); } }
      if (cM.textContent !== more) cM.textContent = more; cM.hidden = !more; const me = H.me ? H.me() : null, M0 = global.Mods, md = q.mod && M0 && M0.BY[q.mod] ? M0.BY[q.mod].n + (q.drop && me ? `. Supply drop ${Math.round(Math.hypot(me.x - q.drop[0], me.y - q.drop[1]) / 16)} m` : '') : ''; if (cO.textContent !== md) { cO.textContent = md; cO.style.color = md ? M0.BY[q.mod].c : ''; } cO.hidden = !md; const g = me ? V.gas(me.x, me.y) : -1e9, s = g > 0 ? 'In the gas' : g > -640 ? `Gas ${Math.max(1, Math.round(-g / 16))} m` : ''; if (cG.textContent !== s) cG.textContent = s; cG.hidden = !s; cG.classList.toggle('in', g > 0);
    }
    const V = {q: null};
    const say = (s, secs = 5) => { line.textContent = s; line.hidden = false; line.style.opacity = 0; lineT = secs; line.secs = secs; }; V.say = say;
    V.state = q => {
      const was = V.q; V.q = q && q.on ? {...q, pkT: 0} : null; if (q && q.zone) { V.q.t = 1; if (ban) ban = null; clock.hidden = true; return; } if (!V.q) { gasC.hidden = warC.hidden = line.hidden = clock.hidden = true; ban = null; lineT = 0; if (was) song(false); return; } if (!was || was.day !== q.day) { if (q.war === 1 && (was || q.t < 20)) V.banner(q.day); else if (q.t < 60) say(q.day === 1 ? 'Day 1' : `Day ${q.day} has begun.`); }
      if (was && was.stage !== q.stage) { if (q.stage === 'rest') say(q.day > q.last && was.stage === 'city' ? 'The gas has come. They come next.' : 'The building is yours.'); else if (q.stage === 'siege') say('They are coming.'); else if (q.stage === 'omen') say('Something has breathed in the gas.', 7); } song(q.war === 1);
    };
    // ------------------------------------------------------------ the alarm of the building in the middle: a horn where it was set off, red lamps going round
    let hornT = 0, hornN = 0; function alarmStep(dt) { const a = V.q && V.q.alarm; if (!a) { hornT = hornN = 0; return; } if ((hornT -= dt) > 0) return; hornT = 0.62; if (H.horn) H.horn(a[0], a[1], V.q.core, hornN++); }          // (the lamps every time, the wail every fifth, and quieter after the third)
    /** clouds of it on their own (mods.js: Gas Pockets), as far along as they are by now */
    const pocket = (q, x, y) => { let e = -1e9; if (q.pk) for (const c of q.pk) e = Math.max(e, c[2] - Math.hypot(x - c[0] - c[3] * q.pkT, (y - c[1] - c[4] * q.pkT) / 0.8)); return e; };
    V.gas = (x, y) => V.q ? Math.max(S.distOf(V.q, x, y) - S.gasOf(V.q), pocket(V.q, x, y)) : -1e9;
    // ------------------------------------------------------------ the song of the day of war: a file played as it comes in (it's long); near its end it goes round to the beginning
    const LOOP = 316.18, FROM = 10; let A = null; function song(on) {
      if (on && !A) { const S0 = global.Snd; if (!S0 || !S0.ctx || !S0.tune) return; if (H.tune) H.tune.stop(1.5); A = {els: [], at: 0}; for (let k = 0; k < 2; k++) { const a = new Audio('music/war.mp3'); a.preload = 'auto'; const g = S0.ctx.createGain(); g.gain.value = 0; try { S0.ctx.createMediaElementSource(a).connect(g); g.connect(S0.tune); } catch (e) { A = null; return; } A.els.push([a, g]); } A.k = 0; const [a, g] = A.els[0]; a.play().catch(() => {}); g.gain.setTargetAtTime(0.75, S0.ctx.currentTime, 0.2); }
      else if (!on && A) { const c = global.Snd.ctx, L = A.els; A = null; for (const [, g] of L) g.gain.setTargetAtTime(0, c.currentTime, 2.2); setTimeout(() => { for (const [a] of L) { a.pause(); a.removeAttribute('src'); } }, 9000); }
    }
    function songStep() { if (!A) return; const c = global.Snd.ctx, [a, g] = A.els[A.k], want = H.covered() ? 0.3 : 0.75; if (a.paused && !a.ended) a.play().catch(() => {}); if (a.currentTime >= LOOP + FROM) { const [b, h] = A.els[A.k ^= 1]; b.currentTime = FROM + (a.currentTime - LOOP - FROM); b.play().catch(() => {}); h.gain.setTargetAtTime(want, c.currentTime, 0.15); g.gain.setTargetAtTime(0, c.currentTime + 0.1, 0.2); setTimeout(() => a.pause(), 1600); } else g.gain.setTargetAtTime(want, c.currentTime, 0.4); }
    V.song = () => A ? A.els[A.k][0] : null;
    // ------------------------------------------------------------ war far off: single shots, bursts, now and then something big. Nothing of it is really there
    const GUNS = ['akfire', 'm16fire', 'mp5fire', 'fal', 'g17fire', 'mossbergfire', 'remfire', 'garandfire']; function farOff(dt) {
      if (!V.q || V.q.war !== 1 || (shotT -= dt) > 0) return; const near = V.q.t < 75 ? 1.5 : 1, L = H.guns ? H.guns() : GUNS, k = L[(Math.random() * L.length) | 0], pan = Math.random() * 2 - 1, vol = (0.05 + Math.random() * 0.16) * near, n = Math.random() < 0.55 ? 2 + (Math.random() * 7 | 0) : 1, gap = 0.085 + Math.random() * 0.06; if (Math.random() < 0.13) H.shot('boom', vol * 1.5, pan, 0.7 + Math.random() * 0.3); else for (let i = 0; i < n; i++) setTimeout(() => { if (V.q && V.q.war === 1) H.shot(k, vol * (0.8 + Math.random() * 0.4), pan, 0.82 + Math.random() * 0.1); }, i * gap * 1000); shotT = (0.35 + Math.random() * Math.random() * 5) / near;
    }
    // ------------------------------------------------------------ the banner
    V.banner = day => { ban = {t: 0, day, hit: 0}; warC.hidden = false; line.hidden = true; if (!art && global.WARART) { art = new Image(); art.src = global.WARART.img; } };
    const PIECES = [['mask', 0.15], ['left', 0.75], ['right', 0.75], ['total', 1.35], ['war', 1.75], ['bits', 1.8]], ROW = {mask: 0, right: 1, left: 2, war: 3, total: 4, bits: 5}, LONG = 8.2;
    function drawBanner(dt) {
      const B = ban, Q = global.WARART; B.t += dt; const t = B.t, [vw, vh] = H.view(); if (t > LONG) { ban = null; warC.hidden = true; return; } if (warC.width !== vw || warC.height !== vh) { warC.width = vw; warC.height = vh; } const g = wg, out = cl((LONG - t) / 1.1), dark = Math.min(cl(t / 0.8), out); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, vw, vh); g.imageSmoothingEnabled = false; g.fillStyle = `rgba(6,5,6,${(0.78 * dark).toFixed(3)})`; g.fillRect(0, 0, vw, vh); if (!art || !art.complete || !art.naturalWidth) return;
      let sx = 0, sy = 0; const slam = (at, k) => { const d = t - at; if (d > 0 && d < 0.45) { const m = k * (1 - d / 0.45); sx += (Math.random() * 2 - 1) * m; sy += (Math.random() * 2 - 1) * m; } }; slam(1.5, 3); slam(1.92, 7); if (t > 1.5 && B.hit < 1) { B.hit = 1; H.shot('boom', 0.5, 0, 1.2); } if (t > 1.92 && B.hit < 2) { B.hit = 2; H.shot('boom', 0.9, 0, 0.6); }
      const x0 = Math.round((vw - Q.w) / 2 + sx), y0 = Math.round((vh - Q.h) / 2 + 4 + sy); g.globalAlpha = out;
      for (const [k, at] of PIECES) {
        const u = t - at; if (u <= 0) continue; const [bx, by, bx1, by1] = Q.box[k], w = bx1 - bx, h = by1 - by, cx = x0 + bx + w / 2, cy = y0 + by + h / 2, src = (X, Y, W, HH) => g.drawImage(art, bx, ROW[k] * Q.h + by, w, h, Math.round(X), Math.round(Y), Math.round(W), Math.round(HH));
        if (k === 'mask') { g.globalAlpha = out * cl(u / 0.7); const rise = Math.round((1 - cl(u / 0.9)) * 14); src(x0 + bx, y0 + by + rise, w, h); }
        else if (k === 'left' || k === 'right') { const e = 1 - Math.pow(1 - cl(u / 0.5), 3), d = Math.round((1 - e) * 210) * (k === 'left' ? -1 : 1); g.globalAlpha = out; src(x0 + bx + d, y0 + by + Math.round((1 - e) * 26), w, h); }
        else if (k === 'bits') { const e = 1 - Math.pow(1 - cl(u / 0.7), 3); g.globalAlpha = out; src(cx - w * e / 2, cy - h * e / 2, w * e, h * e); }
        else { const e = cl(u / (k === 'war' ? 0.17 : 0.15)), s = 1 + (1 - e) * (k === 'war' ? 3.2 : 2.4); g.globalAlpha = out * cl(e * 1.6); src(cx - w * s / 2, cy - h * s / 2, w * s, h * s); if (u > 0.17 && u < 0.26) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.8; src(x0 + bx, y0 + by, w, h); g.globalCompositeOperation = 'source-over'; } }
      }
      // its eyes: they burn up now and then, and drip sparks
      g.globalAlpha = out; if (t > 0.9) { const f = 0.35 + 0.35 * Math.sin(t * 9) * Math.sin(t * 3.1) + (t > 1.9 && t < 2.6 ? 0.5 : 0); for (const [x, y] of Q.eyes) { g.fillStyle = `rgba(255,${120 + 90 * cl(f) | 0},60,${cl(f).toFixed(2)})`; g.fillRect(x0 + x, y0 + y, 1, 1); } }
      // embers rising through all of it
      for (let i = 0; i < 46; i++) { const p = i * 0.6180339 % 1, sp = 14 + i % 7 * 6, y = vh - ((t * sp + i * 53) % (vh + 20)), x = (p * vw + Math.sin(t * 1.3 + i) * 7) | 0; g.globalAlpha = out * dark * (0.3 + 0.6 * ((i * 7) % 10) / 10); g.fillStyle = i % 3 ? '#e8642a' : '#ffc46a'; const z = i % 5 === 0 ? 2 : 1; g.fillRect(x, y | 0, z, z); } g.globalAlpha = 1;
      if (t > 2.4 && line.hidden) { say(`Day ${B.day} has begun. The whole city is at war.`, LONG - 2.9); }
    }
    // ------------------------------------------------------------ the gas over the picture
    function drawGas() {
      const q = V.q, [vw, vh] = H.view(), [L, Tp] = H.cam(), far = S.gasOf(q), D = (x, y) => S.distOf(q, x, y) - far, PK = (q.pk || []).map(c => [c[0] + c[3] * q.pkT, c[1] + c[4] * q.pkT, c[2]]).filter(c => c[0] + c[2] + 60 > L && c[0] - c[2] - 60 < L + vw && c[1] + c[2] + 60 > Tp && c[1] - c[2] - 60 < Tp + vh), most = Math.max(PK.length ? 0 : -1e9, D(L, Tp), D(L + vw, Tp), D(L, Tp + vh), D(L + vw, Tp + vh)); if (most < -46) { if (!gasC.hidden) gasC.hidden = true; return; } gasC.hidden = false;
      const c = 2, w = Math.ceil(vw / c) + 1, h = Math.ceil(vh / c) + 1; if (!img || img.width !== w || img.height !== h) { gasC.width = w; gasC.height = h; img = gg.createImageData(w, h); gasC.style.width = w * c / vw * 100 + '%'; gasC.style.height = h * c / vh * 100 + '%'; }
      const ox = Math.floor(L / c), oy = Math.floor(Tp / c), d = img.data, [x0, y0, x1, y1] = q.core, a1 = time * 5 | 0, a2 = time * 3 | 0, a3 = time * 7 | 0; gasC.style.transform = ''; let p = 0;
      for (let j = 0; j < h; j++) { const wy = (oy + j) * c, dy = Math.max(0, y0 - wy, wy - y1), Y = oy + j; for (let i = 0; i < w; i++, p += 4) {
        const wx = (ox + i) * c, dx = Math.max(0, x0 - wx, wx - x1); let e = (dy === 0 ? dx : dx === 0 ? dy : Math.sqrt(dx * dx + dy * dy)) - far; for (let z = 0; z < PK.length; z++) { const c = PK[z], ux = wx - c[0], uy = (wy - c[1]) / 0.8, v = c[2] - Math.sqrt(ux * ux + uy * uy); if (v > e) e = v; } if (e < -46) { d[p + 3] = 0; continue; } const X = ox + i, n = (noise[((Y + a2) & 127) * 128 + ((X + a1) & 127)] + noise[(((Y >> 1) - a1) & 127) * 128 + (((X >> 1) + a3) & 127)]) / 510; e += (n - 0.5) * 84; if (e < 0) { d[p + 3] = 0; continue; }
        const m = Math.max(0, Math.min(1, (n - 0.5) * 2.5 + 0.5)), thick = Math.min(1, e / 90) * 0.3 + m * 0.72, s = thick * 4 + BAYER[(Y & 3) * 4 + (X & 3)] / 16 - 0.6, k = s < 1 ? 0 : s < 2 ? 1 : s < 3 ? 2 : 3, P = PAL[k]; if (s < 0.1) { d[p + 3] = 0; continue; } d[p] = P[0]; d[p + 1] = P[1]; d[p + 2] = P[2]; d[p + 3] = 78 + Math.min(58, e * 0.45) + k * 17;
      } }
      gg.putImageData(img, 0, 0);
    }
    /** on the map: where it is now, and roughly where it will be by the evening */
    V.map = (g, X, Y, z, mw, mh) => {
      const q = V.q; if (!q) return; const [x0, y0, x1, y1] = q.core, now = S.gasOf(q) / 16, eve = q.b / 16, shape = r => { const x = X + (x0 / 16 - r) * z, y = Y + (y0 / 16 - r) * z, w = ((x1 - x0) / 16 + 2 * r) * z, h = ((y1 - y0) / 16 + 2 * r) * z, c = Math.min(r * z, w / 2, h / 2); g.moveTo(x + c, y); g.arcTo(x + w, y, x + w, y + h, c); g.arcTo(x + w, y + h, x, y + h, c); g.arcTo(x, y + h, x, y, c); g.arcTo(x, y, x + w, y, c); g.closePath(); };
      g.save(); g.beginPath(); g.rect(X, Y, mw * z, mh * z); g.clip(); g.beginPath(); g.rect(X, Y, mw * z, mh * z); shape(now); g.fillStyle = 'rgba(134,120,40,.5)'; g.fill('evenodd'); g.beginPath(); shape(now); g.strokeStyle = '#6d5f1c'; g.lineWidth = 2; g.stroke(); if (eve < now - 1) { g.beginPath(); shape(eve); g.setLineDash([9, 7]); g.strokeStyle = '#a5231a'; g.lineWidth = 2; g.stroke(); g.setLineDash([]); } g.restore();
      if (q.zone) return ''; const M = Math.max(0, Math.ceil((q.len - q.t) / 60)); return `Day ${q.day}. Gas` + (eve < now - 1 ? `, the red line in ${M} min` : '');
    };
    V.frame = dt => {
      time += dt; if (!V.q) return; alarmStep(dt); const q = V.q; q.t += dt; q.pkT += dt; if (q.left > 0) q.left -= dt; const cover = H.covered();
      if (lineT > 0) { lineT -= dt; const k = Math.min(cl(lineT / 0.8), cl((line.secs - lineT) / 0.5)); line.style.opacity = k.toFixed(2); if (lineT <= 0) line.hidden = true; }
      if (ban) drawBanner(dt); if (++puff % 2 === 0) drawGas(); farOff(dt); if ((songT -= dt) <= 0) { songT = 0.25; songStep(); if (q.war === 1 && !A) song(true); }
      const day = cover || q.mm || q.zone ? '' : 'on', more = (q.stage === 'rest' || q.stage === 'ready') && q.left > 0 && !cover ? `They come in ${Math.floor((q.left + (q.stage === 'rest' ? 210 : 0)) / 60)}:${String(Math.floor((q.left + (q.stage === 'rest' ? 210 : 0)) % 60)).padStart(2, '0')}` : q.stage === 'siege' && q.wave && !cover ? 'Wave ' + q.wave : '', s = day || more; if (clock.hidden === !!s) clock.hidden = !s; cP.hidden = !day; cP.style.display = day ? '' : 'none'; if (s) { if (day) panel(q, more); else { cO.hidden = true; cM.textContent = more; cM.hidden = !more; cG.hidden = true; } }
    };
    return V;
  }
  /** the same gas, creeping up from below: behind the screen where the mode is chosen */
  let CI = null; function cloud(g, w, h, t) {
    if (!CI || CI.width !== w || CI.height !== h) CI = g.createImageData(w, h); const d = CI.data, a1 = t * 5 | 0, a2 = t * 3 | 0, a3 = t * 7 | 0; let p = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++, p += 4) { const n = (noise[((y + a2) & 127) * 128 + ((x + a1) & 127)] + noise[(((y >> 1) - a1) & 127) * 128 + (((x >> 1) + a3) & 127)]) / 510, m = Math.max(0, Math.min(1, (n - 0.5) * 2.5 + 0.5)), up = (y / h - 0.6) * 1.9 + (m - 0.5) * 0.9, s = up * 4 + BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5, k = s < 1 ? 0 : s < 2 ? 1 : s < 3 ? 2 : 3, P = PAL[k]; if (s < 0) { d[p + 3] = 0; continue; } d[p] = P[0] * 0.45; d[p + 1] = P[1] * 0.45; d[p + 2] = P[2] * 0.45; d[p + 3] = 255; }
    g.putImageData(CI, 0, 0);
  }
  global.StdView = {create, cloud};
})(typeof window !== 'undefined' ? window : globalThis);
