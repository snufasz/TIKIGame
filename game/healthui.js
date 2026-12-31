/*
 * healthui.js — Tab: a plain black and white circle, HEALTH or INVENTORY. The health screen: your body, what's wrong
 * with it, vitals, effects. And the screen when you die. Text only, in the 1920x1080 space of invui.js.
 *
 *   const menu = HealthUI.create({ui, who: () => player, inv, heal(place, part), snd, respawn, focusGame});
 */
(function (global) {
  'use strict';
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  const PN = {head: 'Head', torso: 'Chest', armL: 'Right arm', armR: 'Left arm', legL: 'Right leg', legR: 'Left leg'};
  // your own sprite (the plain body, facing you), big: each part goes red the more it's hurt, and blinks while it bleeds
  function drawFigure(g, F, who, t) {
    const {w, h, map, codes} = F, L = F.look ? F.look(who) : null, im = L ? L.c : F.img;
    if (!F.px || F.from !== im) {
      try { F.from = im; const c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d'); q.drawImage(im, 0, 0, w, h, 0, 0, w, h); F.px = q.getImageData(0, 0, w, h); F.part = {}; for (const p in codes) F.part[codes[p][0]] = p; } catch (e) { return; }
    }
    const out = g.createImageData(w, h), s = F.px.data, d = out.data, blink = Math.floor(t * 2.5) % 2;
    for (let k = 0; k < w * h; k++) {
      const i = k * 4; if (!s[i + 3]) continue;
      const p = F.part[map[k]], b = p && who.body[p]; let r = s[i], gg = s[i + 1], bl = s[i + 2];
      if (b) {
        const m = Math.min(1, (100 - b.hp) / 75) * 0.85, l = (r + gg + bl) / 3; r += (Math.min(255, l * 1.45 + 20) - r) * m; gg += (l * 0.3 - gg) * m; bl += (l * 0.28 - bl) * m;
        // infected: angry and yellow-green; burnt: charred; spores: grey-violet, in patches
        if (b.inf > 0.02) { const q = Math.min(0.75, 0.2 + b.inf * 0.6); r += (l * 0.95 - r) * q; gg += (l * 1.12 - gg) * q; bl += (l * 0.35 - bl) * q; }
        const fx = k % w, fy = k / w | 0, patch = 0.5 + 0.25 * Math.sin(fx * 1.31 + fy * 0.83) + 0.25 * Math.sin(fy * 1.47 - fx * 0.71 + 2);
        if (b.burn > 0.05 && patch > 0.85 - b.burn * 0.6) { r *= 0.42; gg *= 0.34; bl *= 0.32; }
        if (b.spore > 0.03 && 1 - patch > 0.88 - b.spore * 0.66) { r = l * 0.72 + 30; gg = l * 0.6 + 16; bl = l * 0.95 + 34; }
        if ((b.bleed > 0 || b.art > 0) && (blink || b.art > 0 && Math.floor(t * 7) % 2)) { r = Math.min(255, r + 70); gg *= 0.55; bl *= 0.55; }
      }
      d[i] = r; d[i + 1] = gg; d[i + 2] = bl; d[i + 3] = 255;
    }
    g.putImageData(out, 0, 0);
  }

  function create(api) {
    const ui = api.ui, space = ui.space, root = ui.root, who = () => st.who || api.who(), H = global.Health, snd = api.snd || (() => {});
    const st = {who: null, mode: null, hot: null, px: 960, py: 540, moved: 0, tabAt: 0, tabHeld: false, sig: '', dead: null, t: 0, press: false};
    const wheel = el('div', 'hw-wrap', '<div class="hw-ring"><button data-seg="health">HEALTH</button><button data-seg="inv">INVENTORY</button><button data-seg="craft">CRAFTING</button><button data-seg="gun" hidden>ATTACHMENTS</button></div>');
    const dim = el('div', 'hp-dim'), panel = el('div', 'hp-panel iv-weave'), grave = el('div', 'hp-dead', '<h1>YOU DIED</h1><p></p>');
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Health');
    const gx = global.GunUI ? global.GunUI.create({ui, inv: () => api.inv(), snd, drop: it => api.drop(it)}) : null;
    const bx = global.BuildUI && api.build ? global.BuildUI.create(Object.assign({ui, inv: () => api.inv(), snd}, api.build)) : null;
    const cx = global.CraftUI && api.craft ? global.CraftUI.create(Object.assign({ui}, api.craft)) : null;
    for (const e of [wheel, dim, panel, ...(gx ? [gx.panel] : []), ...(bx ? [bx.panel] : []), ...(cx ? [cx.panel] : []), grave]) { e.hidden = true; space.append(e); }
const F = api.figure;
    panel.innerHTML = `<div class="hp-body"><canvas class="hp-fig" width="${F.w}" height="${F.h}" aria-label="The body"></canvas><div class="hp-name"></div><button class="hp-search" data-search hidden>SEARCH</button></div><div class="hp-right"><h2>VITALS</h2><div class="hp-heart"><canvas width="150" height="20" aria-hidden="true"></canvas><span></span></div><div class="hp-bars"></div><h2>INJURIES</h2><div class="hp-list"></div><h2>EFFECTS</h2><div class="hp-eff"></div><div class="hp-meds"></div></div>`;
    const nameEl = panel.querySelector('.hp-name'), searchEl = panel.querySelector('.hp-search'), medsEl = panel.querySelector('.hp-meds');
    const fg = panel.querySelector('canvas').getContext('2d'), bars = panel.querySelector('.hp-bars'), list = panel.querySelector('.hp-list'), eff = panel.querySelector('.hp-eff');
    const eg = panel.querySelector('.hp-heart canvas').getContext('2d'), rate = panel.querySelector('.hp-heart span'), trace = new Float32Array(150);
    let tx = 0, ph = 0, rateT = 0;

    /** what you carry of one thing: {place, n (doses, pieces)} */
    function have(key) {
      const I = api.inv(); let place = null, n = 0;
      const see = (it, p) => { if (it && it.key === key) { n += it.left !== undefined ? it.left : it.n; place = place || p; } };
      see(I.hand, {k: 'hand'}); for (const c of I.containers()) c.slots.forEach((it, i) => see(it, {k: 'c', c: c.id, i}));
      return {place, n};
    }
    /** medicine that isn't for one wound (those sit beside theirs): [key, place, name, how many] */
    const ROWS = ['bandage', 'tourniquet', 'splint', 'tweezers', 'burnkit', 'antiseptic'];
    function meds() {
      const I = api.inv(), V = global.Inv, M = new Map(), dead = !!(who().down && who().down.dead);
      const see = (it, p) => { if (!it) return; const d = V.def(it); if (d.cat !== 'Medical' || !d.use || ROWS.includes(it.key) || !!d.revive !== dead || st.offered && st.offered.has(it.key)) return; const m = M.get(it.key) || [it.key, p, d.name, 0]; m[3] += it.left !== undefined ? it.left : it.n; M.set(it.key, m); };
      see(I.hand, {k: 'hand'}); for (const c of I.containers()) c.slots.forEach((it, i) => see(it, {k: 'c', c: c.id, i})); const w = have('bottle'); if (w.n && !dead && !(st.offered && st.offered.has('wash'))) M.set('wash', ['wash', w.place, 'Pour water', w.n]); return [...M.values()].slice(-8);
    }
    const mins = s => s >= 60 ? Math.ceil(s / 60) + ' min' : Math.max(5, Math.ceil(s / 5) * 5) + ' s';
    /** what's wrong, worst first: {p, what, sort, note, cures: [[item or 'hand:..', label], ...] in the order they're worth trying, bad: too far gone for the first one} */
    function injuries() {
      const W = who(), out = [], add = (p, what, sort, note, ...cures) => out.push({p, what, sort, note, cures}), pc = v => Math.round(v * 100) + '%';
      if (W.conc > 0.04) add('head', W.conc > 0.5 ? 'Bad concussion' : 'Concussion', 60, mins(W.conc * H.CONC_TIME), ['salts', 'Salts']);
      if (W.spored > 0.03) add('', 'Spores, all over', 70 + W.spored * 40, pc(W.spored), ['antifungal', 'Antifungal'], ['antibiotics', 'Antibiotics']);
      let dirt = 0; for (const p of H.PARTS) dirt = Math.max(dirt, W.body[p].dirt); if (dirt > 0.25) add('', dirt > 0.65 ? 'Filthy' : 'Blood and mud', 20 + dirt * 10, 'Infects', ['wash', 'Wash']);
      for (const p of H.PARTS) {
        const b = W.body[p], hp = Math.round(b.hp) + '%';
        if (b.art > 0) add(p, 'Artery cut', 200, 'Fast', ['tourniquet', 'Tourniquet']);
        if (b.shrap > 0) add(p, 'Shrapnel', 90 + (b.bleed > 0 ? 30 : 0), b.shrap > 1 ? b.shrap + ' in it' : '', ['tweezers', 'Tweezers'], ['hand:pull', 'By hand']);
        else if (b.bleed > 0) add(p, b.bleed > 1.2 ? 'Heavy bleeding' : 'Bleeding', 100 + b.bleed, hp, ['bandage', 'Bandage']);
        if (b.inf > 0) { const bad = b.inf > H.SEVERE; add(p, bad ? 'Severe infection' : 'Infection', 75 + b.inf * 50 + (p === 'head' ? 60 : 0), pc(b.inf), ...(bad ? [['antibiotics', 'Antibiotics']] : [['antiseptic', 'Antiseptic'], ['antibiotics', 'Antibiotics']])); }
        if (b.disl) add(p, 'Dislocated', 72, '', ['hand:reset', api.blunt && api.blunt() ? 'Knock back' : 'Put back']);
        if (b.frac > 0.02) add(p, b.splinted ? 'Fracture, splinted' : 'Fracture', b.splinted ? 45 : 71, mins(b.frac * (W.regrow > 0 ? 11 : b.splinted ? H.SPLINT_TIME : H.FRAC_TIME)), ...(b.splinted ? [['bonegrow', 'Regrow']] : [['splint', 'Splint'], ['bonegrow', 'Regrow']]));
        if (b.burn > 0.05) add(p, b.burn > 0.6 ? 'Bad burn' : 'Burn', 55 + b.burn * 12, pc(b.burn), ['burnkit', 'Burn kit']);
        if (b.sprain > 0.03 && !b.disl) add(p, b.strapped ? 'Sprain, wrapped' : b.sprain > 0.6 ? 'Bad sprain' : 'Sprain', 48 + b.sprain, mins(b.sprain * (b.strapped ? H.STRAPPED_TIME : H.SPRAIN_TIME)), ...(b.strapped ? [] : [['splint', 'Splint'], ['bandage', 'Bandage']]));
        if (b.bleed <= 0 && !(b.shrap > 0) && !b.art) {
          if (b.open > 0.02 && !b.bandaged) add(p, b.germ > 0.4 ? 'Open wound, red' : 'Open wound', 58 + b.germ * 14, b.shrap > 0 ? hp : mins(b.open * H.closing(b)), ['bandage', 'Bandage'], ['antiseptic', 'Antiseptic']);
          else if (b.hp < 85) add(p, (b.hp < 35 ? 'Badly hurt' : b.hp < 65 ? 'Hurt' : 'Bruised') + (b.bandaged ? ', bandaged' : ''), 40 - b.hp * 0.2, hp, ...(b.hp < 65 && !b.bandaged ? [['bandage', 'Bandage']] : []));
        }
      }
      return out.sort((a, b) => b.sort - a.sort);
    }
    /** the first cure on the list that you have, as [what, label, how many], or null */
    function cureFor(i) { for (const [k, label] of i.cures) { if (k.startsWith('hand:')) return [k, label, 0]; const h = have(k === 'wash' ? 'bottle' : k); if (h.n) return [k, label, k === 'tweezers' ? 0 : h.n]; } return null; }
    function build() {
      const V = who().vit, dead = !!(who().down && who().down.dead), inj = injuries(), word = global.InvUI.word;
      bars.innerHTML = [['Health', 'hp', V.hp], ['Hunger', 'food', V.food], ['Thirst', 'water', V.water]].map(([n, k, v]) => `<div class="${k}${v < 20 ? ' low' : ''}"><span>${n}</span><i><b style="width:${Math.round(v)}%"></b></i><span class="n">${Math.round(v)}</span><span class="w">${word(k, v)}${k !== 'hp' && v < 30 && v > H.EMPTY ? ', ' + Math.max(1, Math.round((v - H.EMPTY) * (k === 'food' ? 25 : 16) / 60)) + ' MIN LEFT' : ''}</span></div>`).join('');
      const top = list.scrollTop; st.rows = inj; st.offered = new Set();
      list.innerHTML = inj.map((i, n) => { const c = dead ? null : cureFor(i); if (c) st.offered.add(c[0]); return `<div><span class="p">${i.p ? PN[i.p] : 'Body'}</span><span class="wh">${i.what}</span><span class="t">${i.note}</span>${c ? `<button data-cure="${n}">${c[1]}${c[2] ? ` (${c[2]})` : ''}</button>` : i.cures.length && !dead ? `<span class="need">Needs ${i.cures[0][1].toLowerCase()}</span>` : ''}</div>`; }).join('') || '<div class="none">None</div>'; list.scrollTop = top;
      eff.innerHTML = H.describe(who()).slice(0, 9).map(([x, bad]) => `<span class="${bad ? 'bad' : ''}">${x}</span>`).join('') || '<span class="none">None</span>';
      medsEl.innerHTML = meds().map(([k, , n, c]) => `<button data-med="${k}">${n} (${c})</button>`).join('');
      nameEl.innerHTML = st.who ? `${st.who.name}${dead ? '<i>DEAD</i>' : st.who.down && st.who.down.ko ? '<i>UNCONSCIOUS</i>' : ''}` : ''; searchEl.hidden = !(st.who && api.canSearch(st.who));
    }
    function sig() { const W = who(), V = W.vit; return [api.inv().ver, W.down ? (W.down.dead ? 'd' : W.down.ko ? 'k' : '') : '', Math.round(V.hp), Math.round(V.food), Math.round(V.water), injuries().map(i => i.p + i.what + i.note).join(), ['tweezers'].map(k => have(k).n).join(), H.describe(W).join()].join('|'); }

    /** your heartbeat, scrolling: faster the worse you are and the more you run */
    function drawHeart(dt) {
      const hp = who().vit.hp, dead = !!(who().down && who().down.dead), bpm = dead ? 0 : api.bpm(who()), amp = dead ? 0 : 0.5 + hp / 200;
      const beat = p => p < 0.08 ? Math.sin(p / 0.08 * Math.PI) * 0.16 : p < 0.13 ? 0 : p < 0.155 ? -0.18 : p < 0.19 ? 1 : p < 0.225 ? -0.4 : p < 0.34 ? 0 : p < 0.5 ? Math.sin((p - 0.34) / 0.16 * Math.PI) * 0.24 : 0;
      for (let left = dt * 50; left > 0; left--) { const s = Math.min(1, left), o = tx | 0; tx = (tx + s) % 150; ph = (ph + s / 50 * bpm / 60) % 1; if ((tx | 0) !== o) trace[tx | 0] = beat(ph) * amp; }
      eg.fillStyle = '#15180f'; eg.fillRect(0, 0, 150, 20); eg.fillStyle = hp > 60 ? '#a9c572' : hp > 30 ? '#f2b33d' : '#ff6a52';
      for (let x = 0, py = null; x < 150; x++) { const gap = (x - (tx | 0) + 150) % 150; if (gap > 0 && gap < 8) { py = null; continue; } const y = Math.round(13 - trace[x] * 10), a = py === null ? y : Math.min(py, y), b = py === null ? y : Math.max(py, y); eg.globalAlpha = 0.35 + 0.65 * gap / 150; if (!gap) eg.globalAlpha = 1; eg.fillRect(x, a, 1, b - a + 1); py = y; }
      eg.globalAlpha = 1; if ((rateT -= dt) <= 0) { rateT = 0.5; rate.textContent = Math.round(bpm) + ' BPM'; }
    }
    // ---- the wheel
    const toSpace = ev => ui.toSpace(ev);
    function setHot(h) { if (h === st.hot) return; st.hot = h; if (h) snd('uitick'); wheel.querySelectorAll('[data-seg]').forEach(b => b.classList.toggle('on', b.dataset.seg === h)); }
    /** with a gun in your hand there's a third part, at the bottom: what's fitted to it */
    const gunHeld = () => { const h = api.inv().hand; return gx && h && global.Inv.def(h).gun && !api.who().down ? h : null; };
    const aim = (x, y) => { const dx = Math.abs(x - 960), dy = y - 540; setHot(st.three ? Math.abs(dy) > dx ? dy < 0 ? 'craft' : 'gun' : x < 960 ? 'health' : 'inv' : -dy > dx * 0.577 ? 'craft' : dx < 14 ? st.hot : x < 960 ? 'health' : 'inv'); };
    function openWheel() { if (ui.invOpen) ui.close(); st.mode = 'wheel'; st.moved = 0; st.hot = null; st.three = !!gunHeld(); wheel.querySelector('[data-seg=gun]').hidden = !st.three; wheel.firstChild.classList.toggle('four', st.three); wheel.firstChild.classList.toggle('three', !st.three); wheel.querySelectorAll('[data-seg]').forEach(b => b.classList.remove('on')); wheel.hidden = false; root.classList.add('iv-open'); snd('uipick'); }
    function pick(id) { if (st.mode !== 'wheel') return; if (id === 'craft') { st.tabHeld = false; openCraft(null); return; } st.mode = null; st.tabHeld = false; wheel.hidden = true; const g = id === 'gun' && gunHeld(); if (id === 'health') openHealth(null); else if (g) openGun(g); else ui.openPanel(); }
    /** yours, or somebody else's */
    function openHealth(other) { if (ui.invOpen) ui.close(); st.who = other || null; wheel.hidden = true; st.mode = 'health'; st.sig = ''; dim.hidden = panel.hidden = false; root.classList.add('iv-open'); snd('uiopen'); }
    /** the attachments of a gun you have with you (gunui.js) */
    function openGun(it) { if (!gx || !it || !global.Inv.def(it).gun) return; if (st.mode) close(true); if (ui.invOpen) ui.close(); st.mode = 'gun'; dim.hidden = false; gx.open(it); root.classList.add('iv-open'); snd('uiopen'); }
    /** the list of things to build (buildui.js) */
    function openBuild() { if (!bx) return; if (st.mode) close(true); if (ui.invOpen) ui.close(); st.mode = 'build'; dim.hidden = false; bx.open(); root.classList.add('iv-open'); snd('uiopen'); }
    /** what can be made: by hand anywhere, the rest at its station (craftui.js) */
    function openCraft(at) { if (!cx) return; if (st.mode) close(true); if (ui.invOpen) ui.close(); st.mode = 'craft'; dim.hidden = false; cx.open(at); root.classList.add('iv-open'); snd('uiopen'); }
    function close(quiet) { if (gx) gx.close(); if (bx) bx.close(); if (cx && st.mode === 'craft') { st.mode = 'closing'; cx.close(); if (api.craft.closed) api.craft.closed(); }
      if (!st.mode) return; st.mode = null; st.who = null; st.tabHeld = false; wheel.hidden = dim.hidden = panel.hidden = true;
      if (!ui.invOpen) root.classList.remove('iv-open'); if (!quiet) snd('uiclose'); api.focusGame();
    }
    addEventListener('pointermove', ev => { if (st.mode !== 'wheel') return; const [x, y] = toSpace(ev); st.moved += Math.hypot(x - st.px, y - st.py); st.px = x; st.py = y; if (st.moved > 26) aim(x, y); });
    wheel.addEventListener('pointerdown', ev => { ev.preventDefault(); const [x, y] = toSpace(ev); if (ev.button !== 0 || Math.hypot(x - 960, y - 540) > 240) { close(); return; } aim(x, y); if (st.hot) pick(st.hot); });
    wheel.addEventListener('keydown', ev => { const b = ev.target.closest('[data-seg]'); if (b && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); ev.stopPropagation(); pick(b.dataset.seg); } });
    for (const e of [wheel, dim, panel]) e.addEventListener('contextmenu', ev => ev.preventDefault());
    dim.addEventListener('pointerdown', () => { if (!(cx && cx.busy())) close(); });
    panel.addEventListener('pointerdown', () => { st.press = true; }); addEventListener('pointerup', () => { setTimeout(() => { st.press = false; }, 0); });   // (don't rebuild under a click)
    const search = () => { const w = st.who; if (!w || !api.canSearch(w)) return; close(true); api.search(w); };
    panel.addEventListener('click', ev => { if (ev.target.closest('[data-search]')) { search(); return; } const m = ev.target.closest('[data-med]'); if (m) { const M = meds().find(q => q[0] === m.dataset.med); if (!M || !(M[0] === 'wash' ? api.wash(M[1], st.who) : api.heal(M[1], null, st.who))) snd('uideny'); return; } const b = ev.target.closest('[data-cure]'); if (!b) return; const I = st.rows[+b.dataset.cure], c = I && cureFor(I); if (!c) { snd('uideny'); return; } const part = I.p || null;
      const ok = c[0].startsWith('hand:') ? api.hands(c[0].slice(5), part, st.who) : c[0] === 'wash' ? api.wash(have('bottle').place, st.who) : api.heal(have(c[0]).place, part, st.who); if (!ok) snd('uideny'); });

    const menu = {
      get open() { return !!st.mode; }, get mode() { return st.mode; }, get dead() { return !!st.dead; }, _state: st, openHealth, openGun, openBuild, openCraft, craft: cx, close, pick,
      /** Tab: hold it, point and let go, or tap it and click. With a panel open it closes that */
      tabDown() { if (st.dead) return; if (ui.invOpen) { ui.close(); return; } if (st.mode) { close(); return; } openWheel(); st.tabHeld = true; st.tabAt = performance.now(); },
      tabUp() { if (!st.tabHeld) return; st.tabHeld = false; if (st.mode === 'wheel' && st.hot && performance.now() - st.tabAt > 160) pick(st.hot); },
      escape() { if (cx && st.mode === 'craft' && cx.busy()) { cx.leave(); return; } close(); },
      key(k) {
        if (st.mode === 'wheel') {
          if (k === '1' || k === '2') { pick(k === '1' ? 'health' : 'inv'); return true; }
          if (st.three && (k === '3' || k === 'g')) { pick('gun'); return true; } if (st.three && k === 'arrowdown') { setHot('gun'); return true; } if (k === '4' || k === 'k') { pick('craft'); return true; } if (k === 'arrowup') { setHot('craft'); return true; }
          if (k === 'arrowleft' || k === 'arrowright') { setHot(k === 'arrowleft' ? 'health' : 'inv'); return true; }
          if ((k === 'enter' || k === ' ') && st.hot) { pick(st.hot); return true; }
        } else if (st.mode === 'craft') { if (cx.key(k)) return true; if (k === 'k' || k === 'e') { close(); return true; } if (k === 'i') { close(true); ui.openPanel(); return true; } return !/^(escape|tab|m|b|u)$/.test(k);
        } else if (k === 'f' && st.who) { search(); return true; } else if (k === 'e' && st.who) { close(); return true; } else if (k === 'i') { close(true); ui.openPanel(); return true; }
        return /^[0-9]$/.test(k) || (st.mode === 'health' && ['e', 't', 'q', 'r', 'f', 'x'].includes(k));
      },
      died() { close(true); if (ui.invOpen) ui.close(); st.dead = {t: 0}; grave.hidden = false; grave.classList.remove('ready'); },
      alive() { st.dead = null; grave.hidden = true; },
      /** (the end screen stands in front of it) */
      covered(v) { if (st.dead && grave.hidden !== v) grave.hidden = v; },
      deadFor: () => st.dead ? st.dead.t : 0, canRespawn: () => false,
      /** what you're looking at while you're dead: somebody (his name), yourself (null), or nothing in particular ('': flying about) */
      lookingOn(name, fly, n, more) { if (!st.dead) return; const F1 = window.Keys ? window.Keys.text('F') : 'F'; let t = name === null ? n ? '' : F1 + ': FREE CAMERA' : fly ? F1 + ': BACK' : name.toUpperCase() + (n > 1 ? '   CLICK: SOMEBODY ELSE' : '') + '   ' + F1 + ': FREE CAMERA'; if (more) t = more + (t ? '   ' + t : ''); const p = grave.lastChild; if (p.textContent !== t) p.textContent = t; grave.classList.toggle('on', !!fly || name !== null); },
      update(dt) {
        st.t += dt;
        if (st.dead) { st.dead.t += dt; if (st.dead.t > 1.6) grave.classList.add('ready'); }
        if (st.mode === 'health' && st.who && !api.inReach(st.who)) close(); if (st.mode === 'gun' && !gx.update()) close(); if (st.mode === 'build') bx.update(); if (st.mode === 'craft') cx.update(dt);
        if (st.mode === 'health') { const s = sig(); if (s !== st.sig && !st.press) { st.sig = s; build(); } drawFigure(fg, F, who(), st.t); drawHeart(dt); }
      },
    };
    return menu;
  }
  global.HealthUI = {create, PART_NAME: PN};
})(typeof window !== 'undefined' ? window : globalThis);
