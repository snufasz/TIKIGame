/*
 * stage.js: what makes the modes look like something (games.js says what happens, gameview.js shows the words, the shop and the labels): the things that stand in the world (the flag, the shop, the weapon box, the workbench, the bomb, what zombies drop, A and B on the floor),
 * the short flight over the place at the start (cine.js), the music, the bomb's beep, your heart when somebody is looking for you.
 *   GameView.MORE.warfield / endless / cqbpvp / cqbpve / hide = (V, H, el) -> {ents, art, img, glow, state, frame, off, key}        everything comes out of V.q, the state games.js sends
 */
(function (global) {
  'use strict'; if (!global.GameView) return;
  const R = Math.round, cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, hyp = Math.hypot;
  // ---------------------------------------------------------------- the pictures: one sheet, and a second one with only what shines
  const SHEET = {}; let img = null, glow = null;
  function paint() {
    if (img) return; const mk = () => { const c = document.createElement('canvas'); c.width = 512; c.height = 256; return c; }; img = mk(); glow = mk(); glow.ok = 1; const g = img.getContext('2d'), h = glow.getContext('2d'); let X = 0, Y = 0, tall = 0;
    const cell = (k, w, hh, ox, oy, f) => { if (X + w > 512) { X = 0; Y += tall + 1; tall = 0; } const x0 = X, y0 = Y, b = (x, y, W, Hh, c) => { g.fillStyle = c; g.fillRect(x0 + x, y0 + y, W, Hh); }, l = (x, y, W, Hh, c) => { h.fillStyle = c; h.fillRect(x0 + x, y0 + y, W, Hh); }; f(b, l); (SHEET[k] || (SHEET[k] = [])).push([x0, y0, w, hh, ox, oy]); X += w + 1; tall = Math.max(tall, hh); };
    const K = '#120e0c', frame = (b, x, y, w, hh, c, hi, lo) => { b(x, y, w, hh, K); b(x + 1, y + 1, w - 2, hh - 2, c); b(x + 1, y + 1, w - 2, 1, hi); b(x + 1, y + hh - 2, w - 2, 1, lo); };
    // the pole of the flag, and the cloth in four states of wind, yours and theirs
    cell('pole', 16, 66, -3, -64, b => { b(1, 2, 4, 60, K); b(2, 3, 2, 58, '#8d969c'); b(2, 3, 1, 58, '#c9d1d6'); b(0, 0, 6, 3, K); b(1, 1, 4, 1, '#ffcf6a'); frame(b, 0, 58, 8, 7, '#565d62', '#7d868c', '#3a4044'); });
    for (const [k, c0, c1, c2] of [['mine', '#3f8f4a', '#63b86a', '#2a6434'], ['theirs', '#b8261c', '#e0492f', '#7a1510']]) for (let f = 0; f < 4; f++) cell('cloth_' + k, 36, 24, 2, -62, b => {
      for (let x = 0; x < 32; x++) { const s = Math.sin(x * 0.34 - f * 1.571) * (0.5 + x * 0.09), y = R(3 + s), c = Math.cos(x * 0.34 - f * 1.571), col = c > 0.45 ? c1 : c < -0.45 ? c2 : c0; b(x, y - 1, 1, 19, K); b(x, y, 1, 17, col); } b(32, R(3 + Math.sin(32 * 0.34 - f * 1.571) * 3.4) - 1, 1, 19, K);
      const at = x => R(3 + Math.sin(x * 0.34 - f * 1.571) * (0.5 + x * 0.09)), M = k === 'mine' ? ['..###..', '.#####.', '###.###', '##...##', '.#...#.'] : ['#.###.#', '.#####.', '#..#..#', '#######', '.#.#.#.']; M.forEach((r, j) => [...r].forEach((q, i) => { if (q === '#') { b(8 + i * 2, at(8 + i * 2) + 4 + j * 2, 2, 2, k === 'mine' ? '#e9f4dc' : '#1a0606'); } }));
    });
    // the shop: a stall with a striped roof, guns on the back wall
    cell('stall', 64, 62, -32, -58, (b, l) => {
      b(3, 12, 3, 48, K); b(58, 12, 3, 48, K); b(4, 12, 1, 47, '#6a4a2c'); b(59, 12, 1, 47, '#6a4a2c'); b(6, 14, 52, 26, K); b(7, 15, 50, 24, '#2c2018'); for (let i = 0; i < 5; i++) b(7, 19 + i * 5, 50, 1, '#3a2a1e');
      for (const [x, y] of [[11, 19], [33, 18], [13, 29], [35, 29]]) { b(x, y, 17, 3, '#4a5258'); b(x, y, 17, 1, '#8a949a'); b(x + 11, y + 2, 4, 4, '#6a4522'); b(x + 6, y + 3, 2, 3, '#2a2f33'); } for (let i = 0; i < 8; i++) { const c = i % 2 ? '#e9dfc4' : '#2f7a46'; b(i * 8, 2, 8, 9, K); b(i * 8, 3, 8, 7, c); b(i * 8 + 1, 10, 6, 2, c); b(i * 8 + 2, 12, 4, 1, K); b(i * 8, 3, 8, 1, i % 2 ? '#fff6dc' : '#4aa563'); }
      frame(b, 1, 39, 62, 21, '#8a5c30', '#b98248', '#5c3a1c'); b(2, 44, 60, 1, '#5c3a1c'); for (const x of [16, 31, 46]) b(x, 45, 1, 13, '#5c3a1c'); frame(b, 8, 34, 11, 6, '#4a6a3a', '#6f9458', '#2e4424'); frame(b, 24, 35, 8, 5, '#c9a040', '#ffe08a', '#8a6a20'); frame(b, 40, 33, 14, 7, '#40474c', '#6b747a', '#2a2f33'); b(25, 36, 2, 2, '#fff0b0'); l(30, 13, 4, 3, '#fff2c0'); l(29, 16, 6, 1, '#ffcf6a');
    });
    // the weapon box: shut, opening, open
    for (let f = 0; f < 3; f++) cell('box', 46, 42, -23, -36, (b, l) => {
      const up = [0, 5, 10][f]; frame(b, 1, 17, 44, 24, '#4a3222', '#76512f', '#2c1c12'); b(2, 25, 42, 1, '#2c1c12'); b(2, 33, 42, 1, '#2c1c12'); for (const x of [5, 38]) { b(x, 17, 3, 24, K); b(x + 1, 18, 1, 22, '#b98a30'); } b(19, 22, 8, 12, K); b(20, 23, 6, 10, '#2a1d14');
      for (const [x, y] of [[21, 24], [22, 24], [23, 24], [24, 25], [24, 26], [23, 27], [22, 28], [22, 29], [22, 31]]) { b(x, y, 1, 1, '#ffcf6a'); l(x, y, 1, 1, '#ffdf8a'); } if (f) { b(3, 16, 40, 3, '#0a0605'); l(4, 15, 38, 3, 'rgba(255,207,106,.9)'); l(7, 12, 32, 3, 'rgba(255,207,106,.45)'); l(11, 8, 24, 4, 'rgba(255,207,106,.2)'); } frame(b, 0, 11 - up, 46, 7, '#6a4628', '#9a6c3c', '#3c2616'); b(5, 11 - up, 3, 7, '#b98a30'); b(38, 11 - up, 3, 7, '#b98a30'); });
    // the workbench: a vice, tools, and something blue that hums
    for (let f = 0; f < 2; f++) cell('bench', 52, 44, -26, -40, (b, l) => {
      b(4, 2, 44, 20, K); b(5, 3, 42, 18, '#39424a'); for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) b(7 + i * 5, 5 + j * 4, 1, 1, '#20262b'); b(8, 6, 2, 12, '#c9d1d6'); b(7, 5, 4, 3, '#c9d1d6'); b(14, 6, 2, 9, '#a06a3a'); b(12, 5, 6, 3, '#7d868c'); b(21, 6, 8, 2, '#d8442c'); b(21, 8, 2, 6, '#9aa4aa'); b(33, 5, 1, 12, '#c9d1d6'); b(35, 5, 1, 12, '#c9d1d6'); b(37, 5, 1, 10, '#c9d1d6');
      frame(b, 1, 21, 50, 8, '#7c5630', '#a87a46', '#4c321a'); for (const x of [4, 42]) { b(x, 28, 6, 15, K); b(x + 1, 28, 4, 14, '#5c3e22'); } frame(b, 15, 31, 22, 9, '#4a5258', '#6b747a', '#2a2f33'); b(25, 33, 2, 2, '#c9d1d6'); frame(b, 34, 14, 12, 8, '#2a3a4a', '#4a6a86', '#16202a'); l(36, 16, 8, 4, f ? '#7fd0ff' : '#4a9fd8'); l(38, 15, 4, 1, '#d8f0ff'); frame(b, 8, 16, 9, 6, '#6b747a', '#9aa4aa', '#3a4044'); b(11, 13, 3, 4, K); b(12, 13, 1, 4, '#9aa4aa'); });
    // the bomb, its light off and on
    for (let f = 0; f < 2; f++) cell('bomb', 24, 20, -12, -15, (b, l) => { frame(b, 1, 6, 22, 13, '#4a5038', '#6c7452', '#2c3020'); for (const x of [3, 9, 15]) { b(x, 8, 5, 9, '#c8b088'); b(x, 8, 1, 9, '#e6d2ac'); b(x + 4, 8, 1, 9, '#8f7c58'); } b(2, 11, 20, 2, '#20242a'); frame(b, 7, 3, 10, 7, '#20262b', '#4a5258', '#101418'); l(9, 5, 4, 2, '#ff5a3a'); b(4, 2, 1, 6, '#c23020'); b(5, 1, 4, 1, '#c23020'); b(19, 2, 1, 6, '#3a7ad0'); b(15, 1, 4, 1, '#3a7ad0'); b(14, 5, 2, 2, f ? '#ffd0c0' : '#5a1008'); if (f) { l(13, 4, 4, 4, '#ff3a20'); l(14, 5, 2, 2, '#ffe0d0'); } });
    // what they drop: double money, one hit, everybody dead, everybody well
    const ICON = {gold: ['....##....', '..######..', '.##.##.##.', '.##.##....', '..######..', '....##.##.', '.##.##.##.', '..######..', '....##....'], hit: ['..######..', '.########.', '.##.##.##.', '.##.##.##.', '.########.', '..##..##..', '..######..', '..#.##.#..'], boom: ['......#.#.', '.....#.#..', '....##....', '..######..', '.########.', '.########.', '.########.', '..######..'], heal: ['..##..##..', '.########.', '.########.', '.########.', '..######..', '...####...', '....##....']}, COL = {gold: ['#6a4a08', '#ffcf3a'], hit: ['#4a0a0a', '#ff5a4a'], boom: ['#123a18', '#7dff6a'], heal: ['#0c2c44', '#7fd0ff']};
    for (const k in ICON) cell('d_' + k, 30, 32, -15, -30, (b, l) => { b(1, 1, 28, 28, K); b(2, 2, 26, 26, COL[k][0]); l(2, 2, 26, 1, COL[k][1]); l(2, 27, 26, 1, COL[k][1]); l(2, 2, 1, 26, COL[k][1]); l(27, 2, 1, 26, COL[k][1]); const M = ICON[k], y0 = 15 - M.length; M.forEach((r, j) => [...r].forEach((q, i) => { if (q === '#') l(5 + i * 2, y0 + j * 2, 2, 2, COL[k][1]); })); });
    // A and B, sprayed on the floor
    const AB = {A: ['..####..', '.######.', '##....##', '##....##', '########', '########', '##....##', '##....##', '##....##'], B: ['######..', '#######.', '##...##.', '######..', '#######.', '##....##', '##....##', '########', '#######.']};
    for (const k in AB) cell('on_' + k, 72, 60, -36, 0, b => { const c = 'rgba(232,196,64,.62)'; for (let i = 0; i < 72; i += 1) for (const y of [0, 57]) if (i % 12 < 9 && (i * 7 + y) % 5) b(i, y, 1, 3, c); for (let j = 0; j < 60; j++) for (const x of [0, 69]) if (j % 12 < 9 && (j * 7 + x) % 5) b(x, j, 3, 1, c); AB[k].forEach((r, j) => [...r].forEach((q, i) => { if (q !== '#') return; for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if ((i * 31 + j * 17 + x * 7 + y * 13) % 11) b(16 + i * 5 + x, 7 + j * 5 + y, 1, 1, c); })); });
    // the way out: a green light stick on the ground
    for (let f = 0; f < 2; f++) cell('stick', 18, 10, -9, -6, (b, l) => { b(1, 3, 16, 5, K); l(2, 4, 14, 3, f ? '#9dff7a' : '#7de85c'); l(3, 4, 12, 1, '#e8ffd8'); });
  }
  const ART = {at: {}};
  const WORDS = {gold: 'Double money', hit: 'One hit', boom: 'Everybody dead', heal: 'Good as new'};
  const make = kind => (V, H) => {
    paint(); if (!ART.at.xd) ART.at.xd = Object.fromEntries(Object.entries(SHEET).map(([k, L]) => [k, L]));
    const E = new Map(), C = V.scene; let q = null, T = 0, mus = '', beepT = 0, on = 0, heartT = 0, lamps = {}, rise = 1, boxT = 9, got = new Map(), flew = 0, warT = 0, lastS = -1, seenDrop = new Set();
    const set = (id, a, x, y, o = {}) => { let e = E.get(id); if (!e) E.set(id, e = {id, k: 'thing', skin: 'x', v: 'd', f: 0, flip: 0, hide: 0, z: 0, thing: 1, born: T}); e.a = a; e.x = x; e.y = y; Object.assign(e, o); e.mark = T; return e; };
    const lamp = (k, o) => { if (!o) { if (lamps[k]) { H.lamp(lamps[k]); delete lamps[k]; } return; } lamps[k] = H.lamp(lamps[k] || 0, {on: true, flicker: 0, ...o}); };
    const setMus = (k, lv = 1, fade = 0.6) => { const S = H.music; if (!S) return; if (mus !== k) { mus = k; if (k) { S.load(k); S.play(k, {loop: true, fade}); } else S.stop(fade); } if (mus) S.level(lv, 1.2); };
    /** the flight at the start: over the places that matter, then back to you. Nobody waits for it: it's shorter than the time to get ready */
    const fly = (L, o = {}) => { if (!C || C.on || !H.alive()) return; C.play('fly', c => { C.key('{e}: skip'); c.fade(0, 1, 0, 0.7); let t = 0; for (const [x, y, w] of L) { if (!t) c.cam(0, {x, y: y - 14}); else c.cam(t, {x, y: y - 14, secs: 0.9}); t += w; } c.cam(t, {who: 'me', secs: 1.1, dy: 0}); c.end(t + 1.2); }, {}); C.t0 = 0; void o; };
    const A = {ents: () => E.values(), art: ART, img, glow,
      key(k, down) { if (C && C.on && C.name === 'fly' && down && (k === 'e' || k === 'p')) { C.stop(); return true; } return false; },
      state(s, was) { q = s; if (!was || was.k !== s.k) { got.clear(); seenDrop.clear(); lastS = -1; flew = 0; if (H.music) for (const k of ['hold', 'tense']) H.music.load(k); } },
      off() { q = null; E.clear(); for (const k in lamps) H.lamp(lamps[k]); lamps = {}; setMus('', 1, 1.5); },
      cue() { return false; },
      frame(dt) {
        if (!q) return; T += dt; const me = H.me(), M = q.marks || [], st = q.st || {};
        if (q.fresh && !flew && !q.blind) { flew = 1; const P = (q.fly || []).filter(p => hyp(p[0] - me.x, p[1] - me.y) > 60); if (P.length) fly(P.slice(0, 3).map(p => [...p, 1.55])); else fly([[me.x + 190, me.y - 110, 0.6]]); } if (!q.fresh) flew = 0;
        // ------------------------------------------------ the flag
        if (kind === 'warfield' && st.flag) { const [x, y, k, lost] = st.flag; rise += ((lost ? k : 1 - k) - rise) * Math.min(1, dt * 3); set('pole', 'pole', x, y); set('cloth', lost ? 'cloth_theirs' : 'cloth_mine', x, y + 0.4, {f: (T * 7 | 0) % 4, z: -R((1 - cl(lost ? rise : rise, 0.06, 1)) * 36)}); } else if (kind === 'warfield') { E.delete('pole'); E.delete('cloth'); }
        // ------------------------------------------------ Endless: the three places, and what lies about
        if (kind === 'endless' && st.at) {
          const [s, b, w] = st.at; set('stall', 'stall', s[0], s[1] - 12); lamp('stall', {x: s[0], y: s[1] - 20, radius: 120, color: [1, 0.86, 0.6], power: 0.8}); boxT += dt; if (q.box && q.box[0] !== on) { if (on) boxT = 0; on = q.box[0] || 1; } set('box', 'box', b[0], b[1] - 10, {f: boxT < 0.12 ? 1 : boxT < 3.6 ? 2 : boxT < 3.8 ? 1 : 0}); lamp('box', {x: b[0], y: b[1] - 14, radius: boxT < 3.6 ? 170 : 95, color: [1, 0.78, 0.35], power: boxT < 3.6 ? 1.3 : 0.75 + 0.1 * Math.sin(T * 2)}); set('bench', 'bench', w[0], w[1] - 10, {f: (T * 3 | 0) & 1}); lamp('bench', {x: w[0] + 12, y: w[1] - 16, radius: 95, color: [0.45, 0.8, 1], power: 0.75 + 0.12 * Math.sin(T * 5)});
          for (const [id, k, x, y, left] of st.drops || []) { const e = set('d' + id, 'd_' + k, x, y, {z: 3 + Math.sin(T * 3 + id) * 3}); e.hide = left < 5 && (T * 6 | 0) & 1 ? 1 : 0; if (!seenDrop.has(id)) { seenDrop.add(id); H.snd('charge', 0.7, 1.5, x, y); H.emit('ember', x, y, {z: 10, count: [8, 12]}); } lamp('d' + id, {x, y: y - 8, radius: 80, color: {gold: [1, 0.8, 0.3], hit: [1, 0.35, 0.3], boom: [0.5, 1, 0.45], heal: [0.5, 0.8, 1]}[k], power: 0.9}); } if ((st.fx || {}).hit > 0 && H.weak) H.weak();
        }
        // ------------------------------------------------ CQB: the floor, the bomb, the way out
        if (st.sites) st.sites.forEach((p, i) => set('on' + i, 'on_' + 'AB'[i], p[0], p[1] - 30, {sy: p[1]}));
        if (st.out) { set('stick', 'stick', st.out[0], st.out[1], {f: (T * 2 | 0) & 1}); lamp('stick', {x: st.out[0], y: st.out[1], radius: 110, color: [0.5, 1, 0.4], power: 0.8}); }
        const B = st.bomb; if (B) { beepT -= dt; B[2] = Math.max(0, B[2] - dt); const k = cl(B[2] / (B[3] || 40)), every = B[2] < 1.2 ? 0.07 : 0.11 + k * 0.95; if (beepT <= 0) { beepT = every; on = 0.075; H.snd('beep', 1.5, B[2] < 1.2 ? 1.9 : 1.25, B[0], B[1]); } on -= dt; set('bomb', 'bomb', B[0], B[1], {f: on > 0 ? 1 : 0}); lamp('bomb', on > 0 ? {x: B[0], y: B[1] - 8, radius: 90, color: [1, 0.2, 0.1], power: 1.4} : null); } else { E.delete('bomb'); lamp('bomb'); }
        for (const [id, e] of E) if (e.mark !== T && !/^(on\d|stick|stall|box|bench|pole|cloth)$/.test(id)) { if (/^d\d/.test(id)) { H.emit('ember', e.x, e.y, {z: 12, count: [10, 16]}); lamp(id); } E.delete(id); }
        // ------------------------------------------------ being looked for
        if (q.near > 0.02 && H.alive() && !C.on) { if ((heartT -= dt) <= 0) { heartT = 1.15 - 0.72 * q.near; H.snd('heartbeat', 0.5 + q.near * 1.1, 0.9 + q.near * 0.3); } }
        // ------------------------------------------------ the music: how much is going on
        const over = q.ph === 'over', late = q.t > 0 && q.t < 11; let k = '', lv = 1;
        if (!over && !H.covered()) { if (kind === 'warfield') { k = q.ph === 'prep' ? 'tense' : q.st && q.st.last ? 'escape' : 'hold'; lv = q.ph === 'prep' ? 0.55 : q.ph === 'rest' ? 0.34 : q.st && q.st.lost ? 1 : 0.8; } else if (kind === 'endless') { k = q.st && q.st.boss ? 'escape' : 'hold'; lv = q.ph === 'rest' ? 0.34 : 0.8; } else if (kind === 'cqbpvp' || kind === 'cqbpve') { k = 'tense'; lv = q.ph === 'buy' ? 0.7 : B && kind === 'cqbpvp' ? 1 : q.ph === 'end' ? 0.35 : 0.42; } else if (kind === 'hide') { k = 'tense'; lv = q.ph === 'hide' ? 0.7 : q.t < 60 ? 1 : 0.4; } } setMus(k, lv, 0.8);
        if (late && kind !== 'endless' && q.ph !== 'over') { const s = Math.ceil(q.t); if (s !== lastS) { lastS = s; if (s <= 5) H.snd('uitick', 0.9, s === 1 ? 1.5 : 1); } }
      }};
    return A;
  };
  for (const k of ['warfield', 'endless', 'cqbpvp', 'cqbpve', 'hide']) global.GameView.MORE[k] = make(k);
  global.Stage = {WORDS, paint, get sheet() { paint(); return {img, glow, SHEET}; }};
})(typeof window !== 'undefined' ? window : globalThis);
