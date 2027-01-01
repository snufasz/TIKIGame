/*
 * camp.js: life in the building in the middle while it's held (Standard): pairs that walk round it, and people with something to do: one works on the machines, one carries crates, one sits over his papers, one cooks, one looks after the beds, some just stand together.
 * They're steered (cine.js, Actor: w.script) as long as all is well. Whoever sees or hears you, gets hurt, or hears the alarm, drops it, takes his gun and is an ordinary soldier (squad.js); when it has been quiet for a while they go back to it.
 *   step = Camp.create(D, G, squad)      step(dt, {on, near})      step.list      step.lost: how many of them are dead for good
 */
(function (global) {
  'use strict';
  const T = 16, R = Math.random, pick = L => L[(R() * L.length) | 0], hyp = Math.hypot;
  const JOBS = {
    fix: {at: /workbench|tool-chest|tool-wall|generator|engine|boiler|electric|compressor|drill|grinder|pipes|fork-lift/, hold: 'hammer', secs: [6, 13], does: 1}, carry: {at: /crate|shelving|shelf|locker|pallet|box|barrel|drum|sack/, hold: 'planks', secs: [1.5, 3.5]}, desk: {at: /desk|filing|monitor|server|whiteboard|board|radio|counter|laptop|computer|map/, secs: [9, 20]},
    cook: {at: /stove|cooker|oven|fridge|kitchen|sink|dining|table/, hold: 'fryingpan', secs: [6, 12]}, medic: {at: /bed|medicine|cabinet|stretcher|bath|drip|surgery/, hold: 'bandage', secs: [6, 12]}, rest: {at: /sofa|couch|chair|bench|vending|cooler|television|armchair|plant|palm/, secs: [14, 30]}
  }, CREW = ['carry', 'fix', 'desk', 'carry', 'cook', 'rest', 'medic', 'desk', 'rest', 'fix'];
  function create(D, G, squad) {
    const L = []; let map = null, spots = null, awayT = 0, left = {walk: 0, job: 0}, tries = 0, t = 0;
    const core = () => D.map().core, solid = (x, y) => G.solidAt(x, y);
    /** the way from one tile to another on foot, no doors opened, within the grounds. null: there's none */
    function way(ax, ay, bx, by) {
      const m = D.map(), c = core(), P = 9, X0 = Math.max(1, c.x - P), Y0 = Math.max(1, c.y - P), W = Math.min(m.mw - 1, c.x + c.w + P) - X0, H = Math.min(m.mh - 1, c.y + c.h + P) - Y0, id = (x, y) => (y - Y0) * W + x - X0, inn = (x, y) => x >= X0 && y >= Y0 && x < X0 + W && y < Y0 + H; if (!inn(ax, ay) || !inn(bx, by)) return null;
      const from = new Int32Array(W * H).fill(-1), Q = [id(ax, ay)], end = id(bx, by); from[Q[0]] = Q[0]; for (let h = 0; h < Q.length && from[end] < 0; h++) { const k = Q[h], x = X0 + k % W, y = Y0 + (k / W | 0); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = x + dx, v = y + dy; if (!inn(u, v) || solid(u, v)) continue; const n = id(u, v); if (from[n] < 0) { from[n] = k; Q.push(n); } } }
      if (from[end] < 0) return null; const S = []; for (let k = end; ; k = from[k]) { S.push([X0 + k % W, Y0 + (k / W | 0)]); if (from[k] === k) break; } S.reverse();
      const O = []; for (let i = 0; i < S.length; i++) { const a = S[i - 1], b = S[i], e = S[i + 1]; if (!a || !e || (e[0] - b[0]) !== (b[0] - a[0]) || (e[1] - b[1]) !== (b[1] - a[1])) O.push([b[0] * T + 8, b[1] * T + 10]); } return O;
    }
    const tileOf = w => [Math.floor(w.x / T), Math.floor(w.y / T)], go = (w, x, y) => { const a = tileOf(w); return way(a[0], a[1], Math.floor(x / T), Math.floor(y / T)); };
    /** where there's something to do: the tile in front of a piece of furniture, and where the thing is */
    function look() {
      const m = D.map(), c = core(); spots = {}; for (const k in JOBS) spots[k] = []; for (const e of m.decor || []) { const tx = Math.floor(e.x / T), ty = Math.floor((e.y - 2) / T); if (tx < c.x || ty < c.y || tx > c.x + c.w || ty > c.y + c.h || !G.roofed(tx * T + 8, ty * T + 24) && !G.roofed(tx * T + 8, ty * T + 8)) continue; for (const k in JOBS) if (JOBS[k].at.test(e.k || e.key || '')) { for (const [dx, dy] of [[0, 1], [1, 1], [-1, 1], [0, 2], [1, 0], [-1, 0], [2, 0], [-2, 0], [0, -1]]) if (!solid(tx + dx, ty + dy)) { spots[k].push([(tx + dx) * T + 8, (ty + dy) * T + 10, e.x, e.y - 6]); break; } } }
      // round the outside, where the patrols go
      const ring = [], A = 3.5, x0 = c.x - A, y0 = c.y - A, x1 = c.x + c.w + A, y1 = c.y + c.h + A, add = (x, y) => { for (let r = 0; r < 5; r++) for (let q = 0; q < 1 + r * 6; q++) { const a = q / (1 + r * 6) * 6.283, X = Math.round(x + Math.cos(a) * r), Y = Math.round(y + Math.sin(a) * r); if (!solid(X, Y) && !solid(X + 1, Y) && G.outdoors(X * T + 8, Y * T + 8) && !G.wet(X * T + 8, Y * T + 8)) { ring.push([X, Y]); return; } } };
      const n = Math.max(3, Math.round(c.w / 16)), k2 = Math.max(2, Math.round(c.h / 16)); for (let i = 0; i < n; i++) add(x0 + (x1 - x0) * i / n, y0); for (let i = 0; i < k2; i++) add(x1, y0 + (y1 - y0) * i / k2); for (let i = 0; i < n; i++) add(x1 - (x1 - x0) * i / n, y1); for (let i = 0; i < k2; i++) add(x0, y1 - (y1 - y0) * i / k2); spots.ring = ring;
    }
    const gunIn = w => G.GN[w.inv.hand && w.inv.hand.key];
    /** his gun goes on his back, what he works with in his hand */
    function hands(o, k) { const w = o.w; if (o.kit === k) return; o.kit = k; const I = G.Inv; if (gunIn(w)) o.gun = w.inv.hand; w.inv.hand = k && I.DEFS[k] ? I.make(k, k === 'planks' ? 4 : 1) : k === null ? o.gun || w.inv.hand : null; w.inv.ver++; }
    function steer(o) { const A = o.A = new global.Cine.Actor(o.w), f = o.w.script; o.w.script = (Dr, dt, C) => { f(Dr, dt, C); const k = o.pace || 0.5; Dr.x *= k; Dr.y *= k; }; o.todo = 0; o.hp = o.w.vit.hp; o.busy = true; }
    function loose(g, p) { if (!g.calm) return; g.calm = false; g.quiet = 14; for (const o of g.men) { if (o.A) o.A.free(); o.A = null; if (o.w.script) o.w.script = null; if (o.gun) { o.w.inv.hand = o.gun; o.w.inv.ver++; } o.kit = undefined; } if (p && g.h.S) { g.h.S.way = 'mixed'; g.h.S.goto(p.x, p.y); } }
    const alive = w => w && !(w.down && w.down.dead) && w.vit.hp > 0;
    function bring(kind, at, job) {
      const h = squad({x: at[0], y: at[1], n: kind === 'walk' ? 2 : 1, gate: kind === 'walk' ? 1 : 0, way: 'defend', hard: Math.min(2, (D.S.H.foe || 0) + 1), ally: 1, job: 1, post: {x: at[0], y: at[1], here: 1}}); if (!h) return null;
      const g = {kind, job, h, calm: true, quiet: 0, home: at, dir: R() < 0.5 ? 1 : -1, men: h.S.men.map((b, i) => ({w: b.w, i}))}; for (const o of g.men) steer(o); L.push(g); return g;
    }
    function start() {
      look(); const ring = spots.ring; if (ring.length > 3) for (let k = 0; k < left.walk; k++) { const i = Math.floor(k / left.walk * ring.length), q = ring[i], g = bring('walk', [q[0] * T + 8, q[1] * T + 8]); if (g) g.i = i; }
      let n = left.job; for (const j of CREW) { if (n <= 0) break; const S = spots[j].length ? j : Object.keys(JOBS).find(k => spots[k].length > 1); if (!S) break; const q = pick(spots[S]); n--; bring('job', [q[0], q[1]], S); }
    }
    /** does one of them make somebody out? */
    const sees = (w, P) => step.blind ? null : P.find(p => { const dx = p.x - w.x, dy = p.y - w.y, d = hyp(dx, dy); return !p.hid && d < 250 && (d < 90 || (dx * w.ax + dy * w.ay) / d > 0.15) && G.openTo(w.x, w.y, p.x, p.y); });
    const bitten = w => { const Z = G.horde, B = bitten.b || (bitten.b = new Int32Array(Z.x.length)), n = Z.count ? Z.query(w.x - 120, w.y - 120, w.x + 120, w.y + 120, B) : 0; for (let k = 0; k < n; k++) if (Z.alive[B[k]] && G.openTo(w.x, w.y, Z.x[B[k]], Z.y[B[k]])) return {x: Z.x[B[k]], y: Z.y[B[k]]}; return null; };
    function walk(g, dt) {
      const ring = spots.ring; if (g.men.some(o => !o.A.there)) return; if ((g.wait = (g.wait === undefined ? 1 : g.wait) - dt) > 0) return; g.wait = R() < 0.35 ? 3 + R() * 5 : 0.2;
      const c = core(), cx = (c.x + c.w / 2) * T, cy = (c.y + c.h / 2) * T; g.i = (g.i + g.dir + ring.length) % ring.length; const q = ring[g.i]; g.men.forEach((o, i) => { o.pace = 0.42; const p = go(o.w, q[0] * T + 8 + (i && !solid(q[0] + 1, q[1]) ? T : 0), q[1] * T + 8); if (p) o.A.go(p); const X = q[0] * T + 8, Y = q[1] * T + 8; o.out = [X + (X - cx), Y + (Y - cy)]; });
    }
    function work(g, dt) {
      const o = g.men[0], w = o.w, J = JOBS[g.job]; if (!o.A.there) { o.at = 0; return; }
      if (!o.at) { o.at = 1; o.todo = J.secs[0] + R() * (J.secs[1] - J.secs[0]); if (o.to) o.A.look(o.to[2], o.to[3]); if (g.job === 'carry') hands(o, o.kit === 'planks' ? '' : 'planks'); else hands(o, J.hold || ''); }
      if (J.does && (o.hit = (o.hit || 0) - dt) <= 0) { o.hit = 0.7 + R() * 1.5; if (o.to && D.tinker) D.tinker(Math.round(o.to[2]), Math.round(o.to[3])); }
      if ((o.todo -= dt) > 0) return; o.at = 0; for (let k = 0; k < 6; k++) { const S = spots[g.job].filter(q => hyp(q[0] - w.x, q[1] - w.y) < 420 && hyp(q[0] - w.x, q[1] - w.y) > 30 && !L.some(e => e !== g && e.men[0].to && hyp(e.men[0].to[0] - q[0], e.men[0].to[1] - q[1]) < 20)), q = S.length && pick(S); if (!q) break; const p = go(w, q[0], q[1]); if (!p) continue; o.to = q; o.pace = g.job === 'carry' ? 0.6 : 0.46; o.A.go(p); return; } o.todo = 4 + R() * 5;
    }
    const step = (dt, o) => {
      const m = D.map(); if (!m.core) return; if (map !== m) { map = m; L.length = 0; spots = null; const b = Math.min(1.6, D.W.big || 1); left = {walk: b > 1.2 ? 3 : 2, job: Math.round(7 * b)}; tries = 0; } t += dt;
      if (!o.on) { if (L.length) for (const g of L) loose(g); return; }
      if (!L.length) { if (o.near < 700 && left.walk + left.job > 0 && t > tries) { tries = t + 20; start(); } return; }
      if (o.near > 1150) { if ((awayT += dt) > 30) { awayT = 0; for (const g of L) { for (const q of g.men) if (q.A) q.A.free(); g.h.gone(); } L.length = 0; return; } } else awayT = 0;
      const P = D.people();
      for (let k = L.length - 1; k >= 0; k--) {
        const g = L[k], had = g.men.length; g.men = g.men.filter(q => alive(q.w)); if (!g.men.length) { left[g.kind] = Math.max(0, left[g.kind] - 1); L.splice(k, 1); continue; }
        if (g.calm) {
          let p = had > g.men.length ? g.men[0].w : null; if ((g.eyeT = (g.eyeT || R() * 0.3) - dt) <= 0) { g.eyeT = 0.25; for (const q of g.men) { p = p || sees(q.w, P) || bitten(q.w); if (q.w.vit.hp < q.hp - 2) p = p || q.w; q.hp = q.w.vit.hp; } } if (o.alarm) p = p || o.alarm;
          if (p) { loose(g, p); for (const e of L) if (e.calm && hyp(e.men[0].w.x - g.men[0].w.x, e.men[0].w.y - g.men[0].w.y) < 200) loose(e, p); continue; } if (g.kind === 'walk') walk(g, dt); else work(g, dt);
          if (g.kind === 'walk' && g.men.every(q => q.A.there)) for (const q of g.men) if (q.out) q.A.look(q.out[0], q.out[1]);
        } else if (g.h.S.lead || o.alarm || g.men.some(q => q.w.down) || P.some(p => hyp(p.x - g.men[0].w.x, p.y - g.men[0].w.y) < 300)) g.quiet = 14; else if ((g.quiet -= dt) <= 0) { g.calm = true; for (const q of g.men) steer(q); if (g.kind === 'walk') { let b = 0, bd = 1e9; spots.ring.forEach((r, i) => { const d = hyp(r[0] * T - g.men[0].w.x, r[1] * T - g.men[0].w.y); if (d < bd) { bd = d; b = i; } }); g.i = b; } }
      }
    };
    step.list = L; step.count = () => L.reduce((a, g) => a + g.men.length, 0); step.left = () => left; step.way = way; step.stop = () => { for (const g of L) for (const q of g.men) if (q.A) q.A.free(); L.length = 0; map = null; }; return step;
  }
  global.Camp = {create, JOBS};
})(typeof window !== 'undefined' ? window : globalThis);
