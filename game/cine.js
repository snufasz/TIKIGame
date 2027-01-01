/*
 * cine.js — scenes that happen in the world itself: the same characters, the same light, the same rain. Nothing in here draws a picture of its own.
 *   Two halves, started by the same word at the same moment:
 *   - where the world is run: Cine.Actor steers somebody who has a brain (squad.js leaves him alone while he has a w.script), so everybody sees him do it.
 *       a = new Cine.Actor(w)   a.go([[x, y], ...], {run, slow})  a.look(x, y | who)  a.fire(shots, gap)  a.swing()  a.stay()  a.free()
 *   - on every player's own computer: C = Cine.create(screen, V, H); C.play(track, data) lays out what the camera does, what's said, and what your own character does.
 *       track(c, data):  c.at(t, f)   c.cam(t, {x, y | who, dx, dy, secs, ease, drift})   c.zoom(t, k)   c.push(t, from, to, secs)   c.say(t, id, who, name)   c.text(t, words, secs)
 *                        c.fade(t, from, to, secs, colour)   c.walk(t, [[x, y], ...], {run})   c.look(t, x, y | who)   c.shake(t, how much)   c.snd(t, name, vol, rate, x, y)   c.lamp(t0, t1, {...}, f(u))   c.each(t0, t1, f(u, dt))   c.end(t)
 */
(function (global) {
  'use strict';
  const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, hyp = Math.hypot, EASE = {io: u => u * u * (3 - 2 * u), out: u => 1 - Math.pow(1 - u, 3), in: u => u * u, lin: u => u}, el = (t, c) => { const e = document.createElement(t); if (c) e.className = c; return e; };
  /** one leg after the other. D: what he does this moment {x, y, tx, ty, sprint} */
  class Walk {
    constructor() { this.path = []; this.o = {}; this.eye = null; this.stuck = 0; }
    go(path, o = {}) { this.path = path.map(p => [...p]); this.o = o; this.stuck = 0; if (o.look !== undefined) this.eye = o.look; else if (!o.keep) this.eye = null; return this; }
    get there() { return !this.path.length; }
    step(w, D, dt) {
      D.x = D.y = 0; D.sprint = false; const P = this.path; while (P.length && hyp(P[0][0] - w.x, P[0][1] - w.y) < (P.length > 1 ? 9 : 4)) P.shift();
      if (P.length) { const dx = P[0][0] - w.x, dy = P[0][1] - w.y, l = hyp(dx, dy) || 1, k = P.length > 1 ? 1 : cl(l / 14, 0.35, 1) * (this.o.slow || 1); D.x = dx / l * k; D.y = dy / l * k; D.sprint = !!this.o.run && (P.length > 1 || l > 24); if (!this.eye) { D.tx = w.x + dx / l * 60; D.ty = w.y + dy / l * 60; } const mv = hyp(w.x - (this.lx || 0), w.y - (this.ly || 0)); this.lx = w.x; this.ly = w.y; if (mv < dt * 8) { if ((this.stuck += dt) > 1.1) { this.stuck = 0; w.x = P[0][0]; w.y = P[0][1]; P.shift(); } } else this.stuck = 0; }
      if (this.eye) { const e = this.eye; D.tx = e.x === undefined ? e[0] : e.x; D.ty = e.y === undefined ? e[1] : e.y; }
    }
  }
  /** somebody of ours, where the world is run */
  class Actor {
    constructor(w) { this.w = w; this.W = new Walk(); this.shots = 0; this.shT = 0; w.script = (D, dt, C) => this.step(D, dt, C); }
    go(p, o) { this.W.go(p, o); return this; } look(x, y) { this.W.eye = y === undefined ? x : [x, y]; return this; } stay() { this.W.path = []; return this; } get there() { return this.W.there; }
    fire(n, gap = 0.5) { this.shots = n; this.gap = gap; this.shT = 0; return this; } swing() { this.sw = 1; return this; } shove() { this.sh = 1; return this; }
    free() { if (this.w) this.w.script = null; this.w = null; }
    step(D, dt, C) {
      this.W.step(this.w, D, dt); if (this.sw) { this.sw = 0; C.swing(); this.rl = 0.12; } else if (this.rl > 0 && (this.rl -= dt) <= 0) C.release(); if (this.sh) { this.sh = 0; C.shove(); }
      if (this.shots > 0) { this.shT -= dt; if (this.shT <= 0) { C.trigger(false); C.trigger(true); this.shots--; this.shT = this.gap; this.up = 0.09; } } if (this.up > 0 && (this.up -= dt) <= 0) C.trigger(false);
    }
  }
  const CSS = `.ci{position:absolute;inset:0;z-index:63;pointer-events:none;overflow:hidden;font:400 18px/1.45 Silkscreen,monospace;color:#f4f4f0}.ci[hidden]{display:none}.ci i{position:absolute;left:0;right:0;height:12.5%;background:#000;transition:transform .55s cubic-bezier(.3,.9,.3,1)}.ci .a{top:0;transform:translateY(-101%)}.ci .b{bottom:0;transform:translateY(101%)}.ci.on i{transform:none}.ci .f{position:absolute;inset:0;opacity:0}
.ci .w{position:absolute;left:50%;bottom:0;height:12.5%;display:flex;flex-direction:column;justify-content:center;line-height:1.3;width:min(900px,78%);transform:translateX(-50%);text-align:center;text-shadow:0 2px 0 #000,2px 0 0 #000,-2px 0 0 #000,0 -2px 0 #000,0 4px 0 rgba(0,0,0,.6)}.ci .w b{font-weight:400;display:block;color:#ffcf6a;font-size:14px}.ci .w[hidden]{display:none}.ci .k{position:absolute;right:20px;bottom:3.4%;font-size:13px;color:#a8a49a;opacity:0;transition:opacity .4s}.ci.on .k{opacity:1}
.screen.cine>.hud,.screen.cine>.iv-root,.screen.cine>#mini,.screen.cine>.stdline,.screen.cine>.stdclock,.screen.cine>.vc-open,.screen.cine .gv .top,.screen.cine .gv .cash,.screen.cine .gv .tip,.screen.cine .gv .bar,.screen.cine .gv .lbl,.screen.cine .gv>.cv,.screen.cine .gv .hbar,.screen.cine .gv .tgoal{visibility:hidden!important}`;
  function create(screen, V, H) {
    if (!document.getElementById('cicss')) { const s = el('style'); s.id = 'cicss'; s.textContent = CSS; document.head.append(s); }
    const root = el('div', 'ci'), a = el('i', 'a'), b = el('i', 'b'), f = el('div', 'f'), w = el('div', 'w'), wb = el('b'), ws = el('span'), k = el('div', 'k'); w.append(wb, ws); root.append(f, a, b, w, k); root.hidden = true; w.hidden = true; screen.append(root);
    let S = null; const C = {root, get on() { return !!S; }, get name() { return S ? S.name : ''; }, get t() { return S ? S.t : 0; }, get words() { return !!S && S.words > 0; }, get at() { return S ? [S.x, S.y] : null; }};
    const who = q => typeof q === 'function' ? q() : q === 'me' ? H.me() : q && q.x !== undefined ? q : Array.isArray(q) ? {x: q[0], y: q[1]} : null;
    C.play = (name, track, data) => {
      C.stop(true); const me = H.me(), c0 = H.cam(), [vw, vh] = H.view(); S = {name, t: 0, L: [], E: [], cam: null, x: c0[0] + vw / 2, y: c0[1] + vh / 2, fade: null, words: 0, lamps: [], W: null, D: {x: 0, y: 0, tx: me.x + (me.ax || 0) * 60, ty: me.y + (me.ay || 1) * 60, sprint: false}, end: 1e9, keep: false, zoomed: 1};
      const c = {
        at(t, fn) { S.L.push([t, fn]); return c; }, each(t0, t1, fn) { S.E.push([t0, t1, fn]); return c; },
        cam(t, o) { return c.at(t, () => { S.cam = {...o, t: 0, x0: S.x, y0: S.y}; if (!o.secs) S.cut = 1; }); }, zoom(t, z) { return c.at(t, () => { S.zoomed = z; H.zoom(z); }); }, push(t, p, q, secs, ease = 'io') { return c.each(t, t + secs, u => { S.push = p + (q - p) * EASE[ease](u); }); },
        say(t, id, at, name) { return c.at(t, () => { const L = global.TTS[id]; if (!L) return; const p = who(at), d = p ? V.tts(id, {x: p.x, y: p.y, vol: 1.9}) : V.tts(id, {vol: 0.9}); words(name || '', L[3], Math.max(1.5, d) + 0.25); }); }, text(t, s, secs, name = '') { return c.at(t, () => words(name, s, secs)); },
        fade(t, p, q, secs, col = '#000') { return c.at(t, () => { S.fade = {t: 0, p, q, secs, col}; f.style.background = col; f.style.opacity = p; }); }, walk(t, path, o = {}) { return c.at(t, () => { S.W = S.W || new Walk(); S.W.go(path, o); }); }, look(t, x, y) { return c.at(t, () => { S.W = S.W || new Walk(); S.W.eye = y === undefined ? {get x() { const p = who(x); return p ? p.x : me.x; }, get y() { const p = who(x); return p ? p.y : me.y + 40; }} : [x, y]; }); },
        shake(t, v) { return c.at(t, () => H.shake(v)); }, snd(t, n, vol = 1, rate = 1, x, y) { return c.at(t, () => H.snd(n, vol, rate, x, y)); },
        lamp(t0, t1, o, fn) { let id = 0; c.each(t0, t1, (u, dt) => { const q = fn ? {...o, ...fn(u, dt)} : o; id = H.lamp(id, {on: true, flicker: 0, ...q}); const at = S.lamps.indexOf(id); if (at < 0) S.lamps.push(id); }); return c.at(t1, () => { if (id) { H.lamp(id); S.lamps = S.lamps.filter(q => q !== id); id = 0; } }); },
        end(t, o = {}) { S.end = t; S.o = o; return c; }, keep() { S.keep = true; return c; }, data, C, get t() { return S ? S.t : 0; }, get s() { return S; }};
      k.textContent = ''; track(c, data || {}); S.L.sort((p, q) => p[0] - q[0]); screen.classList.add('cine'); root.hidden = false; void root.offsetWidth; root.classList.add('on'); H.letGo(); H.shut(); H.steer(S.D); C.frame(0); return c;
    };
    const words = (name, s, secs) => { wb.textContent = name; wb.hidden = !name; ws.textContent = s; w.hidden = false; S.words = secs; };
    C.key = s => { k.textContent = (s || '').replace(/\{(\w+)\}/g, (m, q) => global.Keys ? global.Keys.label(q) : q.toUpperCase()); };
    C.stop = quiet => {
      if (!S) return; const s = S; S = null; for (const id of s.lamps) H.lamp(id); H.steer(null); H.safe(false); H.camera(null); H.zoom(C.base || 1); H.picture(''); screen.classList.remove('cine'); root.classList.remove('on'); w.hidden = true; f.style.opacity = 0; if (!quiet) { const n = C.n = (C.n || 0) + 1; setTimeout(() => { if (!S && C.n === n) root.hidden = true; }, 600); } if (s.o && s.o.then) s.o.then();
    };
    C.frame = dt => {
      if (!S) return; S.t += dt; const s = S, me = H.me(); H.safe(true); while (s.L.length && s.L[0][0] <= s.t) { const q = s.L.shift(); q[1](); if (S !== s) return; }
      for (const e of s.E) if (s.t >= e[0] && !(e[3])) { const u = cl((s.t - e[0]) / Math.max(0.001, e[1] - e[0])); e[2](u, dt); if (u >= 1) e[3] = 1; }
      if (s.W) s.W.step(me, s.D, dt); else s.D.x = s.D.y = 0;
      const c = s.cam; if (c) { c.t += dt; const p = c.who ? who(c.who) || {x: s.x, y: s.y} : c, X = p.x + (c.dx || 0), Y = p.y + (c.dy || 0) - (c.who ? 16 : 0); if (!c.secs) { if (s.cut || !c.who) { s.x = X; s.y = Y; } else { const k1 = 1 - Math.exp(-(c.follow || 5) * dt); s.x += (X - s.x) * k1; s.y += (Y - s.y) * k1; } } else { const u = EASE[c.ease || 'io'](cl(c.t / c.secs)); s.x = c.x0 + (X - c.x0) * u; s.y = c.y0 + (Y - c.y0) * u; } if (c.drift) { s.x += Math.sin(s.t * 0.7) * c.drift; s.y += Math.cos(s.t * 0.53) * c.drift * 0.6; } s.cut = 0; } else { s.x += (me.x - s.x) * Math.min(1, dt * 4); s.y += (me.y - 16 - s.y) * Math.min(1, dt * 4); }
      H.camera({x: s.x, y: s.y}); H.picture(s.push && s.push > 1.001 ? `scale(${s.push.toFixed(4)})` : '');
      if (s.fade) { const q = s.fade; q.t += dt; f.style.opacity = (q.p + (q.q - q.p) * cl(q.t / Math.max(0.01, q.secs))).toFixed(3); } if (s.words > 0 && (s.words -= dt) <= 0) w.hidden = true;
      if (s.t >= s.end) C.stop();
    };
    return C;
  }
  global.Cine = {create, Actor, Walk};
})(typeof window !== 'undefined' ? window : globalThis);
