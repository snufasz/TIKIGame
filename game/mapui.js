/*
 * mapui.js — the map on M: a sheet of paper that fills in as you walk. It shows only what you've had in sight, and it's yours to write on: waypoints with a name
 * and a sign, a pen in a few colours, notes, a rubber. A waypoint you follow is shown at the edge of the picture while you play, with how far it is.
 * The game goes on while it's open: you can walk with it in your hands.
 *
 *   A = Atlas.create(screen, {me() -> {x, y, a, down}, view: [w, h], left(), top(), opened(), closed(), snd(name)})
 *   A.setMap(MAP)      A.look(x, y)  // every frame: what can be seen from there      A.frame()      A.open() A.close() A.toggle()      A.on
 *   A.ways, A.ink      // the waypoints and everything drawn      A.reveal() A.forget()
 *   At a map table (sheet.js) the same screen shows the sheet that lies on it, live: A.mine() -> what you bring, A.sit({id, sheet, me, send(change), ...}) opens it, A.hear(change) somebody else changed something, A.table
 */
(function () {
  const T = 16, el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const CSS = `
.atlas{position:absolute;inset:0;z-index:55;background:#000;color:#fff;font:400 15px/1.3 Silkscreen,monospace;cursor:default;touch-action:none;user-select:none;-webkit-user-select:none}
.atlas[hidden],.atlas [hidden]{display:none}
.atlas>canvas{position:absolute;inset:0;width:100%;height:100%;cursor:crosshair}.atlas>canvas.grab{cursor:grab}.atlas>canvas.grabbing{cursor:grabbing}
.atlas .bar{position:absolute;left:0;right:0;top:0;display:flex;flex-wrap:wrap;gap:2px 4px;align-items:center;background:rgba(0,0,0,.9);padding:4px 6px}
.atlas button{font:inherit;color:#fff;background:none;border:0;border-radius:0;padding:5px 8px;min-height:30px;cursor:pointer}
.atlas button:hover{background:#333}.atlas button[aria-pressed=true]{background:#fff;color:#000}.atlas button:disabled{color:#777;background:none;cursor:default}
.atlas button:focus-visible,.atlas input:focus-visible{outline:1px solid #fff;outline-offset:-2px}
.atlas .sep{width:1px;height:18px;background:#555;margin:0 4px}.atlas .col{width:26px;min-height:26px;padding:0;border:3px solid #000}.atlas .col[aria-pressed=true]{border-color:#fff}
.atlas .far{margin-left:auto}.atlas .who{position:absolute;left:0;top:42px;background:rgba(0,0,0,.86);padding:5px 9px;font-size:14px;color:#ffe39a;pointer-events:none;max-width:70%}
.atlas .list{position:absolute;right:0;bottom:0;max-width:min(400px,60%);max-height:55%;overflow:auto;background:rgba(0,0,0,.86);padding:4px 0}
.atlas .list div{display:flex;align-items:center;gap:2px}.atlas .list .nm{flex:1;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:280px}.atlas .list .d{color:#bbb;font-size:12px;padding-right:4px;white-space:nowrap}
.atlas .foot{position:absolute;left:0;bottom:0;background:rgba(0,0,0,.86);padding:4px 8px;font-size:12px;color:#ddd;pointer-events:none}
.atlas .pop{position:absolute;z-index:2;background:rgba(0,0,0,.94);border:1px solid #fff;padding:6px;width:236px}
.atlas input{font:inherit;width:100%;box-sizing:border-box;color:#fff;background:#1c1c1c;border:1px solid #888;border-radius:0;padding:5px 6px;user-select:text;-webkit-user-select:text}
.atlas .signs{display:flex;justify-content:space-between;margin:6px 0}.atlas .signs button{padding:2px;min-height:26px;width:27px}.atlas .signs canvas{width:18px;height:18px;image-rendering:pixelated;display:block;margin:auto}.atlas .signs button[aria-pressed=true] canvas{filter:invert(1)}
.atlas .pop .row{display:flex;justify-content:space-between}
.waymark{position:absolute;left:0;top:0;z-index:6;pointer-events:none;font:400 13px/1.2 Silkscreen,monospace;color:#fff;text-shadow:0 0 3px #000,0 1px 2px #000;white-space:nowrap;text-align:center;will-change:transform}
.waymark i{display:block;width:0;height:0;margin:0 auto 1px;border:5px solid transparent;border-bottom:9px solid #fff;border-top:0;filter:drop-shadow(0 0 1px #000)}`;
  // ink and paper
  const PAPER = [188, 170, 128], C = {grass: [217, 210, 163], dirt: [203, 182, 136], road: [142, 135, 123], walk: [196, 187, 164], lot: [168, 161, 146], slab: [203, 193, 168], wall: [70, 54, 40], rock: [148, 132, 106], water: [138, 164, 172], sand: [226, 212, 168], glass: [126, 156, 174], door: [150, 98, 46], tree: [142, 160, 104], thing: [178, 164, 130], fence: [130, 108, 78]};
  const KIND = [[222, 188, 140], [218, 158, 92], [190, 128, 130], [158, 168, 178], [134, 158, 190], [178, 158, 194], [200, 160, 118]];          // homes, shops, services, work, the great warehouse, public, farms
  const CAT = k => /^(depo_\w+|depot|mall|manor|highschool|factory|headquarters|grandhotel)$/.test(k) ? 4 : /bungalow|barracks/.test(k) ? 0 : /depotarmy|ops$/.test(k) ? 3 : /house|apartments|hotel/.test(k) ? 0 : /police|hospital|clinic|fire|bank|pharmacy/.test(k) ? 2 : /warehouse|garage|workshop|lockup|offices/.test(k) ? 3 : /school|church|library/.test(k) ? 5 : /barn|shed/.test(k) ? 6 : 1;
  const COLS = ['#1f1a16', '#b3261e', '#1f5fa8', '#2c7a3a', '#c06a00', '#7a3a9a'], WIDTHS = [['Thin', 1.6], ['Thick', 4.5]];
  const SIGNS = {
    flag: '011000000011111000011111110011111110011111000011000000011000000011000000011000000', cross: '110000011111000111011101110001111100000111000001111100011101110111000111110000011',
    house: '000010000000111000001111100011111110111111111011111110011101110011101110011101110', skull: '001111100011111110110111011110111011111101111011111110001010100001111100000000000',
    star: '000010000000010000000111000111111111011111110001111100011111110011101110110000011', crate: '111111111110000011101000101100101001100010001100101001101000101110000011111111111',
    aid: '000111000000111000000111000111111111111111111111111111000111000000111000000111000', ask: '001111100011000110011000110000001100000011000000110000000000000000110000000110000'};
  const signCache = new Map(), signArt = (k, col) => { const id = k + col; let c = signCache.get(id); if (c) return c; c = document.createElement('canvas'); c.width = c.height = 11; const g = c.getContext('2d'), s = SIGNS[k] || SIGNS.flag, on = (x, y) => x >= 0 && y >= 0 && x < 9 && y < 9 && s[y * 9 + x] === '1'; for (let y = -1; y < 10; y++) for (let x = -1; x < 10; x++) { if (on(x, y)) g.fillStyle = col; else { let e = false; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (on(x + i, y + j)) e = true; if (!e) continue; g.fillStyle = '#f6efd8'; } g.fillRect(x + 1, y + 1, 1, 1); } signCache.set(id, c); return c; };
  const RAYS = Array.from({length: 180}, (_, i) => { const a = i / 180 * Math.PI * 2; return [Math.cos(a), Math.sin(a), 1 / Math.sqrt((Math.cos(a) / 18) ** 2 + (Math.sin(a) / 11.5) ** 2)]; });

  function create(screen, H) {
    if (!document.getElementById('atlasCss')) { const s = el('style', '', CSS); s.id = 'atlasCss'; document.head.appendChild(s); }
    const root = el('div', 'atlas'), cv = el('canvas'), bar = el('div', 'bar'), list = el('div', 'list'), foot = el('div', 'foot'), pop = el('div', 'pop'); root.hidden = true; pop.hidden = list.hidden = true; root.append(cv, bar, foot, list, pop); screen.appendChild(root); const g = cv.getContext('2d');
    const A = {on: false, root, ways: [], ink: [], M: null, seen: null, tool: 'move', col: 0, wid: 0, zoom: 6, x: 0, y: 0}, kept = new Map(), marks = [];
    let base = null, bg = null, img = null, place = null, lastTile = -1, lastSolid = null, undo = [], sel = null, drag = null, dirty = null, tree = null, key = '', listSig = '', fresh = false; const ptr = new Map();

    // ------------------------------------------------------------ what you've seen
    A.setMap = M => {
      A.save(); A.shut(); A.M = M; key = `${M.kind}:${M.size || ''}:${M.style || ''}:${M.seed || 0}`; const n = M.mw * M.mh; let K = kept.get(key); if (!K) { K = A.load(key, n) || {seen: new Uint8Array(n), ways: [], ink: [], towns: []}; kept.set(key, K); if (kept.size > 6) kept.delete(kept.keys().next().value); } A.seen = K.seen; A.ways = K.ways; A.ink = K.ink; A.known = K.towns; undo = []; lastTile = -1; sel = null;
      base = document.createElement('canvas'); base.width = M.mw; base.height = M.mh; bg = base.getContext('2d'); img = null; place = new Uint8Array(n); for (const p of M.places || []) { if (p.key === 'park' || p.key === 'square') continue; const k = CAT(p.key) + 1; for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) if (x >= 0 && y >= 0 && x < M.mw && y < M.mh) place[y * M.mw + x] = k; }
      tree = new Uint8Array(n); for (const e of M.decor || []) if (e.tx !== undefined) tree[e.ty * M.mw + e.tx] = /tree|bush|hedge/.test(e.k) ? 1 : /fence|barrier/.test(e.k) ? 2 : 0; bg.fillStyle = `rgb(${PAPER})`; bg.fillRect(0, 0, M.mw, M.mh); for (let c = 0; c < n; c++) if (A.seen[c]) paint(c); const me = H.me(); A.x = me.x / T; A.y = me.y / T;
    };
    const ink = c => {
      const M = A.M, s = M.solid[c], X = c % M.mw, Y = (c / M.mw) | 0, v = 1 + (((X * 73856093 ^ Y * 19349663) >>> 4) % 9 - 4) / 160; let q; if (s === 1) q = M.skin && window.City && M.skin[c] === window.City.SKIN.rock ? C.rock : C.wall; else if (s === 2) q = C.glass; else if (s === 3 || M.doorSet && M.doorSet.has(c)) q = C.door; else if (tree[c] === 1) q = C.tree; else if (tree[c] === 2) q = C.fence;
      else { const f = M.floor ? M.floor[c] : 0, CT = window.City || {}; if (M.kind !== 'city') q = f ? C.slab : M.sand && M.sand[c] > 0.45 ? C.dirt : C.grass; else if (M.inner && M.inner[c]) q = KIND[(place[c] || 1) - 1]; else { const u = M.under ? M.under[c] : M.band ? M.band.under[c] : 255; void u; q = f === CT.WATER ? C.water : f === CT.SAND ? C.sand : f === CT.ROAD || f === CT.BRIDGE ? C.road : f === CT.WALK ? C.walk : f === CT.LOT ? C.lot : f === CT.DIRT ? C.dirt : f === 0 || f === CT.PATH ? M.sandy ? C.walk : C.grass : C.slab; } }
      return `rgb(${Math.min(255, q[0] * v) | 0},${Math.min(255, q[1] * v) | 0},${Math.min(255, q[2] * v) | 0})`;
    };
    const paint = c => { bg.fillStyle = ink(c); bg.fillRect(c % A.M.mw, (c / A.M.mw) | 0, 1, 1); };
    const mark = c => { if (A.seen[c]) return; A.seen[c] = 1; fresh = true; paint(c); };
    /** everything in plain sight from there goes on the map: as far as the picture reaches, walls and shut doors stop it, windows don't */
    A.look = (x, y) => {
      if (A.table && !A.on) A.leave(); const M = A.M; if (!M) return; const tx = Math.floor(x / T), ty = Math.floor(y / T), c0 = ty * M.mw + tx; if (c0 === lastTile && M.solid[c0] === lastSolid && (A.again = (A.again || 0) + 1) < 40) return; A.again = 0; lastTile = c0; lastSolid = M.solid[c0]; const S = M.solid, W = M.mw; mark(c0);
      for (const [dx, dy, far] of RAYS) { let px = x / T, py = y / T; for (let d = 0; d < far; d += 0.5) { px += dx * 0.5; py += dy * 0.5; const X = Math.floor(px), Y = Math.floor(py); if (X < 0 || Y < 0 || X >= W || Y >= M.mh) break; const c = Y * W + X; mark(c); if (S[c] === 1 || S[c] === 3) break; if (M.inner && M.inner[c]) for (const q of [c - 1, c + 1, c - W, c + W]) if (S[q] === 1 || S[q] === 2) mark(q); } }
      for (const t of M.towns || []) if (!A.known.includes(t.n) && tx > t.x - 6 && ty > t.y - 6 && tx < t.x + t.w + 6 && ty < t.y + t.h + 6) A.known.push(t.n);
    };
    /** all of it as a picture, a dot to a tile, whatever you've seen of it (the Mastermind's screen) */
    A.full = () => { const c = document.createElement('canvas'), M = A.M; c.width = M.mw; c.height = M.mh; const e = c.getContext('2d'); for (let q = 0; q < M.mw * M.mh; q++) { e.fillStyle = ink(q); e.fillRect(q % M.mw, (q / M.mw) | 0, 1, 1); } return c; };
    A.reveal = () => { const n = A.seen.length; for (let c = 0; c < n; c++) mark(c); for (const t of A.M.towns || []) if (!A.known.includes(t.n)) A.known.push(t.n); };
    A.forget = () => { A.seen.fill(0); A.known.length = 0; bg.fillStyle = `rgb(${PAPER})`; bg.fillRect(0, 0, A.M.mw, A.M.mh); lastTile = -1; };

    // ------------------------------------------------------------ keeping it (this browser only): notes of the last few maps, what's been explored of the last two
    const bits = S => { let s = ''; for (let i = 0; i < S.length; i += 8) { let b = 0; for (let k = 0; k < 8; k++) if (S[i + k]) b |= 1 << k; s += String.fromCharCode(b); } return btoa(s); };
    A.save = () => { if (!A.M || A.M.kind !== 'city') return; try { const I = JSON.parse(localStorage.getItem('tikiMaps') || '[]').filter(k => k !== key); I.push(key); while (I.length > 6) localStorage.removeItem('tikiMap:' + I.shift()); localStorage.setItem('tikiMaps', JSON.stringify(I)); localStorage.setItem('tikiMap:' + key, JSON.stringify({ways: A.ways, ink: A.ink, towns: A.known, seen: bits(A.seen)})); I.slice(0, -2).forEach(k => { const q = JSON.parse(localStorage.getItem('tikiMap:' + k) || 'null'); if (q && q.seen) { delete q.seen; localStorage.setItem('tikiMap:' + k, JSON.stringify(q)); } }); } catch (e) { /* storage may be off or full: it's kept for as long as the page is open */ } };
    A.load = (k, n) => { try { const q = JSON.parse(localStorage.getItem('tikiMap:' + k) || 'null'); if (!q) return null; const S = new Uint8Array(n); if (q.seen) { const s = atob(q.seen); for (let i = 0; i < n; i++) if (s.charCodeAt(i >> 3) >> (i & 7) & 1) S[i] = 1; } return {seen: S, ways: Array.isArray(q.ways) ? q.ways : [], ink: Array.isArray(q.ink) ? q.ink : [], towns: Array.isArray(q.towns) ? q.towns : []}; } catch (e) { return null; } };
    addEventListener('pagehide', () => A.save());

    // ------------------------------------------------------------ writing on it
    const before = () => { undo.push(JSON.stringify([A.ways, A.ink])); if (undo.length > 60) undo.shift(); }, put = (L, Q) => { L.length = 0; L.push(...Q); };
    A.undo = () => { const q = undo.pop(); if (!q) return; const [w, i] = JSON.parse(q); shutPop(); if (A.table) { back(A.ways, w); back(A.ink, i); } else { put(A.ways, w); put(A.ink, i); } };
    /** at a table: only what you did yourself is taken back, never what somebody else drew in the meantime */
    const own = q => !A.table || q.by === A.table.me, back = (L, was) => { const W = new Map(was.map(q => [q.id, q])), O = []; for (const c of L) { const o = W.get(c.id); W.delete(c.id); if (!o) { if (!own(c)) O.push(c); } else O.push(own(c) ? o : c); } for (const o of W.values()) if (A.table.rubbed.delete(o.id)) O.push(o); put(L, O); }, sign = q => { q.id = window.Sheet.id(); if (A.table) q.by = A.table.me; return q; }, rubbed = q => { if (A.table && q.id) A.table.rubbed.add(q.id); };
    A.addWay = (x, y, o = {}) => { before(); const w = {x, y, k: 'flag', name: '', c: COLS[A.col], follow: !A.ways.some(q => q.follow), ...o}; sign(w); A.ways.push(w); return w; };
    A.removeWay = w => { before(); const i = A.ways.indexOf(w); if (i >= 0) A.ways.splice(i, 1); rubbed(w); if (sel === w) shutPop(); };
    A.line = (pts, c = COLS[A.col], w = WIDTHS[A.wid][1]) => { before(); const q = {t: 'line', c, w, p: pts.map(v => Math.round(v * 100) / 100)}; sign(q); A.ink.push(q); return q; };
    A.note = (x, y, s, c = COLS[A.col]) => { if (!s.trim()) return null; before(); const q = {t: 'text', x, y, s: s.trim().slice(0, 60), c}; sign(q); A.ink.push(q); return q; };
    A.wipe = () => { if (!A.ink.some(own)) return; before(); for (const q of A.ink) if (own(q)) rubbed(q); put(A.ink, A.ink.filter(q => !own(q))); };          // (at a table: your own)
    const wayAt = (x, y) => { let b = null, bd = 13 / A.zoom + 0.4; for (const w of A.ways) { const d = Math.hypot(w.x - x, w.y - y); if (d < bd) { bd = d; b = w; } } return b; };
    const nearLine = (q, x, y, r) => { const p = q.p; for (let i = 0; i < p.length - 2; i += 2) { const ax = p[i], ay = p[i + 1], bx = p[i + 2], by = p[i + 3], l = (bx - ax) ** 2 + (by - ay) ** 2, t = l ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l)) : 0; if (Math.hypot(ax + (bx - ax) * t - x, ay + (by - ay) * t - y) < r) return true; } return p.length === 2 && Math.hypot(p[0] - x, p[1] - y) < r; };
    A.erase = (x, y) => { const r = 9 / A.zoom, hit = A.ink.filter(q => q.t === 'line' ? nearLine(q, x, y, r) : x > q.x - r && x < q.x + textW(q.s) / A.zoom + r && Math.abs(y - q.y) < 10 / A.zoom), w = wayAt(x, y); if (!hit.length && !w) return false; if (!drag || !drag.cut) { before(); if (drag) drag.cut = true; } hit.forEach(rubbed); put(A.ink, A.ink.filter(q => !hit.includes(q))); if (w) { rubbed(w); A.ways.splice(A.ways.indexOf(w), 1); if (sel === w) shutPop(); } return true; };
    const textW = s => { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.font = '400 13px Silkscreen,monospace'; const w = g.measureText ? (g.measureText(s) || {}).width || s.length * 8 : s.length * 8; g.restore(); return w; };

    // ------------------------------------------------------------ the buttons: plain words
    const btn = (txt, f, title) => { const b = el('button', '', txt); b.type = 'button'; if (title) b.title = title; b.addEventListener('click', e => { e.stopPropagation(); f(); H.snd('uiclick'); }); return b; }, tools = {}, colB = [], widB = [];
    for (const [k, n, t] of [['move', 'Move', 'Drag the map (1)'], ['way', 'Waypoint', 'Click to put one down, click one to change it (2)'], ['pen', 'Draw', 'Draw with the mouse (3)'], ['text', 'Write', 'Click, then type (4)'], ['rub', 'Erase', 'Rub out what you drag over (5)']]) bar.append(tools[k] = btn(n, () => A.setTool(k), t)); bar.append(el('span', 'sep'));
    COLS.forEach((c, i) => { const b = btn('', () => { A.col = i; if (sel) { before(); sel.c = c; } sync(); }, ['Black', 'Red', 'Blue', 'Green', 'Orange', 'Purple'][i]); b.className = 'col'; b.style.background = c; b.setAttribute('aria-label', b.title); colB.push(b); bar.append(b); }); WIDTHS.forEach(([n], i) => { const b = btn(n, () => { A.wid = i; sync(); }); widB.push(b); bar.append(b); }); bar.append(el('span', 'sep'));
    const undoB = btn('Undo', () => A.undo(), 'Ctrl+Z'), wipeB = btn('Clear drawing', () => A.wipe()); bar.append(undoB, wipeB); const far = el('span', 'far'), who = el('div', 'who'); who.hidden = true; root.append(who); far.append(btn('−', () => zoomBy(1 / 1.5), 'Zoom out'), btn('+', () => zoomBy(1.5), 'Zoom in'), btn('Find me', () => A.find(), 'C'), btn('Close', () => A.close(), 'M')); bar.append(far);
    A.setTool = k => { A.tool = k; shutPop(); sync(); };
    const sync = () => { for (const k in tools) tools[k].setAttribute('aria-pressed', A.tool === k); colB.forEach((b, i) => { b.setAttribute('aria-pressed', A.col === i); b.hidden = !/way|pen|text/.test(A.tool) && !sel; }); widB.forEach((b, i) => { b.setAttribute('aria-pressed', A.wid === i); b.hidden = A.tool !== 'pen'; }); cv.className = A.tool === 'move' ? 'grab' : ''; };
    A.find = () => { const m = H.me(); A.x = m.x / T; A.y = m.y / T; };
    // the little box of one waypoint, and the one for a note
    const shutPop = () => { if (!pop.hidden && pop.contains(document.activeElement)) screen.focus(); pop.hidden = true; pop.textContent = ''; sel = null; sync(); };
    const placePop = (x, y) => { const [X, Y] = toScreen(x, y), W = root.clientWidth || 480, Hh = root.clientHeight || 270; pop.style.left = Math.max(4, Math.min(W - 244, X + 14)) + 'px'; pop.style.top = Math.max(42, Math.min(Hh - 150, Y - 20)) + 'px'; };
    const field = (v, max, done, change) => { const i = el('input'); i.type = 'text'; i.maxLength = max; i.value = v; i.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); done(i.value); } else if (e.key === 'Escape') { e.preventDefault(); done(null); } }); i.addEventListener('keyup', e => e.stopPropagation()); if (change) i.addEventListener('input', () => change(i.value)); return i; };
    A.edit = w => {
      shutPop(); sel = w; pop.hidden = false; const inp = field(w.name, 24, () => shutPop(), v => { w.name = v; }); inp.placeholder = 'Name'; inp.setAttribute('aria-label', 'Name of the waypoint'); const S = el('div', 'signs'); for (const k in SIGNS) { const b = btn('', () => { w.k = k; [...S.children].forEach(q => q.setAttribute('aria-pressed', q === b)); }); b.setAttribute('aria-label', k); b.title = k; b.setAttribute('aria-pressed', w.k === k); const d = el('canvas'); d.width = d.height = 9; const q = d.getContext('2d'); q.fillStyle = '#fff'; for (let i = 0; i < 81; i++) if (SIGNS[k][i] === '1') q.fillRect(i % 9, (i / 9) | 0, 1, 1); b.append(d); S.append(b); }
      const row = el('div', 'row'), fol = btn(w.follow ? 'Following' : 'Follow', () => { w.follow = !w.follow; fol.textContent = w.follow ? 'Following' : 'Follow'; fol.setAttribute('aria-pressed', !!w.follow); }); fol.setAttribute('aria-pressed', !!w.follow); row.append(fol, btn('Remove', () => A.removeWay(w)), btn('Done', shutPop)); pop.append(inp, S, row); placePop(w.x, w.y); H.typing && H.typing(); inp.focus(); sync();
    };
    const writeAt = (x, y) => { shutPop(); pop.hidden = false; const inp = field('', 60, v => { if (v) A.note(x, y, v); shutPop(); }); inp.placeholder = 'Write, then Enter'; inp.setAttribute('aria-label', 'Note'); pop.append(inp); placePop(x, y); H.typing && H.typing(); inp.focus(); };

    // ------------------------------------------------------------ mouse
    const toScreen = (x, y) => [(root.clientWidth || 480) / 2 + (x - A.x) * A.zoom, (root.clientHeight || 270) / 2 + (y - A.y) * A.zoom], toMap = (X, Y) => [A.x + (X - (root.clientWidth || 480) / 2) / A.zoom, A.y + (Y - (root.clientHeight || 270) / 2) / A.zoom], at = e => { const r = root.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const zoomBy = (k, X, Y) => { const [mx, my] = X === undefined ? [A.x, A.y] : toMap(X, Y), z = Math.max(0.6, Math.min(32, A.zoom * k)); if (X !== undefined) { A.x = mx - (mx - A.x) * A.zoom / z; A.y = my - (my - A.y) * A.zoom / z; } A.zoom = z; if (sel) placePop(sel.x, sel.y); };
    root.addEventListener('wheel', e => { e.preventDefault(); e.stopPropagation(); if (list.contains(e.target)) { list.scrollTop += e.deltaY; return; } const [X, Y] = at(e); zoomBy(Math.exp(-Math.max(-200, Math.min(200, e.deltaY)) * 0.0022), X, Y); }, {passive: false});
    root.addEventListener('contextmenu', e => e.preventDefault()); for (const k of ['pointerdown', 'pointerup', 'pointermove']) root.addEventListener(k, e => { if (e.target !== cv) e.stopPropagation(); });
    cv.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation(); screen.focus(); const [X, Y] = at(e), [x, y] = toMap(X, Y); ptr.set(e.pointerId, [X, Y]); try { cv.setPointerCapture(e.pointerId); } catch (q) { /* a made-up pointer */ } const had = !pop.hidden; if (had) shutPop();
      if (ptr.size === 2) { drag = {how: 'pinch', d: pinch()}; return; } if (e.button === 1 || e.button === 2 || A.tool === 'move') { const w = e.button === 0 && wayAt(x, y); drag = {how: 'move', X, Y, w, far: 0}; cv.className = 'grabbing'; return; } if (e.button) return;
      if (A.tool === 'way') { const w = wayAt(x, y); if (w) drag = {how: 'way', w, X, Y, far: 0}; else { drag = null; A.edit(A.addWay(x, y)); } } else if (A.tool === 'pen') { drag = {how: 'pen', q: A.line([x, y])}; } else if (A.tool === 'text') { drag = null; if (!had) writeAt(x, y); } else if (A.tool === 'rub') { drag = {how: 'rub', cut: false, x, y}; A.erase(x, y); }
    });
    const pinch = () => { const [a, b] = [...ptr.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; };
    cv.addEventListener('pointermove', e => {
      e.stopPropagation(); const [X, Y] = at(e), [x, y] = toMap(X, Y); A.mx = x; A.my = y; const p = ptr.get(e.pointerId); if (!p || !drag) return; const dx = X - p[0], dy = Y - p[1]; ptr.set(e.pointerId, [X, Y]);
      if (drag.how === 'pinch') { if (ptr.size === 2) { const d = pinch(), [a, b] = [...ptr.values()]; zoomBy(d / drag.d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); drag.d = d; A.x -= dx / 2 / A.zoom; A.y -= dy / 2 / A.zoom; } } else if (drag.how === 'move') { drag.far += Math.hypot(dx, dy); A.x -= dx / A.zoom; A.y -= dy / A.zoom; }
      else if (drag.how === 'way') { drag.far += Math.hypot(dx, dy); if (drag.far > 4) { if (!drag.cut) { before(); drag.cut = true; } drag.w.x = x; drag.w.y = y; } } else if (drag.how === 'pen') { const P = drag.q.p, n = P.length; if (Math.hypot(P[n - 2] - x, P[n - 1] - y) > 2 / A.zoom && n < 6000) P.push(Math.round(x * 100) / 100, Math.round(y * 100) / 100); } else if (drag.how === 'rub') { const n = Math.max(1, Math.ceil(Math.hypot(x - drag.x, y - drag.y) * A.zoom / 6)); for (let k = 1; k <= n; k++) A.erase(drag.x + (x - drag.x) * k / n, drag.y + (y - drag.y) * k / n); drag.x = x; drag.y = y; }
    });
    const up = e => { e.stopPropagation(); ptr.delete(e.pointerId); if (drag && drag.how !== 'pinch') { if (drag.w && drag.far < 5) A.edit(drag.w); } if (drag) drag = null; cv.className = A.tool === 'move' ? 'grab' : ''; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    addEventListener('keydown', e => { if (A.on && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !(e.target && e.target.tagName === 'INPUT')) { e.preventDefault(); A.undo(); } }, true);
    /** a key while it's open (true: it was for the map; the rest, like walking, goes on to the game) */
    A.key = k => { const i = ['1', '2', '3', '4', '5'].indexOf(k); if (i >= 0) { A.setTool(['move', 'way', 'pen', 'text', 'rub'][i]); return true; } if (k === 'm') { A.close(); return true; } if (k === 'c') { A.find(); return true; } if (k === '+' || k === '=') { zoomBy(1.3); return true; } if (k === '-') { zoomBy(1 / 1.3); return true; } if (k === 'delete' && sel) { A.removeWay(sel); return true; } return !/^(w|a|s|d|shift|arrow\w+|u|o)$/.test(k); };

    // ------------------------------------------------------------ open, shut, draw
    A.open = () => { if (A.on || !A.M) return; A.on = true; root.hidden = false; A.find(); sync(); listSig = ''; H.opened(); H.snd('uiopen'); }; 
    // ------------------------------------------------------------ the map table: everybody at it writes on the same sheet
    A.table = null; A.mine = () => { for (const q of [...A.ways, ...A.ink]) if (!q.id) q.id = window.Sheet.id(); const strip = q => { const o = {...q}; delete o.follow; if (!o.by) o.by = A.meName || ''; return o; }; return {seen: window.Sheet.pack(A.seen), towns: A.known.slice(), ways: A.ways.map(strip), ink: A.ink.map(strip)}; };
    const sameWay = w => [w.x, w.y, w.k, w.name, w.c].join('|');
    /** you've laid your map on the table: from now on you see and change what lies there. t: {id, name, me, sheet, send(change), left()} */
    A.sit = t => {
      if (A.on) A.shut(); const home = {ways: A.ways, ink: A.ink}, F = new Set(A.ways.filter(w => w.follow).map(w => w.id)); A.table = {...t, home, rubbed: new Set(), last: new Map(), who: new Map(), at: 0}; const S = t.sheet; A.ways = JSON.parse(JSON.stringify(S.ways)); A.ink = JSON.parse(JSON.stringify(S.ink)); for (const w of A.ways) w.follow = F.has(w.id); undo = [];
      for (const w of A.ways) A.table.last.set(w.id, sameWay(w)); for (const q of A.ink) A.table.last.set(q.id, q.p ? q.p.length : 0); A.hear(['s', typeof S.seen === 'string' ? S.seen : window.Sheet.pack(S.seen)]); A.hear(['t', S.towns]); listSig = ''; A.on = false; A.open(); wipeB.textContent = 'Clear mine'; names();
    };
    /** you walk off, and take home what lies there */
    A.leave = () => { const t = A.table; if (!t) return; tell(true); A.table = null; put(t.home.ways, A.ways); put(t.home.ink, A.ink); A.ways = t.home.ways; A.ink = t.home.ink; undo = []; wipeB.textContent = 'Clear drawing'; who.hidden = true; if (t.left) t.left(); };
    const names = () => { const t = A.table; who.hidden = !t; if (t) who.textContent = t.name + (t.who.size ? ': you, ' + [...t.who.values()].join(', ') : ''); };
    /** somebody at the table did something */
    A.hear = m => {
      const t = A.table; if (!t) return; const k = m[0]; if (k === 's') { const S = window.Sheet.unpack(m[1], A.seen.length); for (let c = 0; c < S.length; c++) if (S[c]) mark(c); } else if (k === 't') { for (const n of m[1] || []) if (!A.known.includes(n)) A.known.push(n); }
      else if (k === 'w') { const w = A.ways.find(q => q.id === m[1].id); if (w) { if (!(drag && drag.w === w)) Object.assign(w, m[1], sel === w ? {name: w.name} : {}); } else A.ways.push({...m[1], follow: false}); t.last.set(m[1].id, sameWay(m[1])); }
      else if (k === 'l') { const i = A.ink.findIndex(q => q.id === m[1].id), q = JSON.parse(JSON.stringify(m[1])); if (i >= 0) A.ink[i] = q; else A.ink.push(q); t.last.set(q.id, q.p ? q.p.length : 0); } else if (k === 'p') { const q = A.ink.find(e => e.id === m[1]); if (q && q.p && q.p.length === m[2]) { q.p.push(...m[3]); t.last.set(q.id, q.p.length); } }
      else if (k === 'x') { let i = A.ways.findIndex(q => q.id === m[1]); if (i >= 0) { if (sel === A.ways[i]) shutPop(); A.ways.splice(i, 1); } i = A.ink.findIndex(q => q.id === m[1]); if (i >= 0) A.ink.splice(i, 1); t.last.delete(m[1]); }
      else if (k === 'n') { t.who = new Map(m[1]); names(); }
    };
    /** what you changed since the last time goes out, ten times a second at most */
    const tell = all => {
      const t = A.table, now = performance.now(); if (!t || !all && now - t.at < 100) return; t.at = now; const here = new Set();
      for (const w of A.ways) { if (!w.id) sign(w); here.add(w.id); const s = sameWay(w); if (t.last.get(w.id) !== s) { t.last.set(w.id, s); const o = {...w}; delete o.follow; t.send(['w', o]); } }
      for (const q of A.ink) { if (!q.id) sign(q); here.add(q.id); const n = q.p ? q.p.length : 0, l = t.last.get(q.id); if (l === undefined || n < l) { t.last.set(q.id, n); t.send(['l', JSON.parse(JSON.stringify(q))]); } else if (n > l) { t.last.set(q.id, n); t.send(['p', q.id, l, q.p.slice(l)]); } }
      for (const k of [...t.last.keys()]) if (!here.has(k)) { t.last.delete(k); t.send(['x', k]); }
    };
    A.shut = () => { if (!A.on) return; A.on = false; root.hidden = true; drag = null; ptr.clear(); shutPop(); A.leave(); H.closed(); };
    A.close = () => { if (!A.on) return; A.shut(); H.snd('uiclose'); A.save(); }; A.toggle = () => A.on ? A.close() : A.open(); A.escape = () => { if (!pop.hidden) shutPop(); else A.close(); };
    const metres = (w, m) => Math.round(Math.hypot(w.x - m.x / T, w.y - m.y / T)) + ' m', nameOf = w => w.name || 'Waypoint';
    A.frame = () => { const m = H.me(); signsInView(m); if (A.on) { draw(m); if (A.table) tell(); } };
    /** the ones you follow, over the game: at the edge of the picture while they're out of it */
    function signsInView(m) {
      const L = A.on ? [] : [...A.ways.filter(w => w.follow).slice(0, 6), ...(H.more ? H.more() : []).slice(0, 8)], [VW, VH] = H.view; while (marks.length < L.length) { const d = el('div', 'waymark'), i = el('i'), s = el('span'); d.append(i, s); d.i = i; d.s = s; screen.appendChild(d); marks.push(d); }
      marks.forEach((d, k) => { const w = L[k]; if (d.hidden !== !w) d.hidden = !w; if (!w) return; const X = w.x * T - H.left(), Y = w.y * T - H.top() - 8, mx = 26, my = 22, inn = X > mx && X < VW - mx && Y > my && Y < VH - my - 14; let sx = X, sy = Y, a = Math.PI; if (!inn) { const cx = VW / 2, cy = VH / 2, dx = X - cx, dy = Y - cy, q = Math.min((cx - mx) / Math.max(1e-6, Math.abs(dx)), (cy - my) / Math.max(1e-6, Math.abs(dy))); sx = cx + dx * q; sy = cy + dy * q; a = Math.atan2(dx, -dy); } const K = (screen.clientWidth || VW) / VW, t = nameOf(w) + '  ' + metres(w, m); if (d.last !== t) { d.last = t; d.s.textContent = t; } d.i.style.transform = `rotate(${a.toFixed(2)}rad)`; d.i.style.borderBottomColor = w.c === COLS[0] ? '#fff' : w.c; const W2 = d.w0 === t ? d.w1 : (d.w0 = t, d.w1 = d.offsetWidth || 60); d.style.transform = `translate(${Math.round(Math.max(2, Math.min((screen.clientWidth || VW) - W2 - 2, sx * K - W2 / 2)))}px,${Math.round(sy * K - 12)}px)`; });
    }
    function draw(m) {
      const M = A.M, W = root.clientWidth || 480, Hh = root.clientHeight || 270, dpr = Math.min(3, window.devicePixelRatio || 1); if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(Hh * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr); } A.x = Math.max(0, Math.min(M.mw, A.x)); A.y = Math.max(0, Math.min(M.mh, A.y)); const z = A.zoom; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingEnabled = z < 1.5;
      const [ox, oy] = toScreen(0, 0); g.fillStyle = '#5b4c36'; g.fillRect(0, 0, W, Hh); const x0 = Math.max(0, Math.floor(-ox / z)), y0 = Math.max(0, Math.floor(-oy / z)), x1 = Math.min(M.mw, Math.ceil((W - ox) / z)), y1 = Math.min(M.mh, Math.ceil((Hh - oy) / z)); if (x1 > x0 && y1 > y0) g.drawImage(base, x0, y0, x1 - x0, y1 - y0, ox + x0 * z, oy + y0 * z, (x1 - x0) * z, (y1 - y0) * z);
      // the grid, with letters and numbers along the edge
      const st = M.mw > 300 ? 50 : 20; g.strokeStyle = 'rgba(74,56,36,.2)'; g.lineWidth = 1; g.beginPath(); for (let x = 0; x <= M.mw; x += st) { const X = Math.round(ox + x * z) + 0.5; g.moveTo(X, Math.max(0, oy)); g.lineTo(X, Math.min(Hh, oy + M.mh * z)); } for (let y = 0; y <= M.mh; y += st) { const Y = Math.round(oy + y * z) + 0.5; g.moveTo(Math.max(0, ox), Y); g.lineTo(Math.min(W, ox + M.mw * z), Y); } g.stroke();
      g.textBaseline = 'middle'; g.textAlign = 'center'; const words = (s, x, y, f, c = '#2b2118', halo = 'rgba(240,230,200,.85)') => { g.font = f; g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = halo; g.strokeText(s, x, y); g.fillStyle = c; g.fillText(s, x, y); }; const F = 'Silkscreen,monospace';
      const more = H.over ? H.over(g, ox, oy, z, M.mw, M.mh) || '' : '';
      // names: towns you've been to, and close up what the houses are
      if (z >= 5) for (const p of M.places || []) { if (/^(house|shed)$/.test(p.key)) continue; const cx = p.x + p.w / 2, cy = p.y + p.h / 2, X = ox + cx * z, Y = oy + cy * z; if (X < -60 || Y < -20 || X > W + 60 || Y > Hh + 20 || !known(p)) continue; if (p.name.length * 7 < p.w * z + 26) words(p.name, X, Y, `400 12px ${F}`); }
      for (const t of M.towns || []) if (A.known.includes(t.n)) { const X = ox + (t.x + t.w / 2) * z, Y = oy + t.y * z - 6; if (X > -120 && X < W + 120 && Y > -20 && Y < Hh + 20) words(t.name.toUpperCase(), X, Math.max(Y, -1e3), `700 ${t.kind === 'city' ? 16 : t.kind === 'town' ? 14 : 12}px ${F}`); }
      // what you've drawn and written
      g.lineCap = g.lineJoin = 'round'; for (const q of A.ink) { if (q.t === 'line') { const p = q.p; g.strokeStyle = q.c; g.lineWidth = Math.max(1.2, q.w * Math.min(1.6, Math.max(0.6, z / 8))); g.beginPath(); g.moveTo(ox + p[0] * z, oy + p[1] * z); if (p.length === 2) g.lineTo(ox + p[0] * z + 0.1, oy + p[1] * z); for (let i = 2; i < p.length; i += 2) g.lineTo(ox + p[i] * z, oy + p[i + 1] * z); g.stroke(); } else { g.textAlign = 'left'; words(q.s, ox + q.x * z, oy + q.y * z, `400 13px ${F}`, q.c); g.textAlign = 'center'; } }
      g.imageSmoothingEnabled = false; for (const w of [...A.ways, ...(H.more ? H.more() : [])]) { const X = Math.round(ox + w.x * z), Y = Math.round(oy + w.y * z); if (w.follow && !w.guest) { g.setLineDash([5, 5]); g.strokeStyle = w.c; g.lineWidth = 1.2; g.globalAlpha = 0.7; g.beginPath(); g.moveTo(ox + m.x / T * z, oy + m.y / T * z); g.lineTo(X, Y); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; } g.drawImage(signArt(w.k, w.c), X - 11, Y - 11, 22, 22); if (w === sel) { g.strokeStyle = '#2b2118'; g.lineWidth = 1; g.strokeRect(X - 13.5, Y - 13.5, 27, 27); } if (w.name) words(w.name, X, Y + 19, `400 13px ${F}`, w.c); }
      // (nobody else is ever shown on it, neither here nor at the table: only you)
      { const X = ox + m.x / T * z, Y = oy + m.y / T * z; g.save(); g.translate(X, Y); g.rotate(m.a); g.fillStyle = '#c8281e'; g.strokeStyle = '#fff8e6'; g.lineWidth = 2; g.beginPath(); g.moveTo(10, 0); g.lineTo(-7, -6.5); g.lineTo(-3.5, 0); g.lineTo(-7, 6.5); g.closePath(); g.fill(); g.stroke(); g.restore(); }
      const top = (bar.offsetHeight || 38) + 9; if (A.table) who.style.top = (bar.offsetHeight || 38) + 'px'; for (let k = 0; k * st < M.mw; k++) { const X = ox + (k + 0.5) * st * z; if (X > 12 && X < W - 12) words(letter(k), X, top, `400 12px ${F}`, 'rgba(60,44,28,.8)'); } for (let k = 0; k * st < M.mh; k++) { const Y = oy + (k + 0.5) * st * z; if (Y > top + 10 && Y < Hh - 30) words(String(k + 1), 10, Y, `400 12px ${F}`, 'rgba(60,44,28,.8)'); }
      // how far is far
      const nice = [5, 10, 20, 50, 100, 200, 500].find(q => q * z > 60) || 500, tx = A.mx, ty = A.my, sq = tx >= 0 && ty >= 0 && tx < M.mw && ty < M.mh ? '  ' + letter(Math.floor(tx / st)) + (Math.floor(ty / st) + 1) : ''; const ft = `|${'-'.repeat(Math.max(1, Math.round(nice * z / 7.3) - 2))}| ${nice} m${sq}${more ? '   ' + more : ''}`; if (foot.last !== ft) foot.textContent = foot.last = ft;
      if (sel) placePop(sel.x, sel.y); const sig = A.ways.map(w => nameOf(w) + metres(w, m) + (w.follow ? 1 : 0) + w.c).join('|'); if (sig !== listSig) { listSig = sig; rows(m); } undoB.disabled = !undo.length; wipeB.disabled = !A.ink.some(own);
    }
    const letter = k => (k > 25 ? String.fromCharCode(64 + (k / 26 | 0)) : '') + String.fromCharCode(65 + k % 26), known = p => { const M = A.M, c = (x, y) => A.seen[y * M.mw + x]; return c(p.x + (p.w >> 1), p.y + (p.h >> 1)) || c(p.x + 2, p.y + 2) && c(p.x + p.w - 3, p.y + p.h - 3) || c(p.x + (p.w >> 1), p.y + p.h - 2) || c(p.x + (p.w >> 1), p.y + 1); };
    function rows(m) {
      list.hidden = !A.ways.length; const same = list.children.length === A.ways.length; if (!same) { list.textContent = ''; for (let i = 0; i < A.ways.length; i++) { const r = el('div'), n = btn('', () => { const w = A.ways[i]; if (w) { A.x = w.x; A.y = w.y; } }), d = el('span', 'd'), f = btn('', () => { const w = A.ways[i]; if (w) w.follow = !w.follow; }); n.className = 'nm'; f.title = 'Show the way to it while you play'; r.append(n, d, f); r.n = n; r.d = d; r.f = f; list.append(r); } }
      A.ways.forEach((w, i) => { const r = list.children[i]; if (!r) return; { const s = nameOf(w) + (A.table && w.by && w.by !== A.table.me ? ' (' + w.by + ')' : ''); if (r.n.textContent !== s) r.n.textContent = s; } r.d.textContent = metres(w, m); const t = w.follow ? 'Following' : 'Follow'; if (r.f.textContent !== t) r.f.textContent = t; r.f.setAttribute('aria-pressed', !!w.follow); });
    }
    A.COLS = COLS; A.SIGNS = SIGNS; A.toScreen = toScreen; A.toMap = toMap; void dirty; void img; void fresh; return A;
  }
  window.Atlas = {create};
})();
