/* propview.js — the shelf of props, storage units, floors and doors for houses to come (props.js, doors.js), to look through on the page. Not in the game yet. */
(function (global) {
  'use strict';
  function create(root) {
    const P = global.PROPS, D = global.Doors; if (!P || !root) return; const L = P.list.filter(p => !p.side), cats = [...new Set(L.map(p => p.c))], img = new Image(), fimg = new Image(); let built = false, cat = cats[0], q = '';
    const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
    const bar = root.querySelector('.pv-cats'), grid = root.querySelector('.pv-grid'), find = root.querySelector('input'), count = root.querySelector('.pv-count');
    const pics = Object.fromEntries(P.list.map(p => [p.k, p]));
    /** a click turns it: the front, right, away, left */
    const turns = (b, p) => { let r = 0; const c = b.querySelector('canvas'), k = parseFloat(c.style.width) / p.w; b.tabIndex = 0; b.setAttribute('role', 'button'); b.style.cursor = 'pointer'; const go = () => { r = (r + 1) % 4; const s = r && pics[p.k + '@' + r] || p; c.width = s.w; c.height = s.h; const m = Math.min(k, 150 / s.w, Math.max(1, Math.floor(132 / s.h))); c.style.width = s.w * m + 'px'; c.style.height = s.h * m + 'px'; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(img, s.x, s.y, s.w, s.h, 0, 0, s.w, s.h); }; b.addEventListener('click', go); b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); return b; };
    const card = (name, note, w, h, paint) => { const k = Math.max(1, Math.min(3, Math.floor(150 / w), Math.floor(132 / h))), b = el('figure', 'pv-item'), c = el('canvas'); c.width = w; c.height = h; c.style.width = w * k + 'px'; c.style.height = h * k + 'px'; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; paint(g); b.append(c, el('figcaption', '', name)); if (note) b.append(el('small', '', note)); return b; };
    const note = p => p.slots ? `${p.slots} slots${p.locked ? ', locked' : p.cold ? ', keeps food cold' : ''}` : p.wall ? 'on a wall' : p.hang ? 'from the ceiling' : p.small ? 'on furniture' : p.flat ? 'on the floor' : '';
    function show() {
      grid.replaceChildren(); const t = q.trim().toLowerCase(); let n = 0; for (const b of bar.children) b.setAttribute('aria-pressed', String(!t && b.dataset.c === cat));
      for (const p of L) if (t ? p.n.toLowerCase().includes(t) || p.c.toLowerCase().includes(t) : p.c === cat) { n++; grid.append(turns(card(p.n, note(p), p.w, p.h, g => g.drawImage(img, p.x, p.y, p.w, p.h, 0, 0, p.w, p.h)), p)); }
      if (t ? 'floors'.includes(t) || P.floors.list.some(f => f.n.toLowerCase().includes(t)) : cat === 'Floors') P.floors.list.forEach((f, i) => { if (t && !f.n.toLowerCase().includes(t) && !'floors'.includes(t)) return; n++; grid.append(card(f.n, '', 48, 48, g => { for (let y = 0; y < 48; y += 32) for (let x = 0; x < 48; x += 32) g.drawImage(fimg, i * 32, 0, 32, 32, x, y, 32, 32); })); });
      if (D && (t ? 'doors'.includes(t) || Object.values(D.MATS).some(m => m.name.toLowerCase().includes(t)) : cat === 'Doors')) { const A = D.art((w, h) => { const c = el('canvas'); c.width = w; c.height = h; return c; }); for (const [k, m] of Object.entries(D.MATS)) { if (t && !m.name.toLowerCase().includes(t) && !'doors'.includes(t)) continue; n++; grid.append(card(m.name + ' door', `${m.hp} health${m.see ? ', see-through' : ''}`, 33, 17, g => { g.drawImage(A[k][0], 0, 0); g.drawImage(A[k][3], 17, 0); })); } }
      count.textContent = n === 1 ? '1 thing' : n + ' things';
    }
    function build() { if (built) return; built = true; for (const c of [...cats, 'Floors', 'Doors']) { const b = el('button', '', c); b.type = 'button'; b.dataset.c = c; b.addEventListener('click', () => { cat = c; q = find.value = ''; show(); }); bar.append(b); } find.addEventListener('input', () => { q = find.value; show(); }); let left = 2; const go = () => { if (!--left) show(); }; img.onload = fimg.onload = go; img.src = P.img; fimg.src = P.floors.img; }
    root.addEventListener('toggle', () => { if (root.open) build(); });
  }
  global.PropView = {create};
})(typeof window !== 'undefined' ? window : globalThis);
