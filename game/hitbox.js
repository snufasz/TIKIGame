/*
 * hitbox.js — dynamic hitboxes: a shape that lives for a moment, moves with whoever made it, and reports every
 * body it touches, once each. Shoves, zombie attacks and (next) melee swings all go through here.
 *
 *   const hb = new Hitboxes({horde, isSolid, tile});
 *   hb.register(ent)                 a character: {x, y, r, team, id, off?()} (the player now, other players later)
 *   hb.spawn({
 *     owner,                         {char: ent} or {agent: uid}: never hits itself or its own team (a number: 0 players, 1 zombies, 2 enemy survivors, or any other)
 *     shape: 'arc' | 'circle' | 'box' | 'capsule',
 *     r, half, inner,                arc: reach, half angle (rad), dead zone in the middle; circle / capsule: r
 *     len, w,                        box / capsule: how long (forward) and wide
 *     fwd, side,                     offset of the shape from its owner, forward and to the right
 *     dir,                           radians, or a function (to keep following the aim)
 *     swing: [from, to],             arc only: the wedge sweeps between these angles over its life (a melee swing);
 *                                    only the part swept this step hits, so a wide swing meets bodies in order
 *     delay, life,                   seconds before it starts hitting, seconds it then stays live
 *     agents, chars,                 what it looks for (default: both)
 *     max,                           stop after this many bodies (default no limit)
 *     through: true,                 reach through walls (default: a wall in between protects)
 *     onHit(h), onEnd(box)
 *   })
 * onHit gets {kind: 'agent' | 'char', i (index now, agents), uid, ent, x, y, dx, dy (unit, from the owner), d, k (0..1
 * how close: 1 = right on it), box}. Returning false lets that body be hit again later.
 *
 * Bodies are flat ellipses on the ground (as wide as they are, 0.6 as deep), like everywhere else in the game.
 * Agents come from the horde's grid, so a box only ever looks at the few zombies near it, however big the horde is.
 */
(function (global) {
  'use strict';
  const FLAT = 0.6, TAU = Math.PI * 2;
  const wrap = a => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };

  class Hitboxes {
    constructor(o) {
      this.horde = o.horde; this.isSolid = o.isSolid; this.between = o.between || null;      // between(x0, y0, x1, y1): anything else in the way (doors)
      this.tile = o.tile || 16;
      this.chars = []; this.list = []; this.ghosts = []; this.debug = false;
      this.buf = new Int32Array(o.buf || 256); this.stats = {spawned: 0, hits: 0, checks: 0};
      this.nextId = 1;
    }
    register(ent) { if (!this.chars.includes(ent)) this.chars.push(ent); return ent; }
    unregister(ent) { const k = this.chars.indexOf(ent); if (k >= 0) this.chars.splice(k, 1); }
    clear() { this.list.length = 0; this.ghosts.length = 0; }

    spawn(o) {
      const b = Object.assign({id: this.nextId++, shape: 'circle', r: 16, half: 0.8, inner: 0, len: 20, w: 12, fwd: 0, side: 0, dir: 0, delay: 0, life: 0.1,
        agents: true, chars: true, max: Infinity, through: false, onHit: null, onEnd: null, tag: ''}, o);
      b.t = 0; b.seen = new Set(); b.count = 0; b.dead = false; b.oi = b.owner && b.owner.agent !== undefined ? this._index(b.owner.agent, b.owner.i) : -1;
      this._place(b); b.pa = b.swing ? b.a + b.swing[0] : b.a;
      this.list.push(b); this.stats.spawned++;
      return b;
    }
    /** stop a box (its owner was stunned, shoved, killed) */
    cancel(b) { if (b) b.dead = true; }
    cancelAgent(uid) { for (const b of this.list) if (b.owner && b.owner.agent === uid) b.dead = true; }

    /** where zombie `uid` is in the horde's arrays now (kills shuffle them), -1 if it is gone */
    _index(uid, hint = -1) {
      const H = this.horde; if (hint >= 0 && hint < H.count && H.uid[hint] === uid) return hint;
      for (let i = 0; i < H.count; i++) if (H.uid[i] === uid) return i;
      return -1;
    }
    _place(b) {
      const w = b.owner; let ox = b.x0 || 0, oy = b.y0 || 0;
      if (w && w.char) { ox = w.char.x; oy = w.char.y; }
      else if (w && w.agent !== undefined) {
        b.oi = this._index(w.agent, b.oi);
        if (b.oi < 0 || !this.horde.alive[b.oi]) { b.dead = true; return false; }
        ox = this.horde.x[b.oi]; oy = this.horde.y[b.oi];
      }
      b.a = typeof b.dir === 'function' ? b.dir() : b.dir;
      const c = Math.cos(b.a), s = Math.sin(b.a);
      b.ox = ox; b.oy = oy; b.x = ox + c * b.fwd - s * b.side; b.y = oy + s * b.fwd + c * b.side;
      return true;
    }
    /** does the shape touch a body at (x, y) with half-width br? Returns how deep (0..1), or -1 */
    _touch(b, x, y, br) {
      const dx = x - b.x, dy = y - b.y, d = Math.hypot(dx, dy);
      // the body's reach toward the shape: a flat ellipse is thinner seen from above or below
      const ux = d > 1e-6 ? dx / d : 1, uy = d > 1e-6 ? dy / d : 0, rr = br * FLAT / Math.sqrt((FLAT * ux) ** 2 + uy * uy);
      if (b.shape === 'circle') return d < b.r + rr ? 1 - d / (b.r + rr) : -1;
      if (b.shape === 'arc') {
        if (d > b.r + rr || d + rr < b.inner) return -1;
        if (d > rr) {
          let lo = b.a - b.half, hi = b.a + b.half;
          if (b.swing) { const [p, q] = [b.pa, b.na]; lo = Math.min(p, q) - 0.12; hi = Math.max(p, q) + 0.12; }
          const mid = (lo + hi) / 2, half = (hi - lo) / 2, off = Math.abs(wrap(Math.atan2(dy, dx) - mid));
          if (off > half + Math.asin(Math.min(1, rr / d))) return -1;
        }
        return 1 - d / (b.r + rr);
      }
      const c = Math.cos(b.a), s = Math.sin(b.a), fx = dx * c + dy * s, fy = -dx * s + dy * c;       // in the shape's own frame
      const nx = Math.max(0, Math.min(b.len, fx)), ny = b.shape === 'box' ? Math.max(-b.w / 2, Math.min(b.w / 2, fy)) : 0;
      const e = Math.hypot(fx - nx, fy - ny), R = rr + (b.shape === 'capsule' ? b.r : 0);
      return e < R ? 1 - Math.max(0, fx) / (b.len + R) : -1;
    }
    /** a wall between two points? (walks the tiles) */
    wallBetween(x0, y0, x1, y1) {
      const T = this.tile, n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4);
      for (let k = 1; k < n; k++) if (this.isSolid(Math.floor((x0 + (x1 - x0) * k / n) / T), Math.floor((y0 + (y1 - y0) * k / n) / T))) return true;
      return !!(this.between && this.between(x0, y0, x1, y1));
    }
    _give(b, h) {
      const dx = h.x - b.ox, dy = h.y - b.oy, d = Math.hypot(dx, dy);
      h.d = d; h.dx = d > 1e-3 ? dx / d : Math.cos(b.a); h.dy = d > 1e-3 ? dy / d : Math.sin(b.a); h.box = b;
      const key = h.kind === 'agent' ? h.uid : h.ent;
      b.seen.add(key); b.count++; this.stats.hits++;
      const c = b.owner && b.owner.char, on = () => b.onHit(h); if (b.onHit && (c && this.run ? this.run(c, on) : on()) === false) { b.seen.delete(key); b.count--; }
    }
    _scan(b) {
      const H = this.horde, R = (b.shape === 'arc' || b.shape === 'circle' ? b.r : b.len + Math.max(b.w, b.r)) + (H.kindBy && H.kindBy.size ? 26 : 14);
      const team = b.owner && b.owner.char ? b.owner.char.team : b.owner && b.owner.agent !== undefined ? (b.owner.team === undefined ? 1 : b.owner.team) : null, beast = !!b.owner && b.owner.agent !== undefined;
      if (b.agents && H.count && (!beast || H.odd > 0)) {
        const n = H.query(b.x - R, b.y - R, b.x + R, b.y + R, this.buf), found = [];
        for (let k = 0; k < n; k++) {
          const i = this.buf[k]; if (!H.alive[i] || b.seen.has(H.uid[i]) || beast && H.uid[i] === b.owner.agent || team !== null && H.team && H.team[i] === team) continue;
          this.stats.checks++;
          const t = this._touch(b, H.x[i], H.y[i], H.kind && H.kind[i] === 1 ? 17 : H.down && H.down[i] ? H.radius + 6 : H.radius); if (t < 0) continue;      // (lying down it's longer)
          if (!b.through && this.wallBetween(b.ox, b.oy, H.x[i], H.y[i])) continue;
          found.push([H.uid[i], i, t]);
        }
        found.sort((p, q) => q[2] - p[2]);                          // nearest first, so `max` takes the closest ones
        for (const [uid, hint, k] of found) {
          if (b.count >= b.max) break;
          const i = this._index(uid, hint); if (i < 0 || !H.alive[i]) continue;      // (a hit may have killed or moved others)
          this._give(b, {kind: 'agent', i, uid, ent: null, x: H.x[i], y: H.y[i], k});
        }
      }
      if (b.chars) for (const c of this.chars) {
        if (b.count >= b.max) break;
        if (b.owner && b.owner.char === c || (team !== null && c.team === team) || b.seen.has(c) || (c.off && c.off() && !(b.owner && b.owner.char && c.down && !c.down.dead && !(c.safeT > 0)))) continue;      // (on the ground: only another person can still hit you)
        this.stats.checks++;
        const k = this._touch(b, c.x, c.y, c.r); if (k < 0) continue;
        if (!b.through && this.wallBetween(b.ox, b.oy, c.x, c.y)) continue;
        this._give(b, {kind: 'char', i: -1, uid: -1, ent: c, x: c.x, y: c.y, k});
      }
    }
    update(dt) {
      for (const b of this.list) {
        if (b.dead) continue;
        b.t += dt;
        if (!this._place(b)) continue;
        if (b.swing) b.na = b.a + b.swing[0] + (b.swing[1] - b.swing[0]) * Math.max(0, Math.min(1, (b.t - b.delay) / b.life));
        if (b.t >= b.delay && b.count < b.max) this._scan(b);
        if (b.swing) b.pa = b.na;
        if (b.t >= b.delay + b.life) b.dead = true;
      }
      for (let k = this.list.length - 1; k >= 0; k--) if (this.list[k].dead) {
        const b = this.list[k]; this.list.splice(k, 1);
        if (b.onEnd) b.onEnd(b);
        if (this.debug) this.ghosts.push({b, t: 0.35});                              // debug view: stays a moment, fading
      }
      for (let k = this.ghosts.length - 1; k >= 0; k--) if ((this.ghosts[k].t -= dt) <= 0) this.ghosts.splice(k, 1);
    }

    // ------------------------------------------------------------ debug view
    _path(g, b, cx, cy) {
      const c = Math.cos(b.a), s = Math.sin(b.a), x = b.x - cx, y = b.y - cy;
      g.beginPath();
      if (b.shape === 'circle') g.arc(x, y, b.r, 0, TAU);
      else if (b.shape === 'arc') {
        const lo = b.a + (b.swing ? Math.min(...b.swing) : -b.half), hi = b.a + (b.swing ? Math.max(...b.swing) : b.half);
        g.moveTo(x, y); g.arc(x, y, b.r, lo, hi); g.closePath();
      } else {
        const h = b.shape === 'box' ? b.w / 2 : b.r, x0 = b.shape === 'box' ? 0 : -b.r, x1 = b.len + (b.shape === 'box' ? 0 : b.r);
        [[x0, -h], [x1, -h], [x1, h], [x0, h]].forEach(([f, q], k) => g[k ? 'lineTo' : 'moveTo'](x + c * f - s * q, y + s * f + c * q)); g.closePath();
      }
    }
    draw(g, cx, cy, vw, vh) {
      const one = (b, a) => {
        const live = b.t >= b.delay, col = b.count ? '255,80,80' : live ? '255,190,60' : '120,200,255';
        this._path(g, b, cx, cy); g.fillStyle = `rgba(${col},${0.22 * a})`; g.fill(); g.strokeStyle = `rgba(${col},${0.95 * a})`; g.lineWidth = 1; g.stroke();
      };
      g.strokeStyle = 'rgba(120,255,170,.55)'; g.lineWidth = 1;
      const H = this.horde, n = H.count ? H.query(cx, cy, cx + vw, cy + vh, this.buf) : 0;
      for (let k = 0; k < n; k++) { const i = this.buf[k]; if (!H.alive[i]) continue; g.beginPath(); g.ellipse(H.x[i] - cx, H.y[i] - cy, H.radius, H.radius * FLAT, 0, 0, TAU); g.stroke(); }
      g.strokeStyle = 'rgba(120,220,255,.9)';
      for (const c of this.chars) { g.beginPath(); g.ellipse(c.x - cx, c.y - cy, c.r, c.r * FLAT, 0, 0, TAU); g.stroke(); }
      for (const b of this.list) one(b, 1);
      for (const e of this.ghosts) one(e.b, e.t / 0.35);
    }
  }
  global.Hitboxes = Hitboxes;
})(typeof window !== 'undefined' ? window : globalThis);
