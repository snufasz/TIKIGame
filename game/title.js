/*
 * title.js — the picture behind the main menu: a camp at nightfall, you by the fire, and them coming over the hill. Made of the game's own sprites, in the game's own pixels.
 *   const T = Title.create({sprites, props, zombies: [img, ...], propImg, you: () => sheet})
 *   T.el (a canvas)   T.size(w, h) in game pixels   T.frame(seconds)   T.logo(): the name, a canvas in game pixels
 */
(function (global) {
  'use strict';
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };
  const rnd = s => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  // a hash per place, 0..1: the same picture every time, whatever the size of the window
  const at = (x, y) => { let n = (x * 374761393 + y * 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const soft = (x, y, s) => { const X = x / s, Y = y / s, i = Math.floor(X), j = Math.floor(Y), f = X - i, g = Y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };

  // ---------------------------------------------------------------- the name. Each letter 11 wide, 13 high
  const GLYPH = {
    R: ['#########..', '##########.', '.##########', '.###....###', '.###....###', '.##########', '.#########.', '.########..', '.###.####..', '.###..####.', '.###...###.', '####...####', '####...####'],
    F: ['##########', '##########', '.###....##', '.###....##', '.###......', '.######...', '.######...', '.######...', '.###......', '.###......', '.###......', '#####.....', '#####.....'],
    G: ['..########.', '.##########', '###########', '####....###', '###........', '###........', '###..######', '###..######', '###....####', '####...####', '###########', '.##########', '..#######.#'],
    M: ['####...####', '#####.#####', '###########', '###########', '###.###.###', '###.###.###', '###..#..###', '###.....###', '###.....###', '###.....###', '###.....###', '####...####', '####...####'],
    C: ['..########.', '.##########', '###########', '####....###', '###.......#', '###........', '###........', '###........', '###.......#', '####....###', '###########', '.##########', '..########.'],
    B: ['#########..', '##########.', '.###...####', '.###....###', '.###...####', '.#########.', '.#########.', '.###...####', '.###....###', '.###....###', '.###...####', '##########.', '#########..'],
    Y: ['####...####', '####...####', '.###...###.', '.####.####.', '..###.###..', '..#######..', '...#####...', '....###....', '....###....', '....###....', '....###....', '...#####...', '...#####...'],
    0: ['..#######..', '.#########.', '####...####', '###....####', '###...#####', '###..######', '###.###.###', '######..###', '#####...###', '####....###', '####...####', '.#########.', '..#######..'],
    1: ['..####.', '.#####.', '######.', '##.###.', '...###.', '...###.', '...###.', '...###.', '...###.', '...###.', '...###.', '#######', '#######'],
    2: ['.########..', '##########.', '###....####', '##......###', '........###', '.......####', '.....#####.', '...#####...', '..####.....', '.####.....#', '####.....##', '###########', '###########'],
    3: ['.########..', '##########.', '###....####', '.......####', '......####.', '..######...', '..#######..', '......#####', '........###', '###.....###', '####...####', '##########.', '.########..'],
    4: ['.....#####.', '....######.', '...#######.', '..####.###.', '.####..###.', '####...###.', '###....###.', '###########', '###########', '.......###.', '.......###.', '......#####', '......#####'],
    5: ['##########.', '##########.', '###.....##.', '###........', '########...', '##########.', '###....####', '........###', '........###', '###.....###', '####...####', '##########.', '.########..'],
    6: ['...######..', '..########.', '.####...##.', '####.......', '###.#####..', '##########.', '####...####', '###.....###', '###.....###', '###.....###', '####...####', '.#########.', '..#######..'],
    7: ['###########', '###########', '##.....####', '.......###.', '......####.', '......###..', '.....####..', '.....###...', '....####...', '....###....', '...####....', '...####....', '...####....'],
    8: ['..#######..', '.#########.', '####...####', '###.....###', '####...####', '.#########.', '.#########.', '####...####', '###.....###', '###.....###', '####...####', '.#########.', '..#######..'],
    9: ['..#######..', '.#########.', '####...####', '###.....###', '###.....###', '####...####', '.##########', '..#####.###', '........###', '.......####', '.##...####.', '.########..', '..######...'],
    T: ['###########', '###########', '###########', '#...###...#', '....###....', '....###....', '....###....', '....###....', '....###....', '....###....', '....###....', '...#####...', '...#####...'],
    I: ['#######', '#######', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..', '..###..', '#######', '#######'],
    K: ['####...####', '####..####.', '.###.####..', '.#######...', '.######....', '.#####.....', '.#####.....', '.######....', '.#######...', '.###.####..', '.###..####.', '####...####', '####...####'],
    N: ['####...####', '#####..####', '#####...###', '######..###', '######..###', '#######.###', '###.###.###', '###.#######', '###..######', '###..######', '###...#####', '####..#####', '####...####'],
    V: ['####...####', '####...####', '.###...###.', '.###...###.', '.###...###.', '.####.####.', '..###.###..', '..###.###..', '..#######..', '...#####...', '...#####...', '....###....', '....###....'],
    A: ['...#####...', '...#####...', '..#######..', '..###.###..', '..###.###..', '.####.####.', '.###...###.', '.#########.', '.#########.', '###########', '###.....###', '####...####', '####...####'],
    L: ['####......', '####......', '.###......', '.###......', '.###......', '.###......', '.###......', '.###......', '.###....##', '.###....##', '##########', '##########', '##########'],
    P: ['#########..', '##########.', '.##########', '.###....###', '.###....###', '.##########', '.#########.', '.########..', '.###.......', '.###.......', '.###.......', '#####......', '#####......'],
    Z: ['###########', '###########', '###########', '#.....#####', '.....####..', '....####...', '...####....', '..####.....', '.####......', '#####.....#', '###########', '###########', '###########'],
    U: ['####...####', '####...####', '.###...###.', '.###...###.', '.###...###.', '.###...###.', '.###...###.', '.###...###.', '.###...###.', '.####.####.', '.#########.', '..#######..', '...#####...'],
    D: ['#########..', '##########.', '.###...####', '.###....###', '.###....###', '.###....###', '.###....###', '.###....###', '.###....###', '.###....###', '.###...####', '##########.', '#########..'],
    O: ['..#######..', '.#########.', '###########', '####...####', '###.....###', '###.....###', '###.....###', '###.....###', '###.....###', '####...####', '###########', '.#########.', '..#######..'],
    H: ['####...####', '####...####', '.###...###.', '.###...###.', '.###...###.', '.#########.', '.#########.', '.#########.', '.###...###.', '.###...###.', '.###...###.', '####...####', '####...####'],
    E: ['##########', '##########', '.###....##', '.###....##', '.###......', '.######...', '.######...', '.######...', '.###......', '.###....##', '.###....##', '##########', '##########'],
    W: ['####...####', '####...####', '.###...###.', '.###...###.', '.###.#.###.', '.###.#.###.', '.###.#.###.', '.#########.', '.#########.', '.#########.', '..###.###..', '..###.###..', '..##...##..'],
    S: ['..########.', '.##########', '###########', '####....###', '#####......', '.########..', '..########.', '...########', '......#####', '###....####', '###########', '##########.', '.########..'],
  };
  /** a word as a set of filled pixels, k times as big, with the stairs taken off its corners */
  function word(text, k, gap) {
    const L = [...text].map(c => GLYPH[c]), W = L.reduce((a, G) => a + G[0].length, 0) + gap * (L.length - 1), H = 13, M = new Uint8Array(W * H); let x0 = 0; const starts = [];
    for (const G of L) { starts.push([x0 * k, G[0].length * k]); for (let y = 0; y < H; y++) for (let x = 0; x < G[y].length; x++) if (G[y][x] === '#') M[y * W + x0 + x] = 1; x0 += G[0].length + gap; }
    const g = (x, y) => x >= 0 && y >= 0 && x < W && y < H ? M[y * W + x] : 0, w = W * k, h = H * k, o = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const X = Math.floor(x / k), Y = Math.floor(y / k), fx = x % k, fy = y % k, sx = fx < k / 2 ? -1 : 1, sy = fy < k / 2 ? -1 : 1, dx = sx < 0 ? fx : k - 1 - fx, dy = sy < 0 ? fy : k - 1 - fy, c = g(X, Y); let v = c;
      if (dx + dy < k - 1 - (k > 2 ? 1 : 0)) { if (c && !g(X + sx, Y) && !g(X, Y + sy)) v = 0; else if (!c && g(X + sx, Y) && g(X, Y + sy) && g(X + sx, Y + sy)) v = 1; } o[y * w + x] = v;
    }
    return {w, h, o, starts};
  }
  function carve(g, D, X, Y, col, seed, moss) {
    const {w, h, o} = D, f = (x, y) => x >= 0 && y >= 0 && x < w && y < h ? o[y * w + x] : 0, R = rnd(seed), px = (x, y, c) => { g.fillStyle = c; g.fillRect(X + x, Y + y, 1, 1); };
    for (let y = -2; y < h + 5; y++) for (let x = -2; x < w + 2; x++) { let near = false; for (let j = -2; j <= 2 && !near; j++) for (let i = -2; i <= 2; i++) if (Math.abs(i) + Math.abs(j) < 4 && f(x + i, y + j)) { near = true; break; } if (near || f(x, y - 3) || f(x, y - 4)) px(x, y, '#14100d'); }          // its dark edge, thicker underneath
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!f(x, y)) continue; const grain = soft(x * 0.55 + seed, y * 2.1, 3) - 0.5; let k = y / h * (col.length - 1) + grain * 1.5; let c = col[Math.max(0, Math.min(col.length - 1, Math.round(k)))];
      if (!f(x, y - 1) || !f(x - 1, y) && f(x + 1, y)) c = col.light; else if (!f(x, y + 1) || !f(x + 1, y)) c = col.dark; else if (!f(x, y + 2)) c = col.low; px(x, y, c);
    }
    for (let k = 0; k < w / 7; k++) {                                          // cracks
      let x = R() * w | 0, y = R() * h | 0; for (let n = 3 + R() * 6; n > 0; n--) { if (f(x, y) && f(x + 1, y) && f(x, y + 1) && f(x, y - 1)) { px(x, y, col.dark); if (f(x + 1, y)) px(x + 1, y, col.light); } y++; x += R() < 0.35 ? (R() < 0.5 ? 1 : -1) : 0; }
    }
    if (moss) for (let x = 0; x < w; x++) {                                    // and what has grown over the top and runs down it
      const n = soft(x + seed * 3, 7, 5); if (n < 0.42) continue; for (let y = 0; y < h; y++) if (f(x, y) && !f(x, y - 1)) { const L = Math.round((n - 0.36) * 11 + at(x, y) * 3); for (let q = 0; q < L && f(x, y + q); q++) px(x, y + q, q === 0 ? moss[0] : q === L - 1 ? moss[2] : moss[1]); }
    }
  }
  const wood = Object.assign(['#ffd569', '#f8ba42', '#ea9a30', '#d67c26', '#b9601f'], {light: '#fff0ad', dark: '#8a3f16', low: '#a9541b'}), bone = Object.assign(['#f4ecd3', '#e6dfbd', '#cfd0a0', '#b0bd84', '#8ea56b'], {light: '#fffbe9', dark: '#5a6f42', low: '#7c935c'});
  let nameC = null;
  function logo() {
    if (nameC) return nameC; const A = word('TIKI', 2, 2), B = word('INVASION', 3, 1), c = mk(B.w + 12, A.h + B.h + 20), g = c.getContext('2d');
    carve(g, A, Math.round((c.width - A.w) / 2), 3, wood, 5, null); const X = 6, Y = A.h + 10; carve(g, B, X, Y, bone, 11, ['#a7d15a', '#6fa53c', '#4c7a2e']);
    const [ox, ow] = B.starts[6], cx = X + ox + ow / 2; c.eyes = [[Math.round(cx - 6), Y + 17], [Math.round(cx + 2), Y + 17]];                       // something looks out of the O
    return (nameC = c);
  }

  /** other words, carved the same way: [[text, size], ...] beside each other, in wood or in bone */
  function sign(parts, bony) { const L = parts.map(([t, k]) => word(t, k, k > 2 ? 1 : 2)), gap = 14, w = L.reduce((a, D) => a + D.w, 0) + gap * (L.length - 1), h = Math.max(...L.map(D => D.h)), c = mk(w + 8, h + 9), g = c.getContext('2d'); let x = 4; L.forEach((D, i) => { carve(g, D, x, 3 + h - D.h, bony ? bone : wood, 7 + i * 4, bony ? ['#a7d15a', '#6fa53c', '#4c7a2e'] : null); x += D.w + gap; }); return c; }

  /** flames: columns of light, each jumping on its own */
  function flame(q, x, y, w, h, t, seed) { for (let i = -w; i <= w; i++) { const e = 1 - Math.pow(Math.abs(i) / (w + 0.6), 1.7), n = 0.55 + 0.45 * Math.sin(t * 11 + i * 1.9 + seed) * Math.sin(t * 7.3 - i * 1.1 + seed * 2.7), L = Math.max(1, Math.round(h * e * (0.55 + 0.6 * n))); for (let k = 0; k < L; k++) { const u = k / L + Math.abs(i) / (w + 1) * 0.35; q.fillStyle = u < 0.26 ? '#fff6c4' : u < 0.5 ? '#ffd24a' : u < 0.76 ? '#f7902a' : '#c9421c'; q.fillRect(Math.round(x + i + Math.sin(t * 5 + k * 0.5 + seed) * k / h * 1.6), Math.round(y - k), 1, 1); } } }

  // ---------------------------------------------------------------- the studio: a mask comes down in the dark, two torches catch, the name is hammered in under it
  function mask() {
    const c = mk(96, 118), g = c.getContext('2d'), P = [[0, 20], [5, 25], [16, 30], [38, 30], [56, 26], [70, 19], [80, 11]], X0 = 48, Y0 = 34, hw = y => { if (y < 0 || y > 80) return -1; for (let i = 1; i < P.length; i++) if (y <= P[i][0]) { const [a, b] = P[i - 1], [d, e] = P[i]; return b + (e - b) * (y - a) / (d - a); } return -1; }, px = (x, y, k) => { g.fillStyle = k; g.fillRect(x, y, 1, 1); };
    const R = rnd(31), leaf = (a, L, k) => { const [d, m, l] = k; for (let q = 0; q < L; q++) { const u = q / L, w = Math.sin(Math.PI * Math.min(1, u * 1.08 + 0.06)) * 5.4 + 0.6, x = X0 + Math.sin(a) * (10 + q) + Math.sin(a) * u * u * 9, y = Y0 + 8 - Math.cos(a) * q + u * u * Math.abs(Math.sin(a)) * 12; for (let i = -Math.ceil(w) - 1; i <= Math.ceil(w) + 1; i++) { const e = Math.abs(i) > w; if (e && Math.abs(i) > w + 1.4) continue; px(Math.round(x + i * Math.cos(a) * 0.95), Math.round(y + i * Math.sin(a) * 0.95), e ? '#14100d' : Math.abs(i) < 0.8 ? l : i < 0 ? m : d); } } };
    for (const [a, L] of [[-1.15, 30], [1.15, 30], [-0.78, 34], [0.78, 34], [-0.4, 36], [0.4, 36], [0, 38]]) leaf(a, L + (R() * 3 | 0), Math.abs(a) > 0.9 ? ['#2c5a30', '#3b7540', '#59994f'] : ['#377038', '#4d9147', '#86c562']);
    for (let y = -2; y <= 83; y++) for (let x = -34; x <= 34; x++) { const u = Math.abs(x), w = hw(Math.max(0, Math.min(80, y))); if (u <= w + 2 && !(y >= 0 && y <= 80 && u <= w)) px(X0 + x, Y0 + y, '#14100d'); }
    const W = ['#59311a', '#6d3f20', '#814d28', '#965d32', '#aa6e3d', '#bd814c'];
    for (let y = 0; y <= 80; y++) for (let x = -31; x <= 31; x++) {
      const u = Math.abs(x), w = hw(y); if (u > w) continue; const grain = soft(x * 1.1 + 60, y * 0.32 + 9, 3.4), yb = 20 + (26 - u) * 0.34; let k = 3.4 - Math.pow(u / w, 3) * 2.6 + (grain - 0.5) * 2.4 - (y > 66 ? 0.7 : 0), col = W[Math.max(0, Math.min(5, Math.round(k)))];
      if (u > w - 1.5) col = W[0]; if (y < 2) col = '#c98f58';
      const d = u * 0.9 + Math.abs(y - 11) * 1.15; if (d < 7.4) col = d < 2.6 ? '#fff0c4' : d < 5 ? '#f0922e' : '#7a2d18';                                    // the sun on its forehead
      if (u >= 3 && u <= 28 && y >= yb && y < yb + 7 && u < w - 1) col = y < yb + 1.2 ? '#ffb25a' : y > yb + 5.4 ? '#7a2d18' : '#d9682a';                // brows
      if (u >= 6 && u <= 24 && y >= yb + 7 && y < yb + 16 - Math.abs(u - 14) * 0.22) col = y < yb + 8 ? '#2a1610' : '#0f0a09';                              // eyes: holes, lit from inside later on
      const nw = (y - 34) * 0.42 + 2; if (y >= 32 && y <= 50 && u <= nw) col = u > nw - 1.4 ? W[0] : u < 1.6 ? '#d59a62' : '#b0713f'; if (y >= 46 && y <= 49 && u >= 3 && u <= 6) col = '#1d110c';
      for (let q = 0; q < 3; q++) { const s = 43 + q * 4 + (30 - u) * 0.35; if (u > 14 + q && u < w - 3 && y >= s && y < s + 2) col = q === 1 ? '#efe3c3' : '#2f9a8a'; }                                                // paint on its cheeks
      const mw = Math.min(w - 6, 19); if (y >= 57 && y <= 71 && u <= mw) { const row = y - 57, edge = row === 0 || row === 14 || u > mw - 1; col = edge ? '#2a1610' : '#120b09'; const tx = (u + 1) % 6; if (!edge && tx !== 0 && (row >= 1 && row <= 5 - (tx === 1 || tx === 5 ? 1 : 0) || row <= 13 && row >= 9 + (tx === 1 || tx === 5 ? 1 : 0))) col = row === 1 || row === 13 ? '#c3b48c' : '#f3e8c9'; }
      px(X0 + x, Y0 + y, col);
    }
    for (let k = 0; k < 9; k++) { let x = X0 - 26 + R() * 52 | 0, y = Y0 + 6 + R() * 66 | 0; for (let n = 4 + R() * 8; n > 0; n--) { const u = Math.abs(x - X0), v = y - Y0; if (u < hw(v) - 2 && v < 78) { g.globalAlpha = 0.5; px(x, y, '#2a1610'); g.globalAlpha = 1; } y++; if (R() < 0.3) x += R() < 0.5 ? 1 : -1; } }
    c.eyes = []; for (let y = 24; y < 46; y++) for (let x = -24; x <= 24; x++) { const u = Math.abs(x), yb = 20 + (26 - u) * 0.34; if (u >= 7 && u <= 23 && y >= yb + 8 && y < yb + 15 - Math.abs(u - 14) * 0.22) c.eyes.push([X0 + x, Y0 + y, Math.hypot((u - 14) / 7, (y - yb - 11) / 3.6)]); } return c;
  }
  const HIT = 1.05, TORCH = [1.42, 1.58], NAME = 1.95, STEP = 0.13, ALL = 2.6, OUT = 4.35, LEN = 5.1;
  function intro() {
    const el = mk(480, 270), g = el.getContext('2d'); el.className = 'title-art'; let W = 480, H = 270, L = null, l = null, F = null, f = null, C = null, c = null; const M = mask(), A = word('KLOPSZ', 3, 2), B = word('STUDIOS', 1, 5), nameC2 = [], sub = mk(B.w + 8, B.h + 10); carve(sub.getContext('2d'), B, 3, 3, wood, 8, null);
    A.starts.forEach(([x, w], i) => { const k = mk(w + 8, A.h + 10), one = word('KLOPSZ'[i], 3, 0); carve(k.getContext('2d'), one, 3, 3, bone, 20 + i * 7, ['#a7d15a', '#6fa53c', '#4c7a2e']); const white = mk(k.width, k.height), q = white.getContext('2d'); q.drawImage(k, 0, 0); q.globalCompositeOperation = 'source-atop'; q.fillStyle = '#fff6d8'; q.fillRect(0, 0, k.width, k.height); nameC2.push([k, x, white]); });
    return {el, len: LEN,
      size(w, h) { if (F && w === W && h === H) return; W = w; H = h; el.width = w; el.height = h; F = mk(w, h); f = F.getContext('2d'); C = mk(w, h); c = C.getContext('2d'); L = mk(w >> 1, h >> 1); l = L.getContext('2d'); g.imageSmoothingEnabled = f.imageSmoothingEnabled = false; },
      frame(t) {
        if (!F) this.size(W, H); const cx = W / 2, my = Math.round(H * 0.5 - 132), down = t < HIT ? Math.pow(Math.max(0, (t - HIT + 0.17) / 0.17), 2.2) : 1, bump = t > HIT ? Math.round(Math.abs(Math.sin((t - HIT) * 22)) * 5 * Math.exp(-(t - HIT) * 9)) : 0; let shake = t > HIT ? 7 * Math.exp(-(t - HIT) * 8) : 0; for (let k = 0; k < 6; k++) { const s = t - NAME - k * STEP; if (s > 0) shake += 2.2 * Math.exp(-s * 16); } if (t > ALL) shake += 4 * Math.exp(-(t - ALL) * 10);
        const sx = Math.round((at(t * 60 | 0, 1) * 2 - 1) * shake), sy = Math.round((at(t * 60 | 0, 2) * 2 - 1) * shake), mx = Math.round(cx - 48) + sx, y0 = Math.round(my - (1 - down) * 150) - bump + sy, ground = my + 121 + sy, eyes = Math.min(1, Math.max(0, (t - HIT - 0.1) * 5)) * (0.82 + 0.18 * Math.sin(t * 9)) + (t > ALL ? 0.9 * Math.exp(-(t - ALL) * 3) : 0);
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#050508'; g.fillRect(0, 0, W, H); f.globalCompositeOperation = 'source-over'; f.clearRect(0, 0, W, H);
        // what stands there
        const tx = [cx - 118, cx + 118]; tx.forEach((x, k) => { x = Math.round(x) + sx; f.fillStyle = '#14100d'; f.fillRect(x - 3, ground - 52, 7, 54); f.fillStyle = '#7a4a26'; f.fillRect(x - 2, ground - 51, 5, 52); f.fillStyle = '#a0683a'; f.fillRect(x - 2, ground - 51, 2, 52); f.fillStyle = '#d9b06a'; for (let q = 0; q < 3; q++) f.fillRect(x - 3, ground - 49 + q * 3, 7, 1); void k; });
        if (t > HIT - 0.17) f.drawImage(M, mx, y0);
        nameC2.forEach(([k, x, w], i) => { const s = t - NAME - i * STEP; if (s < 0) return; const X = Math.round(cx - A.w / 2) + x - 3 + sx, Y = Math.round(H * 0.5 + 6) - 3 + sy - Math.round(9 * Math.exp(-s * 26)); f.drawImage(s < 0.05 ? w : k, X, Y); });
        if (t > ALL) f.drawImage(sub, Math.round(cx - B.w / 2) - 3 + sx, Math.round(H * 0.5 + 54) - 3 + sy);
        // and what light there is on it
        c.clearRect(0, 0, W, H); c.drawImage(F, 0, 0); l.globalCompositeOperation = 'source-over'; const am = Math.min(1, Math.max(0, (t - NAME) / 0.7)); l.fillStyle = `rgb(${16 + 74 * am | 0},${15 + 68 * am | 0},${28 + 58 * am | 0})`; l.fillRect(0, 0, L.width, L.height); l.globalCompositeOperation = 'lighter';
        const lamp = (x, y, r, a, k) => { if (a <= 0) return; const G = l.createRadialGradient(x / 2, y / 2, 0, x / 2, y / 2, r / 2); G.addColorStop(0, `rgba(${k},${Math.min(1, a)})`); G.addColorStop(0.4, `rgba(${k},${Math.min(1, a) * 0.42})`); G.addColorStop(1, `rgba(${k},0)`); l.fillStyle = G; l.fillRect(0, 0, L.width, L.height); };
        if (t > HIT) lamp(cx, my + 80, 190, Math.exp(-(t - HIT) * 7) * 1.1, '255,236,200'); TORCH.forEach((T0, k) => { const s = t - T0; if (s > 0) lamp(tx[k], ground - 62, 230, (0.82 + 0.1 * Math.sin(t * 9 + k * 2)) * Math.min(1, s * 5) + 0.6 * Math.exp(-s * 6), '255,176,92'); }); lamp(cx, my + 66, 90, eyes * 0.5, '255,120,50'); lamp(cx, H * 0.5 + 34, 300, Math.min(1, Math.max(0, t - NAME) * 3) * 0.75, '255,226,190');
        f.globalCompositeOperation = 'multiply'; f.imageSmoothingEnabled = true; f.drawImage(L, 0, 0, L.width * 2, L.height * 2); f.imageSmoothingEnabled = false; f.globalCompositeOperation = 'destination-in'; f.drawImage(C, 0, 0); g.drawImage(F, 0, 0);
        if (t > HIT - 0.17) for (const [x, y, d] of M.eyes) { const e = eyes - d * 0.35; if (e <= 0.05) continue; g.globalAlpha = Math.min(1, e * 1.4); g.fillStyle = d < 0.34 ? '#fff3b8' : d < 0.68 ? '#ffb03a' : '#e4491c'; g.fillRect(mx + x, y0 + y, 1, 1); } g.globalAlpha = 1;
        TORCH.forEach((T0, k) => { const s = t - T0; if (s > 0) flame(g, Math.round(tx[k]) + sx, ground - 52, 5, Math.round(18 * Math.min(1, s * 6) + 16 * Math.exp(-s * 5)), t, 2 + k * 5); });
        // embers before it, dust when it lands, sparks after
        for (let k = 0; k < 46; k++) { const p = at(k, 21), q = at(k, 22), life = 1.4 + p * 1.8, u = ((t + q * 9) / life) % 1, s = t > TORCH[1] && k % 2 ? tx[k % 4 < 2 ? 0 : 1] : cx + (at(k, 23) - 0.5) * W * 0.8; g.globalAlpha = (1 - u) * Math.min(1, t * 1.6) * 0.8; g.fillStyle = u < 0.3 ? '#ffd96b' : u < 0.65 ? '#f7902a' : '#b8391a'; g.fillRect(Math.round(s + Math.sin(t * 1.5 + k) * 6 + (at(k, 24) - 0.5) * 16), Math.round(t > TORCH[1] && k % 2 ? ground - 58 - u * 90 : H - u * H * 0.75), 1, 1); }
        const s = t - HIT; if (s > 0 && s < 1.1) for (let k = 0; k < 90; k++) { const d = k % 2 ? 1 : -1, v = 40 + at(k, 31) * 150, x = cx + d * (14 + v * (1 - Math.exp(-s * 3.4)) * 0.62), y = ground - Math.max(0, at(k, 32) * 60 * s - 34 * s * s) - at(k, 33) * 4, r = 1 + (at(k, 34) * 3 | 0); g.globalAlpha = Math.max(0, 0.6 - s * 0.6); g.fillStyle = k % 3 ? '#6b5f55' : '#93857a'; g.fillRect(Math.round(x), Math.round(y), r, r); }
        g.globalAlpha = 1; if (t > OUT) { g.globalAlpha = Math.min(1, (t - OUT) / (LEN - OUT - 0.15)); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
      }};
  }

  // ---------------------------------------------------------------- the picture
  function create(A) {
    const S = A.sprites, el = mk(480, 270), g = el.getContext('2d'); el.className = 'title-art'; let W = 0, H = 0, back = null, land = null, front = null, F = null, f = null, Mk = null, m = null, copy = null, cq = null, dark = null, ridge = null, stars = [];
    const list = Object.fromEntries(A.props.list.map(p => [p.k, p])), ready = im => im && (im.getContext || im.complete && im.naturalWidth), cell = (q, im, col, row, x, y) => q.drawImage(im, col * S.w, row * S.h, S.w, S.h, Math.round(x - S.w / 2), Math.round(y - 37), S.w, S.h);
    const prop = (q, k, x, y, flip) => { const p = list[k]; if (!p) return; x = Math.round(x - p.w / 2); y = Math.round(y - p.h); q.fillStyle = 'rgba(8,10,8,.38)'; for (let j = 0; j < 4; j++) { const w = p.w * (0.92 - Math.abs(j - 1.5) * 0.16); q.fillRect(Math.round(x + p.w / 2 - w / 2), y + p.h - 2 + j, Math.round(w), 1); } if (flip) { q.save(); q.translate(x + p.w, y); q.scale(-1, 1); q.drawImage(A.propImg, p.x, p.y, p.w, p.h, 0, 0, p.w, p.h); q.restore(); } else q.drawImage(A.propImg, p.x, p.y, p.w, p.h, x, y, p.w, p.h); };
    /** a palm against the sky: a bent stem and its leaves, each a drooping row of blades */
    function palm(q, x, y, h, lean, col, rim, seed) {
      const R = rnd(seed); q.fillStyle = col; let tx = x; for (let k = 0; k <= h; k++) { const u = k / h, w = Math.max(2, Math.round(5 - 3 * u)); tx = x + lean * u * u; q.fillRect(Math.round(tx - w / 2), Math.round(y - k), w, 1); if (k % 6 === 0) q.fillRect(Math.round(tx - w / 2) - 1, Math.round(y - k), w + 2, 1); }
      const top = y - h; for (let n = 0; n < 9; n++) {
        const a = -Math.PI * (0.02 + 0.96 * n / 8) + (R() - 0.5) * 0.2, L = 24 + R() * 12, dx = Math.cos(a), dy = Math.sin(a); for (let k = 0; k < L; k++) { const u = k / L, X = tx + dx * k, Y = top + dy * k * 0.62 + u * u * 24, b = Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.12)) * 6; q.fillStyle = col; q.fillRect(Math.round(X), Math.round(Y) - 1, 1, 2); if (k % 2 === 0) q.fillRect(Math.round(X), Math.round(Y), 1, Math.max(1, Math.round(b))); if (rim && dy < 0 && k % 3 === 0) { q.fillStyle = rim; q.fillRect(Math.round(X), Math.round(Y) - 1, 1, 1); } }
      } q.fillStyle = col; q.fillRect(Math.round(tx) - 3, Math.round(top) - 1, 7, 5);
    }
    function paint() {
      const cx = W / 2, hz = Math.round(H * 0.585), R = rnd(77); ridge = x => hz + Math.round(5 * Math.sin((x - cx) * 0.014 + 0.6) + 3 * Math.sin((x - cx) * 0.037) - Math.min(9, Math.pow((x - cx) / 200, 2) * 5));
      // ---- the sky: dusk going out, in bands, their edges broken up
      back = mk(W, H); let q = back.getContext('2d'); const sky = ['#0a0e24', '#0d1330', '#131a3d', '#1b2149', '#272752', '#372c58', '#4b325b', '#64395b', '#824256', '#a24f4f', '#c26447', '#dc8044']; for (let y = 0; y < hz + 14; y++) for (let x = 0; x < W; x++) { const v = Math.pow(y / (hz + 8), 1.25) * (sky.length - 1) + ((x + y) % 2 ? 0.24 : -0.24) + (soft(x, y * 3, 46) - 0.5) * 0.9; q.fillStyle = sky[Math.max(0, Math.min(sky.length - 1, Math.round(v)))]; q.fillRect(x, y, 1, 1); }
      stars = []; for (let k = 0; k < W / 4.4; k++) { const x = R() * W | 0, y = Math.pow(R(), 1.6) * hz * 0.72 | 0; stars.push([x, y, R(), R() < 0.12]); }
      const mx = Math.round(cx + Math.min(176, W * 0.36)), my = 58, r = 31; for (let y = -r - 22; y <= r + 22; y++) for (let x = -r - 22; x <= r + 22; x++) {
        const d = Math.hypot(x, y); if (d > r) { if (d < r + 20 && (x + y) % 2 === 0) { q.fillStyle = `rgba(246,226,176,${(0.13 * (1 - (d - r) / 20)).toFixed(3)})`; q.fillRect(mx + x, my + y, 1, 1); } continue; }
        const n = soft(x + 90, y + 40, 9) * 0.6 + soft(x + 20, y + 80, 4) * 0.4, rim = d > r - 3 && x + y > 6; q.fillStyle = rim ? '#d9b98a' : n > 0.62 ? '#e2c795' : n > 0.55 ? '#ecd6a6' : '#f7e8c1'; q.fillRect(mx + x, my + y, 1, 1); }
      // ---- the town they come from, far off, a light on here and there
      q.fillStyle = '#231c3a'; for (let x = -4; x < W;) { const w = 7 + R() * 15 | 0, big = Math.abs(x - cx + 122) < 16, h = big ? 46 : 8 + R() * R() * 30 | 0, y = ridge(Math.max(0, x)) - h + 6; q.fillStyle = '#231c3a'; q.fillRect(x, y, w, h + 12); if (R() < 0.3) q.fillRect(x + (w >> 1), y - 5, 1, 5); q.fillStyle = '#392a4b'; q.fillRect(x + w - 1, y, 1, h); for (let j = y + 3; j < y + h - 7; j += 4) for (let i = x + 2; i < x + w - 2; i += 3) if (R() < 0.1) { q.fillStyle = R() < 0.7 ? '#f0a63c' : '#c9743a'; q.fillRect(i, j, 1, 2); } x += w + (R() < 0.4 ? R() * 5 | 0 : 0); }
      for (const [x, h, l, s] of [[cx - 226, 84, 12, 3], [cx - 104, 58, 14, 9], [cx + 98, 64, -16, 21], [cx + 238, 92, -18, 5], [cx - 330, 78, 20, 6], [cx + 340, 88, -12, 8], [cx - 420, 70, 10, 4], [cx + 430, 74, 12, 7]]) if (x > -50 && x < W + 50) palm(q, x, ridge(Math.max(0, Math.min(W, x))) + 8, h, l, '#171329', '#5b3a52', s);
      // ---- the hill and the clearing
      land = mk(W, H); q = land.getContext('2d'); const G = ['#33592e', '#3c6733', '#457439', '#4f8140', '#5b8f47'], Di = ['#5e4a33', '#6b5539', '#786141', '#866d49'], fx = cx - 138, fy = H - 38;
      for (let x = 0; x < W; x++) for (let y = ridge(x); y < H; y++) {
        const n = soft(x, y * 1.6, 13) * 0.62 + soft(x + 300, y * 1.7, 4) * 0.38 + (at(x, y) - 0.5) * 0.18, dc = Math.hypot((x - fx) / 92, (y - fy) / 30), py = (y - ridge(x)) / (H - ridge(x)), dp = Math.abs(x - cx - 26 * Math.sin(py * 2.6) + 10) / (9 + 44 * py), dirt = Math.min(dc, dp) + (soft(x, y, 6) - 0.5) * 0.7;
        const k = Math.max(0, Math.min(1, (n - 0.2) / 0.6)); q.fillStyle = dirt < 0.86 ? Di[Math.min(3, k * 4 | 0)] : dirt < 0.98 ? '#4a4a2c' : G[Math.min(4, k * 5 | 0)]; q.fillRect(x, y, 1, 1);
        if (dirt < 0.8 && at(x + 7, y) < 0.006) { q.fillStyle = '#9b8259'; q.fillRect(x, y, 2, 1); q.fillStyle = '#4b3b29'; q.fillRect(x, y + 1, 2, 1); }
        if (dirt > 1 && at(x, y + 3) < 0.022) { q.fillStyle = '#69a04f'; q.fillRect(x, y - 2, 1, 3); q.fillRect(x + 2, y - 1, 1, 2); }
      }
      for (let x = 0; x < W; x++) { const y = ridge(x), h = 1 + at(x, 5) * 4 | 0; q.fillStyle = '#2b4a28'; q.fillRect(x, y - h, 1, h + 1); }                              // long grass along the top of it
      const put = [['pine-tree', cx - 246, hz + 26], ['dead-tree', cx + 226, hz + 30], ['gravestone', cx + 150, hz + 20], ['broken-gravestone', cx + 180, hz + 27], ['gravestone', cx + 122, hz + 28], ['bush', cx - 88, hz + 20], ['bush', cx + 86, hz + 20], ['pine-tree', cx - 330, hz + 40], ['dead-tree', cx + 330, hz + 44], ['pine-tree', cx + 400, hz + 30], ['small-tree', cx - 410, hz + 36],
        ['tent', cx - 198, hz + 48], ['totem-pole', cx + 104, H - 34], ['skull-on-a-pole', cx + 142, H - 48], ['stacked-crates', cx - 236, H - 36], ['tiki-statue', cx + 232, H - 30], ['skull-on-a-pole', cx + 262, H - 40], ['tree-stump', cx + 178, H - 18], ['weapon-crate', cx - 88, H - 12], ['log-seat', cx - 104, H - 32], ['cold-campfire', fx, fy + 6], ['bush', cx - 268, H - 8], ['bush', cx + 266, H - 6], ['mushrooms', cx - 214, H - 10], ['berry-bush', cx - 340, H - 14], ['fern', cx + 342, H - 12], ['bush', cx - 420, H - 20], ['bush', cx + 424, H - 24]];
      for (const [k, x, y] of put.sort((a, b) => a[2] - b[2])) if (x > -40 && x < W + 40) prop(q, k, x, y);
      const torches = [[cx - 74, H - 46], [cx + 74, H - 46]]; for (const [x, y] of torches) prop(q, 'torch-post', x, y); front = {fire: [fx, fy - 1], torches: torches.map(([x, y]) => [x, y - 25]), you: [fx - 28, fy + 4]};
      F = mk(W, H); f = F.getContext('2d'); copy = mk(W, H); cq = copy.getContext('2d'); Mk = mk(Math.ceil(W / 2), Math.ceil(H / 2)); m = Mk.getContext('2d'); f.imageSmoothingEnabled = false;
      // darker towards the top and the edges: the name and the buttons stand on it
      dark = mk(W, H); q = dark.getContext('2d'); let v = q.createLinearGradient(0, 0, 0, H); v.addColorStop(0, 'rgba(6,8,20,.5)'); v.addColorStop(0.35, 'rgba(6,8,20,.12)'); v.addColorStop(1, 'rgba(6,8,12,.12)'); q.fillStyle = v; q.fillRect(0, 0, W, H); v = q.createRadialGradient(cx, H * 0.52, H * 0.35, cx, H * 0.52, W * 0.62); v.addColorStop(0, 'rgba(4,5,10,0)'); v.addColorStop(1, 'rgba(4,5,10,.5)'); q.fillStyle = v; q.fillRect(0, 0, W, H);
    }
    let shade = null; function shades() { if (shade) return shade; if (!A.zombies.every(ready)) return null; shade = A.zombies.map(im => { const c = mk(im.naturalWidth || im.width, im.naturalHeight || im.height), q = c.getContext('2d'); q.drawImage(im, 0, 0); q.globalCompositeOperation = 'source-atop'; q.fillStyle = 'rgba(17,13,30,.93)'; q.fillRect(0, 0, c.width, c.height); return c; }); return shade; }
    const T = {el, logo,
      size(w, h) { if (w === W && h === H && back) return; W = w; H = h; el.width = w; el.height = h; g.imageSmoothingEnabled = false; back = null; },
      /** beat: how far into the tune you are (its beats, 160 to a round), if it plays: they can't help moving to it */
      frame(t, beat = -1) {
        const b = beat >= 0 ? beat : t / 0.5172, bar = Math.floor(b / 4) % 40, part = bar < 4 ? 0 : bar < 12 ? 1 : bar < 20 ? 2 : bar < 28 ? 3 : bar < 36 ? 4 : 0, wild = beat < 0 ? 0 : [0.7, 1, 1.25, 0.55, 1.5][part];
        // one jump to a beat, landing on it. Those with an odd number answer on the beats between
        const hop = (k, big = 1) => { const p = part === 3 ? b / 2 + (k % 2) * 0.5 : b + (k % 2) * 0.5, u = p - Math.floor(p); return Math.round(Math.sin(Math.PI * Math.max(0, (u - 0.34) / 0.66)) * 4 * wild * big); }, lean = k => wild ? Math.round(Math.sin(Math.PI * (b / 2 + k * 0.5)) * 1.4 * wild) : 0, hit = wild ? Math.exp(-(b - Math.floor(b)) * 4) * wild : 0;
        if (!W || !ready(A.propImg)) return; if (!back) paint(); const Zs = shades(), cx = W / 2, Q = S.zseq, P = S.seq, fl = 0.86 + 0.09 * Math.sin(t * 9.1) + 0.05 * Math.sin(t * 23.7);
        g.globalAlpha = 1; g.drawImage(back, 0, 0); for (const [x, y, p, big] of stars) { const a = 0.35 + 0.65 * Math.abs(Math.sin(t * (0.5 + p) + p * 40)); g.globalAlpha = a; g.fillStyle = p < 0.2 ? '#ffd9a0' : '#e9eeff'; g.fillRect(x, y, 1, 1); if (big) { g.globalAlpha = a * 0.35; g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3); } } g.globalAlpha = 1;
        // over the hill they come: always the same slow line, in at one side, out at the other
        if (Zs) for (let k = 0; k < 20; k++) { const gap = (W + 60) / 20, sp = 5, x = W + 30 - ((t * sp + k * gap + at(k, 2) * gap * 2.6) % (W + 60)), c = Q.walk[0] + (wild ? Math.floor(b * 2 + k * 4) : Math.floor(t * (4.6 + at(k, 3)) + k * 3)) % Q.walk[1], y = ridge(Math.max(0, Math.min(W - 1, Math.round(x)))) + 1 - (k % 4) - hop(k); cell(g, Zs[k % Zs.length], c, 1, x + lean(k), y); }
        // the clearing, and everybody in it
        f.globalCompositeOperation = 'source-over'; f.clearRect(0, 0, W, H); f.drawImage(land, 0, 0); const you = A.you(), sh = (x, y) => { f.fillStyle = 'rgba(8,10,8,.4)'; f.fillRect(Math.round(x) - 7, Math.round(y) - 2, 14, 3); f.fillRect(Math.round(x) - 5, Math.round(y) - 3, 10, 5); };
        const near = [[cx + 186, H - 56, 0, 0.1], [cx + 206, H - 26, 1, 0.45], [cx + 160, H - 8, 2, 0.75], [cx + 298, H - 34, 0, 0.3]]; if (A.zombies.every(ready)) for (const [x, y, k, p] of near) { if (x > W + 16) continue; sh(x, y); const n = Math.round(p * 20), arms = part === 4 && wild && Math.floor(b / 2 + k) % 2; cell(f, A.zombies[k], arms ? Q.slam[0] : Q.idle[0] + Math.floor(wild ? b : t * 2.1 + p * 4) % Q.idle[1], 1, x + lean(n), y - hop(n)); }
        if (ready(you)) { sh(...front.you); cell(f, you, P.idle[0] + Math.floor(wild ? b : t * 2.2) % P.idle[1], 0, front.you[0], front.you[1]); }
        cq.clearRect(0, 0, W, H); cq.drawImage(F, 0, 0);
        m.globalCompositeOperation = 'source-over'; m.fillStyle = 'rgb(78,86,130)'; m.fillRect(0, 0, Mk.width, Mk.height); m.globalCompositeOperation = 'lighter'; const lamp = (x, y, r, a) => { const G = m.createRadialGradient(x / 2, y / 2, 0, x / 2, y / 2, r / 2); G.addColorStop(0, `rgba(255,186,104,${a})`); G.addColorStop(0.35, `rgba(214,120,54,${a * 0.62})`); G.addColorStop(0.7, `rgba(120,54,24,${a * 0.26})`); G.addColorStop(1, 'rgba(60,24,10,0)'); m.fillStyle = G; m.fillRect(0, 0, Mk.width, Mk.height); };
        lamp(front.fire[0], front.fire[1] - 4, 128 * (0.94 + 0.08 * fl + 0.05 * hit), Math.min(1, fl + 0.08 * hit)); front.torches.forEach(([x, y], k) => lamp(x, y + 10, 78, 0.72 + 0.12 * Math.sin(t * 8.3 + k * 2.4)));
        f.globalCompositeOperation = 'multiply'; f.imageSmoothingEnabled = true; f.drawImage(Mk, 0, 0, Mk.width * 2, Mk.height * 2); f.imageSmoothingEnabled = false; f.globalCompositeOperation = 'destination-in'; f.drawImage(copy, 0, 0); g.drawImage(F, 0, 0);
        // mist in the hollow
        g.fillStyle = '#8f86a8'; for (let k = 0; k < 9; k++) { const L = 60 + at(k, 9) * 90, x = ((at(k, 4) * 900 + t * (2 + at(k, 6) * 4)) % (W + 2 * L)) - L, y = ridge(Math.max(0, Math.min(W - 1, Math.round(x)))) + 3 + at(k, 5) * 16; g.globalAlpha = 0.055 + 0.05 * at(k, 7); for (let j = 0; j < 5; j++) { const u = L * (1 - Math.abs(j - 2) * 0.24); g.fillRect(Math.round(x - u / 2 + Math.sin(k + j) * 8), Math.round(y + j), Math.round(u), 1); } } g.globalAlpha = 1;
        flame(g, front.fire[0], front.fire[1], 6, 17 + 5 * hit, t, 1); front.torches.forEach(([x, y], k) => flame(g, x, y + 4, 3, 10 + 4 * hit, t, 4 + k * 3));
        for (let k = 0; k < 30; k++) { const L = 1.6 + at(k, 11) * 2.4, u = (t / L + at(k, 12)) % 1, T0 = k % 5 === 4 ? front.torches[k % 2] : front.fire, x = T0[0] + (at(k, 13) - 0.5) * 9 + Math.sin(t * 1.7 + k * 2) * 5 * u + u * 7, y = T0[1] - 8 - u * (46 + at(k, 14) * 40); g.globalAlpha = (1 - u) * 0.95; g.fillStyle = u < 0.35 ? '#ffd96b' : u < 0.7 ? '#f7902a' : '#c9421c'; g.fillRect(Math.round(x), Math.round(y), 1, 1); } g.globalAlpha = 1;
        g.drawImage(dark, 0, 0);
      }};
    return T;
  }
  global.Title = {create, logo, intro, mask, sign, flame, soft, at};
})(typeof window !== 'undefined' ? window : globalThis);
