/*
 * music.js — the tunes (music/, made by sprites/music/theme.cpp), through the same volume as everything else but nothing done to them.
 *   Music.load(key) -> a promise      Music.play('theme' | 'intro', {loop, fade, from: seconds into it})      Music.stop(fade)      Music.on: what's playing, or ''      Music.beat()
 */
(function (global) {
  'use strict';
  const FILES = {theme: 'music/theme.mp3', intro: 'music/intro.mp3'}, BEAT = 22810 / 44100, LOOP = 160 * BEAT;          // (exactly one round of the theme: its file goes on a little further, the same as its beginning)
  const buf = {}; const coming = {}; let now = null, want = null;
  const M = {
    get on() { return now ? now.key : ''; },
    /** how many beats into it you're hearing right now (4 to a bar, 160 to a round), or -1 */
    beat() { if (!now) return -1; const c = global.Snd.ctx, t = c.currentTime - now.t0 - (c.outputLatency || c.baseLatency || 0); return t < 0 ? 0 : (t / BEAT) % 160; },
    /** starts the sound engine if it may, and gets the tunes: a promise for that one */
    load(key = 'theme') {
      const S = global.Snd; if (!S) return Promise.resolve(false); S.unlock(); if (!S.ctx) return Promise.resolve(false);
      const get = k => coming[k] || (coming[k] = fetch(FILES[k]).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => S.ctx.decodeAudioData(b)).then(b => { buf[k] = b; if (want && want[0] === k) M.play(...want); return true; }).catch(() => { delete coming[k]; return false; }));
      const p = get(key); p.then(() => { for (const k in FILES) get(k); }); return p;
    },
    play(key, o = {}) {
      const S = global.Snd, ctx = S && S.ctx; want = o.loop ? [key, o] : null; if (!ctx || !buf[key] || !S.tune || now && now.key === key) return false; M.stop(0.3, true); if (!o.loop && ctx.state !== 'running') return false;
      const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + 0.02; s.buffer = buf[key]; if (o.loop) { s.loop = true; s.loopStart = 0.6; s.loopEnd = 0.6 + LOOP; } g.gain.setValueAtTime(o.fade ? 0 : 1, t); if (o.fade) g.gain.linearRampToValueAtTime(1, t + o.fade); s.connect(g); g.connect(S.tune); s.start(t, o.from || 0); now = {key, s, g, t0: t - (o.from || 0)}; const me = now; s.onended = () => { if (now === me) now = null; }; return true;
    },
    stop(fade = 1, keep) { if (!keep) want = null; if (!now) return; const {s, g} = now, ctx = global.Snd.ctx, t = ctx.currentTime; now = null; try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade); s.stop(t + fade + 0.05); } catch (e) { /* already over */ } },
  };
  global.Music = M;
})(typeof window !== 'undefined' ? window : globalThis);
