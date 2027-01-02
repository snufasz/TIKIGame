/*
 * doorui.js — the key prompt on a door you're next to, and the small circle menu you get by holding it: the same plain
 * black and white circle as Tab's, smaller, sitting on the door. Text only.
 *
 *   const du = DoorUI.create({ui, pick(id), snd});
 *   du.prompt([x, y] | null)                 // where the key shows (1920x1080 space)
 *   du.open([{id, name, off}], [x, y])       // up to four choices, the first at the top; off: there, but not possible now
 *   du.aim(x, y)  du.choose()  du.close()
 */
(function (global) {
  'use strict';
  const el = (tag, cls, html) => { const e = document.createElement(tag); e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }, R = 122;
  function create(api) {
    const note = el('div', 'dr-note'), key = el('div', 'dr-key iv-key', 'E'), ring = el('div', 'dr-ring'), st = {on: false, opts: [], hot: -1, x: 0, y: 0, x0: 0, y0: 0, moved: false, shown: false};
    for (const e of [note, key, ring]) { e.hidden = true; api.ui.space.append(e); }
    const at = (k, r) => { const a = -Math.PI / 2 + k * Math.PI * 2 / st.opts.length; return [Math.cos(a) * r, Math.sin(a) * r]; };
    function draw() {
      const n = st.opts.length, seg = k => {
        if (n === 1) return `<circle r="${R}"/>`; const a = at(k - 0.5, R), b = at(k + 0.5, R); return `<path d="M0 0L${a[0].toFixed(1)} ${a[1].toFixed(1)}A${R} ${R} 0 0 1 ${b[0].toFixed(1)} ${b[1].toFixed(1)}Z"/>`; };
      ring.innerHTML = `<svg width="260" height="260" viewBox="-130 -130 260 260">${st.opts.map((o, k) => { const [x, y] = n === 1 ? [0, 0] : at(k, R * (n === 2 ? 0.5 : 0.58)); return `<g class="${o.off ? 'off' : k === st.hot ? 'on' : ''}">${seg(k)}${(n > 2 && o.name.length > 8 && o.name.includes(' ') ? o.name.split(' ') : [o.name]).map((t, q, L) => `<text x="${x.toFixed(1)}" y="${(y + 6 + (q - (L.length - 1) / 2) * 18).toFixed(1)}">${t}</text>`).join('')}</g>`; }).join('')}</svg>`;
    }
    const tip = el('div', 'dr-tip'); tip.hidden = true; api.ui.space.append(tip); let tipT = '';
    const du = {
      /** short lines of text over something in the world: [[key, what it does], ...], or null */
      tip(p, rows) { const t = p && rows.length ? rows.map(r => r.join('|')).join('/') : ''; if (t !== tipT) { tipT = t; tip.hidden = !t; if (t) tip.innerHTML = rows.map(([k, what]) => `<div><b>${(global.Keys ? global.Keys.text(k) : k).replace(/</g, '&lt;')}</b>${what}</div>`).join(''); } if (p) { tip.style.left = p[0].toFixed(1) + 'px'; tip.style.top = p[1].toFixed(1) + 'px'; } },
      get on() { return st.on; }, get hot() { return st.hot >= 0 ? st.opts[st.hot].id : null; }, st,
      prompt(p, word = '') { const show = !!p && !st.on; if (word !== st.word) { st.word = word; note.textContent = word; note.hidden = !word; } note.hidden = !word || !show; if (show && word) { note.style.left = p[0].toFixed(1) + 'px'; note.style.top = p[1].toFixed(1) + 'px'; } if (show !== st.shown) { st.shown = show; key.hidden = !show; if (show && global.Keys) key.textContent = global.Keys.text('E'); } if (show) { key.style.left = p[0].toFixed(1) + 'px'; key.style.top = p[1].toFixed(1) + 'px'; } },
      open(opts, p, mx, my) { st.on = true; st.opts = opts; st.hot = -1; st.moved = false; st.x0 = mx; st.y0 = my; du.place(p); draw(); ring.hidden = false; if (api.snd) api.snd('uiopen'); },
      place(p) { st.x = Math.max(140, Math.min(1780, p[0])); st.y = Math.max(140, Math.min(940, p[1])); ring.style.left = st.x.toFixed(1) + 'px'; ring.style.top = st.y.toFixed(1) + 'px'; },
      /** the way from the middle of the circle to the mouse picks; nothing is picked until the mouse has moved */
      aim(x, y) {
        if (!st.on) return; if (Math.hypot(x - st.x0, y - st.y0) > 12) st.moved = true;
        const dx = x - st.x, dy = y - st.y, n = st.opts.length; let h = -1;
        if (st.moved && Math.hypot(dx, dy) > (n === 1 ? 0 : 16)) { h = n === 1 ? (Math.hypot(dx, dy) < R * 1.3 ? 0 : -1) : ((Math.round((Math.atan2(dy, dx) + Math.PI / 2) / (Math.PI * 2 / n)) % n) + n) % n; if (h >= 0 && st.opts[h].off) h = -1; }
        if (h !== st.hot) { st.hot = h; if (h >= 0 && api.snd) api.snd('uitick'); draw(); }
      },
      /** let go of the key: does what is lit, if anything is */
      choose() { const id = du.hot; du.close(); if (id) api.pick(id); return id; },
      number(k) { const o = st.opts.filter(q => !q.off)[k - 1]; if (!o) return false; du.close(); api.pick(o.id); return true; },
      close() { if (!st.on) return; st.on = false; ring.hidden = true; },
    };
    return du;
  }
  global.DoorUI = {create};
})(typeof window !== 'undefined' ? window : globalThis);
