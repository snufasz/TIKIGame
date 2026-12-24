/* maps.js — map builders. Each returns {name, mw, mh, solid, sand, torches, spawn:[tx,ty], kind}. 1 tile = 16 px. */
(function (global) {
  'use strict';
  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  function base(mw, mh) {
    const solid = new Uint8Array(mw * mh), sand = new Float32Array(mw * mh);
    const rect = (x, y, w, h, v = 1) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < mw && j < mh) solid[j * mw + i] = v; };
    rect(0, 0, mw, 2); rect(0, mh - 2, mw, 2); rect(0, 0, 2, mh); rect(mw - 2, 0, 2, mh);
    return {solid, sand, rect};
  }

  // ------------------------------------------------------------ tiki arena (movement test)
  const FLOORS = ['', 'concrete', 'wood', 'carpet', 'metal', 'mud'];
  function arena() {
    const mw = 120, mh = 84, r = rng(1337);
    const {solid, sand, rect} = base(mw, mh);
    const at = (x, y) => x < 0 || y < 0 || x >= mw || y >= mh ? 1 : solid[y * mw + x];
    const torches = [];
    const room = (x, y, w, h, gaps) => {
      rect(x, y, w, 1); rect(x, y + h - 1, w, 1); rect(x, y, 1, h); rect(x + w - 1, y, 1, h);
      for (const [gx, gy, gw, gh] of gaps) rect(x + gx, y + gy, gw, gh, 0);
      torches.push([x + 2, y + h + 1], [x + w - 3, y + h + 1]);
    };
    room(8, 8, 22, 14, [[9, 13, 4, 1], [21, 4, 1, 4]]);
    room(88, 7, 24, 16, [[0, 6, 1, 4], [10, 15, 5, 1]]);
    room(9, 58, 26, 17, [[11, 0, 5, 1], [25, 8, 1, 4]]);
    room(84, 56, 26, 19, [[0, 9, 1, 4], [12, 0, 4, 1]]);
    room(46, 4, 18, 10, [[7, 9, 4, 1]]);
    rect(40, 26, 16, 1); rect(40, 26, 1, 9); rect(66, 26, 14, 1); rect(79, 26, 1, 10);
    rect(40, 56, 14, 1); rect(40, 48, 1, 9); rect(66, 56, 14, 1); rect(79, 47, 1, 10);
    rect(30, 40, 8, 1); rect(84, 40, 8, 1);
    for (const [px, py] of [[50, 34], [70, 34], [50, 48], [70, 48], [60, 31], [60, 51]]) rect(px, py, 2, 2);
    for (let i = 0; i < 26; i++) {
      const x = 4 + Math.floor(r() * (mw - 12)), y = 4 + Math.floor(r() * (mh - 10));
      if (Math.abs(x - 60) < 14 && Math.abs(y - 42) < 10) continue;
      if (r() < 0.5) rect(x, y, 3 + Math.floor(r() * 4), 1); else rect(x, y, 1, 3 + Math.floor(r() * 3));
    }
    rect(55, 38, 10, 8, 0);
    for (const [tx, ty] of [[52, 37], [68, 37], [52, 46], [68, 46], [60, 28], [60, 55], [34, 42], [88, 42]]) torches.push([tx, ty]);
    const blob = (cx, cy, rad) => { for (let j = -rad; j <= rad; j++) for (let i = -rad; i <= rad; i++) { const x = cx + i, y = cy + j; if (x >= 0 && y >= 0 && x < mw && y < mh && i * i + j * j <= rad * rad) sand[y * mw + x] = 1; } };
    const path = (x0, y0, x1, y1, w) => { const n = Math.hypot(x1 - x0, y1 - y0); for (let k = 0; k <= n; k++) blob(Math.round(x0 + (x1 - x0) * k / n), Math.round(y0 + (y1 - y0) * k / n), w); };
    path(60, 42, 19, 22, 1); path(60, 42, 100, 23, 1); path(60, 42, 22, 58, 1); path(60, 42, 97, 56, 1); path(60, 42, 55, 14, 1);
    blob(60, 42, 5);
    for (let i = 0; i < 12; i++) blob(Math.floor(r() * mw), Math.floor(r() * mh), 1 + Math.floor(r() * 3));
    for (let i = torches.length - 1; i >= 0; i--) { const [tx, ty] = torches[i]; if (at(tx, ty) || at(tx, ty - 1)) torches.splice(i, 1); }
    // a house next to the start: every kind of door, windows with and without glass
    const HX = 67, HY = 37, HW = 17, HH = 9, doors = [], windows = [];
    rect(HX - 1, HY - 1, HW + 2, HH + 2, 0); rect(84, 40, 8, 1, 0);
    rect(HX, HY, HW, 1); rect(HX, HY + HH - 1, HW, 1); rect(HX, HY, 1, HH); rect(HX + HW - 1, HY, 1, HH); rect(HX + 6, HY, 1, HH); rect(HX + 11, HY, 1, HH);
    const door = (x, y, mat, state, hinge, inside) => { rect(HX + x, HY + y, 1, 1, 0); doors.push({x: HX + x, y: HY + y, mat, state, hinge, inside}); };
    const win = (x, y, glass = true) => windows.push({x: HX + x, y: HY + y, glass});
    door(0, 5, 'wood', 'closed', 'top', 'right'); door(6, 3, 'plastic', 'open', 'top', 'left'); door(11, 5, 'metal', 'closed', 'bottom', 'right');
    door(8, 8, 'wood', 'locked', 'left', 'up'); door(14, 8, 'plate', 'locked', 'left', 'up'); door(13, 0, 'plastic', 'locked', 'right', 'down');
    win(0, 2); win(2, 8); win(3, 8); win(4, 8); win(2, 0); win(3, 0); win(8, 0, false); win(9, 0, false); win(16, 3); win(16, 4);
    for (let i = torches.length - 1; i >= 0; i--) { const [tx, ty] = torches[i]; if (tx >= HX - 1 && tx <= HX + HW && ty >= HY && ty <= HY + HH) torches.splice(i, 1); }
    torches.push([HX + 4, HY + 2], [HX + 14, HY + 3]);
    // a strip of floors just south of the start, one of each kind you can hear yourself walk on (grass and sand are all round it)
    const floor = new Uint8Array(mw * mh);
    FLOORS.slice(1).forEach((_, k) => { const x0 = 52 + k * 3; for (let y = 47; y < 50; y++) for (let x = x0; x < x0 + 3; x++) floor[y * mw + x] = k + 1; });
    for (let y = 0; y < HH; y++) for (let x = 0; x < HW; x++) floor[(HY + y) * mw + HX + x] = x <= 6 ? 2 : x <= 11 ? 1 : 4;
    return {doors, windows, floor, name: 'Tiki arena', kind: 'arena', mw, mh, solid, sand, torches, spawn: [60, 42]};
  }

  // ------------------------------------------------------------ pathfinding debug map
  function debug() {
    const mw = 140, mh = 90, r = rng(2024);
    const {solid, sand, rect} = base(mw, mh);
    const labels = [];
    // A: maze (top-left), cells of 4 tiles: 3 open + 1 wall
    {
      const ox = 3, oy = 3, cw = 10, ch = 10, S = 4;
      rect(ox, oy, cw * S + 1, ch * S + 1);
      const seen = new Uint8Array(cw * ch), stack = [[0, 0]]; seen[0] = 1;
      const open = (i, j) => rect(ox + i * S + 1, oy + j * S + 1, S - 1, S - 1, 0);
      open(0, 0);
      while (stack.length) {
        const [i, j] = stack[stack.length - 1];
        const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [i + a, j + b, a, b]).filter(([a, b]) => a >= 0 && b >= 0 && a < cw && b < ch && !seen[b * cw + a]);
        if (!nb.length) { stack.pop(); continue; }
        const [ni, nj, a, b] = nb[Math.floor(r() * nb.length)];
        seen[nj * cw + ni] = 1; open(ni, nj);
        if (a) rect(ox + Math.max(i, ni) * S, oy + j * S + 1, 1, S - 1, 0); else rect(ox + i * S + 1, oy + Math.max(j, nj) * S, S - 1, 1, 0);
        stack.push([ni, nj]);
      }
      for (const j of [1, 5, 8]) rect(ox + cw * S, oy + j * S + 1, 1, S - 1, 0);        // exits on the right side
      for (const i of [2, 7]) rect(ox + i * S + 1, oy + ch * S, S - 1, 1, 0);           // exits at the bottom
      labels.push(['Maze', ox + 18, oy - 1]);
    }
    // B: rooms with single doors (top-right)
    {
      const ox = 92, oy = 3, W = 15, H = 18;
      for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) {
        const x = ox + i * W, y = oy + j * H;
        rect(x, y, W + 1, 1); rect(x, y + H, W + 1, 1); rect(x, y, 1, H + 1); rect(x + W, y, 1, H + 1);
        const side = Math.floor(r() * 4), p = 4 + Math.floor(r() * 8);
        if (side === 0) rect(x + p, y, 2, 1, 0); else if (side === 1) rect(x + p, y + H, 2, 1, 0);
        else if (side === 2) rect(x, y + p, 1, 2, 0); else rect(x + W, y + p, 1, 2, 0);
        if (r() < 0.3) rect(x + 2 + Math.floor(r() * 10), y + H, 2, 1, 0);
      }
      labels.push(['Rooms', ox + 20, oy - 1]);
    }
    // C: pillar forest (bottom-left)
    {
      for (let y = 52; y < 86; y += 3) for (let x = 5; x < 45; x += 3) if (r() < 0.82) rect(x + Math.floor(r() * 2), y + Math.floor(r() * 2), 1, 1);
      labels.push(['Pillars', 20, 50]);
    }
    // D: bottlenecks (bottom-right): walls with 2-tile gaps
    {
      for (const [y, gap] of [[54, 98], [63, 125], [72, 108], [80, 131]]) { rect(90, y, 48, 1); rect(gap, y, 2, 1, 0); }
      labels.push(['Bottlenecks', 108, 51]);
    }
    // E: U trap in the middle (opens north) + long divider walls
    {
      rect(62, 54, 18, 1); rect(62, 40, 1, 15); rect(79, 40, 1, 15);
      rect(50, 20, 1, 22); rect(86, 24, 1, 26);
      labels.push(['U trap', 66, 38]);
    }
    rect(64, 42, 14, 10, 0);   // keep the U interior open
    return {name: 'Debug map', kind: 'debug', mw, mh, solid, sand, torches: [], spawn: [70, 30], labels};
  }

  global.MAPS = {arena, debug, rng};
})(typeof window !== 'undefined' ? window : globalThis);
