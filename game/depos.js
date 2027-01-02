/*
 * depos.js — who holds the depos: people at the gate, in the nests of sandbags in the corners and inside, with good guns, who know where every trap lies. Run where the world is run (Standard, Mastermind, Warfield).
 *   const step = Depos.create(D, G, squad, spot)      step(dt, {hard: 0..3, day: 1.., P: players})
 * They're there once somebody comes near. Whoever is seen inside the fence, or gets into the building, sets off the alarm: a horn, all of them come, so does everything dead near by, and before long more of theirs arrive from outside.
 * Shoot them all and it's yours, till the next day: then others have moved in, if nobody is there.
 */
(function (global) {
  'use strict';
  const T = 16, R = Math.random, cl = (v, a, b) => v < a ? a : v > b ? b : v;
  function create(D, G, squad, spot) {
    let L = [], of = null; const alive = w => w && !(w.down && w.down.dead), hyp = Math.hypot;
    const inside = (q, x, y) => { const [a, b, c, d] = q.d.fence; return x > (a + 0.6) * T && x < (c + 0.4) * T && y > (b + 0.6) * T && y < (d + 0.4) * T; }, house = (q, x, y) => { const [a, b, c, d] = q.d.house; return x > a * T && x < (a + c) * T && y > b * T && y < (b + d) * T && G.roofed(x, y); };
    const rooms = (q, t) => G.map().rooms.filter(m => m.key === 'depo_' + q.d.kind && (!t || m.type === t) && m.x0 >= q.d.house[0] && m.x1 <= q.d.house[0] + q.d.house[2] && m.y0 >= q.d.house[1] && m.y1 <= q.d.house[1] + q.d.house[3]);
    /** where they stand: [x, y, how many, what for], the most important first */
    function posts(q, n) {
      const [X0, Y0, X1, Y1] = q.d.fence, gx = q.d.gate[0], c = (x, y) => [x * T + 8, y * T + 8], mid = m => c((m.x0 + m.x1) >> 1, (m.y0 + m.y1) >> 1), hall = rooms(q, 'depohall')[0], office = rooms(q, 'depoguard')[0], B = [[...c(gx, Y1 - 3), 2, 'rifle'], [...(office ? mid(office) : c(gx, Y1 - 7)), 1, 'point'], [...(hall ? mid(hall) : c(gx, Y1 - 8)), 1, 'point'], [...c(X0 + 4, Y1 - 5), 1, 'marksman'], [...c(X1 - 4, Y1 - 5), 1, 'marksman'], [...c(X0 + 4, Y0 + 5), 1, 'rifle'], [...c(X1 - 4, Y0 + 5), 1, 'rifle']];
      let left = n; const out = []; for (const b of B) { if (left <= 0) break; b[2] = Math.min(b[2], left); left -= b[2]; out.push(b); } for (let k = 0; left > 0; k = (k + 1) % out.length) if (k < 3 || out.length < 3) { out[k][2]++; left--; } return out;
    }
    const most = (o) => Math.round(8 + 2 * o.hard + Math.min(4, (o.day || 1) - 1));
    function man(q, o) {
      q.L = []; const traps = new Set(G.works.list.filter(p => p.map && p.x > q.d.x * T - 40 && p.x < (q.d.x + q.d.w) * T + 40 && p.y > q.d.y * T - 40 && p.y < (q.d.y + q.d.h) * T + 40).map(p => p.id)); q.traps = traps;
      for (const [x, y, n, role] of posts(q, q.left)) for (let k = 0; k < 5; k++) { const [px, py] = D.around(x, y, 34 + 12 * k), s = squad({x: px, y: py, n, gate: 1, roles: Array(n).fill(role), way: 'defend', post: {x: px, y: py, here: 1}, hard: Math.min(2, 1 + (o.hard > 0 ? 1 : 0)), loot: 'rich', ally: 1}); if (s) { s.at = [px, py]; knows(q, s); q.L.push(s); break; } } if (q.L.length) { q.met = true; q.left = count(q); }
    }
    /** their own traps don't get them, and they leave them alone */
    const knows = (q, s) => { for (const b of s.S.men) { b.w.wary = new Set(q.traps); b.missed = new Set(); b.defT = 1e12; } }, count = q => q.L.reduce((a, s) => a + s.count(), 0);
    function alarm(q, p) {
      q.alarm = 40; q.hornT = 0; q.x = p.x; q.y = p.y; if (q.help > 0) { q.help--; q.reliefT = 20 + R() * 8; } G.horde.calls.set('depo' + q.i, {x: p.x, y: p.y, till: G.horde.time + 30});
      for (const s of q.L.filter(s => s.alive()).sort((a, b) => hyp(a.x - p.x, a.y - p.y) - hyp(b.x - p.x, b.y - p.y)).slice(0, 5)) if (hyp(s.x - p.x, s.y - p.y) > 60) s.S.post = {x: p.x, y: p.y, here: 1};
    }
    const step = (dt, o) => {
      const m = G.map(), P = o.P; if (of !== m) { of = m; L = (m.depos || []).filter(d => d.fence).map((d, i) => ({d, i, x0: (d.x + d.w / 2) * T, y0: (d.y + d.h / 2) * T, left: most(o), day: o.day || 1, met: false, L: [], alarm: 0, armT: 0, awayT: 0, help: 1, reliefT: 0, tick: R()})); } if (!P.length) return;
      for (const q of L) {
        if (q.alarm > 0) { q.alarm -= dt; if ((q.hornT -= dt) <= 0) { q.hornT = 1.24; G.horn(q.d.gate[0] * T + 8, (q.d.fence[3] - 1) * T, q.x, q.y); } if (q.alarm <= 0) { q.armT = 45; for (const s of q.L) if (s.at && s.S) s.S.post = {x: s.at[0], y: s.at[1], here: 1}; } }
        if (q.reliefT > 0 && (q.reliefT -= dt) <= 0 && q.left > 0) { const a = spot(q.d.gate[0] * T, q.d.gate[1] * T, 260, 520, {}) || spot(q.d.gate[0] * T, q.d.gate[1] * T, 200, 700, {any: true}); if (a) { const s = squad({x: a[0], y: a[1], n: 3 + Math.min(2, o.hard), gate: 1, way: 'attack', at: [q.x, q.y], hard: Math.min(2, 1 + (o.hard > 0 ? 1 : 0)), loot: 'rich', ally: 1}); if (s) { knows(q, s); q.L.push(s); } } }
        if ((q.tick -= dt) > 0) continue; q.tick = 0.4; const near = Math.min(...P.map(p => hyp(Math.max(0, Math.abs(p.x - q.x0) - q.d.w * 8), Math.max(0, Math.abs(p.y - q.y0) - q.d.h * 8))));
        if ((o.day || 1) !== q.day && near > 620) { q.day = o.day || 1; q.help = 1; if (!q.met) q.left = Math.max(q.left, Math.ceil(most(o) * (q.left > 0 ? 1 : 0.6))); }
        if (!q.met) { if (near < 560 && q.left > 0) man(q, o); continue; } q.left = count(q); if (near > 1050) { if ((q.awayT += 0.4) > 35) { q.met = false; q.awayT = 0; for (const s of q.L) s.gone(); q.L = []; q.alarm = 0; } continue; } q.awayT = 0;
        if (q.alarm > 0 || (q.armT -= 0.4) > 0 || !q.left) continue; const p = P.find(w => house(q, w.x, w.y) || inside(q, w.x, w.y) && q.L.some(s => s.S.lead && s.alive() && hyp(s.x - w.x, s.y - w.y) < 420)); if (p) alarm(q, p);
      }
      void cl; void alive;
    }; Object.defineProperty(step, 'list', {get: () => L}); return step;
  }
  global.Depos = {create};
})(typeof window !== 'undefined' ? window : globalThis);
