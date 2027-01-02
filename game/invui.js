/*
 * invui.js — the field-kit inventory (Tab) and the HUD around your hand slot: drag items between slots, onto your
 * body to wear them, out of the panel to drop them; right-click for a small menu (eat, drink, wear, drop, throw...);
 * the item you can pick up shows a prompt next to it. The hand slot fades away when you leave it alone and comes back
 * when you do something. Laid out in a 1920x1080 design space and scaled to the game view (invui.css).
 *
 *   const ui = InvUI.create({inv, screen, icons, look, ...});   // see game.js for the full list of hooks
 *   ui.update(dt) every frame; ui.toggle(); ui.key(k) while open (returns true when it used the key)
 */
(function (global) {
  'use strict';
  const KN = global.Keys || {ver: 0, text: s => s, html: s => s};
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  const UP = s => String(s).toUpperCase();
  // how full a magazine feels, in six steps (empty .. full), with a colour each and a fill level for the little bars
  const MAG_STATES = [['EMPTY', '#e0453a'], ['NEARLY EMPTY', '#e0835a'], ['HALF EMPTY', '#e0b04a'], ['HALF FULL', '#d8cf72'], ['NEARLY FULL', '#a8d06a'], ['FULL', '#7fd36a']];
  const MAG_FILL = [0, 0.15, 0.35, 0.6, 0.8, 1];
  function magState(r, size) {
    if (r <= 0) return 0;
    if (r >= size) return 5;
    const f = r / size;
    return f >= 0.7 ? 4 : f >= 0.45 ? 3 : f >= 0.2 ? 2 : 1;
  }
  const replay = (e, cls) => { if (!e) return; e.classList.remove(cls); requestAnimationFrame(() => e.classList.add(cls)); };          // (from the next picture on: having it start over at once would make the browser lay out the page in the middle of the work)

  // places as strings in data-p: h | w:head | c:back:3 | g:<item uid> (on the ground)
  const enc = p => p.k === 'hand' ? 'h' : p.k === 'wear' ? 'w:' + p.s : 'c:' + p.c + ':' + p.i;
  function dec(s) {
    if (!s) return null;
    const a = s.split(':');
    if (a[0] === 'h') return {k: 'hand'};
    if (a[0] === 'w') return {k: 'wear', s: a[1]};
    if (a[0] === 'c') return {k: 'c', c: a[1], i: +a[2]};
    if (a[0] === 'g') return {k: 'g', id: +a[1]};
    return null;
  }
  const HUD_IDLE = 5;
  // ---------------------------------------------------------------- vitals: pixel gauges (heart, stomach, water drop)
  // Each is a small mask filled from the bottom by its value; the heart beats faster when you are hurt, the water
  // sloshes, the stomach twitches when you are hungry. Drawn at 1 px per pixel and scaled up crisp.
  const MASKS = {
    hp: ['..XXX...XXX..', '.XXXXX.XXXXX.', 'XXXXXXXXXXXXX', 'XXXXXXXXXXXXX', 'XXXXXXXXXXXXX', '.XXXXXXXXXXX.',
      '..XXXXXXXXX..', '...XXXXXXX...', '....XXXXX....', '.....XXX.....', '......X......'],
    food: ['.....XXX.....', '....XXXXX....', '....XXXXXXX..', '...XXXXXXXXX.', '..XXXXXXXXXXX', '.XXXXXXXXXXXX',
      'XXXXXXXXXXXX.', 'XXXXXXXXXXX..', '.XXXXXXXXX...', '..XXXXXX.....', '...XX........', '...X.........'],
    water: ['......X......', '......X......', '.....XXX.....', '.....XXX.....', '....XXXXX....', '...XXXXXXX...',
      '..XXXXXXXXX..', '..XXXXXXXXX..', '.XXXXXXXXXXX.', '.XXXXXXXXXXX.', '..XXXXXXXXX..', '...XXXXXXX...', '....XXXXX....'],
  };
  const GCOL = {hp: ['#f07a5a', '#d0553a', '#8e2a1c'], food: ['#f2c06a', '#d9903a', '#8a5420'], water: ['#9fd8f6', '#5aa7d8', '#2a6694']};
  function drawGauge(cv, kind, v, t) {
    const M = MASKS[kind], h = M.length, w = M[0].length, g = cv.getContext('2d');
    g.clearRect(0, 0, cv.width, cv.height);
    let ox = 1, oy = 1 + (16 - h - 2) / 2 | 0;
    if (kind === 'hp') {                       // heartbeat: a 1 px "thump", faster the lower your health
      const bpm = 60 + (100 - v) * 1.1, ph = (t * bpm / 60) % 1;
      if (ph < 0.12) oy -= 1;
    } else if (kind === 'food' && v < 30 && Math.sin(t * 9) > 0.92) ox += 1;   // hungry: the stomach twitches
    const lvl = h - Math.round(v / 100 * h), [hi, mid, dark] = GCOL[kind];
    const inside = (x, y) => y >= 0 && y < h && x >= 0 && x < w && M[y][x] === 'X';
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!inside(x, y)) {
        if (inside(x + 1, y) || inside(x - 1, y) || inside(x, y + 1) || inside(x, y - 1)) { g.fillStyle = '#15180f'; g.fillRect(ox + x, oy + y, 1, 1); }
        continue;
      }
      let surf = lvl;
      if (kind === 'water') surf = lvl + Math.round(Math.sin(x * 0.9 + t * 4) * 0.6);
      const full = y >= surf;
      g.fillStyle = !full ? '#2b3122' : y === surf ? hi : (!inside(x + 1, y) || !inside(x, y + 1)) ? dark : (!inside(x - 1, y) || !inside(x, y - 1)) ? hi : mid;
      g.fillRect(ox + x, oy + y, 1, 1);
    }
    if (v <= 0) return;
    g.fillStyle = 'rgba(255,255,255,.55)';                       // a little shine
    if (inside(3, Math.max(lvl, 3))) g.fillRect(ox + 3, oy + Math.max(lvl + 1, 3), 1, 1);
  }
  const WORDS = {
    hp: [[85, 'FINE'], [60, 'HURT'], [35, 'BADLY HURT'], [15, 'CRITICAL'], [0, 'DYING']],
    food: [[85, 'FULL'], [60, 'SATED'], [40, 'PECKISH'], [20, 'HUNGRY'], [0, 'STARVING']],
    water: [[85, 'QUENCHED'], [60, 'FINE'], [40, 'THIRSTY'], [20, 'PARCHED'], [0, 'DEHYDRATED']],
  };
  const word = (k, v) => (WORDS[k].find(([m]) => v >= m) || WORDS[k][4])[1];
  // body condition figure: every part coloured by how hurt it is, bleeding parts blink (for the medical system)
  const BODY_MAP = ['....hhhh....', '...hhhhhh...', '...hhhhhh...', '....hhhh....', '.....tt.....', '.RRttttttLL.', 'RR.tttttt.LL',
    'RR.tttttt.LL', 'RR.tttttt.LL', 'RR.tttttt.LL', 'R..tttttt..L', 'R..tttttt..L', '...rr..ll...', '...rr..ll...', '...rr..ll...',
    '...rr..ll...', '...rr..ll...', '...rr..ll...', '...rr..ll...', '..rrr..lll..'];
  // the figure faces you like the front sprite: the screen-left arm and leg are 'armL' / 'legL' (the character's right)
  const BODY_PART = {h: 'head', t: 'torso', R: 'armL', L: 'armR', r: 'legL', l: 'legR'};
  const PART_NAME = {head: 'HEAD', torso: 'CHEST', armL: 'RIGHT ARM', armR: 'LEFT ARM', legL: 'RIGHT LEG', legR: 'LEFT LEG'};
  /** one line under the figure: what is wrong with you, worst first */
  function woundLine(body) {
    const bleed = Object.entries(body).filter(([, b]) => b.bleed > 0).sort((a, b) => b[1].bleed - a[1].bleed);
    if (bleed.length) return ['bad', 'BLEEDING: ' + bleed.map(([p]) => PART_NAME[p]).join(', ')];
    const hurt = Object.entries(body).filter(([, b]) => b.hp <= 45).sort((a, b) => a[1].hp - b[1].hp);
    if (hurt.length) return ['warn', 'HURT: ' + hurt.map(([p]) => PART_NAME[p]).join(', ')];
    return ['', 'NO WOUNDS'];
  }
  const condCol = v => v > 75 ? ['#8fb04a', '#6b8a35'] : v > 45 ? ['#e0c03a', '#a88a24'] : v > 20 ? ['#e0832e', '#a85a1c'] : ['#d0423a', '#8e2420'];
  function drawBody(cv, body, t) {
    const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height);
    const M = BODY_MAP, inside = (x, y) => y >= 0 && y < M.length && x >= 0 && x < M[0].length && M[y][x] !== '.';
    for (let y = 0; y < M.length; y++) for (let x = 0; x < M[0].length; x++) {
      const c = M[y][x];
      if (c === '.') { if (inside(x + 1, y) || inside(x - 1, y) || inside(x, y + 1) || inside(x, y - 1)) { g.fillStyle = '#15180f'; g.fillRect(x + 1, y + 1, 1, 1); } continue; }
      const P = body[BODY_PART[c]], [a, b] = condCol(P.hp);
      const blink = P.bleed > 0 && Math.floor(t * 3) % 2 === 0;
      g.fillStyle = blink ? '#ff5a4a' : (!inside(x + 1, y) || !inside(x, y + 1)) ? b : a;
      g.fillRect(x + 1, y + 1, 1, 1);
    }
  }
          // seconds without doing anything before the hand slot fades

  function create(api) {
    const Inv = global.Inv, D = Inv.def, IC = api.icons, KEYI = Object.fromEntries(IC.keys.map((k, i) => [k, i]));
    const inv = () => api.inv(), snd = (k, it) => { if (api.snd) api.snd(k, it); };
    document.head.appendChild(el('style', '', `.iv-ico{background-image:url(${IC.icons})}`));
    const icon = (key, px) => {
      const i = KEYI[key === 'mixsyringe' ? 'bonegrow' : key], c = IC.cols;
      return `<div class="iv-ico" style="width:${px}px;height:${px}px;background-size:${c * px}px auto;background-position:-${(i % c) * px}px -${Math.floor(i / c) * px}px"></div>`;
    };
    const count = it => it.left !== undefined ? it.left : it.n;      // stack size, or doses left
    // what a slot's corner says: stack size, doses left, rounds in a magazine, or what a gun is loaded with
    const AC = global.Attach, onGun = it => (it.att ? AC.SLOTS.filter(s => it.att[s]).map(s => it.att[s]) : []);      // what's fitted to a gun
    const CF = global.Craft, worn = it => CF && CF.isWorn(it), condBar = it => { if (!worn(it) || it.c > 0.985) return ''; const w = CF.word(it); return `<i class="iv-cond"><u style="width:${Math.max(4, Math.round(it.c * 100))}%;background:${w[2]}"></u></i>`; };
    const badge = it => condBar(it) + badge0(it), badge0 = it => {
      if (it.key === 'walkie' || it.key === 'comms') return it.lit === false ? '<span class="iv-cnt">OFF</span>' : '';
      if (it.att) return `<span class="iv-cnt">+${onGun(it).length}</span>`;
      if (it.rounds !== undefined || D(it).gun) return '';         // how much ammo is in it: only a mag check tells you
      return (it.n > 1 || it.left !== undefined) ? `<span class="iv-cnt">${it.left !== undefined ? it.left + '/' + D(it).uses : it.n}</span>` : '';
    };
    const useVerb = it => { const d = D(it); return d.use ? Inv.USES[d.use].verb : ''; };

    // ---------------------------------------------------------------- DOM
    const root = el('div', 'iv-root'), space = el('div', 'iv-space');
    root.appendChild(space); api.screen.appendChild(root);
    space.innerHTML = `
      <div class="iv-hud">
        <div class="iv-hand">
          <div class="iv-slot iv-weave" data-hud="hand"></div>
          <div class="iv-two" hidden><div class="iv-slot iv-weave" data-hud="second"></div><span class="iv-key">Z</span></div>
          <div class="txt"><span class="lab">MAIN HAND</span><span class="nm"></span><div class="iv-stam" hidden><span>STAMINA</span><i><b></b><u></u></i></div><div class="iv-pips"></div></div>
          <div class="iv-shove ready"><span class="iv-key"><span>Q</span></span>SHOVE</div>
          <div class="iv-shove iv-parry ready" hidden><span class="iv-key"><span>RMB</span></span><em>PARRY</em></div>
        </div>
        <div class="iv-hints"></div>
      </div>
      <div class="iv-prompt" hidden><div class="lead"></div><div class="box iv-weave"></div></div>
      <div class="iv-toast"><span></span></div>
      <div class="iv-mag" hidden></div>`;
    const Q = sel => space.querySelector(sel);
    const hud = {wrap: Q('.iv-hud'), handBox: Q('.iv-hand'), hand: Q('[data-hud=hand]'), two: Q('.iv-two'), second: Q('[data-hud=second]'), name: Q('.iv-hand .nm'), lab: Q('.iv-hand .lab'), pips: Q('.iv-pips'),
      hints: Q('.iv-hints'), prompt: Q('.iv-prompt'), pbox: Q('.iv-prompt .box'), toast: Q('.iv-toast'), mag: Q('.iv-mag'), shove: Q('.iv-shove'), stam: Q('.iv-stam'), parry: Q('.iv-parry')};
    const dim = el('div', 'iv-dim'), panel = el('div', 'iv-panel iv-weave');
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Inventory');
    dim.hidden = panel.hidden = true;
    space.append(dim, panel);
    const ghost = el('div', 'iv-ghost'); ghost.hidden = true; space.appendChild(ghost);
    let pop = null, closeTimer = 0;

    const st = {open: false, tab: 'pockets', sel: null, hover: null, sig: '', tagSig: '', drag: null, cand: null, k: 0, handSig: '',
      promptSig: '', promptId: -1, carry: null, px: 960, py: 540, hintSig: '', vitSig: '', toastT: 0, dollF: -1, dollV: -1, dollH: '', tabHover: null, tabT: 0, gridTab: ''};
    let doll = null, gaugeEls = [], condEl = null;

    // ---------------------------------------------------------------- what is where
    const near = () => api.nearby();
    const loot = () => (api.loot ? api.loot() : null);              // {name, list: [{it, ...}]}: whoever lies in front of you, or null
    const groundOf = id => near().find(e => e.it.id === id) || ((loot() || {list: []}).list.find(e => e.it.id === id)) || null;
    function itemAt(ps) {
      const p = dec(ps); if (!p) return null;
      if (p.k === 'g') { const e = groundOf(p.id); return e ? e.it : null; }
      return inv().get(p);
    }
    function tabs() {
      const out = inv().containers().filter(c => !c.quick).map(c => ({id: c.id, name: c.item ? D(c.item).name : c.name, n: c.slots.length, used: c.slots.filter(Boolean).length}));
      out.push({id: 'near', name: 'Nearby', n: near().length, used: near().length});
      const L = loot(); if (L) out.push({id: 'them', name: L.name, n: L.list.length, used: L.list.length});
      return out;
    }
    const far = id => id === 'near' || id === 'them';

    // ---------------------------------------------------------------- panel
    function slotHtml(ps, it, extra = '', big = false) {
      const cls = ['iv-slot', big ? 'big' : '', extra, st.sel === ps ? 'hot' : ''].join(' ');
      if (!it) return `<div class="${cls}" data-p="${ps}"></div>`;
      const d = D(it), using = api.using();
      return `<div class="${cls}${using && using.it === it ? ' busy' : ''}" data-p="${ps}" title="${esc(d.name)}">${icon(it.key, 80)}${badge(it)}</div>`;
    }
    function bodySlot(s, x, y, label) {
      const p = s === 'hand' ? 'h' : s === 'second' ? 'c:second:0' : s === 'third' ? 'c:second:1' : 'w:' + s, it = itemAt(p);
      return `<div class="iv-bs${x > 200 ? ' slim' : ''}" style="left:${x}px;top:${y}px"><span class="lab${s === 'hand' ? ' amb' : ''}">${label}</span>${slotHtml(p, it, s === 'hand' ? 'hand' : '', true)}</div>`;
    }
    const bar = (lab, v, cls) => `<div class="vb"><span>${lab}</span><i class="${cls}${v < 20 ? ' low' : ''}"><b style="width:${Math.round(v)}%"></b></i><span class="n">${Math.round(v)}</span></div>`;
    function build() {
      const I = inv(), T = tabs();
      if (!T.some(t => t.id === st.tab)) st.tab = 'pockets';
      const w = I.weight(), pipsOn = Math.min(10, Math.round(w / I.carry() * 10));
      const pips = Array.from({length: 10}, (_, k) => `<i class="${k < pipsOn ? (w > I.carry() ? 'r' : k < 6 ? 'g' : 'a') : ''}"></i>`).join('');
      const si = I.setInfo(), sp = Math.round((I.speedMul() - 1) * 100), V = api.vitals();
      let cells = '', title = '', cnt = '';
      if (st.tab === 'near') {
        const N = near().slice(0, 24);
        cells = N.map(e => slotHtml('g:' + e.it.id, e.it)).join('');
        for (let k = N.length; k < 12; k++) cells += `<div class="iv-slot ground" data-p="g:0"></div>`;
        title = 'ON THE GROUND'; cnt = N.length ? `${N.length} NEAR YOU` : '';
        if (!N.length) cells = `<div class="iv-empty">NOTHING ON THE GROUND HERE. DRAG THINGS HERE TO DROP THEM.</div>` + cells;
      } else if (st.tab === 'them') {
        const L = loot().list; cells = L.slice(0, 42).map(e => slotHtml('g:' + e.it.id, e.it)).join(''); for (let k = L.length; k < 12; k++) cells += '<div class="iv-slot ground"></div>';
        title = UP(loot().name); cnt = L.length ? `${L.length} THING${L.length > 1 ? 'S' : ''}` : 'NOTHING LEFT';
      } else {
        const C = I.container(st.tab);
        cells = C.slots.map((it, i) => slotHtml(`c:${C.id}:${i}`, it)).join('');
        title = UP(C.item ? D(C.item).name : C.name); cnt = `${C.slots.filter(Boolean).length}/${C.slots.length}`;
      }
      const fresh = st.gridTab !== st.tab; st.gridTab = st.tab;
      panel.innerHTML = `
        <div class="iv-head${I.box ? ' many' : ''}">
          <h1>LOADOUT</h1><div class="bar"></div>
          <div class="iv-tabs" role="tablist" aria-label="Containers">${T.map(t => `<button role="tab" data-tab="${t.id}" aria-selected="${t.id === st.tab}">${esc(UP(t.name))} <span class="tn${!far(t.id) && t.used >= t.n ? ' full' : ''}">${far(t.id) ? t.n : t.used + '/' + t.n}</span></button>`).join('')}${api.mixer && api.mixer() ? '<button type="button" class="iv-mix" data-mix="1">MIX A SYRINGE</button>' : ''}</div>
          <div style="flex-grow:1"></div>
          <div class="iv-load"><span class="lab">LOAD</span><div class="pips">${pips}</div><span>${w.toFixed(1)}/${I.carry()} KG</span></div>
        </div>
        <div class="iv-main">
          <div class="iv-body">
            <div class="iv-row"><h2>BODY</h2><span class="m">${si ? esc(UP(api.setName(si.id))) + ' ' + si.n + '/3' : ''}</span></div>
            <div class="iv-doll"><div class="stripes"></div><canvas width="256" height="320" aria-label="Your character as you look now"></canvas>
              ${bodySlot('head', 0, 0, 'HEAD')}${bodySlot('torso', 0, 132, 'TORSO')}${bodySlot('legs', 0, 264, 'LEGS')}
              ${bodySlot('face', 350, 0, I.wear.head && D(I.wear.head).covers ? 'COVERED' : 'FACE')}${bodySlot('back', 350, 96, 'BACK')}${bodySlot('hand', 350, 192, 'MAIN HAND')}${bodySlot('second', 350, 288, 'SECOND (' + KN.text('Z') + ')')}${I.second.length > 1 ? bodySlot('third', 272, 288, 'THIRD') : ''}
            </div>
            <div class="iv-stats">
              <div><span>ARMOUR <b>${I.armour()}</b></span><span>MOVE SPEED <b class="${sp < 0 ? 'bad' : ''}">${sp > 0 ? '+' : ''}${sp}%</b></span></div>
            </div>
            <div class="iv-condition">
              <div class="iv-row"><h3>CONDITION</h3></div>
              <div class="cbody">
                <div class="iv-cond"><canvas width="14" height="22" aria-label="Body condition: each part coloured by how hurt it is"></canvas></div>
                <div class="iv-gauges">${[['hp', 'HEALTH', V.hp], ['food', 'HUNGER', V.food], ['water', 'THIRST', V.water]].map(([k, l, v]) =>
                  `<div class="gg ${v < 20 ? 'low' : ''}" data-g="${k}"><canvas width="16" height="16"></canvas><span class="l">${l}</span><span class="w">${word(k, v)}</span></div>`).join('')}</div>
              </div>
              <div class="iv-wounds"></div>
            </div>
          </div>
          <div class="iv-grid">
            <div class="iv-row"><h2>${esc(title)}</h2><span class="m">${cnt}</span></div>
            <div class="iv-cells${fresh ? ' fresh' : ''}${(cells.match(/iv-cell|class="iv-slot/g) || []).length > 36 ? ' many' : ''}">${cells}</div>
          </div>
          <div class="iv-tag" aria-live="polite"></div>
        </div>
        <div class="iv-foot">
          <span><span class="iv-key">${esc(KN.text('TAB'))}</span>CLOSE</span><span><span class="iv-key">DRAG</span>MOVE / WEAR</span><span><span class="iv-key">RMB</span>OPTIONS</span>
          ${KN.html('<span><span class="iv-key">Q</span>USE</span><span><span class="iv-key">T</span>DROP</span><span><span class="iv-key">E</span>PICK UP</span>')}<span><span class="iv-key">SHIFT</span>+CLICK QUICK MOVE</span>
        </div>`;
      doll = panel.querySelector('.iv-doll > canvas');
      gaugeEls = [...panel.querySelectorAll('[data-g]')].map(e => [e.dataset.g, e.querySelector('canvas')]);
      condEl = panel.querySelector('.iv-cond canvas'); st.woundSig = '';
      st.dollF = -1; st.tagSig = '';
      if (st.drag) markTargets(st.drag.p);
      else if (st.carry) markTargets(null, st.carry.it);
    }
    function sig() {
      const I = inv(), V = api.vitals(), u = api.using();
      return [I.ver, st.tab, st.sel, near().map(e => e.it.id + 'x' + e.it.n).join(','), (loot() || {list: ['-']}).list.map(e => e === '-' ? e : e.it.id + 'x' + e.it.n).join(), api.lookVer(), word('hp', V.hp), word('food', V.food), word('water', V.water), Math.round(V.hp / 20), Math.round(V.food / 20), Math.round(V.water / 20), u ? u.it.id : 0].join('|');
    }
    function drawDoll(t) {
      const look = api.look(); if (!doll || !look) return;
      const f = Math.floor(t * 2.2) % 4, v = api.lookVer(), u = api.using(), h = (inv().hand ? inv().hand.key : '') + (u ? 'u' : '');
      if (f === st.dollF && v === st.dollV && h === st.dollH) return;
      st.dollF = f; st.dollV = v; st.dollH = h;
      const g = doll.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, 256, 320);
      const hp = api.heldPose(f, 0);
      const held = () => { if (hp) g.drawImage(api.itemsImg, hp.u, hp.row * api.cell, api.cell, api.cell, hp.x * 8, hp.y * 8, api.cell * 8, api.cell * 8); };
      if (hp && hp.behind) held();
      g.drawImage(look, f * api.sw, 0, api.sw, api.sh, 0, 0, 256, 320);
      if (hp && !hp.behind) held();
    }
    /** the row of places on a gun: what is on it (click it to take it off), and what could go where there's nothing */
    function railRow(it, ps) {
      const g = D(it).gun, L = AC.SLOTS.filter(s => AC.forGun(g).some(k => AC.A[k].slot === s)), mine = dec(ps).k !== 'g';
      return `<div class="gatt">${L.map(s => { const a = it.att && it.att[s]; return `<div class="${a ? 'on' : ''}" ${a && mine ? `data-off="${s}" title="${esc(D(a).name)}: click to take it off"` : a ? `title="${esc(D(a).name)}"` : ''} data-p="${ps}"><small>${UP(AC.SLOT_NAME[s])}</small>${a ? icon(a.key, 40) : '<i></i>'}</div>`; }).join('')}</div>`;
    }
    /** an attachment's card: what it does, what it costs you, where it goes */
    function attStats(key) {
      const a = AC.A[key], h = inv().hand, g = h && D(h).gun, fits = g ? AC.fits(g, key) : null;
      return `<ul class="agood">${a.good.map(t => `<li class="up">+ ${esc(UP(t))}</li>`).join('')}${a.bad.map(t => `<li class="dn">- ${esc(UP(t))}</li>`).join('')}</ul>
        <div class="afits"><small>GOES ON</small><b>${esc(UP(a.who))}</b>${g ? `<em class="${fits ? 'up' : 'dn'}">${fits ? 'FITS' : 'DOES NOT FIT'} THE ${esc(UP(D(h).name))}</em>` : ''}</div>`;
    }
    /** the launcher's card: its six chambers (click one to take the shell out), and what the shell that's up does */
    function tubesRow(it, ps) {
      const mine = dec(ps).k !== 'g', up = it.tubes[it.at];
      return `<div class="gtubes">${it.tubes.map((q, i) => `<div class="${i === it.at ? 'up' : ''}" data-p="${ps}" ${q && mine ? `data-tube="${i}" title="${esc(D(q).name)}: click to take it out"` : ''}>${q ? icon(q.key, 48) : '<i></i>'}</div>`).join('')}</div><div class="afits"><small>UP NEXT</small><b>${up ? esc(UP(D(up).name)) : 'EMPTY'}</b></div>`;
    }
    /** a gun as it looks with everything on it, drawn from its real picture */
    function gunPic(cv, it) {
      const A = window.Guns.ART[AC.of(it).art], w = A.rows[0].length, h = A.rows.length, k = Math.max(1, Math.floor(Math.min(cv.width / w, cv.height / h))), x0 = (cv.width - w * k) >> 1, y0 = (cv.height - h * k) >> 1, g = cv.getContext('2d');
      A.rows.forEach((r, y) => { for (let x = 0; x < w; x++) if (r[x] !== '.') { g.fillStyle = A.pal[r[x]]; g.fillRect(x0 + x * k, y0 + y * k, k, k); } });
    }
    /** a gun's card: a row of facts (calibre, capacity, mode, weight), then bars that compare it with every other
     *  gun (filled in steps; recoil fills red, since more is worse) with the number or word beside each */
    function gunStats(it, d, GD, wt) {
      const R = window.Guns.rating(GD), C = window.Guns.CAL[GD.cal], mode = GD.modes[Math.min(GD.modes.length - 1, it.mode || 0)];
      const cap = (GD.feed === 'mag' || GD.feed === 'clip') && !it.mag ? 'NO MAG' : GD.cap + ((GD.feed === 'mag' && !GD.open) || GD.feed === 'tube' || GD.feed === 'internal' ? ' + 1' : '');
      const fact = (k, v) => `<span><small>${k}</small><b class="${v.length > 6 ? 'long' : ''}">${esc(UP(v))}</b></span>`;
      const facts = fact('CALIBRE', C.short) + fact('CAPACITY', cap) + fact(GD.modes.length > 1 ? 'MODE (X)' : 'MODE', window.Guns.MODE_NAME[mode]) + fact('WEIGHT', wt.toFixed(1) + ' KG');
      const rows = [['DAMAGE', 'damage'], ['FIRE RATE', 'rate'], ['ACCURACY', 'accuracy'], ['RANGE', 'range'], ['RECOIL', 'recoil'], ['HANDLING', 'handling'], ['PIERCE', 'pierce'], ['VELOCITY', 'velocity'], ['STUN', 'stun']];
      const bars = rows.map(([k, n]) => statBar(k, R[n])).join('');
      const F = Inv.feeds(d.gun); return `<div class="gfacts">${facts}</div>${F ? `<div class="gfeed"><span><small>MAGAZINE</small><b>${esc(UP(F.mag || 'None, loose rounds'))}</b></span><span><small>AMMO</small><b>${esc(UP(F.ammo))}</b></span></div>` : ''}<div class="gbars">${bars}</div>`;
    }
    /** a melee weapon's card: the same four facts and bars as a gun's */
    function meleeStats(w, wt) {
      const R = window.Melee.rating(w.key), fact = (k, v) => `<span><small>${k}</small><b class="${v.length > 6 ? 'long' : ''}">${esc(UP(v))}</b></span>`;
      const kind = {cut: 'Blade', stab: 'Point', blunt: 'Blunt', swat: 'Swatter'}[w.type] || w.type;
      const facts = fact('TYPE', kind) + fact('GRIP', w.two ? 'Two hands' : 'One hand') + fact('CHARGE', w.heavy.charge.toFixed(1) + ' s') + fact('WEIGHT', wt.toFixed(1) + ' KG');
      return `<div class="gfacts">${facts}</div><div class="gbars">${[['DAMAGE', 'damage'], ['HEAVY', 'heavy'], ['SPEED', 'speed'], ['REACH', 'reach'], ['CLEAVE', 'cleave'], ['STUN', 'stun'], ['PARRY', 'parry'], ['BLOCK', 'block'], ['STAMINA', 'stamina']].map(([k, n]) => statBar(k, R[n])).join('')}</div>`;
    }
    /** a piece of armour's card: what it stops, what kinds of injury it keeps off that part of you, and what the whole vest does for you */
    function wearStats(d, wt) {
      const fact = (k, v, c = '') => `<span><small>${k}</small><b class="${c}">${esc(UP(v))}</b></span>`, V = global.Inv;
      const g = Object.entries(d.guard).sort((a, b) => b[1] - a[1]).map(([k, v]) => statBar(UP(V.GUARD_NAME[k]), {v: Math.abs(v), t: (v > 0 ? '-' : '+') + Math.round(Math.abs(v) * 100) + '%', bad: v < 0})).join('');
      return `<div class="gfacts">${fact('ARMOUR', String(d.armour))}${fact('SPEED', (d.speed > 0 ? '+' : '') + d.speed + '%', d.speed < 0 ? 'dn' : '')}${fact('SLOTS', String(d.cap || 0))}${fact('WEIGHT', wt.toFixed(1) + ' KG')}</div><div class="gbars"><small class="ghead">KEEPS OFF ${d.slot === 'head' ? 'YOUR HEAD' : d.slot === 'legs' ? 'YOUR LEGS' : 'YOUR CHEST AND ARMS'}</small>${g}</div>${d.perkText ? `<div class="afits"><small>WORN ON THE CHEST</small><b class="perk">${esc(UP(d.perkText))}</b></div>` : ''}`;
    }
    /** a throwable's card */
    function boomStats(key, wt) {
      const K = window.Boom.K[key], all = Object.values(window.Boom.K), hi = f => Math.max(...all.map(f)), rel = (f, p = 0.6) => Math.pow(f(K) / hi(f), p), fact = (k, v) => `<span><small>${k}</small><b class="${v.length > 6 ? 'long' : ''}">${esc(UP(v))}</b></span>`;
      const door = !K.breach ? 'None' : K.breach > 3000 ? 'Any door' : K.breach > 1500 ? 'Most doors' : 'Some doors', none = {v: 0, t: 'None'};
      return `<div class="gfacts">${fact('FUSE', K.fuse ? K.fuse + ' s' : 'Impact')}${fact('KIND', K.secs ? 'Smoke' : key === 'flashbang' ? 'Stun' : 'Blast')}${fact('THROW', Math.round(K.reach / 16) + ' m')}${fact('WEIGHT', wt.toFixed(1) + ' KG')}</div><div class="gbars">${statBar('DAMAGE', K.dmg > 9 ? {v: rel(q => q.dmg), t: String(K.dmg)} : none)}${statBar('RADIUS', {v: rel(q => q.R, 1), t: (K.R / 16).toFixed(1) + ' m'})}${statBar('STUN', K.stun ? {v: rel(q => q.stun, 1), t: K.stun + ' s'} : none)}${statBar('SPLINTERS', K.frags ? {v: rel(q => q.frags, 1), t: String(K.frags)} : none)}${statBar('BREACH', K.breach ? {v: rel(q => q.breach), t: door} : none)}${K.secs ? statBar('LASTS', {v: 1, t: K.secs + ' s'}) : ''}</div>`;
    }
    const statBar = (k, r) => { const v = Math.max(0.05, Math.round(Math.min(1, r.v) * 12) / 12); return `<div class="gb${r.bad ? ' bad' : ''}"><small>${k}</small><i style="--v:${v.toFixed(3)}"></i><b${r.t.length > 11 ? ' class="long"' : ''}>${esc(UP(r.t))}</b></div>`; };
    function tag() {
      const box = panel.querySelector('.iv-tag'); if (!box) return;
      const ps = st.hover && itemAt(st.hover) ? st.hover : st.sel && itemAt(st.sel) ? st.sel : null;
      const it = ps && itemAt(ps), s = ps ? ps + '|' + it.key + '|' + count(it) + '|' + inv().ver : '-';
      if (s === st.tagSig) return;
      st.tagSig = s;
      if (!it) { box.className = 'iv-tag blank'; box.innerHTML = 'POINT AT SOMETHING TO SEE WHAT IT IS'; return; }
      const d = D(it), p = dec(ps);
      const sub = (d.stack || 1) > 1 ? `${UP(d.cat)} / ${it.n} OF ${d.stack}` : it.left !== undefined ? `${UP(d.cat)} / ${it.left} OF ${d.uses} LEFT` : UP(d.cat) + (it.slots ? ` / ${it.slots.filter(Boolean).length} INSIDE` : '');
      const GD = d.gun && window.Guns ? AC.of(it) : null, MW = d.melee && window.Melee ? window.Melee.W[d.melee] : null;
      const live = GD ? [...((GD.feed === 'mag' || GD.feed === 'clip') && !it.mag ? [['Magazine', 'Out']] : []), ['Mode' + (GD.modes.length > 1 ? ' (X)' : ''), window.Guns.MODE_NAME[GD.modes[Math.min(GD.modes.length - 1, it.mode || 0)]]]]
        : d.cell ? [['Battery', Inv.batteryWord(it.cell ? it.cell.charge : null)], ...(d.takes ? [['Module', it.mod ? it.mod.good > 1 ? 'In, 2 times' : 'In, once more' : 'None']] : [])] : d.module ? [['Left', it.good > 1 ? '2 times' : 'Once']] : d.battery ? [['Charge', Inv.batteryWord(it.charge)]] : [];
      // long values get smaller type (and may wrap) so they always stay inside their box
      const fitCls = v => v.length > 14 ? ' xlong' : v.length > 8 ? ' long' : '';
      const stats = live.concat(d.stats || []).slice(0, GD ? 11 : d.slot === 'back' ? 4 : 2).map(([k, v]) => `<div><small${k.length > 9 ? ' class="l"' : ''}>${esc(UP(k))}</small><b class="${/^\+/.test(v) ? 'up' : /^-/.test(v) ? 'dn' : ''}${fitCls(String(v))}">${esc(UP(v))}</b></div>`);
      const wt = Inv.itemWeight(it);
      stats.push(`<div><small>WEIGHT</small><b>${wt < 0.1 ? wt.toFixed(2) : wt.toFixed(1)}</b></div>`);
      const hint = p.k === 'g' ? (st.tab === 'them' ? 'E OR DOUBLE CLICK TO TAKE / DRAG INTO YOUR BAG' : 'E PICK UP / DRAG INTO YOUR BAG') : d.shell ? 'DRAG IT ONTO THE LAUNCHER, OR DOUBLE CLICK: ONE GOES IN EACH TIME' : d.att ? 'DRAG IT ONTO A GUN, OR DOUBLE CLICK TO PUT IT ON THE ONE IN YOUR HAND' : d.use ? (p.k === 'hand' ? `HOLD LEFT MOUSE OR PRESS Q TO ${UP(useVerb(it))}` : `RMB / Q TO ${UP(useVerb(it))}, OR HOLD LMB WITH IT IN HAND`) : p.k === 'wear' ? 'DRAG OFF TO TAKE IT OFF' : d.slot ? 'DRAG ONTO YOUR BODY TO WEAR' : p.k === 'hand' && d.boom ? (d.boom === 'dynamite' ? 'HOLD LMB: LIGHT IT AND AIM, LET GO TO THROW' : 'HOLD LMB: PULL THE PIN AND AIM, LET GO TO THROW') : p.k === 'hand' ? 'HOLD T TO THROW / TAP T TO DROP' : 'DRAG TO MAIN HAND TO HOLD';
      box.className = 'iv-tag' + (GD || MW || d.boom || d.shell || d.guard || d.att ? ' gun' : '');
      box.innerHTML = `<div class="top"><div class="pic">${GD && GD.fitted ? '<canvas width="124" height="124"></canvas>' : icon(it.key, 120)}</div><div style="display:flex;flex-direction:column;gap:4px"><h3${d.name.split(' ').some(q => q.length > 9) ? ' style="font-size:21px"' : ''}>${esc(UP(d.name))}</h3><span class="cat">${sub}</span></div></div>
        <p>${esc(d.desc)}</p>${worn(it) ? `<div class="icond"><small>CONDITION</small><b style="color:${it.c >= 0.65 ? '#4d6b2c' : it.c >= 0.4 ? '#8a5a14' : '#a0301f'}">${UP(CF.word(it)[1])}${it.jam ? ', JAMMED' : ''}</b><small>MADE</small><b>${UP(CF.qWord(CF.qual(it)))}</b></div>` : ''}${GD ? (GD.feed === 'shells' ? `<div class="gfacts">${[['CALIBRE', '40 MM'], ['CAPACITY', '6'], ['NEXT', 'V'], ['WEIGHT', wt.toFixed(1) + ' KG']].map(([k, v]) => `<span><small>${k}</small><b>${v}</b></span>`).join('')}</div>` + tubesRow(it, ps) : gunStats(it, d, GD, wt)) + railRow(it, ps) : d.att ? attStats(it.key) : MW ? meleeStats(MW, wt) : d.guard ? wearStats(d, wt) : d.boom || d.shell ? boomStats(d.boom || d.shell, wt) : `<div class="st">${stats.join('')}</div>`}<span class="hint">${hint}</span>`;
      const cv = box.querySelector('.pic canvas'); if (cv) gunPic(cv, it);
      replay(box, 'swap');
    }

    // ---------------------------------------------------------------- moving things
    function toast(msg, bad) { hud.toast.classList.toggle('bad', !!bad); hud.toast.firstElementChild.textContent = UP(msg); replay(hud.toast, 'on'); st.toastT = 1.9; }
    function shake(ps) { snd('uideny'); if (!ps) return; const e = panel.querySelector(`[data-p="${ps}"]`); replay(e, 'shake'); }
    function placeFree(skip) {
      for (const c of inv().containers()) { if (c.id === skip) continue; const i = c.slots.indexOf(null); if (i >= 0) return {k: 'c', c: c.id, i}; }
      return null;
    }
    function freeIn(id) {
      if (id === 'near') return 'ground'; if (id === 'them') return null;
      const c = inv().container(id); if (!c) return null;
      const i = c.slots.indexOf(null); return i >= 0 ? `c:${id}:${i}` : null;
    }
    /** move from place string a to place string b ('ground' = drop at your feet). Returns '' or why not. */
    function doMove(a, b) {
      const it = itemAt(a), why = moveIt(a, b), pb = b && b !== 'ground' && !b.startsWith('g:') ? dec(b) : null;
      if (!why && pb) snd(pb.k === 'wear' ? 'wear' : 'uiplace', it);
      return why;
    }
    function moveIt(a, b) {
      const I = inv(), pa = dec(a);
      if (!pa || !b || a === b) return 'same';
      api.poke();
      if (pa.k === 'g') {
        const e = groundOf(pa.id); if (!e) return 'gone';
        if (b === 'ground' || b.startsWith('g:')) return 'same';
        const pb = dec(b), T = I.get(pb), E = e.it;
        if (E.slots && T && T.slots && pb.k === 'wear' && D(E).slot === pb.s && !I.why(E, pb)) {          // a bag from the ground onto the one you wear: everything goes over, and the old one stays there
          if (I.pour(T.slots, E.slots, true)) return 'It does not all fit'; I._put(pb, null); if (!api.pickUp(e, pb)) { I._put(pb, T); return 'no'; } I.pour(T.slots, E.slots); api.drop(T); return '';
        }
        if (I.pourInto(E, pb)) {          // what's in it into what you carry
          const q = !I.hand ? {k: 'hand'} : !I.second[0] ? {k: 'c', c: 'second', i: 0} : D(E).slot && !I.wear[D(E).slot] ? {k: 'wear', s: D(E).slot} : null; if (!q || !api.pickUp(e, q)) return 'No room'; const m = I.move(q, pb), x = I.take(q); if (x) api.drop(x); return m;
        }
        const r = I.why(e.it, pb);
        if (r) { return r; }
        if (I.get(pb)) {
          const q = placeFree(); if (!q || !api.pickUp(e, q)) { return 'No room'; }
          const m = I.move(q, pb); return m;
        }
        if (!api.pickUp(e, pb)) return 'no';
        return '';
      }
      if (b.startsWith('g:') && st.tab === 'them') return 'no'; if (b.startsWith('g:') && pa.k === 'wear') { const e = groundOf(dec(b).id), W = I.get(pa); if (e && W && W.slots && e.it.slots && D(e.it).slot === pa.s) return moveIt(b, a); }
      if (b === 'ground' || b.startsWith('g:')) { const it = I.take(pa); if (it) api.drop(it); return ''; }
      const r = I.move(pa, dec(b));
      return r;
    }
    function quick(ps) {
      const I = inv(), p = dec(ps); if (!p) return;
      api.poke();
      if (p.k === 'g') { api.pickUp(groundOf(p.id)); return; }
      { const it = I.get(p); if (it && D(it).shell && p.k !== 'hand' && I.hand && I.hand.tubes) { if (I.move(p, {k: 'hand'})) shake(ps); return; } }
      { const it = I.get(p); if (it && D(it).att && p.k !== 'hand' && I.hand && !AC.why(I.hand, it.key)) { I.move(p, {k: 'hand'}); snd('uiplace', it); return; } }
      let q = I.quickTarget(p);
      if (!q && p.k === 'hand') q = placeFree();
      if (!q) { shake(ps); return; }
      const it = I.get(p), r = I.move(p, q); if (r) { shake(ps); } else snd(q.k === 'wear' ? 'wear' : 'uiplace', it);
    }
    /** shift-click: send it across (bag <-> ground, or into the hand) */
    function shiftMove(ps) {
      const p = dec(ps); if (!p) return;
      if (p.k === 'g') { api.pickUp(groundOf(p.id)); return; }
      if (st.tab === 'near') { doMove(ps, 'ground'); return; }
      const I = inv(), it0 = I.get(p), B = I.box && !(p.k === 'c' && p.c === 'box') ? I.box.slots : null;           // a chest is open: into it (onto a stack of the same first)
      if (B && it0) { let i = B.findIndex(s => s && s.key === it0.key && s.n < (D(it0).stack || 1)); if (i < 0) i = B.indexOf(null); if (i < 0 || I.move(p, {k: 'c', c: 'box', i})) shake(ps); else snd('uiplace', it0); return; }
      const q = p.k === 'c' ? placeFree(p.c) : placeFree();
      if (p.k === 'c' && q) { const it = I.get(p), r = I.move(p, q); if (r) snd('uideny'); else snd('uiplace', it); return; }
      quick(ps);
    }
    // ---------------------------------------------------------------- carrying a split stack on the cursor
    // Split puts half the stack on your cursor: click a slot to put it there (empty: placed, same item: merged,
    // anything else: swapped onto the cursor), right-click to put down just one, click outside the panel to drop it.
    function split(ps) {
      const I = inv(), p = dec(ps), it = I.get(p); if (!it || it.n < 2 || st.carry) return;
      st.carry = {it: I.take(p, Math.floor(it.n / 2)), from: ps};
      snd('uigrab', it); showCarry();
    }
    function showCarry() {
      const c = st.carry;
      if (!c) { ghost.hidden = true; root.classList.remove('iv-carrying'); return; }
      ghost.innerHTML = icon(c.it.key, 80) + badge(c.it); ghost.hidden = false;
      ghost.style.left = st.px + 'px'; ghost.style.top = st.py + 'px';
      root.classList.add('iv-carrying'); replay(ghost, 'lift');
      markTargets(null, c.it);
    }
    function placeCarry(ps, one) {
      const I = inv(), c = st.carry; if (!c) return;
      const p = dec(ps); api.poke();
      if (!p || p.k === 'g') { dropCarry(one); return; }
      const cur = I.get(p), d = D(c.it), part = one && c.it.n > 1 ? Inv.make(c.it.key, 1) : c.it;
      const why = I.why(part, p);
      if (why) { shake(ps); return; }
      if (!cur) {
        I._put(p, part); I.ver++;
        if (part === c.it) st.carry = null; else c.it.n -= 1;
      } else if (cur.key === c.it.key && (d.stack || 1) > 1) {
        const k = Math.min(d.stack - cur.n, part.n);
        if (k <= 0) { shake(ps); return; }
        cur.n += k; c.it.n -= k; I.ver++;
        if (!c.it.n) st.carry = null;
      } else {
        if (one && c.it.n > 1) { shake(ps); return; }
        I._put(p, c.it); I.ver++; st.carry = {it: cur, from: ps};     // swap: the old item comes onto the cursor
      }
      snd('uiplace', part); st.sig = ''; showCarry();
    }
    function dropCarry(one) {
      const c = st.carry; if (!c) return;
      if (one && c.it.n > 1) { c.it.n -= 1; api.drop(Inv.make(c.it.key, 1)); }
      else { api.drop(c.it); st.carry = null; }
      st.sig = ''; showCarry();
    }
    /** closing the panel while carrying: it goes back into your bags (or onto the ground if there is no room) */
    function returnCarry() {
      const c = st.carry; if (!c) return;
      st.carry = null;
      const left = inv().add(c.it);
      if (left) api.drop(c.it);
      showCarry();
    }

    function takeOff(it, slot) { const I = inv(), q = AC.off(it, slot); if (!q) return; I.ver++; snd('uigrab', q); if (I.add(q)) api.drop(q); st.sig = ''; st.tagSig = ''; }
    // ---------------------------------------------------------------- right-click menu
    function closePop() { if (pop) { const p = pop; pop = null; p.classList.add('out'); setTimeout(() => p.remove(), 90); } }
    function openPop(ps, x, y) {
      if (pop) { pop.remove(); pop = null; }
      const it = itemAt(ps); if (!it) return;
      const I = inv(), d = D(it), p = dec(ps), acts = [];
      if (p.k === 'g') {
        acts.push([st.tab === 'them' ? 'TAKE' : 'PICK UP', 'E', () => api.pickUp(groundOf(p.id))]);
        if (d.slot && !I.wear[d.slot]) acts.push(['WEAR', '', () => api.pickUp(groundOf(p.id), {k: 'wear', s: d.slot})]);
        if (!I.hand) acts.push(['MAIN HAND', '', () => api.pickUp(groundOf(p.id), {k: 'hand'})]); if (!d.slot && !I.second[0]) acts.push(['SECOND SLOT', '', () => api.pickUp(groundOf(p.id), {k: 'c', c: 'second', i: 0})]);
      } else {
        if (d.use) acts.push([UP(useVerb(it)), p.k === 'hand' ? 'HOLD LMB' : '', () => { if (!api.use(p)) snd('uideny'); }]);
        if (it.key === 'bottle') acts.push(['POUR OVER YOURSELF', p.k === 'hand' ? 'RMB' : '', () => { if (!api.wash(p)) snd('uideny'); }]);
        if (p.k === 'wear') acts.push(['TAKE OFF', 'DRAG', () => quick(ps)]);
        else if (d.slot) acts.push(['WEAR', 'DRAG', () => { const r = I.move(p, {k: 'wear', s: d.slot}); if (r) snd('uideny'); else snd('wear', it); }]);
        if (it.key === 'walkie' || it.key === 'comms') acts.push([it.lit === false ? 'SWITCH ON' : 'SWITCH OFF', p.k === 'hand' ? 'LMB' : '', () => api.radio(it)]);
        const to = q => () => { const r = I.move(p, q); if (r) snd('uideny'); else snd('uiplace', it); };
        if (p.k === 'hand') acts.push(['PUT AWAY', '', () => quick(ps)]); else if (p.k !== 'wear' || !it.slots || Inv.isEmpty(it)) acts.push(['MAIN HAND', '', to({k: 'hand'})]); if (p.c !== 'second' && !d.slot) acts.push(['SECOND SLOT', '', to({k: 'c', c: 'second', i: 0})]);          // (the main hand always first)
        if (worn(it) && it.c < (it.cx || 1) - 0.01 && api.mend && I.count('repairkit') > 0) acts.push(['MEND', 'REPAIR KIT', () => { if (!api.mend(it)) snd('uideny'); }]); if (CF && api.apart && CF.parts(it)) acts.push(['TAKE APART', '', () => { if (!api.apart(it)) snd('uideny'); }]);
        if (it.n > 1) acts.push(['SPLIT', `${Math.floor(it.n / 2)} ON CURSOR`, () => split(ps)]);
        // magazines and guns
        if (d.mag) {
          const loose = I.rounds(d.mag.cal);
          if (loose > 0) acts.push(['LOAD ROUNDS', '', () => { const n = I.loadMag(it); snd(n ? 'rounds' : 'uideny'); }]);
          acts.push(['UNLOAD', '', () => { const had = it.rounds; if (had) snd('rounds'); const rest = I.unloadMag(it); if (rest) api.drop(rest); }]);
        }
        if (d.cell && it.cell) acts.push(['TAKE OUT BATTERY', '', () => { const c = it.cell; it.cell = null; it.lit = false; I.ver++; if (I.add(c)) api.drop(c); if (Inv.onCell) Inv.onCell(); }]);
        if (d.cell && !it.cell) { const bp = I.find(x => Inv.DEFS[x.key].battery && x.charge > 0); if (bp) acts.push(['PUT IN BATTERY', '', () => { it.cell = I.take(bp); I.ver++; if (Inv.onCell) Inv.onCell(); }]); }
        if (d.takes && it.mod) acts.push(['TAKE OUT MODULE', '', () => { const m = it.mod; it.mod = null; I.ver++; snd('uitick'); if (I.add(m)) api.drop(m); }]);
        if (d.takes && !it.mod) { const mp = I.find(x => x.key === d.takes); if (mp) acts.unshift(['PUT IN MODULE', '', () => { it.mod = I.take(mp); I.ver++; snd('uiplace'); }]); }
        if (d.module && p.k !== 'mod') { const ap = I.find(x => Inv.DEFS[x.key].takes === it.key && !x.mod); if (ap) acts.unshift(['PUT INTO THE DEFIB', '', () => { const t = I.get(ap); if (!t || t.mod) return; t.mod = I.take(p); I.ver++; snd('uiplace'); }]); }
        if (d.gun && it.mag) acts.push(['TAKE OUT MAG', '', () => { const m = it.mag; it.mag = null; I.ver++; if (I.add(m)) api.drop(m); }]);
        if (d.shell && p.k !== 'hand' && I.hand && I.hand.tubes) acts.unshift(['LOAD INTO THE LAUNCHER', '', () => { if (I.move(p, {k: 'hand'})) snd('uideny'); }]);
        if (d.att && p.k !== 'hand' && I.hand && !AC.why(I.hand, it.key)) acts.unshift(['PUT ON THE GUN', '', () => { const r = I.move(p, {k: 'hand'}); if (r) snd('uideny'); else snd('uiplace', it); }]);
        if (d.gun && ui.menu && ui.menu.openGun) acts.unshift(['ATTACHMENTS', p.k === 'hand' ? 'G' : '', () => ui.menu.openGun(it)]);
        if (d.gun && !it.mag && I.mags(d.magKey).length) acts.push(['INSERT MAG', '', () => { const best = I.mags(d.magKey)[0]; it.mag = I.take(best.p); I.ver++; }]);
        acts.push(['DROP', 'T', () => { const t = I.take(p); if (t) api.drop(t); }]);
        acts.push(['THROW', 'HOLD T', () => { const t = I.take(p); if (t) api.throwOne(t); }]);
      }
      pop = el('div', 'iv-pop');
      pop.innerHTML = `<span class="t"><span>${esc(UP(d.name))}</span>${count(it) > 1 || it.left !== undefined ? `<b>×${count(it)}</b>` : ''}</span>` + acts.map((a, k) => `<button data-a="${k}"><span>${a[0]}</span><span>${esc(KN.text(a[1]))}</span></button>`).join('');
      pop.addEventListener('click', ev => { const b = ev.target.closest('[data-a]'); if (!b) return; [st.px, st.py] = toSpace(ev); api.poke(); closePop(); snd('uipick'); acts[+b.dataset.a][2](); st.sig = ''; });
      pop.addEventListener('contextmenu', ev => ev.preventDefault());
      space.appendChild(pop);
      pop.style.left = Math.min(x + 10, 1920 - 230) + 'px'; pop.style.top = Math.min(y - 6, 1080 - pop.offsetHeight - 10) + 'px';
      const first = pop.querySelector('button'); if (first) first.focus({preventScroll: true});
    }

    // ---------------------------------------------------------------- pointer
    const toSpace = ev => { const r = root.getBoundingClientRect(), f = st.fit || {ox: 0, oy: 0}; return [(ev.clientX - r.left) / st.k - f.ox, (ev.clientY - r.top) / st.k - f.oy]; };
    function dropTarget(ev) {
      const t = document.elementFromPoint(ev.clientX, ev.clientY);
      if (!t || !root.contains(t)) return null;
      const s = t.closest('[data-p]'); if (s && panel.contains(s)) return s.dataset.p === 'g:0' ? 'ground' : s.dataset.p;
      const tb = t.closest('[data-tab]'); if (tb) return freeIn(tb.dataset.tab) || 'full';
      if (t === dim) return 'ground';
      return null;
    }
    function markTargets(from, carried) {
      const I = inv(), it = carried || itemAt(from), pf = from ? dec(from) : {k: 'cursor'};
      if (!it) return;
      panel.querySelectorAll('[data-p]').forEach(s => {
        const ps = s.dataset.p; s.classList.remove('ok', 'no');
        if (ps === from) { s.classList.add('drag'); return; }
        const pt = dec(ps);
        let ok;
        if (!pt) return; if (pt.k === 'g') ok = pf.k !== 'g' && st.tab !== 'them';
        else ok = !!I.pourInto(it, pt) || !I.why(it, pt, pf.k === 'g' || pf.k === 'cursor' ? null : pf);
        { const t = D(it).shell && itemAt(ps); if (t && t.tubes) { s.classList.add(I.nextTube(t) >= 0 ? 'ok' : 'no'); return; } }
        { const t = D(it).att && itemAt(ps); if (t && D(t).gun) { const y = !AC.why(t, it.key); s.classList.add(y ? 'ok' : 'no'); return; } }
        if (pt.k === 'wear' || pt.k === 'hand' || ok) s.classList.add(ok ? 'ok' : 'no');
      });
      panel.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('ok', !carried && b.dataset.tab !== st.tab && !!freeIn(b.dataset.tab)));
    }
    panel.addEventListener('pointerdown', ev => {
      if (ev.target.closest('[data-mix]') && ev.button === 0) { const f = api.mixer(); if (f) { close(); f(); } return; }
      const tb = ev.target.closest('[data-tab]');
      if (tb && ev.button === 0) { snd('uitick'); st.tab = tb.dataset.tab; st.sig = ''; api.poke(); return; }
      const s = ev.target.closest('[data-p]');
      if (pop && !pop.contains(ev.target)) closePop();
      const tubB = ev.target.closest('[data-tube]'); if (tubB && ev.button === 0 && !st.carry) { const it = itemAt(tubB.dataset.p), I = inv(); if (it && it.tubes) { st.sel = tubB.dataset.p; const q = it.tubes[+tubB.dataset.tube]; it.tubes[+tubB.dataset.tube] = null; if (q) { I.ver++; snd('uigrab', q); if (I.add(q)) api.drop(q); } st.sig = st.tagSig = ''; } ev.preventDefault(); return; }
      const offB = ev.target.closest('[data-off]'); if (offB && ev.button === 0 && !st.carry) { const it = itemAt(offB.dataset.p); if (it) { st.sel = offB.dataset.p; takeOff(it, offB.dataset.off); } ev.preventDefault(); return; }
      if (st.carry) {
        if (s && (ev.button === 0 || ev.button === 2)) { placeCarry(s.dataset.p === 'g:0' ? 'g:0' : s.dataset.p, ev.button === 2); ev.preventDefault(); }
        return;
      }
      if (!s || ev.button !== 0 || !itemAt(s.dataset.p)) return;
      if (ev.shiftKey) { shiftMove(s.dataset.p); st.sig = ''; ev.preventDefault(); return; }
      st.cand = {p: s.dataset.p, x: ev.clientX, y: ev.clientY};
      ev.preventDefault();
    });
    dim.addEventListener('pointerdown', ev => { closePop(); if (st.carry) { dropCarry(ev.button === 2); ev.preventDefault(); } });
    addEventListener('pointermove', ev => {
      if (!st.open) return;
      [st.px, st.py] = toSpace(ev);
      if (st.carry) { ghost.style.left = st.px + 'px'; ghost.style.top = st.py + 'px'; return; }
      if (st.cand && !st.drag && Math.hypot(ev.clientX - st.cand.x, ev.clientY - st.cand.y) > 5) {
        st.drag = {p: st.cand.p}; closePop();
        const it = itemAt(st.drag.p); ghost.innerHTML = icon(it.key, 80) + badge(it); ghost.hidden = false; replay(ghost, 'lift'); snd('uigrab', it);
        markTargets(st.drag.p);
      }
      if (st.drag) {
        const [x, y] = toSpace(ev); ghost.style.left = x + 'px'; ghost.style.top = y + 'px';
        // hovering a tab while dragging opens it, so you can drop into a particular slot
        const t = document.elementFromPoint(ev.clientX, ev.clientY), tb = t && t.closest && t.closest('[data-tab]');
        const id = tb ? tb.dataset.tab : null;
        if (id !== st.tabHover) { st.tabHover = id; st.tabT = performance.now(); }
      }
    });
    addEventListener('pointerup', ev => {
      if (st.drag) {
        const to = dropTarget(ev), from = st.drag.p;
        st.drag = null; st.cand = null; st.tabHover = null; ghost.hidden = true;
        if (to === 'full') { shake(from); }
        else if (to) { const r = doMove(from, to); if (r && r !== 'same' && to !== 'ground') { st.sig = ''; build(); shake(to); } }
        st.sig = '';
        return;
      }
      if (st.cand) { snd('uitick'); st.sel = st.cand.p; st.cand = null; st.sig = ''; api.poke(); }
    });
    panel.addEventListener('contextmenu', ev => {
      ev.preventDefault();
      if (st.carry) return;
      const s = ev.target.closest('[data-p]');
      if (s && itemAt(s.dataset.p)) { snd('uitick'); st.sel = s.dataset.p; st.sig = ''; const [x, y] = toSpace(ev); openPop(s.dataset.p, x, y); }
    });
    dim.addEventListener('contextmenu', ev => ev.preventDefault());
    panel.addEventListener('dblclick', ev => { const s = ev.target.closest('[data-p]'); if (s && itemAt(s.dataset.p)) { quick(s.dataset.p); st.sig = ''; } });
    panel.addEventListener('pointerover', ev => { const s = ev.target.closest('[data-p]'); const h = s && itemAt(s.dataset.p) ? s.dataset.p : null; if (h !== st.hover) st.hover = h; });
    panel.addEventListener('pointerleave', () => { st.hover = null; });
    panel.addEventListener('keydown', ev => {
      if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.dataset && ev.target.dataset.tab) { st.tab = ev.target.dataset.tab; st.sig = ''; }
    });

    // ---------------------------------------------------------------- HUD
    const SIZES = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(L => { for (const q of L) { const b = q.borderBoxSize && q.borderBoxSize[0]; if (b) { q.target._w = b.inlineSize; q.target._h = b.blockSize; } else { q.target._w = q.target.offsetWidth; q.target._h = q.target.offsetHeight; } } });          // (the browser says so itself when one of them changes: asking it would make it lay out the whole page there and then)
    const wide1 = e => { if (SIZES) { if (!e._ro) { e._ro = true; e._w = e.offsetWidth; e._h = e.offsetHeight; SIZES.observe(e); } return e; } if (!(e._n-- > 0)) { e._n = 14; e._w = e.offsetWidth; e._h = e.offsetHeight; } return e; };          // (asking the page how big something is makes it work everything out again: now and then is enough)
    let boxT = 0, boxC = null; for (const ev of ['resize', 'scroll', 'fullscreenchange']) global.addEventListener(ev, () => { boxC = null; }, {capture: true, passive: true}); if (SIZES) new ResizeObserver(() => { boxC = null; }).observe(root); const rootBox = () => { if (boxT-- <= 0 || !boxC) { boxT = 900; const r = root.getBoundingClientRect(), f = st.fit || {ox: 0, oy: 0}; boxC = {left: r.left + f.ox * st.k, top: r.top + f.oy * st.k}; } return boxC; };      // (it hardly ever moves)
    function updateHud() {
      const I = inv(), h = I.hand, u = api.using(), shown = u && u.it ? u.it : h;
      const s = shown ? shown.key + 'x' + count(shown) + (u ? 'u' : '') + (shown.att ? '+' + onGun(shown).length : '') + (shown.lit === false ? 'o' : '') : '-', h2 = I.second && I.second[0], s22 = h2 ? h2.key + 'x' + count(h2) + (h2.lit === false ? 'o' : '') : '-';
      { const h3 = I.second && I.second[1], s3 = h3 ? h3.key + 'x' + count(h3) : '-'; if (s3 !== st.triSig) { st.triSig = s3; if (!hud.tri) { hud.tri = document.createElement('div'); hud.tri.className = 'iv-two'; hud.tri.innerHTML = '<div class="iv-slot iv-weave"></div>'; hud.two.after(hud.tri); } hud.tri.hidden = !h3; hud.tri.firstChild.innerHTML = h3 ? icon(h3.key, 40) + badge(h3) : ''; } }
      if (s22 !== st.twoSig) { st.twoSig = s22; hud.two.hidden = !h2; hud.second.innerHTML = h2 ? icon(h2.key, 40) + badge(h2) : ''; }
      if (s !== st.handSig) {
        const changedItem = !st.handSig || st.handSig.split('x')[0] !== s.split('x')[0];
        st.handSig = s;
        hud.hand.innerHTML = shown ? icon(shown.key, 60) + badge(shown) : '';
        hud.name.textContent = shown ? UP(D(shown).name) : 'HANDS FREE';
        hud.lab.textContent = u ? UP(u.ing) : 'MAIN HAND';
        hud.name.classList.toggle('empty', !shown);
        if (changedItem) replay(hud.hand, 'bump');
      }
      const c = api.throwCharge();
      const ps = u ? 'U' + Math.round(u.t * 20) : c >= 0 ? 'T' + Math.round(c * 10) : '-';
      if (ps !== hud.pips.dataset.s) {
        hud.pips.dataset.s = ps;
        hud.pips.innerHTML = u ? `<span class="prog"><b style="width:${Math.round(u.t * 100)}%"></b></span><span class="k">${api.usingHeld() ? 'LET GO TO STOP' : 'SPRINT TO STOP'}</span>`
          : c >= 0 ? `THROW <span style="display:flex;gap:3px">${Array.from({length: 10}, (_, k) => `<i class="${k < Math.round(c * 10) ? 'on' : ''}"></i>`).join('')}</span>` : '';
      }
      if (api.shoveReady) { const k = Math.round(api.shoveReady() * 20) / 20; if (k !== st.shoveK) { st.shoveK = k; hud.shove.style.setProperty('--k', k); hud.shove.className = 'iv-shove ' + (k >= 1 ? 'ready' : 'wait'); } }
      if (api.stamina) {
        const M = api.stamina(), show = M.held || M.k < 0.995, s = show ? Math.round(M.k * 60) + (M.deny ? 'd' : '') + M.heavy : '-';
        if (s !== st.stamSig) { st.stamSig = s; hud.stam.hidden = !show; hud.stam.className = 'iv-stam' + (M.deny ? ' deny' : ''); hud.stam.querySelector('b').style.width = Math.round(M.k * 100) + '%'; const u = hud.stam.querySelector('u'); u.style.left = M.heavy * 100 + '%'; u.hidden = !M.heavy; }
        const [ps1, pv] = M.parry, pk = ps1 === 'none' ? '-' : ps1 + (ps1 === 'cd' || ps1 === 'tired' ? Math.round(pv * 20) : '');
        if (pk !== st.parrySig) { st.parrySig = pk; hud.parry.hidden = ps1 === 'none'; hud.parry.style.setProperty('--k', ps1 === 'cd' || ps1 === 'tired' ? Math.round(pv * 20) / 20 : 1); hud.parry.className = 'iv-shove iv-parry ' + (ps1 === 'cd' || ps1 === 'tired' ? 'wait' : ps1 === 'active' || ps1 === 'hit' || ps1 === 'block' ? 'ready up' : 'ready'); hud.parry.querySelector('em').textContent = ps1 === 'block' ? 'BLOCK' : 'PARRY'; }
      }
      const V = api.vitals(), vs = [word('hp', V.hp), word('food', V.food), word('water', V.water)];
      st.vitSig = vs.join();
      const t = api.target(), gunIn = h && D(h).gun, GD = gunIn && window.Guns ? AC.of(h) : null, rail = GD && (GD.laser ? 'LASER' : GD.lamp ? 'LIGHT' : '');
      const gmode = GD ? GD.modes[Math.min(GD.modes.length - 1, h.mode || 0)] : '';
      const lug = !!(api.lugging && api.lugging()), eye = api.eyewear && api.eyewear(), hs = (lug ? 'L' : '') + (eye ? 'v' + eye : '') + (t ? 'e' : '') + (h ? 't' : '') + (h && D(h).use ? 'q' : '') + (h && (h.key === 'walkie' || h.key === 'comms') ? 'w' : '') + (h && D(h).melee ? 'm' : '') + (h && D(h).build ? 'c' + (api.planning && api.planning() ? 1 : 0) : '') + (h && D(h).kit ? 'k' : '') + (h && D(h).boom ? 'b' + D(h).boom : '') + (gunIn ? 'g' + gmode + (GD && GD.feed) + (h.needPump ? 'p' : '') + rail + (h.tubes ? h.at + (h.tubes[h.at] ? h.tubes[h.at].key : '') : '') : '');
      if (KN.ver !== st.keyVer) { st.keyVer = KN.ver; st.hintSig = st.promptSig = st.sig = ''; hud.shove.querySelector('.iv-key > span').textContent = KN.text('Q'); hud.parry.querySelector('.iv-key > span').textContent = KN.text('RMB'); hud.two.querySelector('.iv-key').textContent = KN.text('Z'); }
      if (hs !== st.hintSig) {
        st.hintSig = hs;
        hud.hints.innerHTML = KN.html(lug ? `<span><span class="iv-key">TAB</span>MENU</span><span><span class="iv-key">T</span>PUT DOWN</span><span><span class="iv-key">HOLD T</span>THROW</span>` : `<span><span class="iv-key">TAB</span>MENU</span>` + `<span><span class="iv-key">Q</span>SHOVE</span>` + (t ? `<span><span class="iv-key">E</span>PICK UP</span>` : '') + (eye ? `<span><span class="iv-key">X</span>${eye}</span>` : '') +
          (h && D(h).use ? `<span><span class="iv-key">HOLD LMB</span>${UP(useVerb(h))}</span>` : '') +
          (h && (h.key === 'walkie' || h.key === 'comms') ? `<span><span class="iv-key">LMB</span>ON / OFF</span>` : '') +
          (h && h.key === 'bottle' ? `<span><span class="iv-key">RMB</span>POUR OVER YOURSELF</span>` : '') +
          (h && D(h).boom ? `<span><span class="iv-key">HOLD LMB</span>${D(h).boom === 'dynamite' ? 'LIGHT, LET GO TO THROW' : 'AIM, LET GO TO THROW'}</span><span><span class="iv-key">RMB</span>${D(h).boom === 'dynamite' ? 'PUT IT OUT' : 'PIN BACK IN'}</span>` : '') +
          (h && D(h).melee ? `<span><span class="iv-key">LMB</span>SWING</span><span><span class="iv-key">HOLD LMB</span>HEAVY</span><span><span class="iv-key">RMB</span>PARRY</span><span><span class="iv-key">HOLD RMB</span>BLOCK</span>` : '') +
          (gunIn ? `<span><span class="iv-key">LMB</span>${h.needPump ? 'PUMP' : 'FIRE'}</span><span><span class="iv-key">RMB</span>AIM</span><span><span class="iv-key">R</span>${GD && (GD.feed === 'tube' || GD.feed === 'internal' || GD.feed === 'shells') ? 'LOAD' : 'RELOAD'}</span><span><span class="iv-key">HOLD R / F</span>${GD && GD.feed !== 'mag' && GD.feed !== 'clip' ? 'CHECK AMMO' : 'CHECK MAG'}</span>` +
            (h.tubes ? `<span><span class="iv-key">V</span>${h.tubes[h.at] ? UP(D(h.tubes[h.at]).name) : 'EMPTY'}</span>` : GD ? (GD.modes.length > 1 ? `<span><span class="iv-key">V</span>${window.Guns.MODE_NAME[gmode]}</span>` : `<span>${window.Guns.MODE_NAME[gmode]}</span>`) : '') + (rail ? `<span><span class="iv-key">H</span>${rail}</span>` : '') : '') +
          (h && D(h).build ? `<span><span class="iv-key">RMB</span>BUILD LIST</span>${api.planning && api.planning() ? '<span><span class="iv-key">LMB</span>BUILD</span><span><span class="iv-key">R</span>TURN</span>' : ''}` : '') + (h && D(h).kit ? '<span><span class="iv-key">LMB</span>PUT IT UP</span><span><span class="iv-key">R</span>TURN</span>' : '') +
          (h && !gunIn ? `<span><span class="iv-key">T</span>DROP</span><span><span class="iv-key">HOLD T</span>THROW</span>` : ''));
      }
      // the magazine check follows you, above your head
      if (!hud.mag.hidden) {
        const pp2 = api.playerScreen(), r2 = rootBox(), w = wide1(hud.mag)._w || 200, hh = hud.mag._h || 40;
        const x = (pp2[0] - r2.left) / st.k - w / 2, y = (pp2[1] - r2.top) / st.k - hh - 70;
        const f = st.fit || {ox: 0, oy: 0}; hud.mag.style.left = Math.max(10 - f.ox, Math.min(1910 + f.ox - w, x)) + 'px'; hud.mag.style.top = Math.max(10 - f.oy, y) + 'px';
      }
      // you standing behind the hand slot: make it see-through
      const pp = api.playerScreen(), rr = rootBox(), hb = hudBox();
      const px = (pp[0] - rr.left) / st.k, py = (pp[1] - rr.top) / st.k;
      hud.wrap.classList.toggle('under', px > hb.left - 30 && px < hb.right + 30 && py > hb.top - 20);
      // fade out when you leave it alone (but never while you are throwing, using something, or starving)
      const low = false;
      hud.wrap.classList.toggle('idle', !(api.idle() < HUD_IDLE || c >= 0 || u || low));
      if (t && !st.open && !(api.piling && api.piling())) {
        const d = D(t.it), room = I.hasRoom(t.it), many = !!(api.many && api.many()), s2 = t.it.id + '|' + count(t.it) + '|' + room + many;
        if (s2 !== st.promptSig) {
          st.promptSig = s2;
          hud.pbox.innerHTML = `<div class="t"><b>${esc(UP(d.name))}</b>${count(t.it) > 1 || t.it.left !== undefined ? `<span class="x">×${count(t.it)}</span>` : ''}</div>
            <span class="c">${esc(UP(d.cat))} / ${Inv.itemWeight(t.it).toFixed(1)} KG</span>
            <p>${esc(d.desc)}</p>${(F => F ? `<p class="feed">${F.mag ? `<i>MAG</i> ${esc(UP(F.mag))}<br>` : ''}<i>AMMO</i> ${esc(UP(F.ammo))}</p>` : '')(d.gun && Inv.feeds(d.gun))}` + (room ? `<div class="act"><span class="iv-key fill">${esc(KN.text('E'))}</span>${many ? 'CHOOSE' : 'PICK UP'}</div>` : `<div class="act no">NO ROOM: DROP SOMETHING FIRST</div>`);
        }
        const [sx, sy] = api.toScreen(t.x, t.y), r = rootBox();
        let x = (sx - r.left) / st.k + 22, y = (sy - r.top) / st.k - 46;
        const pw = (wide1(hud.pbox)._w || 322) + 18, ph = hud.pbox._h || 150, hb = hudBox();
        const f = st.fit || {ox: 0, oy: 0}; x = Math.max(10 - f.ox, Math.min(1910 + f.ox - pw, x)); y = Math.max(10 - f.oy, y);
        // never on top of the hand slot or the key hints: move above them (or beside the item, out of their way)
        if (y + ph > hb.top - 10 && x < hb.right + 10 && x + pw > hb.left - 10) y = hb.top - ph - 12;
        y = Math.min(1070 + f.oy - ph, y);
        hud.prompt.style.left = x + 'px'; hud.prompt.style.top = y + 'px';
        if (hud.prompt.hidden || st.promptId !== t.it.id) { hud.prompt.hidden = false; replay(hud.prompt, 'in'); st.promptId = t.it.id; }
      } else if (!hud.prompt.hidden) { hud.prompt.hidden = true; st.promptSig = ''; st.promptId = -1; }
    }

    /** the hand slot + hints area in design-space pixels (both sit on the bottom edge) */
    function hudBox() {
      const w = wide1(hud.handBox)._w || 560, h = hud.handBox._h || 92;
      return {left: 960 - w / 2, right: 960 + w / 2, top: 1080 + (st.fit ? st.fit.oy : 0) - 48 - h};
    }

    // ---------------------------------------------------------------- public
    let time = 0, sizeT = 0, wide = 0, high = 0;
    if (global.addEventListener) global.addEventListener('resize', () => { sizeT = 0; }); if (global.ResizeObserver) new global.ResizeObserver(() => { sizeT = 0; }).observe(api.screen);
    const ui = {
      get open() { return st.open || !!(ui.menu && ui.menu.open) || !!(ui.map && ui.map.on); },     // any panel (this one, the wheel, health)
      get invOpen() { return st.open; },
      menu: null, map: null, space, root, icon, toSpace,
      toggle() { if (st.open) ui.close(); else ui.openPanel(); },
      openPanel(tab) {
        if (ui.map && ui.map.on) ui.map.close(); if (ui.menu && ui.menu.open) ui.menu.close(true);
        clearTimeout(closeTimer); snd('uiopen');
        st.open = true; dim.hidden = panel.hidden = false; root.classList.add('iv-open');
        dim.classList.remove('closing'); panel.classList.remove('closing'); replay(panel, 'opening'); replay(dim, 'opening');
        st.tab = tab === 'them' && loot() ? 'them' : tab && inv().container(tab) ? tab : inv().container('back') ? 'back' : 'pockets'; st.sig = ''; st.gridTab = ''; st.sel = inv().hand ? 'h' : null;
      },
      close() {
        if (ui.map && ui.map.on) { ui.map.close(); return; }
        if (ui.menu && ui.menu.open) { ui.menu.close(); return; }
        if (!st.open) return;
        returnCarry(); snd('uiclose');
        st.open = false; root.classList.remove('iv-open'); closePop();
        st.drag = st.cand = null; ghost.hidden = true; st.hover = null;
        panel.classList.add('closing'); dim.classList.add('closing');
        closeTimer = setTimeout(() => { if (!st.open) { dim.hidden = panel.hidden = true; panel.classList.remove('closing'); dim.classList.remove('closing'); } }, 130);
        api.focusGame();
      },
      /** Esc: close the menu first, then the panel */
      escape() { if (ui.map && ui.map.on) ui.map.escape(); else if (ui.menu && ui.menu.open) ui.menu.escape(); else if (pop) closePop(); else if (st.carry) returnCarry(); else ui.close(); },
      /** a key while the panel is open: returns true when the panel used it */
      key(k) {
        if (ui.map && ui.map.on) return ui.map.key(k);
        if (ui.menu && ui.menu.open) return ui.menu.key(k);
        if (k === 'i') { ui.close(); return true; }
        const p = st.hover || st.sel, it = p && itemAt(p), pp = it && dec(p);
        if (k === 't' && st.carry) { dropCarry(false); return true; }
        if (k === 't') {
          if (it && pp.k !== 'g') { const t = inv().take(pp); if (t) api.drop(t); st.sig = ''; api.poke(); }
          return true;
        }
        if (k === 'q') {
          if (it && pp.k !== 'g' && D(it).use) { if (!api.use(pp)) snd('uideny'); }
          else if (api.using()) api.cancelUse();
          st.sig = ''; return true;
        }
        if (k === 'e') {
          if (pp && pp.k === 'g') api.pickUp(groundOf(pp.id)); else if (api.target()) api.pickUp(api.target());
          return true;
        }
        return false;
      },
      toast,
      /** hold R or F with a gun: a small strip over your head. You can't count the rounds by feel, so it says how full
       *  the magazine is in six steps, whether one is chambered, and how full each spare mag feels the same way.
       *  info = {rounds (-1 = no mag), size, chamber, spares: [rounds]} — or null to put it away. */
      magCheck(info) {
        const m = hud.mag;
        if (!info) { if (!m.hidden) { m.classList.add('out'); setTimeout(() => { m.hidden = true; m.classList.remove('out'); }, 110); } return; }
        const st0 = info.rounds < 0 ? -1 : magState(info.rounds, info.size);
        const word = st0 < 0 ? `<b class="mstate none">${info.none || 'NO MAGAZINE'}</b>` : `<b class="mstate" style="color:${MAG_STATES[st0][1]}">${MAG_STATES[st0][0]}</b>`;
        const spares = info.spares.map(r => { const k = magState(r, info.size); return `<b style="--f:${MAG_FILL[k]};--c:${MAG_STATES[k][1]}"></b>`; }).join('');
        m.innerHTML = word + `<i class="ch${info.chamber ? ' on' : ''}" title="chamber"></i>` + (spares ? `<div class="sp">${spares}</div>` : '');
        m.hidden = false; m.classList.remove('out'); replay(m, 'in');
      },
      owns(t) { return !!t && (root.contains(t) || !!(ui.map && ui.map.on && ui.map.root.contains(t))); },
      update(dt) {
        time += dt;
        if (sizeT-- <= 0) { sizeT = SIZES ? 600 : 20; const w = api.screen.clientWidth, h = api.screen.clientHeight; if (w !== wide || h !== high) { wide = w; high = h; st.fit = fit(w, h); st.k = st.fit.k; boxC = null; place(space, st.fit); } }                 // (asking makes the browser lay the page out again)
        updateHud();
        if (st.toastT > 0) { st.toastT -= dt; if (st.toastT <= 0) hud.toast.classList.remove('on'); }
        if (!st.open) return;
        // dragging over a tab for a moment switches to it
        if (st.drag && st.tabHover && st.tabHover !== st.tab && performance.now() - st.tabT > 350) { st.tab = st.tabHover; st.sig = ''; }
        const s = sig();
        if (s !== st.sig) { st.sig = s; build(); }
        tag(); drawDoll(time);
        const V = api.vitals();
        for (const [k, cv] of gaugeEls) {
          const v = k === 'hp' ? V.hp : k === 'food' ? V.food : V.water, box = cv.parentNode, w = word(k, v);
          drawGauge(cv, k, v, time);
          if (box.lastChild.textContent !== w) box.lastChild.textContent = w;
          box.classList.toggle('low', v < 20);
        }
        if (condEl) {
          const B = api.body(); drawBody(condEl, B, time);
          const [cls, txt] = woundLine(B), sigw = cls + txt;
          if (sigw !== st.woundSig) { st.woundSig = sigw; const e = panel.querySelector('.iv-wounds'); if (e) { e.className = 'iv-wounds ' + cls; e.textContent = txt; } }
        }
      },
      _state: st,
    };
    return ui;
  }

  /** where the 1920x1080 everything is laid out in goes on a picture of w x h: as big as fits, in the middle; ox and oy: how much is left over on either side, in its own pixels */
  function fit(w, h) { const k = h > 0 ? Math.min(w / 1920, h / 1080) : w / 1920; return {k, ox: k > 0 && h > 0 ? (w / k - 1920) / 2 : 0, oy: k > 0 && h > 0 ? (h / k - 1080) / 2 : 0}; }
  function place(e, f) { e.style.transform = `translate(${f.ox * f.k}px,${f.oy * f.k}px) scale(${f.k})`; e.style.setProperty('--ox', f.ox + 'px'); e.style.setProperty('--oy', f.oy + 'px'); }
  global.InvUI = {create, drawGauge, word, fit, place};
})(typeof window !== 'undefined' ? window : globalThis);
