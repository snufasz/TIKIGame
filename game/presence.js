/*
 * presence.js — what you're doing, for your Discord profile. The program around the game passes it on (desktop/discord.js); in a browser there's nobody to tell.
 *
 *   const p = Presence.create({id, on: () => true, now: () => ({...}), tell: q => {}});  p.tick();  every picture, cheap
 *   Presence.say({menu, map, time, sky, dead, out, hp, kills, t, zombies, foes, craft, carry, build, busy, inside, players, room}) -> {details, state, start, party} or null
 */
(function (global) {
  'use strict';
  const SKY = {rain: 'raining', drizzle: 'drizzle', storm: 'thunderstorm', snow: 'snowing', blizzard: 'blizzard', fog: 'fog', sand: 'sandstorm', hail: 'hail', ash: 'ash falling', acid: 'acid rain', sporerain: 'spore rain', spores: 'spores in the air', blood: 'raining blood', embers: 'embers in the air', leaves: 'windy'};
  const n = (k, one, many) => k + ' ' + (k === 1 ? one : many), mins = t => t < 60 ? 'less than a minute' : t < 3600 ? n(Math.floor(t / 60), 'minute', 'minutes') : n(Math.floor(t / 3600), 'hour', 'hours') + (t % 3600 >= 60 ? ' ' + n(Math.floor(t % 3600 / 60), 'minute', 'minutes') : '');
  function say(q) {
    if (!q) return null; if (q.menu) return {details: 'In the main menu', state: q.menu === true ? '' : q.menu};
    const sky = q.sky ? SKY[q.sky] || String(q.sky).toLowerCase() : '', details = [q.map || 'Out there', q.time, sky].filter(Boolean).join(', '), killed = q.kills > 0 ? n(q.kills, 'kill', 'kills') : ''; let s;
    if (q.dead) s = `Dead after ${mins(q.t)}` + (killed ? `, ${killed}` : ''); else {
      s = q.out ? 'Knocked out' : q.just || (q.foes > 0 ? q.foes === 1 ? 'Up against a survivor' : `Up against ${q.foes} survivors` : q.zombies >= 12 ? `Surrounded by ${q.zombies} zombies` : q.zombies > 0 ? `Fighting ${n(q.zombies, 'zombie', 'zombies')}` : q.hp < 30 ? 'Barely alive' : q.carry ? 'Carrying somebody' : q.busy ? 'Patching up' : q.craft ? 'Making things' : q.build ? 'Building' : q.inside ? 'Searching a building' : 'Exploring'); if (killed) s += ', ' + killed;
    }
    const o = {details, state: s}; if (!q.dead && q.t >= 0) o.start = Math.round((Date.now() - q.t * 1000) / 5000) * 5000; if (q.players > 0) o.party = [q.players, Math.max(q.players, q.room || 12)]; return o;
  }
  function create(A) {
    let at = 0, sent = '', killsAt = [], was = 0, held = '', heldT = 0, start = 0;
    return {
      last: null,
      tick() {
        const t = performance.now(); if (t < at) return; at = t + 1000; const q = A.on() && A.id() ? A.now() : null;
        if (q && !q.menu) {          // (a big moment is worth more than what's going on right now: shown for a while)
          if (q.kills < was) { killsAt = []; heldT = 0; } else for (let k = was; k < q.kills; k++) killsAt.push(t); was = q.kills; killsAt = killsAt.filter(e => t - e < 6000); if (killsAt.length >= 5 && !q.dead) { held = `Just took out ${killsAt.length} at once`; heldT = t + 15000; } if (t < heldT && !q.dead && !q.out) q.just = held;
          // (the clock on the profile starts again whenever its beginning changes: a few seconds more or less aren't worth that)
        } else { was = 0; killsAt = []; heldT = 0; }
        const o = say(q); if (o && o.start) { if (Math.abs(o.start - start) < 12000) o.start = start; else start = o.start; } const s = JSON.stringify(o); if (s === sent) return; sent = s; this.last = o; A.tell(o ? {id: A.id(), ...o} : null);
      },
    };
  }
  global.Presence = {say, create, SKY};
})(typeof window !== 'undefined' ? window : globalThis);
