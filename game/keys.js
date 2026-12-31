/*
 * keys.js — which key or mouse button does what, and how it's called on the screen.
 * The rest of the game knows every action by the key it had first ('q' is the shove, 'lmb' the shot). Here a real key becomes one of those:
 *   Keys.id(e)        the key itself, the same on every keyboard layout: 'a', '5', 'space', 'mouse3'
 *   Keys.of(e)        what it means to the game: 'q', 'lmb', or the key itself if nothing is on it ('' if its action has moved away)
 *   Keys.ptr(e)       a mouse event with its buttons turned into 0 (shoot) and 2 (aim)
 *   Keys.label('q')   what to write for it. Keys.html(text), Keys.text('HOLD R'): the same inside a line
 *   Keys.LIST, set(action, id, name), reset(), changed()
 *   Keys.draft(): from now on changes are only tried out; keep() makes them count, undo() takes them back, drafted(): are there any?
 */
(function (global) {
  'use strict';
  const LIST = [['w', 'Walk up'], ['s', 'Walk down'], ['a', 'Walk left'], ['d', 'Walk right'], ['shift', 'Run'], ['lmb', 'Shoot, swing, throw'], ['rmb', 'Sights, block'], ['q', 'Shove'], ['r', 'Reload (hold: check)'], ['v', 'Fire select'], ['h', 'Gun laser, gun light'], ['g', 'Attachments'],
    ['e', 'Pick up, doors'], ['f', 'Search somebody'], ['c', 'Carry somebody'], ['t', 'Drop (hold: throw)'], ['z', 'Swap with the second slot'], ['x', 'Goggles on, off'], ['tab', 'Health and inventory'], ['i', 'Inventory'], ['k', 'Crafting'], ['m', 'Map'], ['b', 'Talk or mute'], ['j', 'Headset radio on, off'], ['chat', 'Write to others'], ['u', 'Sound on or off'], ['p', 'Shop and what the mode needs'], ['con', 'Console']];
  const FIRST = Object.fromEntries(LIST.map(([k]) => [k, {lmb: 'mouse0', rmb: 'mouse2', con: 'backquote', chat: 'enter'}[k] || k])), BITS = {mouse0: 1, mouse1: 4, mouse2: 2, mouse3: 8, mouse4: 16}, SAVED = 'tikiKeys', KEPT = /^(escape|meta|contextmenu|capslock|numlock|scrolllock|printscreen|pause|f2|f5|f11|f12|dead|process|unidentified|)$/;
  const NAME = {mouse0: 'LMB', mouse1: 'MMB', mouse2: 'RMB', mouse3: 'MOUSE 4', mouse4: 'MOUSE 5', space: 'SPACE', backquote: 'LEFT OF 1', control: 'CTRL', arrowup: 'UP', arrowdown: 'DOWN', arrowleft: 'LEFT', arrowright: 'RIGHT', backspace: 'BACK', delete: 'DEL', insert: 'INS', pageup: 'PG UP', pagedown: 'PG DOWN', comma: ',', period: '.', minus: '-', equal: '=', slash: '/', backslash: '\\', semicolon: ';', quote: "'", bracketleft: '[', bracketright: ']', intlbackslash: '<'};
  let bind = {}, by = {}, called = {}; const down = new Map(), held = {lmb: false, rmb: false};
  function id(e) {
    const c = e.code || '', k = String(e.key || '').toLowerCase(); let m; if (/^Key[A-Z]$/.test(c)) return /^[a-z]$/.test(k) ? k : c[3].toLowerCase(); if (/^Digit\d$/.test(c)) return c[5]; if (c === 'Backquote' || !c && k === '`') return 'backquote'; if (m = /^(Shift|Control|Alt)(Left|Right)$/.exec(c)) return m[1].toLowerCase();
    if (c === 'Space' || k === ' ') return 'space'; if (c === 'NumpadEnter') return 'enter'; if (/^Numpad/.test(c)) return c.toLowerCase(); if (/^(arrow\w+|escape|enter|tab|backspace|delete|insert|home|end|pageup|pagedown|f\d+)$/.test(k)) return k; return (c || k).toLowerCase();
  }
  function of(e) { const i = id(e), a = by[i]; if (a) return a; if (i === 'y' && bind.z === 'z') return 'z';          /* (Y and Z change places from one keyboard to the next: both swap, as long as neither has something else to do) */ if (FIRST[i] && FIRST[i] === i) return ''; if (/^([a-z]|\d|shift|tab)$/.test(i)) return i; return i === 'space' ? ' ' : String(e.key || '').toLowerCase(); }
  function index() { by = {}; for (const [k] of LIST) by[bind[k]] = k; }
  function load() { bind = {...FIRST}; called = {}; try { const S = JSON.parse(localStorage.getItem(SAVED) || '{}'); for (const [k] of LIST) if (S[k] && typeof S[k][0] === 'string' && !KEPT.test(S[k][0])) { bind[k] = S[k][0]; if (S[k][1]) called[S[k][0]] = String(S[k][1]).slice(0, 10); } } catch (e) { /* storage may be off */ } if (new Set(Object.values(bind)).size < LIST.length) bind = {...FIRST}; index(); }
  let was = null;                                      // while they're only being tried out: how it was before
  function save() { if (was) { Keys.ver++; return; } const S = {}; for (const [k] of LIST) if (bind[k] !== FIRST[k]) S[k] = [bind[k], called[bind[k]] || '']; try { localStorage.setItem(SAVED, JSON.stringify(S)); } catch (e) { /* storage may be off */ } Keys.ver++; if (Keys.onChange) Keys.onChange(); }
  const nameOf = i => called[i] || NAME[i] || (/^numpad/.test(i) ? 'NUM ' + i.slice(6).toUpperCase() : i.toUpperCase());
  const TOKEN = {TAB: 'tab', LMB: 'lmb', RMB: 'rmb'}; for (const [k] of LIST) if (k.length === 1) TOKEN[k.toUpperCase()] = k;
  const Keys = {LIST, id, of, ver: 0, onChange: null, get: k => bind[k], at: i => by[i], label: k => nameOf(bind[k] || k),
    /** can this one be given something to do? The browser keeps Ctrl and Alt for itself */
    may: i => !KEPT.test(i) && !(/^(control|alt)$/.test(i) && !global.tiki), uses: i => !!by[i],
    /** a key for an action. If it had one already the two change places, so nothing is ever left without */
    set(k, i, name) { if (!(k in FIRST) || !Keys.may(i)) return false; const o = by[i], had = bind[k]; if (o === k) return true; if (name && !NAME[i] && name.length === 1 && !/^[a-z\d]$/.test(i)) called[i] = name.toUpperCase(); if (o) bind[o] = had; bind[k] = i; index(); save(); return true; },
    draft() { if (!was) was = [{...bind}, {...called}]; }, drafted: () => !!was && LIST.some(([q]) => was[0][q] !== bind[q]), keep() { if (!was) return; was = null; save(); }, undo() { if (!was) return; [bind, called] = was; was = null; index(); Keys.ver++; },
    reset() { bind = {...FIRST}; index(); save(); }, changed: () => LIST.some(([k]) => bind[k] !== FIRST[k]),
    text: s => Keys.changed() ? String(s).split(' ').map(w => TOKEN[w] ? Keys.label(TOKEN[w]) : w).join(' ') : s,
    html: s => Keys.changed() ? s.replace(/(class="iv-key[^"]*">(?:<span>)?)([^<]+)/g, (m, a, t) => a + Keys.text(t).replace(/&/g, '&amp;').replace(/</g, '&lt;')) : s,
    /** a key goes down or up: what it meant when it went down is what it means when it comes up */
    press(e) { const k = of(e); down.set(id(e), k); return k; }, lift(e) { const i = id(e), k = down.has(i) ? down.get(i) : of(e); down.delete(i); return k; }, release() { down.clear(); held.lmb = held.rmb = false; },
    /** shoot or aim, held on a key instead of a mouse button */
    hold(k, on) { held[k] = on; }, buttons: b => (b & (BITS[bind.lmb] || 0) || held.lmb ? 1 : 0) | (b & (BITS[bind.rmb] || 0) || held.rmb ? 2 : 0),
    ptr(e) { if (e.pointerType && e.pointerType !== 'mouse' || bind.lmb === 'mouse0' && bind.rmb === 'mouse2') return e; const a = by['mouse' + e.button]; return {pointerType: e.pointerType, pointerId: e.pointerId, target: e.target, clientX: e.clientX, clientY: e.clientY, button: a === 'lmb' ? 0 : a === 'rmb' ? 2 : -1, buttons: Keys.buttons(e.buttons), preventDefault: () => e.preventDefault()}; }};
  load(); global.Keys = Keys;
})(typeof window !== 'undefined' ? window : globalThis);
