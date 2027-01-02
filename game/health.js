/*
 * health.js — what your body is going through, as plain numbers (no drawing, no input): wounds, bleeding, sprains,
 * head injuries, hunger, thirst, painkillers, and what they do to you. Runs per character, so other players can use
 * it as it is.
 *
 *   who.vit   {hp, food, water}                         0..100
 *   who.body  {head, torso, armL, armR, legL, legR}:    {hp 0..100, bleed 0..2.5, sprain 0..1, strapped, bandaged,
 *               art   0..1   a cut artery (limbs): pours, never stops by itself, only a tourniquet closes it
 *               open  0..1   an open wound nobody has seen to: this is where dirt gets in
 *               burn  0..1   doesn't heal by itself; as good a way in for an infection as a cut
 *               shrap 0..3   splinters in it: no bandage, no healing until they're out
 *               disl  0/1    out of its joint: somebody has to put it back
 *               frac  0..1   broken bone; splinted: held together, heals slowly
 *               dirt  0..1   blood and mud on the skin
 *               germ  0..1   on its way to an infection;   inf 0..1: infected (over SEVERE: antiseptic is too late)
 *               spore 0..1   fungus: takes a share of the part's health away for as long as it's there}
 *   who.anti, who.fung   seconds of antibiotics / antifungal left;   who.regrow  seconds of bone regrowth left
 *   who.conc  0..1   head injury (concussion)
 *   who.pain  seconds of painkiller left
 *
 *   Health.fresh(who)            a healthy body
 *   Health.update(who, dt, o)    time passes: bleeding, starving, healing. Returns the cause if it killed you, or null
 *   Health.effects(who)          what all of it does right now: speed, sprint, aim shake, sight ...
 *   Health.sprain(who, part, s)  Health.concuss(who, k)
 */
(function (global) {
  'use strict';
  const PARTS = ['head', 'torso', 'armL', 'armR', 'legL', 'legR'];
  const ARMS = ['armL', 'armR'], LEGS = ['legL', 'legR'];
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const H = {
    HUNGRY: 30, THIRSTY: 30,                  // below this it starts to show
    EMPTY: 12,                                // below this it starts to cost health
    STARVE: 0.22, DRY: 0.4,                   // health lost a second at zero
    BLEED: 0.55,                              // health lost a second per point of bleeding
    HEAL_FED: 0.12,                           // health back a second when fed, watered and not bleeding
    SPRAIN_TIME: 150, STRAPPED_TIME: 50,      // seconds for the worst sprain to heal, alone and strapped up
    CONC_TIME: 170,
    ART: 3.4,                                 // a cut artery bleeds like this much ordinary bleeding
    GERM: 95,                                 // seconds an open, clean wound can be left alone before it turns
    INF: 230, SEVERE: 0.34, SPREAD: 0.55,     // seconds from the first redness to the worst; past SEVERE only antibiotics help; past SPREAD it moves on
    SPORE: 800, SPORE_CAP: 45,                // seconds for the fungus to take you over; health it takes from every part by then
    FRAC_TIME: 900, SPLINT_TIME: 200,
    NEXT: {armL: ['torso'], armR: ['torso'], legL: ['torso'], legR: ['torso'], torso: ['armL', 'armR', 'legL', 'legR'], head: []},
    /** how much of a part's health it can have now */
    cap: b => 100 - H.SPORE_CAP * (b.spore || 0),
    /** can it be bandaged at all? */
    canWrap: b => !(b.shrap > 0),
    PARTS,

    part: () => ({hp: 100, bleed: 0, sprain: 0, strapped: false, bandaged: false, art: 0, open: 0, burn: 0, shrap: 0, disl: 0, frac: 0, splinted: false, dirt: 0, germ: 0, inf: 0, spore: 0}),
    fresh(who, food = 100, water = 100) {
      who.vit = {hp: 100, food, water}; who.body = {}; for (const p of PARTS) who.body[p] = H.part();
      who.conc = 0; who.pain = 0; who.regen = 0; who.rush = 0; who.cause = ''; who.anti = 0; who.fung = 0; who.regrow = 0; who.spored = 0; who.fever = 0; who.sick = 0; who.boost = {}; who.booze = 0; who.warm = 0; who.hpWas = undefined; return who;
    },
    // ---- what you made for yourself (stuff.js): boosters do one strong thing for a while, and then you pay for it. boost[k] = [seconds left, seconds of comedown after that]
    take(who, k, secs, after) { const B = who.boost || (who.boost = {}), q = B[k]; B[k] = [Math.max(secs, q ? Math.min(secs * 1.5, q[0] + secs * 0.5) : 0), after + (q && q[0] > 0 ? after * 0.5 : 0)]; },
    on: (who, k) => !!who.boost && !!who.boost[k] && who.boost[k][0] > 0, off: (who, k) => !!who.boost && !!who.boost[k] && who.boost[k][0] <= 0,
    wearOff(who, dt) { if (who.booze > 0) who.booze = Math.max(0, who.booze - dt / 170); if (who.warm > 0) who.warm -= dt; const B = who.boost; if (!B) return; for (const k in B) { const q = B[k]; if (q[0] > 0) { q[0] -= dt; if (q[0] <= 0 && k === 'lastwind') who.vit.hp = Math.min(who.vit.hp, 10); } else if ((q[1] -= dt) <= 0) delete B[k]; } },
    /** how much of a blow gets to you */
    tough: who => H.on(who, 'stonejaw') ? 0.55 : H.off(who, 'stonejaw') ? 1.25 : 1,
    /** a wound that bleeds */
    cut(b, amount) { b.bleed = Math.min(2.5, b.bleed + amount); b.open = Math.min(1, Math.max(b.open, 0.3 + amount * 0.5)); b.bandaged = false; },
    burnt(b, k) { b.burn = clamp(b.burn + k, 0, 1); },
    /** a bandage: stops ordinary bleeding and closes the wound; no use on an artery, and not possible over splinters */
    bandage(b) { if (!H.canWrap(b)) return false; b.bleed = 0; b.bandaged = true; if (b.sprain > 0.03) b.strapped = true; b.hp = Math.min(H.cap(b), b.hp + 20); return true; },
    tourniquet(b) { b.art = 0; b.bleed = 0; b.bandaged = H.canWrap(b); },
    /** seconds the worst open wound takes to close: under a bandage, or left alone */
    closing: b => b.bandaged ? 70 : 240 * (1 + 0.8 * b.dirt + (b.inf > 0 ? 1 : 0)),
    antiseptic(b) { b.dirt = 0; b.germ = 0; if (b.inf <= H.SEVERE) b.inf = 0; else b.inf = Math.max(H.SEVERE, b.inf - 0.06); },
    wash(b) { b.dirt = 0; b.germ = Math.max(0, b.germ - 0.25); },
    /** the splinters out, one part. By hand it tears */
    pluck(b, hand) { b.shrap = 0; if (hand) { H.cut(b, 0.3); b.germ = Math.min(0.95, b.germ + 0.25); b.hp = Math.max(1, b.hp - 6); } },
    /** the joint back in: sore for a while after */
    reset(b, rough) { b.disl = 0; b.sprain = Math.max(b.sprain, rough ? 0.45 : 0.3); b.strapped = false; b.hp = Math.max(1, b.hp - (rough ? 7 : 3)); },
    /** breathing them in or getting them in a cut: one part first, all of them seconds later */
    spores(who, part, k) { const b = who.body[part]; b.spore = clamp(b.spore + k, 0, 1); },
    /** the worst infection (0..1) and where */
    worst(who) { let m = 0, at = null; for (const p of PARTS) if (who.body[p].inf > m) { m = who.body[p].inf; at = p; } return [m, at]; },
    /** twist an ankle, wrench a wrist. Returns true if it's a new injury (or clearly worse) */
    sprain(who, part, s) {
      const B = who.body[part]; if (!B || part === 'head' || part === 'torso') return false;
      const was = B.sprain || 0; B.sprain = clamp(Math.max(was, s) + (was > 0 ? s * 0.25 : 0), 0, 1);
      if (B.sprain > was + 0.15) { B.strapped = false; return true; }
      return false;
    },
    concuss(who, k) { const was = who.conc || 0; who.conc = clamp(was + k * (1 - was * 0.4), 0, 1); return who.conc; },
    /** how much a sprain bothers you now: strapping it up and painkillers take the edge off */
    hurts(who, part) { const B = who.body[part]; return Math.min(1.35, (B.sprain || 0) * (B.strapped ? 0.45 : 1) + (B.disl ? 0.85 : 0) + (B.frac || 0) * (B.splinted ? 0.4 : 1.05) + (B.inf || 0) * 0.9 + Math.min(1, B.shrap || 0) * 0.3 + (B.burn || 0) * 0.4) * (who.pain > 0 ? 0.55 : 1); },
    lack: (v, from) => clamp((from - v) / from, 0, 1),

    update(who, dt, o = {}) {
      const v = who.vit, B = who.body;
      if (o.needs !== false) { const slow = o.slow || 1; const mv = global.Mods ? global.Mods.v : {food: 1, water: 1}; v.food = Math.max(0, v.food - dt / 25 * slow * mv.food * (o.food || 1)); v.water = Math.max(0, v.water - dt / 16 * slow * mv.water * (o.water || 1)); }
      if (who.regen > 0) { who.regen -= dt; v.hp = Math.min(100, v.hp + dt); for (const p of PARTS) if (H.heals(B[p])) B[p].hp = Math.min(H.cap(B[p]), B[p].hp + dt * 0.8); }
      if (who.rush > 0) who.rush -= dt; H.wearOff(who, dt);
      if (who.pain > 0) who.pain = Math.max(0, who.pain - dt);
      let bleed = 0;
      for (const p of PARTS) {
        const b = B[p];
        if (b.art > 0) bleed += b.art * H.ART;
        if (b.bleed > 0) { bleed += b.bleed; b.bleed = Math.max(b.shrap > 0 ? Math.min(b.bleed, 0.1) : 0, b.bleed - dt * 0.01); if (b.bleed === 0 && b.open > 0 && !b.bandaged) b.germ = Math.min(0.95, b.germ + 0.35 * (o.clean ? o.clean(p) : 1)); }      // stopped by itself, never covered: that's how it starts
        if (b.sprain > 0) { b.sprain = Math.max(0, b.sprain - dt / (b.strapped ? H.STRAPPED_TIME : H.SPRAIN_TIME)); if (b.sprain === 0) b.strapped = false; }
      }
      H.sicken(who, dt, o);
      // running on a bad ankle makes it worse
      if (o.sprinting) for (const p of LEGS) if (B[p].sprain > 0.08) B[p].sprain = Math.min(1, B[p].sprain + dt / (B[p].strapped ? 60 : 22));
      if (who.conc > 0) who.conc = Math.max(0, who.conc - dt / H.CONC_TIME * (who.pain > 0 ? 1.6 : 1));
      // what drains you, worst first (the worst one is what kills you)
      const drains = [[bleed * H.BLEED * (o.bleed === undefined ? 1 : o.bleed), 'bled'], [Math.max(0, who.sick - 0.45) * 0.5 + (B.head.inf >= 0.98 ? 5 : 0), 'infection'], [Math.max(0, who.spored - 0.8) * 0.8, 'spores'], [H.lack(v.water, H.EMPTY) * H.DRY, 'thirst'], [H.lack(v.food, H.EMPTY) * H.STARVE, 'hunger']];
      who.bleeding = bleed; who.drain = 0; let worst = null;
      for (const d of drains) if (d[0] > 0) { who.drain += d[0]; if (!worst || d[0] > worst[0]) worst = d; }
      if (who.drain > 0) v.hp = Math.max(0, v.hp - who.drain * dt);
      who.healing = 0;
      if (who.drain === 0 && v.food > 45 && v.water > 45 && v.hp > 0) {
        const bad = v.hp < 100 || PARTS.some(p => B[p].hp < 100);
        if (bad) { who.healing = H.HEAL_FED; v.hp = Math.min(100, v.hp + H.HEAL_FED * dt); for (const p of PARTS) if (H.heals(B[p])) B[p].hp = Math.min(H.cap(B[p]), B[p].hp + H.HEAL_FED * 1.6 * dt); }
      }
      if (v.hp <= 0 && worst) { who.cause = worst[1]; return worst[1]; }
      return null;
    },

    /** does this part get better by itself at the moment? */
    heals: b => !(b.shrap > 0) && !(b.burn > 0.08) && !(b.inf > 0.2),
    /** germs, fungus and bones: what goes on under the bandages */
    sicken(who, dt, o) {
      const B = who.body, clean = o.clean || (() => 1), anti = who.anti > 0, fung = who.fung > 0; if (anti) who.anti -= dt; if (fung) who.fung -= dt; if (who.regrow > 0) who.regrow -= dt;
      let top = 0, bad = 0, headLast = true;
      for (const p of PARTS) if (p !== 'head' && B[p].inf < 0.12) headLast = false;                      // (the head is always the last to go)
      for (const p of PARTS) {
        const b = B[p], cl = clean(p);
        // wounds close by themselves once they've stopped bleeding: soon under a bandage, slowly bare, slower still when dirty or infected
        if (b.open > 0 && b.bleed <= 0 && !(b.shrap > 0)) { b.open = Math.max(0, b.open - dt / H.closing(b)); if (b.open === 0) b.bandaged = false; }
        // left open, burnt or full of splinters, and the dirtier the faster
        const way = (b.bandaged ? 0.12 : 1) * b.open + b.burn * 0.9 + (b.shrap > 0 ? 0.8 : 0);
        if (who.spored > 0.5 && !anti && !b.inf && Math.random() < dt * (who.spored - 0.35) / 75) b.germ = 1;       // (the fungus opens the door to anything, anywhere)
        if (anti || way <= 0.02) b.germ = Math.max(0, b.germ - dt / (anti ? 12 : 90)); else if (!b.inf) b.germ += dt / H.GERM * way * (0.55 + 1.9 * b.dirt) * cl;
        if (b.germ >= 1) { b.germ = 0; const t = p === 'head' && !headLast ? 'torso' : p; B[t].inf = Math.max(B[t].inf, 0.05); }
        if (b.inf > 0) {
          if (anti) b.inf = Math.max(0, b.inf - dt / 55); else b.inf = Math.min(1, b.inf + dt / H.INF * (0.8 + 0.6 * b.dirt) * (0.6 + 0.4 * cl));
          if (b.inf > 0.3) b.hp = Math.max(4, b.hp - dt * 0.35 * b.inf);
          if (b.inf > H.SPREAD && !anti) { b.creep = (b.creep || 0) + dt * (b.inf - 0.3); if (b.creep > 14) { b.creep = 0; let L = H.NEXT[p].filter(q => !B[q].inf); if (!L.length && p === 'torso' && headLast && !B.head.inf) L = ['head']; if (L.length) B[L[(Math.random() * L.length) | 0]].inf = 0.06; } }
        }
        // the fungus is in the blood: once it's in one part it's in all of them
        if (fung || anti) b.spore = Math.max(0, b.spore - dt / (fung ? 16 : 60));
        else if (b.spore > 0) b.spore = Math.min(1, b.spore + dt / H.SPORE);
        if (b.hp > H.cap(b)) b.hp = Math.max(H.cap(b), b.hp - dt * 12);
        if (b.dirt > 0) b.dirt = Math.max(0, b.dirt - dt / 400);
        if (b.frac > 0) { if (who.regrow > 0) b.frac = Math.max(0, b.frac - dt / 11); else b.frac = Math.max(0, b.frac - dt / (b.splinted ? H.SPLINT_TIME : H.FRAC_TIME)); if (b.frac === 0) b.splinted = false; }
        if (b.inf > top) top = b.inf; bad += b.inf * (p === 'torso' ? 1.3 : p === 'head' ? 2 : 0.5);
      }
      let sp = 0; for (const p of PARTS) sp = Math.max(sp, B[p].spore); who.spored = sp;
      if (sp > 0.04 && !fung) for (const p of PARTS) if (B[p].spore < sp) B[p].spore = Math.min(sp, B[p].spore + dt * 0.3);
      who.fever = Math.min(1, Math.max(top * 0.8, bad * 0.55)); who.sick = Math.max(B.head.inf, Math.min(1, bad * 0.4));
    },

    /** everything that's wrong with you, as multipliers and amounts */
    effects(who) {
      const v = who.vit, B = who.body, calm = who.pain > 0 ? 0.5 : 1;
      const legs = H.hurts(who, 'legL') + H.hurts(who, 'legR'), arms = H.hurts(who, 'armL') + H.hurts(who, 'armR');
      const weakLeg = LEGS.reduce((n, p) => n + H.lack(B[p].hp, 40), 0) * calm, weakArm = ARMS.reduce((n, p) => n + H.lack(B[p].hp, 40), 0) * calm;
      const low = H.lack(v.hp, 55), hungry = H.lack(v.food, H.HUNGRY), dry = H.lack(v.water, H.THIRSTY), conc = who.conc * (who.pain > 0 ? 0.75 : 1);
      const E = {
        legs, arms, low, hungry, dry, conc, fever: who.fever * (who.pain > 0 ? 0.75 : 1), spored: who.spored,
        speed: clamp(1 - Math.min(0.42, legs * 0.3) - Math.min(0.2, weakLeg * 0.14) - hungry * 0.08 - dry * 0.1 - H.lack(v.hp, 25) * 0.1 - conc * 0.08 - who.fever * 0.12, 0.36, 1),
        sprint: clamp(1 - Math.min(0.5, legs * 0.42) - hungry * 0.08 - dry * 0.1 - who.fever * 0.12, 0.42, 1),
        shake: Math.min(0.15, who.fever * 0.03 + arms * 0.055 + weakArm * 0.03 + conc * 0.035 + low * 0.018 + dry * 0.012 + hungry * 0.01),      // radians the aim wanders
        shove: clamp(1 - arms * 0.3 - weakArm * 0.12, 0.45, 1),
        limp: Math.min(1, legs * 0.9 + weakLeg * 0.4),
        // -1..1: which leg is the bad one (limps on that step)
        side: (H.hurts(who, 'legL') + H.lack(B.legL.hp, 40) * 0.5) >= (H.hurts(who, 'legR') + H.lack(B.legR.hp, 40) * 0.5) ? -1 : 1,
      };
      const on = k => H.on(who, k), off = k => H.off(who, k), z = who.booze || 0; E.aim = (on('hawkeye') ? 0.5 : off('hawkeye') ? 1.4 : 1) * (1 + z * 0.6); E.arm = on('oxblood') ? 1.6 : off('oxblood') ? 0.72 : 1; E.dash = on('redrush');
      if (on('redrush')) { E.speed = Math.max(E.speed, 0.8) * 1.22; E.sprint = Math.max(E.sprint, 0.9); } else if (off('redrush')) E.speed *= 0.8; if (off('lastwind')) E.speed *= 0.82; if (on('lastwind')) E.speed = Math.max(E.speed, 0.95); if (off('nightdrops')) E.conc = Math.min(1, E.conc + 0.35); E.shake = E.shake * (on('hawkeye') ? 0.3 : 1) + (off('hawkeye') ? 0.03 : 0) + z * 0.035;
      return E;
    },
    /** the same in a few short words: [text, bad?] */
    describe(who, E = H.effects(who)) {
      const out = [], pc = k => Math.round((1 - k) * 100) + '%';
      if (who.drain > 0.005) out.push(['Health -' + who.drain.toFixed(who.drain < 0.1 ? 2 : 1) + '/s', true]);
      if (E.speed < 0.985) out.push(['Speed -' + pc(E.speed), true]);
      if (E.shake > 0.004) out.push([E.shake > 0.05 ? 'Aim very shaky' : 'Aim shaky', true]);
      if (E.arms > 0.05) out.push(['Swings slower, weaker', true]);
      if (E.shove < 0.97) out.push(['Shove -' + pc(E.shove), true]);
      if (E.conc > 0.04) out.push(['Sight dimmed', true]);
      if (E.fever > 0.1) out.push([E.fever > 0.55 ? 'High fever' : 'Fever', true]);
      if (E.spored > 0.05) out.push(['Limb health -' + Math.round(H.SPORE_CAP * E.spored) + '%', true]);
      if (who.healing > 0 || who.regen > 0) out.push(['Healing', false]);
      if (who.pain > 0) out.push(['Painkillers ' + Math.ceil(who.pain / 5) * 5 + 's', false]);
      if (who.anti > 0) out.push(['Antibiotics ' + Math.ceil(who.anti / 5) * 5 + 's', false]);
      if (who.fung > 0) out.push(['Antifungal ' + Math.ceil(who.fung / 5) * 5 + 's', false]);
      if (who.regrow > 0) out.push(['Bones growing back', false]); const BN = {redrush: 'Red Rush', stonejaw: 'Stonejaw', hawkeye: 'Hawkeye', oxblood: 'Oxblood', nightdrops: 'Night drops', lastwind: 'Last Wind'}; for (const k in who.boost || {}) { const q = who.boost[k]; out.push(q[0] > 0 ? [BN[k] + ' ' + Math.ceil(q[0]) + 's', false] : [BN[k] + ' worn off ' + Math.ceil(q[1]) + 's', true]); } if (who.booze > 0.05) out.push([who.booze > 0.9 ? 'Very drunk' : who.booze > 0.45 ? 'Drunk' : 'Tipsy', true]); if (who.warm > 0) out.push(['Warm inside', false]);
      return out;
    },
  };
  global.Health = H;
})(typeof window !== 'undefined' ? window : globalThis);
