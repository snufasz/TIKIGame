/*
 * nav.js — the ways through the whole map, worked out once when it's loaded, so nobody ever has to stop and look for one. The map is cut into squares of 16 x 16 tiles;
 * inside each, the parts you can walk about in without leaving it are one area; where two areas touch there's a link. A long way is then found from link to link
 * (a few hundred steps instead of a hundred thousand), and only the next stretch of it tile by tile. Doors count as open (they can be opened), walls and windows don't.
 *
 *   N = Nav.build({mw, mh, nb, solid})     // nb: which neighbours can be stepped to (horde.js)
 *   N.joined(a, b)                         // tiles: is there any way at all?
 *   N.via(ax, ay, bx, by, reach)           // [[x, y], ...] links on the way there, from the first one on; null: no way. reach: tiles you'd walk without help
 *   N.near(tx, ty)                         // the nearest tile somebody can stand on
 */
(function () {
  const S = 16, DX = [1, -1, 0, 0, 1, -1, 1, -1], DY = [0, 0, 1, -1, 1, 1, -1, -1];
  function build({mw, mh, nb, solid}) {
    const n = mw * mh, area = new Int32Array(n).fill(-1), Q = new Int32Array(S * S), ax = [], ay = []; const open = c => { const v = solid[c]; return v !== 1 && v !== 2 && v !== 5; };
    for (let sy = 0; sy < mh; sy += S) for (let sx = 0; sx < mw; sx += S) { const x1 = Math.min(mw, sx + S), y1 = Math.min(mh, sy + S); for (let y = sy; y < y1; y++) for (let x = sx; x < x1; x++) { const c0 = y * mw + x; if (area[c0] >= 0 || !open(c0)) continue; const id = ax.length; let a = 0, e = 1, tx = 0, ty = 0; Q[0] = c0; area[c0] = id; while (a < e) { const c = Q[a++], cx = c % mw, cy = (c / mw) | 0; tx += cx; ty += cy; const bits = nb[c]; for (let k = 0; k < 4; k++) { if (!(bits >> k & 1)) continue; const X = cx + DX[k], Y = cy + DY[k]; if (X < sx || Y < sy || X >= x1 || Y >= y1) continue; const q = Y * mw + X; if (area[q] < 0) { area[q] = id; Q[e++] = q; } } } ax.push(tx / e); ay.push(ty / e); } }
    // links: along every border between two squares, the middle of each stretch where the same two areas touch
    const lx = [], ly = [], la = [], lb = [], of = ax.map(() => []), put = (c, q) => { const k = lx.length; lx.push(c % mw); ly.push((c / mw) | 0); la.push(area[c]); lb.push(area[q]); of[area[c]].push(k); of[area[q]].push(k); };
    const run = (len, at, step) => { let from = -1, A = -1, B = -1; for (let i = 0; i <= len; i++) { const c = i < len ? at(i) : -1, q = c < 0 ? -1 : c + step, a = c >= 0 && area[c] >= 0 && area[q] >= 0 ? area[c] : -1, b = a >= 0 ? area[q] : -1; if (a !== A || b !== B) { if (A >= 0) put(at((from + i - 1) >> 1), at((from + i - 1) >> 1) + step); from = i; A = a; B = b; } } };
    for (let x = S - 1; x < mw - 1; x += S) for (let y0 = 0; y0 < mh; y0 += S) run(Math.min(S, mh - y0), i => (y0 + i) * mw + x, 1); for (let y = S - 1; y < mh - 1; y += S) for (let x0 = 0; x0 < mw; x0 += S) run(Math.min(S, mw - x0), i => y * mw + x0 + i, mw);
    // which areas hang together at all
    const comp = new Int32Array(ax.length).fill(-1); let cn = 0; for (let i = 0; i < ax.length; i++) { if (comp[i] >= 0) continue; const L = [i]; comp[i] = cn; while (L.length) { const a = L.pop(); for (const k of of[a]) { const b = la[k] === a ? lb[k] : la[k]; if (comp[b] < 0) { comp[b] = cn; L.push(b); } } } cn++; }
    const size = new Int32Array(cn); for (const c of comp) size[c]++; let main = 0; for (let c = 1; c < cn; c++) if (size[c] > size[main]) main = c;      // (everything outside, and what's joined to it: not a corner shut in behind the furniture)
    let m = lx.length, g = new Float32Array(m), st = new Uint32Array(m), from = new Int32Array(m); let run1 = 0; const H = [], V = [];
    const push = (k, v) => { let i = H.length; H.push(k); V.push(v); while (i) { const p = (i - 1) >> 1; if (H[p] <= k) break; H[i] = H[p]; V[i] = V[p]; i = p; } H[i] = k; V[i] = v; }, pop = () => { const r = V[0], k = H.pop(), v = V.pop(), z = H.length; if (z) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= z) break; if (c + 1 < z && H[c + 1] < H[c]) c++; if (H[c] >= k) break; H[i] = H[c]; V[i] = V[c]; i = c; } H[i] = k; V[i] = v; } return r; };
    const N = {
      areas: ax.length, links: m, area,
      /** a tile is free now that wasn't: it belongs to whatever is beside it in the same square */
      open(c) { if (area[c] >= 0) return; const x = c % mw, y = (c / mw) | 0; for (let k = 0; k < 8; k++) { const X = x + DX[k], Y = y + DY[k]; if (X < 0 || Y < 0 || X >= mw || Y >= mh || (X / S | 0) !== (x / S | 0) || (Y / S | 0) !== (y / S | 0)) continue; const a = area[Y * mw + X]; if (a >= 0) { area[c] = a; return; } } },
      /** ...and through it you get from one to the other now */
      join(c) {
        if (area[c] < 0) return; const x = c % mw, y = (c / mw) | 0; for (let k = 0; k < 8; k++) { const X = x + DX[k], Y = y + DY[k]; if (!(nb[c] >> k & 1) || X < 0 || Y < 0 || X >= mw || Y >= mh) continue; const q = Y * mw + X, a = area[c], b = area[q]; if (b < 0 || b === a || of[a].some(i => (la[i] === b || lb[i] === b) && Math.abs(lx[i] - x) + Math.abs(ly[i] - y) < 6)) continue; put(c, q); if (comp[a] !== comp[b]) { const o = comp[a] === main ? comp[b] : comp[a], t = o === comp[b] ? comp[a] : comp[b]; for (let i = 0; i < comp.length; i++) if (comp[i] === o) comp[i] = t; } }
        if (lx.length > m) { m = lx.length + 64; g = new Float32Array(m); st = new Uint32Array(m); from = new Int32Array(m); }
      },
      joined(a, b) { return area[a] >= 0 && area[b] >= 0 && comp[area[a]] === comp[area[b]]; },
      near(tx, ty) { return this._near(tx, ty, true) || this._near(tx, ty, false); },
      _near(tx, ty, big) { for (let r = 0; r < 4; r++) { let b = null, bd = 1e9; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const X = tx + i, Y = ty + j; if (X < 0 || Y < 0 || X >= mw || Y >= mh || area[Y * mw + X] < 0 || big && comp[area[Y * mw + X]] !== main) continue; const d = i * i + j * j; if (d < bd) { bd = d; b = [X, Y]; } } if (b) return b; } return null; },
      via(x0, y0, x1, y1) {
        const A = area[y0 * mw + x0], B = area[y1 * mw + x1]; if (A < 0 || B < 0 || comp[A] !== comp[B]) return null; if (A === B) return []; run1++; H.length = V.length = 0; const h = k => Math.hypot(lx[k] - x1, ly[k] - y1);
        for (const k of of[A]) { g[k] = Math.hypot(lx[k] - x0, ly[k] - y0); st[k] = run1; from[k] = -1; push(g[k] + h(k), k); } let end = -1;
        while (H.length) { const k = pop(); if (la[k] === B || lb[k] === B) { end = k; break; } for (const a of [la[k], lb[k]]) for (const q of of[a]) { if (q === k) continue; const v = g[k] + Math.hypot(lx[q] - lx[k], ly[q] - ly[k]) + 0.01; if (st[q] === run1 && v >= g[q]) continue; st[q] = run1; g[q] = v; from[q] = k; push(v + h(q), q); } }
        if (end < 0) return null; const P = []; for (let k = end; k >= 0; k = from[k]) P.push([lx[k], ly[k]]); return P.reverse();
      },
    };
    return N;
  }
  window.Nav = {build};
})();
