/*
 * pop.js: the dead a town has by itself (Standard). Every piece of the map (20 x 20 tiles) has so many of them: a lot in the streets and round the shops, fewer out in the green, some places nearly empty, some full.
 * Only those near somebody are really there (horde.js, nat: they don't know of you until they see or hear you); the others are just a number. Whoever stays behind becomes a number again.
 * Shots draw them over from further off, they slowly spread again, and now and then a whole herd comes through on its way somewhere.
 *   p = Pop.create(D, G)   D: stdworld.js, G: the world      p.step(dt, {day, n}) n: how much of everything      p.loud(x, y, r)      p.all() how many in the whole town      p.herd(n) one now
 */
(function (global) {
  'use strict';
  const T = 16, C = 20, CP = C * T, IN = 820, OUT = 1330, R = Math.random;
  function create(D, G) {
    const m = D.map(), W = Math.ceil(m.mw / C), H = Math.ceil(m.mh / C), N = W * H, full = new Float32Array(N), cnt = new Float32Array(N), FL = global.City || {}, road = new Set([FL.ROAD, FL.WALK, FL.LOT, FL.PATH].filter(v => v !== undefined));
    // (not in the middle, and not right round the depots: whoever holds those has seen to it)
    const DP = (m.depos || []).map(d => { const f = d.fence || [d.x, d.y, d.x + d.w, d.y + d.h]; return [f[0] * T - 250, f[1] * T - 250, f[2] * T + 250, f[3] * T + 250]; }), kept = (x, y, k) => D.inCore(x, y, k) || DP.some(q => x > q[0] && y > q[1] && x < q[2] && y < q[3]);
    const home = m.spawn || [0, 0]; let sum = 0, t1 = 0, t2 = 0, herdT = 55 + R() * 40, n0 = 0, level = 0, first = true;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      let v = 0; for (let y = j * C; y < Math.min(m.mh, (j + 1) * C); y += 2) for (let x = i * C; x < Math.min(m.mw, (i + 1) * C); x += 2) { if (x < 3 || y < 3 || x > m.mw - 4 || y > m.mh - 4 || G.solidAt(x, y) || G.wet(x * T + 8, y * T + 8) || kept(x * T + 8, y * T + 8, 190)) continue; const k = y * m.mw + x; v += m.inner && m.inner[k] ? 0.5 : road.has(m.floor[k]) ? 1.5 : 0.55; }
      const d = Math.hypot((i + 0.5) * C - home[0], (j + 0.5) * C - home[1]), q = R(), lump = q < 0.14 ? 0.15 : q > 0.88 ? 2.9 : 0.5 + R() * 1.1; full[j * W + i] = v * lump * (d < 22 ? 0.35 : d < 40 ? 0.75 : 1); sum += full[j * W + i];
    }
    for (let k = 0; k < N; k++) full[k] /= sum || 1;
    /** how many of them a town this big has on a day (a screen in the middle of town: about three on the first day) */
    const want = o => m.mw * m.mh * 0.0092 * (D.few ? 0.6 : 1) * o.n * (0.8 + 0.2 * Math.min(8, o.day)), cellAt = (x, y) => Math.max(0, Math.min(H - 1, Math.floor(y / CP))) * W + Math.max(0, Math.min(W - 1, Math.floor(x / CP)));
    const away = (k, p) => { const i = k % W, j = (k / W) | 0; return Math.hypot(Math.max(0, i * CP - p.x, p.x - (i + 1) * CP), Math.max(0, j * CP - p.y, p.y - (j + 1) * CP)); };
    const real = () => { const Z = G.horde; let n = 0; for (let i = 0; i < Z.count; i++) if (Z.nat[i] && Z.alive[i]) n++; return n; };
    function put(x, y, pack) { const Z = G.horde, i = Z.spawnAt(x, y); if (i < 0) return -1; Z.nat[i] = 1; Z.know[i] = 0; Z.pack[i] = pack; return i; }
    function fill(P, budget) {
      const top = D.few ? 105 : Math.min(380, 190 + 60 * P.length); let have = real(); if (have >= top || G.horde.count > 560) return;
      const L = []; for (let k = 0; k < N; k++) if (cnt[k] >= 1) { const d = Math.min(...P.map(p => away(k, p))); if (d < IN) L.push([d + R() * 200, k]); } L.sort((a, b) => a[0] - b[0]);
      for (const [, k] of L) {
        if (budget <= 0 || have >= top) return; const i = k % W, j = (k / W) | 0; let g = Math.min(Math.floor(cnt[k]), R() < 0.3 ? 1 : 1 + Math.floor(R() * R() * 7)); const pack = 1 + Math.floor(R() * 65000);
        for (let q = 0; q < 14 && g > 0; q++) {
          const tx = i * C + Math.floor(R() * C), ty = j * C + Math.floor(R() * C), x = tx * T + 8, y = ty * T + 8; if (tx < 3 || ty < 3 || tx > m.mw - 4 || ty > m.mh - 4 || G.solidAt(tx, ty) || G.wet(x, y) || kept(x, y, 150) || !D.unseen(x, y, !first) || D.S && D.S.burn(x, y) > 0 && R() < 0.5) continue;
          for (const [px, py] of G.placesAt(x, y, g * 2)) { if (g <= 0) break; if (!D.unseen(px, py, !first)) continue; if (put(px, py, pack) < 0) return; g--; cnt[k]--; have++; budget--; } break;
        }
      }
    }
    /** the ones nobody is near to any more are only a number again */
    function fold(P) {
      const Z = G.horde; for (let i = Z.count - 1; i >= 0; i--) { if (D.keep && D.keep.has(Z.uid[i]) || !Z.nat[i] || !Z.alive[i] || Z.know[i] > 0 || Z.atk[i] || Z.kind[i] || Z.team[i] !== 1 || Z.own && !Z.own[i]) continue; const x = Z.x[i], y = Z.y[i]; if (P.some(p => Math.abs(p.x - x) < OUT && Math.abs(p.y - y) < OUT)) continue; cnt[cellAt(x, y)]++; Z._remove(i); }
    }
    /** a herd: together, from out of sight on one side to somewhere on the other */
    function herd(P, n) {
      const p = P[(R() * P.length) | 0], q = D.spot(p.x, p.y, 560, 820, {}); if (!q) return 0; const Z = G.horde, pack = 1 + Math.floor(R() * 65000), a = Math.atan2(p.y - q[1], p.x - q[0]) + (R() - 0.5) * 0.9; let to = null; for (let r = 1300; r > 500 && !to; r -= 80) { const x = q[0] + Math.cos(a) * r, y = q[1] + Math.sin(a) * r, tx = Math.floor(x / T), ty = Math.floor(y / T); if (tx > 4 && ty > 4 && tx < m.mw - 5 && ty < m.mh - 5 && !G.solidAt(tx, ty) && !G.wet(x, y) && !kept(x, y, 120) && G.outdoors(x, y)) to = [x, y]; } if (!to) return 0;
      let k = 0; for (const [x, y] of G.placesAt(q[0], q[1], n * 2)) { if (k >= n) break; if (!D.unseen(x, y, true)) continue; const i = put(x, y, pack); if (i < 0) break; Z.callT[i] = 70 + R() * 15; k++; } if (k) Z.calls.set('herd', {x: to[0], y: to[1], till: Z.time + 80, keep: 9}); return k;
    }
    const A = {
      cnt, full, real, all: () => Math.round(cnt.reduce((a, v) => a + v, 0) + real()), cells: [W, H], herd: n => herd(D.people(), n || 14),
      loud(x, y, r) { const q = Math.ceil(r * 2 / CP), ci = Math.floor(x / CP), cj = Math.floor(y / CP); for (let j = Math.max(0, cj - q); j <= Math.min(H - 1, cj + q); j++) for (let i = Math.max(0, ci - q); i <= Math.min(W - 1, ci + q); i++) { const d = Math.hypot(i - ci, j - cj); if (d < 1 || d > q) continue; const k = j * W + i, to = (j - Math.round((j - cj) / d)) * W + i - Math.round((i - ci) / d), n = cnt[k] * 0.1 * (1 - d / (q + 1)); cnt[k] -= n; cnt[to] += n; } },
      step(dt, o) {
        const P = D.people(); if (!P.length) return; const tot = want(o); if (!level) { for (let k = 0; k < N; k++) cnt[k] = full[k] * tot; } level = tot;
        if (first) { fill(P, 400); first = false; } if ((t1 -= dt) <= 0) { t1 = 0.45; fold(P); fill(P, 14); }
        if ((t2 -= dt) <= 0) { t2 = 4; const have = A.all(), miss = Math.max(0, tot - have); for (let k = 0; k < N; k++) { const w = full[k] * tot; if (P.every(p => away(k, p) > 900)) cnt[k] += (w - cnt[k]) * 0.01; if (miss > 0) cnt[k] += full[k] * Math.min(miss, tot * 0.004); } }
        if ((herdT -= dt) <= 0) { const k = herd(P, Math.round((6 + R() * 9) * Math.min(2.2, o.n * (0.8 + 0.15 * o.day)))); herdT = k ? 95 + R() * 120 : 12; if (k) D.S.say(`A herd of ${k} comes through`); }
      }
    };
    return A;
  }
  global.Pop = {create};
})(typeof window !== 'undefined' ? window : globalThis);
