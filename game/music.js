/*
 * music.js — the tunes (music/, made by sprites/music/theme.cpp and lose.cpp), through the same volume as everything else but nothing done to them.
 *   Music.load(key) -> a promise      Music.play('theme' | 'intro' | 'lose', {loop, fade, from: seconds into it})      Music.stop(fade)      Music.on: what's playing, or ''      Music.beat()
 */
(function (global) {
  'use strict';
  const FILES = {theme: 'music/theme.mp3', intro: 'music/intro.mp3', lose: 'music/lose.mp3', drill: 'music/drill.mp3', escape: 'music/escape.mp3', hold: 'music/hold.mp3', tense: 'music/tense.mp3', mind: 'music/mind.mp3', baszo1: 'music/baszo1.mp3', baszo2: 'music/baszo2.mp3', baszo3: 'music/baszo3.mp3', win: 'music/win.mp3'}, BEAT = 22810 / 44100, LOOP = 160 * BEAT, SLOW = 36750 / 44100;          // (exactly one round of the theme: its file goes on a little further, the same as its beginning)
  /** where each goes round: from, how long, a beat of it, how many beats a round has, where its first beat is, how loud. (lose: sprites/music/lose.cpp; two bars that come once, then round and round) */
  const ROUND = {theme: [0.6, LOOP, BEAT, 160, 0, 1.75], lose: [8 * SLOW + 5, 64 * SLOW, SLOW, 64, 8 * SLOW, 1.5], drill: [8 * 60 / 116 + 0.5, 128 * 60 / 116, 60 / 116, 128, 0, 0.95], escape: [8 * 60 / 174 + 0.5, 160 * 60 / 174, 60 / 174, 160, 0, 1], hold: [3.478261, 55.652174, 60 / 138, 128, 0, 0.95], tense: [4.8, 57.6, 0.6, 96, 0, 1.15], mind: [3.461538, 83.076923, 60 / 104, 144, 0, 0.9], baszo1: [1, 120, 60 / 128, 256, 1, 1], baszo2: [1, 120, 60 / 144, 288, 1, 1], baszo3: [1, 120, 60 / 176, 352, 1, 1], win: [1, 120, 60 / 112, 224, 1, 1.05]}          /* (drill, escape: proto/music) */;
  const buf = {}; const coming = {}; let now = null, want = null;
  const M = {
    get on() { return now ? now.key : ''; },
    /** how many beats into it you're hearing right now (4 to a bar; 160 to a round of the theme, 64 of lose), or -1 */
    beat() { if (!now) return -1; const c = global.Snd.ctx, t = c.currentTime - now.t0 - (c.outputLatency || c.baseLatency || 0); const R = ROUND[now.key] || ROUND.theme; return t < 0 ? 0 : now.key === 'theme' ? (t / BEAT) % 160 : (t - R[4]) / R[2] < 0 ? 0 : ((t - R[4]) / R[2]) % R[3]; },
    /** starts the sound engine if it may, and gets the tunes: a promise for that one */
    load(key = 'theme') {
      const S = global.Snd; if (!S) return Promise.resolve(false); S.unlock(); if (!S.ctx) return Promise.resolve(false);
      const get = k => coming[k] || (coming[k] = fetch(FILES[k]).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => S.ctx.decodeAudioData(b)).then(b => { buf[k] = b; if (want && want[0] === k) M.play(...want); return true; }).catch(() => { delete coming[k]; return false; }));
      const p = get(key); return p;
    },
    play(key, o = {}) {
      const S = global.Snd, ctx = S && S.ctx; want = o.loop ? [key, o] : null; if (!ctx || !buf[key] || !S.tune || now && now.key === key) return false; M.stop(0.3, true); if (!o.loop && ctx.state !== 'running') return false;
      const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + 0.02; s.buffer = buf[key]; const R = ROUND[key], v = R ? R[5] : 1; if (o.loop && R) { s.loop = true; s.loopStart = R[0]; s.loopEnd = R[0] + R[1]; } g.gain.setValueAtTime(o.fade ? 0 : v, t); if (o.fade) g.gain.linearRampToValueAtTime(v, t + o.fade); s.connect(g); g.connect(S.tune); s.start(t, o.from || 0); now = {key, s, g, t0: t - (o.from || 0)}; if (S.under) S.under(/^baszo/.test(key) ? 0.72 : 1); const me = now; s.onended = () => { if (now === me) now = null; }; return true;
    },
    /** quieter for a while: 1 is how loud it's meant to be */
    level(k, secs = 0.3) { if (!now) return; const v = (ROUND[now.key] ? ROUND[now.key][5] : 1) * k; if (now.lv === v) return; now.lv = v; const c = global.Snd.ctx; now.g.gain.cancelScheduledValues(c.currentTime); now.g.gain.setTargetAtTime(v, c.currentTime, secs / 3); },
    stop(fade = 1, keep) { if (!keep) want = null; if (!now) return; const {s, g} = now, ctx = global.Snd.ctx, t = ctx.currentTime; now = null; if (!keep && global.Snd.under) global.Snd.under(1); try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade); s.stop(t + fade + 0.05); } catch (e) { /* already over */ } },
  };
  global.Music = M;
})(typeof window !== 'undefined' ? window : globalThis);
