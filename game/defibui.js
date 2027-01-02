/*
 * defibui.js — the defibrillator's own panel. A battery in, charge it, and shock as the beat runs through the bright bar. That's all.
 * The longer somebody has been dead, the narrower the bar. A missed shock costs its share of the battery: charge it and try again.
 *
 *   const D = Defib.create(screenEl, {snd(key, o), closed()});
 *   D.open({name, time() seconds dead, shots() left in the battery that's in it, spare() is there another one in your bags, put() put it in, still() is it still possible, fire(ok, how good 0..1)});
 *   D.frame(dt)
 */
(function (global) {
  'use strict';
  const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s !== undefined) e.textContent = s; return e; }, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const LAST = 300, W = 196, H = 62, BAR = 128, PX = 50, GAP = 1.3, LOAD = 1.45, FULL = 4;          // BAR: where the bright bar is; PX: pixels a second; GAP: seconds between beats; FULL: shocks in a battery
  const CSS = `
.dfb{position:absolute;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;background:rgba(8,10,7,.45);color:#e8e2c8;font:400 24px/1.2 Silkscreen,monospace;text-transform:uppercase;user-select:none;cursor:default}.dfb[hidden]{display:none}
.dfb-box{width:864px;box-sizing:border-box;padding:26px 30px 28px;border:6px solid #15180f;box-shadow:0 0 0 4px #4a5038,0 14px 0 rgba(0,0,0,.35);background-color:#2c3324;display:flex;flex-direction:column;gap:20px}
.dfb-h{display:flex;align-items:center;gap:22px}.dfb-h b{flex:1;font-weight:700;font-size:34px;color:#f2ecd0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dfb-h i{font-style:normal;color:#f2d99a;min-width:90px;text-align:right}
.dfb-bt{display:flex;align-items:center;gap:5px;color:#b9b498}.dfb-bt span{margin-right:9px}.dfb-bt u{width:17px;height:28px;background:#1b2117;box-shadow:inset 0 0 0 3px #15180f}.dfb-bt u.on{background:#8cff9a}.dfb-bt.low u.on{background:#ff9a5a}
.dfb-lcd{border:6px solid #15180f;background:#0b140e}.dfb canvas{image-rendering:pixelated;display:block;width:784px;height:248px}
.dfb button{font:400 24px/1 Silkscreen,monospace;text-transform:uppercase;color:#e8e2c8;background:#1b2117;border:4px solid #15180f;border-radius:0;padding:10px 15px;cursor:pointer}.dfb button:hover{color:#f2b33d}
.dfb-go{display:grid;grid-template-columns:1fr 1fr;gap:20px}.dfb-go button{position:relative;padding:22px 12px;font-size:32px;font-weight:700;overflow:hidden}.dfb-go .c i{position:absolute;left:0;top:0;bottom:0;width:0;background:#8a5a1c;z-index:0}.dfb-go .c.full i{background:#f2b33d}.dfb-go .c.full span{color:#15180f}.dfb-go span{position:relative;z-index:1}.dfb-go .s{background:#3a2320;color:#9d8a78}.dfb-go .s.now{background:#c8342e;color:#fff}.dfb-go small{font-size:18px;font-weight:400;opacity:.75;margin-left:12px}`;
  function create(screen, A) {
    if (!document.getElementById('dfbcss')) { const s = el('style'); s.id = 'dfbcss'; s.textContent = CSS; document.head.append(s); }
    const root = el('div', 'dfb'), space = el('div', 'iv-space'), box = el('div', 'dfb-box'), head = el('div', 'dfb-h'), name = el('b'), bt = el('div', 'dfb-bt'), cells = Array.from({length: FULL}, () => el('u')), clock = el('i'), lcd = el('div', 'dfb-lcd'), cv = el('canvas'), go = el('div', 'dfb-go');
    root.hidden = true; cv.width = W; cv.height = H; bt.append(el('span', '', 'Battery'), ...cells); head.append(name, bt, clock); lcd.append(cv); box.append(head, lcd, go); space.append(box); root.append(space); space.style.pointerEvents = 'none'; box.style.pointerEvents = 'auto'; screen.append(root);
    for (const t of ['pointerdown', 'pointerup', 'pointermove', 'click', 'dblclick', 'contextmenu', 'wheel']) root.addEventListener(t, e => { e.stopPropagation(); if (t === 'contextmenu') e.preventDefault(); });
    const btn = (c, text, key, f) => { const b = el('button', c), s = el('span', '', text); b.type = 'button'; b.tabIndex = -1; s.append(el('small', '', key)); b.append(s); b.addEventListener('pointerdown', e => { e.preventDefault(); f(); }); return b; };
    const cb = btn('c', 'Charge', 'C', () => charge()), sb = btn('s', 'Shock', 'Space', () => shock()), fillB = el('i'); cb.prepend(fillB); go.append(cb, sb);
    let O = null, T = 0, cap = 0, charging = false, said = '', saidT = 0, done = 0, seed = 0, w0 = 0, h0 = 0, tick = 0, loadT = 0; const g = cv.getContext('2d');

    /** half the width of the bar in seconds: a third of a second wide to begin with, a fifth when it's nearly too late */
    const win = () => (0.175 - 0.07 * clamp(O.time() / LAST, 0, 1)) * (O.easy ? 1.9 : 1), off = () => { const p = ((T % GAP) + GAP) % GAP; return Math.min(p, GAP - p); }, late = () => O.time() >= LAST * (O.long ? 2 : 1);          // (off: seconds from the nearest beat)
    const say = t => { said = t; saidT = 1.5; };
    function charge() {
      if (!O || done || charging || cap >= 1 || loadT > 0) return; if (O.shots() < 1) { if (O.spare()) { load(); return; } A.snd('dryfire', {vol: 0.7}); say('No battery'); return; } charging = true; saidT = 0; A.snd('dfcharge', {vol: 1});
    }
    /** a battery goes in */
    function load() { if (!O.put()) return; loadT = 0.6; A.snd('dfbatt', {vol: 1}); say('Battery in'); tick = 0; }
    function shock() {
      if (!O || done) return; if (cap < 1) { A.snd('dryfire', {vol: 0.7}); say(charging ? 'Still charging' : 'Charge it first'); return; }
      const e = off(), good = e <= win() && !late(), q = clamp(1 - e / win(), 0, 1); cap = 0; charging = false; A.snd('dfshock', {vol: 1.1}); O.fire(good, q); if (good) { done = 1.9; A.snd('dfgood', {vol: 1, delay: 0.35}); say(''); return; } A.snd('dfbad', {vol: 0.9, delay: 0.4}); say(e < win() * 2.2 ? 'Nearly' : 'Missed the beat'); saidT = 1.9;
    }
    function open(o) {
      O = o; seed = Math.random() * 100; T = 0; cap = 0; charging = false; done = 0; said = ''; saidT = 0; tick = 0; loadT = 0; name.textContent = o.name || 'Survivor'; root.hidden = false; size(true); A.snd('dfon', {vol: 0.9}); if (O.shots() < 1 && O.spare()) setTimeout(() => { if (O === o) load(); }, 450);
    }
    function close() { if (!O) return; O = null; charging = false; root.hidden = true; A.closed(); }
    function size(sure) { const w = screen.clientWidth, h = screen.clientHeight; if (!w || !sure && w === w0 && h === h0) return; w0 = w; h0 = h; global.InvUI.place(space, global.InvUI.fit(w, h)); space.style.display = 'flex'; space.style.alignItems = 'center'; space.style.justifyContent = 'center'; }
    /** a heartbeat, d seconds from its middle */
    const wave = d => { const b = (c, w, a) => a * Math.exp(-(((d - c) / w) ** 2)); return b(0, 0.024, 1) + b(-0.055, 0.018, -0.18) + b(0.055, 0.02, -0.3) + b(-0.19, 0.045, 0.13) + b(0.26, 0.06, 0.2); };
    const word = (t, x, y, c, s = 8) => { g.fillStyle = c; g.font = s + 'px Silkscreen'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t.toUpperCase(), x, y); };
    function frame(dt) {
      if (!O) return; size(); if (done) { if ((done -= dt) <= 0) { close(); return; } } else if (!O.still()) { close(); return; }
      const over = late(), was = Math.floor(T / GAP); T += dt; if (Math.floor(T / GAP) !== was && !over && !done) A.snd('dfbeat', {vol: 0.8}); if (loadT > 0) loadT -= dt;
      if (charging) { cap = Math.min(1, cap + dt / LOAD * (O.easy ? 1.5 : 1)); if (cap >= 1) { charging = false; A.snd('dfready', {vol: 0.9}); } }
      const hot = cap >= 1 && !done && !over && off() <= win();
      // the picture: the beats come in from the right; when one is in the bar, that's the moment
      g.fillStyle = '#0b140e'; g.fillRect(0, 0, W, H); g.fillStyle = '#12241a'; for (let x = 2; x < W; x += 12) g.fillRect(x, 0, 1, H); for (let y = 6; y < H; y += 12) g.fillRect(0, y, W, 1);
      if (!over && !done) { const h = Math.round(win() * PX); g.fillStyle = hot ? '#2f8f45' : cap >= 1 ? '#1d5a2c' : '#173a20'; g.fillRect(BAR - h, 0, h * 2 + 1, H); g.fillStyle = hot ? '#b8ffc0' : '#2f8f45'; g.fillRect(BAR - h, 0, 1, H); g.fillRect(BAR + h, 0, 1, H); }
      g.fillStyle = done ? '#d8ffda' : '#7fe08a'; let py = null; for (let x = 0; x < W; x++) { const t = T + (x - BAR) / PX, p = ((t % GAP) + GAP) % GAP, d = p > GAP / 2 ? p - GAP : p, junk = over || !done ? Math.sin(t * 31 + seed) * 0.02 + Math.sin(t * 53 + seed * 2) * 0.015 : 0, y = Math.round(38 - ((over ? 0 : wave(d)) + junk) * 27); if (py === null) py = y; g.fillRect(x, Math.min(y, py), 1, Math.abs(y - py) + 1); py = y; }
      const line = over ? 'No rhythm left' : done ? 'Pulse' : saidT > 0 && said ? said : charging ? 'Charging' : cap >= 1 ? 'Shock when it is in the bar' : O.shots() < 1 && !O.spare() ? 'It needs a battery' : 'Charge it'; g.fillStyle = 'rgba(11,20,14,.85)'; g.fillRect(0, H - 11, W, 11); word(line, W / 2, H - 6, hot ? '#ffffff' : '#8cff9a'); if (saidT > 0) saidT -= dt;
      if ((tick -= dt) <= 0) { tick = 0.09; const t = O.time(), n = O.shots(); clock.textContent = Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'); cells.forEach((c, i) => c.classList.toggle('on', i < n)); bt.classList.toggle('low', n < 2); }
      fillB.style.width = Math.round(cap * 100) + '%'; cb.classList.toggle('full', cap >= 1); sb.classList.toggle('now', hot);
    }
    addEventListener('keydown', e => { if (!O) return; const kid = global.Keys ? global.Keys.id(e) : e.key.toLowerCase(), c = kid === 'space' ? ' ' : kid; if (/^f\d+$/.test(c) || e.ctrlKey || e.metaKey) return; if (c === '`' || e.code === 'Backquote' || global.Keys && global.Keys.at(kid) === 'con') { close(); return; } e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; if (c === 'c') charge(); else if (c === ' ') shock(); else if (['escape', 'w', 'a', 's', 'd', 'e', 'q', 'tab', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(c)) close(); }, true);
    return {el: root, open, close, frame, get on() { return !!O; }, _: {off, win, charge, shock, get cap() { return cap; }}};
  }
  global.Defib = {create, LAST, FULL};
})(typeof window !== 'undefined' ? window : globalThis);
