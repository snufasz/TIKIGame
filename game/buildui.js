/*
 * buildui.js — the list of things you can build (right click with the construction hammer in your hand): four lists, a picture and a
 * name each, and what the one you point at needs. Click one, and it follows your mouse until you put it down.
 * One of healthui.js's screens (menu.openBuild), in the 1920x1080 space of invui.css.
 *
 *   const B = BuildUI.create({ui, inv, food, snd, pick(key), pic(key) -> canvas, last() -> key});   B.panel  B.open()  B.update()
 */
(function (global) {
  'use strict';
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }, UP = s => String(s).toUpperCase();
  function create(api) {
    const BD = global.Build, panel = el('div', 'gx-panel bd-panel iv-weave'), st = {g: 'fences', hot: null, sig: ''}; panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Build');
    panel.innerHTML = '<div class="bd-left"><div class="bd-tabs" role="tablist"></div><div class="bd-grid"></div></div><div class="bd-right"></div>';
    const tabs = panel.querySelector('.bd-tabs'), grid = panel.querySelector('.bd-grid'), right = panel.querySelector('.bd-right'), of = g => Object.values(BD.DEFS).filter(d => d.g === g && (!d.only || api.may && api.may(d.only)));
    const lacks = d => Object.entries(d.cost).filter(([k, n]) => api.inv().count(k) < n);
    function pic(key, w, h, most) { const c = api.pic(key), v = el('canvas'); v.width = w; v.height = h; const g = v.getContext('2d'); if (c) { const k = Math.max(1, Math.min(most, Math.floor(Math.min((w - 8) / c.width, (h - 8) / c.height)))); g.imageSmoothingEnabled = false; g.drawImage(c, Math.round((w - c.width * k) / 2), Math.round((h - c.height * k) / 2), c.width * k, c.height * k); } return v; }
    function build() {
      tabs.innerHTML = BD.GROUPS.map(([k, n]) => `<button role="tab" data-g="${k}" aria-selected="${k === st.g}">${UP(n)}</button>`).join(''); const L = of(st.g); if (!L.some(d => d.k === st.hot)) st.hot = L[0].k;
      grid.replaceChildren(); for (const d of L) { const b = el('button', 'bd-it' + (lacks(d).length ? ' no' : '') + (d.k === st.hot ? ' hot' : '')); b.type = 'button'; b.dataset.k = d.k; b.append(pic(d.k, 150, 104, 3), el('span', '', d.n)); grid.append(b); } show();
    }
    function show() {
      const d = BD.DEFS[st.hot]; if (!d) return; for (const b of grid.children) b.classList.toggle('hot', b.dataset.k === st.hot); const I = api.inv(), rows = Object.entries(d.cost).map(([k, n]) => { const c = I.count(k); return `<div class="${c < n ? 'dn' : ''}">${api.ui.icon(k, 40)}<span>${global.Inv.DEFS[k].name}</span><b>${c} / ${n}</b></div>`; }).join('');
      right.replaceChildren(pic(d.k, 380, 220, 6), el('h1', '', d.n), el('p', '', d.d), el('h2', '', 'NEEDS'), el('div', 'bd-needs', rows || '<div><span>Nothing</span></div>'),
        el('div', 'gx-facts', [['Time', d.t.toFixed(1) + ' s'], ['Hunger', d.food ? '-' + d.food : 'None'], ...(d.liquid || d.wire ? [] : [['Health', String(d.hp)]]), ...(d.slots ? [['Holds', d.slots + ' things']] : [])].map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('')));
    }
    const pick = k => { const d = BD.DEFS[k]; st.hot = k; if (lacks(d).length || api.food() < d.food) { api.snd('uideny'); show(); return; } api.snd('uipick'); api.pick(k); };
    panel.addEventListener('click', ev => { const t = ev.target.closest('[data-g]'), b = ev.target.closest('[data-k]'); if (t) { st.g = t.dataset.g; api.snd('uipick'); build(); } else if (b) pick(b.dataset.k); });
    const point = ev => { const b = ev.target.closest && ev.target.closest('[data-k]'); if (b && b.dataset.k !== st.hot) { st.hot = b.dataset.k; show(); } }; panel.addEventListener('pointerover', point); panel.addEventListener('focusin', point);
    return {panel, _state: st, open() { const l = api.last(); if (l) { st.g = BD.DEFS[l].g; st.hot = l; } panel.hidden = false; st.sig = api.inv().ver; build(); }, close() { panel.hidden = true; },
      update() { if (st.sig !== api.inv().ver) { st.sig = api.inv().ver; build(); } return true; }};
  }
  global.BuildUI = {create};
})(typeof window !== 'undefined' ? window : globalThis);
