/*
 * pathfield.js — the zombies' way to somewhere, worked out for every tile at once (many-source Dijkstra, then which way to
 * step from each tile). The same file runs in two places: on the page (small jobs, and where workers aren't allowed) and as
 * a worker on another processor core, which is where horde.js sends it while the game runs.
 *
 *   PathField.solve(M, W, tiles, avoid, crowdCost, density, dist, fx, fy)
 *     M = {mw, nb, near, extra}: for every tile of the map which of its eight neighbours can be stepped to (bits, in the order of NB), whether it's next to a wall
 *     (that costs a bit more), and what a step onto it costs on top (doors, fences). W = {ox, oy, gw, gh}: the piece of the map it's worked out for; density, dist,
 *     fx, fy cover just that piece (on a small map: all of it)
 *     M.comp: which tiles hang together (horde.js). With that and density (how many stand on each tile) it goes no further than the last one who needs it, and a bit: with
 *     everybody near you that's a small part of the piece. Beyond, dist stays Infinity. reach: no further than this in any case
 *   worker messages: {map: M, gen} | {extra: [[tile, value], ...]} | {job: slot, id, gen, W, tiles, avoid, crowd, density, dist, fx, fy}
 */
(function (global) {
  'use strict';
  let heap = null, hk = null;
  const DX = [1, -1, 0, 0, 1, -1, 1, -1], DY = [0, 0, 1, -1, 1, 1, -1, -1], WALL_PEN = 1.35, SLACK = 18, LEN = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2], LNEAR = LEN.map(l => Math.fround(l * WALL_PEN)), LFREE = LEN.map(l => Math.fround(l));
  function solve(M, W, tiles, avoid, crowdCost, density, dist, fx, fy, reach) {
    const {mw, nb, near, extra} = M, {ox, oy, gw, gh} = W, c0 = gw * gh; if (!heap || heap.length < c0 * 8 + 16) { heap = new Int32Array(c0 * 8 + 16); hk = new Float32Array(c0 * 8 + 16); }
    dist.fill(Infinity); let hn = 0;
    for (const [tx, ty] of tiles) {
      const c = (ty - oy) * gw + tx - ox; if (tx < ox || ty < oy || tx >= ox + gw || ty >= oy + gh || dist[c] === 0) continue; dist[c] = 0;
      let i = hn++; while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= 0) break; heap[i] = heap[p]; hk[i] = hk[p]; i = p; } heap[i] = c; hk[i] = 0;
    }
    let need = 0, stop = reach || Infinity; const comp = M.comp, mine = [];
    if (comp && density) { for (const [tx, ty] of tiles) { const v = comp[ty * mw + tx]; if (!mine.includes(v)) mine.push(v); } for (let y = 0, c = 0; y < gh; y++) for (let x = 0, m = (y + oy) * mw + ox; x < gw; x++, c++, m++) if (density[c] && mine.includes(comp[m])) need++; if (!need) need = -1; }
    const ax = avoid ? avoid.x : 0, ay = avoid ? avoid.y : 0, ar = avoid ? avoid.r : 0, ar2 = ar * ar, ac = avoid ? avoid.cost : 0;
    while (hn > 0) {
      const c = heap[0], k = hk[0], l0 = heap[--hn], lk = hk[hn]; let i = 0;                        // pop
      for (;;) { let q = 2 * i + 1; if (q >= hn) break; if (q + 1 < hn && hk[q + 1] < hk[q]) q++; if (hk[q] >= lk) break; heap[i] = heap[q]; hk[i] = hk[q]; i = q; }
      heap[i] = l0; hk[i] = lk;
      if (k > dist[c]) continue; if (k > stop) break; if (need > 0 && density[c] && mine.includes(comp[((c / gw | 0) + oy) * mw + c % gw + ox]) && --need === 0) stop = Math.min(stop, Math.max(k, 8) + SLACK);
      const y = (c / gw) | 0, x = c - y * gw, m0 = (y + oy) * mw + x + ox, bits = nb[m0];
      for (let j = 0; j < 8; j++) {
        if (!(bits >> j & 1)) continue; const X = x + DX[j], Y = y + DY[j]; if (X < 0 || Y < 0 || X >= gw || Y >= gh) continue;
        const nc = Y * gw + X, nm = (Y + oy) * mw + X + ox; let step = (near[nm] ? LNEAR[j] : LFREE[j]) + extra[nm];             // (hugging walls costs a bit more)
        if (k + step >= dist[nc]) continue;
        if (avoid) { const ex = X + ox - ax, ey = Y + oy - ay, e2 = ex * ex + ey * ey; if (e2 < ar2) step *= 1 + ac * (1 - Math.sqrt(e2) / ar); }
        if (crowdCost && k > 2) { const d = density[nc]; if (d) step *= 1 + crowdCost * (d < 8 ? d : 8); }     // crowded tiles cost more
        const nd = Math.fround(k + step);
        if (nd < dist[nc]) { dist[nc] = nd; let m = hn++; while (m > 0) { const p = (m - 1) >> 1; if (hk[p] <= nd) break; heap[m] = heap[p]; hk[m] = hk[p]; m = p; } heap[m] = nc; hk[m] = nd; }
      }
    }
    for (let y = 0, c = 0; y < gh; y++) for (let x = 0; x < gw; x++, c++) {
      const d0 = dist[c]; if (d0 === Infinity || d0 === 0) { fx[c] = fy[c] = 0; continue; }
      let best = d0, bj = -1; const bits = nb[(y + oy) * mw + x + ox]; for (let j = 0; j < 8; j++) { if (!(bits >> j & 1)) continue; const X = x + DX[j], Y = y + DY[j]; if (X < 0 || Y < 0 || X >= gw || Y >= gh) continue; const d = dist[Y * gw + X]; if (d < best) { best = d; bj = j; } }
      if (bj < 0) { fx[c] = fy[c] = 0; continue; }
      const dx = DX[bj], dy = DY[bj], q = dx && dy ? Math.SQRT1_2 : 1; fx[c] = dx * q; fy[c] = dy * q;
    }
  }
  global.PathField = {solve, DX, DY};
  if (typeof document === 'undefined' && typeof global.postMessage === 'function') {                    // (here we are the worker)
    let M = null, gen = -1;
    global.onmessage = e => {
      const q = e.data; if (q.map) { M = q.map; gen = q.gen; global.postMessage({ready: gen}); return; } if (q.extra) { if (M) for (const [c, v] of q.extra) M.extra[c] = v; return; }
      if (q.job === undefined) return; const t = performance.now(); if (M && q.gen === gen) solve(M, q.W, q.tiles, q.avoid, q.crowd, q.density, q.dist, q.fx, q.fy, q.reach);
      global.postMessage({job: q.job, id: q.id, gen: q.gen, W: q.W, ok: !!M && q.gen === gen, ms: performance.now() - t, density: q.density, dist: q.dist, fx: q.fx, fy: q.fy}, [q.density.buffer, q.dist.buffer, q.fx.buffer, q.fy.buffer]);
    };
  }
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
