/*
 * gunui.js — the attachment screen (G with a gun in your hand, or ATTACHMENTS in a gun's menu): the gun, big, with a place
 * for each thing that can go on it. Click a place to see what you carry that fits there; point at a piece to see what it
 * would change. Part of healthui.js's screens (menu.openGun), in the 1920x1080 space of invui.css.
 *
 *   const G = GunUI.create({ui, inv, snd, drop});   G.panel   G.open(it)   G.update()   G.key(k)
 */
(function (global) {
  'use strict';
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])), UP = s => String(s).toUpperCase();
  // where each place's box stands on the 780x470 stage, and which way its line leaves it
  const BOX = {extra: [20, 20], sight: [335, 20], muzzle: [650, 20], mag: [20, 340], under: [335, 340], rail: [650, 340]}, ORDER = ['extra', 'sight', 'muzzle', 'mag', 'under', 'rail'];
  const NAME = {extra: 'Extra', sight: 'Sight', muzzle: 'Muzzle', mag: 'Magazine', under: 'Under', rail: 'Rail'};
  const ROWS = [['Damage', 'damage'], ['Fire rate', 'rate'], ['Accuracy', 'accuracy'], ['Range', 'range'], ['Recoil', 'recoil'], ['Handling', 'handling'], ['Velocity', 'velocity']];

  function create(api) {
    const AC = global.Attach, GN = global.Guns, I = () => api.inv(), D = it => global.Inv.def(it), snd = api.snd;
    const panel = el('div', 'gx-panel iv-weave'); panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Attachments');
    panel.innerHTML = '<div class="gx-left"><div class="gx-stage"><canvas width="780" height="470" aria-hidden="true"></canvas><div class="gx-boxes"></div></div><h2 class="gx-what"></h2><div class="gx-list"></div></div><div class="gx-right"><h1></h1><div class="gx-bars"></div><div class="gx-facts"></div></div>';
    const cv = panel.querySelector('canvas'), g = cv.getContext('2d'), boxes = panel.querySelector('.gx-boxes'), what = panel.querySelector('.gx-what'), list = panel.querySelector('.gx-list'), name = panel.querySelector('h1'), bars = panel.querySelector('.gx-bars'), facts = panel.querySelector('.gx-facts');
    const st = {it: null, slot: null, sig: '', pre: null, bsig: ''};
    const gunOf = it => D(it).gun, places = it => { const k = gunOf(it), d = GN.DEFS[k]; return ORDER.filter(s => s === 'mag' ? d.feed === 'mag' : AC.forGun(k).some(q => AC.A[q].slot === s)); };
    const carried = () => { const L = [], V = I(); for (const c of V.containers()) c.slots.forEach((it, i) => { if (it) L.push([it, {k: 'c', c: c.id, i}]); }); if (V.hand && V.hand !== st.it) L.push([V.hand, {k: 'hand'}]); return L; };
    const on = s => s === 'mag' ? st.it.mag || null : st.it.att && st.it.att[s] || null;
    const fitsIn = (it, s) => s === 'mag' ? !!D(it).mag && I().mags(D(st.it).magKey).some(m => m.it === it) : !!D(it).att && AC.A[it.key] && AC.A[it.key].slot === s && AC.fits(gunOf(st.it), it.key);
    const here = () => { const V = I(); if (V.hand === st.it) return {k: 'hand'}; for (const [it, p] of carried()) if (it === st.it) return p; return null; };
    /** the gun as it would be with that piece on (or, with null, off) */
    function wouldBe(s, piece) { const L = AC.SLOTS.filter(q => q !== s && st.it.att && st.it.att[q]).map(q => [q, st.it.att[q]]), copy = {key: st.it.key, att: Object.fromEntries(L), mag: s === 'mag' ? piece : st.it.mag}; if (s !== 'mag' && piece) copy.att[s] = piece; if (!Object.keys(copy.att).length) copy.att = null; return AC.of(copy); }

    function draw() {
      const G = AC.of(st.it), A = GN.ART[G.art], w = A.rows[0].length, h = A.rows.length, k = Math.max(4, Math.min(16, Math.floor(Math.min(720 / w, 190 / h)))), x0 = Math.round((780 - w * k) / 2), y0 = Math.round((470 - h * k) / 2); g.clearRect(0, 0, 780, 470);
      const at = {muzzle: [G.muzzle[0] - 1, G.muzzle[1]], mag: G.magwell || [w * 0.45, h * 0.7]}, solid = (x, y) => y >= 0 && y < h && A.rows[y][x] !== '.';
      const edge = (x, up) => { x = Math.max(0, Math.min(w - 1, Math.round(x))); for (let q = 0; q < h; q++) { const y = up ? q : h - 1 - q; if (solid(x, y)) return [x, y]; } return [x, h / 2]; };
      { let q = (AC.AT[gunOf(st.it)] || {}).sight; if (q && !Array.isArray(q) && typeof q === 'object') q = Object.values(q)[0]; if (Array.isArray(q)) q = q[0]; at.sight = edge(q === undefined ? w * 0.42 : q + 2 - ((A.off || [0])[0]), true); } at.extra = edge(w * 0.16, true); at.under = edge(w * 0.6, false); at.rail = G.rail ? [G.rail[0] - 2, G.rail[1]] : edge(w * 0.76, false);
      // a line from each box to where it goes
      for (const s of places(st.it)) { const [bx, by] = BOX[s], top = by < 200, X = Math.round(x0 + at[s][0] * k + k / 2), Y = Math.round(y0 + at[s][1] * k + k / 2), cx = bx + 55, cy = top ? by + 110 : by, my = top ? Math.min(Y - 8, y0 - 12) : Math.max(Y + 8, y0 + h * k + 12), hot = st.slot === s; g.fillStyle = hot ? '#f2b33d' : '#6d735a'; const bar = (a, b, c, d) => g.fillRect(Math.min(a, c) - 1, Math.min(b, d) - 1, Math.abs(c - a) + 3, Math.abs(d - b) + 3); bar(cx, cy, cx, my); bar(cx, my, X, my); bar(X, my, X, Y); }
      A.rows.forEach((r, y) => { for (let x = 0; x < w; x++) if (r[x] !== '.') { g.fillStyle = A.pal[r[x]]; g.fillRect(x0 + x * k, y0 + y * k, k, k); } });
    }
    const icon = (key, px) => api.ui.icon(key, px);
    function lines(key) { const a = AC.A[key]; if (!a) return ''; return a.good.map(t => `<em class="up">+ ${esc(t)}</em>`).join('') + a.bad.map(t => `<em class="dn">- ${esc(t)}</em>`).join(''); }
    function build() {
      const it = st.it, P = places(it), all = carried(); if (!P.includes(st.slot)) st.slot = P.find(s => all.some(([q]) => fitsIn(q, s))) || P[0]; name.textContent = D(it).name; draw();
      boxes.innerHTML = P.map(s => { const a = on(s), n = all.filter(([q]) => fitsIn(q, s)).length; return `<button class="gx-box${s === st.slot ? ' hot' : ''}" data-slot="${s}" style="left:${BOX[s][0]}px;top:${BOX[s][1]}px" title="${a ? esc(D(a).name) : NAME[s] + ': empty'}">${a ? icon(a.key, 72) : ''}<span>${UP(NAME[s])}</span>${n ? `<b>${n}</b>` : ''}</button>`; }).join('');
      const s = st.slot, a = on(s), L = all.filter(([q]) => fitsIn(q, s)); st.rows = L; what.textContent = UP(NAME[s]);
      const row = (q, act, label, n) => `<div class="gx-row${act === 'off' ? ' is' : ''}" data-row="${n}">${icon(q.key, 60)}<div><strong>${esc(D(q).name)}</strong><p>${s === 'mag' ? `<em>${q.rounds !== undefined ? 'Holds ' + D(q).mag.size : ''}</em>` : lines(q.key)}</p></div><button data-${act}="${n}">${label}</button></div>`;
      list.innerHTML = (a ? row(a, 'off', 'TAKE OFF', -1) : '') + L.map(([q], n) => row(q, 'on', a ? 'SWAP' : 'PUT ON', n)).join('') + (!a && !L.length ? `<p class="gx-none">You have nothing for this. ${s === 'mag' ? '' : 'It takes: ' + AC.forGun(gunOf(it)).filter(k => AC.A[k].slot === s).map(k => esc(AC.A[k].name.toLowerCase())).join(', ') + '.'}</p>` : '');
      st.bsig = '';
    }
    /** the bars, with what would change if you did what you're pointing at */
    function compare() {
      const G = AC.of(st.it), N = st.pre || G, sg = G.id + '|' + G.art + '|' + (N.id || N.art) + '|' + N.art; if (sg === st.bsig) return; st.bsig = sg; const R = GN.rating(G), Q = GN.rating(N);
      bars.innerHTML = ROWS.filter(q => G.kind !== 'launcher' || !['damage', 'velocity', 'range'].includes(q[1])).map(([n, k]) => { const a = R[k].v, b = Q[k].v, d = b - a, bad = !!R[k].bad, better = bad ? d < 0 : d > 0, ch = Math.abs(d) > 0.004; return `<div class="gx-bar${ch ? better ? ' up' : ' dn' : ''}"><small>${n}</small><i><b style="width:${Math.max(3, Math.min(a, b) * 100).toFixed(1)}%"></b>${ch ? `<u style="left:${(Math.min(a, b) * 100).toFixed(1)}%;width:${Math.max(1.2, Math.abs(d) * 100).toFixed(1)}%"></u>` : ''}</i><span>${esc(Q[k].t)}</span></div>`; }).join('');
      const f = (k, v, w) => `<div class="${w ? 'ch' : ''}"><small>${k}</small><b>${esc(v)}</b></div>`, see = q => Math.round(q.ads.reach / 16) + ' m', far = q => q.quiet ? Math.round(q.loud / 16) + ' m' : Math.round((q.loud || 620) / 16) + ' m';
      facts.innerHTML = f('Weight', N.weight.toFixed(1) + ' kg', N.weight !== G.weight) + f('Holds', String(N.cap || N.magSize), (N.cap || N.magSize) !== (G.cap || G.magSize)) + f('Aim distance', see(N), see(N) !== see(G)) + f('Heard from', far(N), far(N) !== far(G));
    }
    function put(n) {
      const [q, p] = st.rows[n] || []; if (!q) return; const V = I();
      if (st.slot === 'mag') { const old = st.it.mag; st.it.mag = V.take(p); V.ver++; if (old && V.add(old)) api.drop(old); snd('uiplace', q); }
      else { const got = V.take(p, 1) || null; if (!got) return; const old = AC.fit(st.it, got); V.ver++; if (old && V.add(old)) api.drop(old); snd('uiplace', got); }
      st.pre = null; st.sig = '';
    }
    function off() { const V = I(); let q; if (st.slot === 'mag') { q = st.it.mag; st.it.mag = null; } else q = AC.off(st.it, st.slot); if (!q) return; V.ver++; snd('uigrab', q); if (V.add(q)) api.drop(q); st.pre = null; st.sig = ''; }
    panel.addEventListener('click', ev => { const t = ev.target; let b; if ((b = t.closest('[data-slot]'))) { st.slot = b.dataset.slot; st.pre = null; st.sig = ''; snd('uipick'); } else if ((b = t.closest('[data-on]'))) put(+b.dataset.on); else if (t.closest('[data-off]')) off(); });
    panel.addEventListener('dblclick', ev => { const b = ev.target.closest('[data-row]'); if (b && !ev.target.closest('button')) { if (+b.dataset.row >= 0) put(+b.dataset.row); else off(); } });
    const point = ev => { const b = ev.target.closest && ev.target.closest('[data-row]'); st.pre = b ? (+b.dataset.row < 0 ? wouldBe(st.slot, null) : st.rows[+b.dataset.row] ? wouldBe(st.slot, st.rows[+b.dataset.row][0]) : null) : null; };
    panel.addEventListener('pointerover', point); panel.addEventListener('focusin', point); panel.addEventListener('pointerleave', () => { st.pre = null; }); panel.addEventListener('contextmenu', ev => ev.preventDefault());
    return {
      panel, _state: st,
      open(it) { st.it = it; st.slot = null; st.pre = null; st.sig = ''; panel.hidden = false; },
      close() { panel.hidden = true; st.it = null; },
      /** false once the gun has gone from your hands and bags */
      update() { if (!st.it || !here()) return false; const s = I().ver + '|' + st.slot + '|' + st.it.key; if (s !== st.sig) { build(); st.sig = I().ver + '|' + st.slot + '|' + st.it.key; } compare(); return true; },
    };
  }
  global.GunUI = {create};
})(typeof window !== 'undefined' ? window : globalThis);
