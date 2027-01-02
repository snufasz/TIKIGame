/*
 * unlocks.js — what Honor buys: eyes, things to wear, letters and typing sounds. What isn't in PRICE is free. Kept on the player's own computer (there is no account anywhere).
 *   Unlocks.price(kind, key) (0: free), has(kind, key), buy(kind, key) -> true, left() Honor still to spend, all() Honor earned ever, earn(n), own(look) -> the same look without what he hasn't got
 */
(function (global) {
  'use strict';
  const P = {}, put = (kind, n, keys) => { for (const k of keys.split(' ')) P[kind + ':' + k] = n; };
  put('eyes', 40, 'tired2 bigred bigice exclaim question gecko fish moon clover battery'); put('eyes', 70, 'anime biggold bignight dizzy tearstream notes flower bee fly squid cross target'); put('eyes', 120, 'angryred dollar pixelheart sun snow skulls radar gears triclops'); put('eyes', 200, 'diamond bleeding void lava glitch many');
  put('hat', 60, 'panda bear mouse fox wolf melon banana egg boat plunger graduate mummy sleuth'); put('hat', 100, 'dino frog shark axolotl duck burger cupcake cactus pineapple ushanka candle nest rabbitears arrow headset miner sombrero'); put('hat', 160, 'octopus crab jester wizard knight roman robot devil antlers ram mohawk mohawkg'); put('hat', 280, 'samurai cloud volcano minitiki bonecrown icecrown flames');
  put('specs', 50, 'swim cateye broken nose bigsun'); put('specs', 90, 'pixel ski hero spiral steam'); put('specs', 170, 'vr ball jewel laser');
  put('ears', 40, 'hoops dice banan brush plaster leaf'); put('ears', 90, 'elf skulls agent fins'); put('ears', 140, 'gamer');
  put('neck', 50, 'sash braces cowbell locket fishbone shells'); put('neck', 90, 'bandolier boa rainbow amulet clock camera ribs'); put('neck', 160, 'cape capetorn capeleaf'); put('neck', 260, 'capeking capenight');
  put('arms', 40, 'bangles friends mittens hurtarm medic evening'); put('arms', 80, 'flametat snaketat spikeband skullband bonearms paint tikiband'); put('arms', 150, 'robotarm glow wings');
  put('font', 60, 'creep comic ops orbit hand candy cherry racer'); put('font', 110, 'pirate west rune bungee saga gothic'); put('font', 180, 'glitch blood disco metal');
  put('sound', 40, 'harp piano gameboy zipper clock match'); put('sound', 80, 'steel ghost whale sonar geiger ice ufo'); put('sound', 140, 'bass guitar heart anvil thunder');
  const EARNED = 'tikiHonor', SPENT = 'tikiSpent', OWNED = 'tikiOwned', num = k => { try { return Math.max(0, Math.floor(+localStorage.getItem(k)) || 0); } catch (e) { return 0; } }, set = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* storage may be off */ } };
  let owned = null; const mine = () => { if (!owned) { owned = new Set(); try { const L = JSON.parse(localStorage.getItem(OWNED) || '[]'); if (Array.isArray(L)) owned = new Set(L.filter(k => P[k])); } catch (e) { /* storage may be off */ } } return owned; };
  const U = {PRICE: P, price: (kind, key) => P[kind + ':' + key] || 0, has: (kind, key) => !P[kind + ':' + key] || mine().has(kind + ':' + key), all: () => num(EARNED), left: () => Math.max(0, num(EARNED) - num(SPENT)), earn: n => { if (n > 0) set(EARNED, String(num(EARNED) + Math.floor(n))); },
    buy(kind, key) { const n = U.price(kind, key); if (U.has(kind, key)) return true; if (U.left() < n) return false; set(SPENT, String(num(SPENT) + n)); mine().add(kind + ':' + key); set(OWNED, JSON.stringify([...mine()])); return true; },
    /** some of it goes for something that isn't in the list (Points: traits.js) */
    pay(n) { if (!(n > 0) || U.left() < n) return false; set(SPENT, String(num(SPENT) + n)); return true; },
    own(q) { const o = {...q}; for (const k in o) if (typeof o[k] === 'string' && !U.has(k, o[k])) o[k] = 'none'; return o; }, forget: () => { owned = null; }};
  global.Unlocks = U;
})(typeof window !== 'undefined' ? window : globalThis);
