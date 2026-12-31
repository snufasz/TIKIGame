/*
 * voice.js — voice chat you hear by distance. Your microphone, cleaned up (voicedsp.js), comes out of whoever is speaking,
 * and gets to your ears the way every other sound does (Snd.live: distance, walls, the way round through a doorway, the
 * ring of the room, your ears after a blast, under water while you're out cold).
 *
 * With other players (C.linked) yours goes to them as Opus over the network, and theirs comes out of their mouths. Alone, the fake player says what you say.
 *
 *   walkie   in your hand while you speak: everybody else who has one on them hears you, however far. Yours plays what
 *            others send from anywhere in your bags. One lying on the ground plays it too, for whoever is near. It picks up everything
 *            round it, not only the voice: shots, steps, zombies (Snd.taps), with the microphone on or off.
 *   always   nothing waits for you to be loud enough: while the microphone is open, all of it goes out. Only the icon and the ears of
 *            zombies and enemies depend on whether somebody is speaking
 *   muted    by you (B, the button, voice mute), and nobody who is dead or unconscious can speak, whatever their microphone picks up
 *   heard    C.noise(who, x, y, how far, by radio) a few times a second while somebody speaks: for zombies and enemies
 */
(function (global) {
  'use strict';
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, KEY = 'tikiVoice';
  // a "microphone" that is really what comes out of the loudspeakers, as Windows calls it in the languages it speaks here. Some computers have it as their default
  const LOOP = /stereo ?mi[xk]|stereomix|sztere\u00f3 kever|\u0441\u0442\u0435\u0440\u0435\u043e ?-?\u043c\u0438\u043a\u0448|\u0441\u0442\u0435\u0440\u0435\u043e ?-?\u043c\u0456\u043a\u0448|mixage st|mezcla est|missaggio st|mixagem est|miks stereo|smiksowany|what (yo)?u hear|wave ?out|loopback|monitor of|rec\. ?playback/i, MICLIKE = /mic|mik|headset|\u043c\u0438\u043a|\u043c\u0456\u043a|\u0433\u0430\u0440\u043d\u0438\u0442/i;
  const LOUD = 3.4, MOST = 500;          // how far up the volume of the voices goes, in percent
  // a small loudspeaker, the dots of the picture in rows (# white, . black edge)
  const ICON = ['...##....', '..###..#.', '#####.#.#', '#####..##', '#####..##', '#####.#.#', '..###..#.', '...##....'];
  const NOICON = ['...##....', '..###....', '#####.#.#', '#####..#.', '#####..#.', '#####.#.#', '..###....', '...##....'];
  function icon(off) {
    let d = '', o = ''; (off ? NOICON : ICON).forEach((r, y) => [...r].forEach((c, x) => { if (c !== '#') return; d += `M${x + 1} ${y + 1}h1v1h-1z`; o += `M${x} ${y + 1}h3v1h-3zM${x + 1} ${y}h1v3h-1z`; }));
    return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="11" height="10" viewBox="0 0 11 10" shape-rendering="crispEdges"><path fill="#000" d="${o}"/><path fill="${off ? '#ff6a5a' : '#fff'}" d="${d}"/></svg>`)}")`;
  }

  /** C: {Snd, me(), echo() the fake player, folk(), items() on the ground, has(w) a walkie anywhere on him, holds(w) in his hand, out(w) dead or unconscious, noise(w, x, y, r, radio), away()} */
  function create(C) {
    const Snd = C.Snd, set = {on: false, mic: '', out: '', mode: 'open', nr: true, echo: true, mute: false, vol: 100}; try { Object.assign(set, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* storage may be off */ } if (!(set.ver >= 2)) { set.ver = 2; set.echo = true; }          // (what comes out of your speakers doesn't go back to the others: on for everybody once, off again if you like)
    set.vol = Math.max(0, Math.min(MOST, Number.isFinite(+set.vol) ? Math.round(+set.vol) : 100)); if (Snd && Snd.vocal) Snd.vocal(set.vol);
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch (e) { /* storage may be off */ } };
    let stream = null, src = null, dsp = null, soft = null, slow = null, feed = null, run = 0, state = 'off', why = '', key = false, sim = null, dev = {mic: [], out: []}, now = 0, posT = 0, noiseT = 0, hadT = 0, hissT = 0, bangT = 0;
    /** the voice of somebody who came back: what the microphone hears goes out a good deal deeper. Two short delays that keep growing (that lowers it) and take turns, so that the jump back is never heard */
    let low = null, deepOn = false; function sink(on) {
      deepOn = on; if (!dsp || !feed) return; if (low) { try { dsp.disconnect(low.inn); low.end(); } catch (e) { /* gone already */ } low = null; } try { dsp.disconnect(feed); } catch (e) { /* it wasn't */ } if (!on) { dsp.connect(feed); return; }
      const ctx = Snd.ctx, K = 0.7, W = 0.085, T2 = W / (1 - K), n = Math.round(T2 * ctx.sampleRate), ramp = ctx.createBuffer(1, n, ctx.sampleRate), fade = ctx.createBuffer(1, n, ctx.sampleRate), r = ramp.getChannelData(0), f = fade.getChannelData(0); for (let i = 0; i < n; i++) { r[i] = W * i / n; f[i] = Math.sin(Math.PI * i / n) ** 2; }
      const inn = ctx.createGain(), out = ctx.createGain(), body = ctx.createBiquadFilter(), L = []; body.type = 'lowshelf'; body.frequency.value = 220; body.gain.value = 5; out.gain.value = 1.15; for (const k of [0, 0.5]) { const d = ctx.createDelay(0.2), g = ctx.createGain(), a = ctx.createBufferSource(), b = ctx.createBufferSource(); d.delayTime.value = 0.001; g.gain.value = 0; a.buffer = ramp; b.buffer = fade; a.loop = b.loop = true; a.connect(d.delayTime); b.connect(g.gain); inn.connect(d); d.connect(g); g.connect(body); const t = ctx.currentTime + 0.05; a.start(t, k * T2); b.start(t, k * T2); L.push(a, b, d, g); } body.connect(out);
      dsp.connect(inn); out.connect(feed); low = {inn, end() { for (const x of L) { if (x.stop) x.stop(); x.disconnect(); } inn.disconnect(); body.disconnect(); out.disconnect(); }};
    }
    const heard = {speaking: false, loud: 0, level: 0}, mouths = new Map(), radios = new Map(), tx = new Map(), chains = new Map(), wires = new Map(), has = new Set(); let said0 = '', quietT = 0, againT = -99, was = '', grab = null, enc = null, lineW = null, lineOK = false, outN = 0, pingT = 0, pongAt = 0, statT = 0, onChange = () => {};
    const tell = (s, w = '') => { state = s; why = w; onChange(); };

    // ---------------------------------------------------------------- a thread of its own for what goes over the network (voiceline.js). Where that can't be had, wire() and said() do it here
    function line() {
      if (lineW !== null) return lineW; lineW = false; try {
        if (!C.lineSrc || typeof Worker === 'undefined' || typeof AudioWorkletNode === 'undefined' || !global.AudioEncoder) return false; const w = new Worker(C.lineSrc); w.onerror = e => { if (e && e.preventDefault) e.preventDefault(); if (lineOK) return; lineW = false; };          /* (once it runs, one mistake in there is one mistake. It was given up for that: it went on sending, and nobody new was heard any more) */
        w.onmessage = e => { const m = e.data; if (m.ready !== undefined) { lineOK = m.ready; pongAt = now; if (!m.ready) { w.terminate(); lineW = false; } } else if (m.pong) { pongAt = now; if (C.voiced && C.linked()) C.voiced(m.got); } else if (m.oops) { if (C.oops) C.oops(m.oops); } else if (m.says) heardFrom(...m.says); else if (m.out && C.linked()) C.sendRaw(m.out); }; lineW = w;
      } catch (e) { lineW = false; } return lineW;
    }
    /** somebody speaks: he gets a place to come out of (his voice goes there without coming by here) */
    function heardFrom(id, speaking, loud, has1) {
      const ctx = Snd.ctx, w = C.person && C.person(id); if (!ctx || !w || !ctx.voiceMod) { if (ctx && !ctx.voiceMod && ctx.audioWorklet) mods(ctx).catch(() => {}); return; } if (!ctx.lineMod && !ctx.lineAsk) mods(ctx); let q = wires.get(w); if (q && (q.id !== id || q.out && (q.broken || has1 !== q.k && now - q.at > 0.6))) { drop(w, q); q = null; }          /* (his voice has nowhere to come out: a new outlet) */
      if (!q) { if (!ctx.lineMod) return; try { const node = ctx.createGain(), out = new AudioWorkletNode(ctx, 'voice-out', {numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1]}), c = new MessageChannel(); out.connect(node); out.port.postMessage({port: c.port1}, [c.port1]); const k = ++outN; lineW.postMessage({who: id, port: c.port2, k}, [c.port2]); q = {id, k, at: now, mute: 0, node, out, hold: new Map(), speaking: false, loud: 0, until: 0}; const mine = q; out.onprocessorerror = () => { mine.broken = true; }; out.port.onmessage = e => { mine.mute = e.data && e.data.all > 0 ? 0 : mine.mute + 1; if (mine.mute >= 3) mine.broken = true; mine.asked = 0; }; wires.set(w, q); } catch (e) { return; } } q.speaking = speaking; q.loud = loud; q.until = now + 0.3;
    }
    function drop(w, q) { if (q.out) { try { q.out.port.postMessage('stop'); q.out.disconnect(); } catch (e) { /* gone */ } if (lineW) lineW.postMessage({gone: q.id, k: q.k}); } else try { q.dec.close(); } catch (e) { /* it is */ } q.node.disconnect(); wires.delete(w); }
    function mods(ctx) { if (!ctx.voiceMod) { ctx.voiceMod = ctx.audioWorklet.addModule('voicedsp.js'); } if (C.lineSrc && !ctx.lineAsk) { ctx.lineAsk = ctx.audioWorklet.addModule(C.lineSrc).then(() => { ctx.lineMod = true; }, () => { ctx.lineMod = false; setTimeout(() => { ctx.lineAsk = null; }, 4000); }); } return ctx.voiceMod; }
    // ---------------------------------------------------------------- the microphone
    async function devices() { try { const L = await navigator.mediaDevices.enumerateDevices(); dev = {mic: L.filter(d => d.kind === 'audioinput' && d.deviceId), out: L.filter(d => d.kind === 'audiooutput' && d.deviceId)}; } catch (e) { dev = {mic: [], out: []}; } onChange(); }
    /** the computer's own choice of microphone, as far as it says */
    const usual = () => { const d = dev.mic.find(q => q.deviceId === 'default'); return d ? d.label + d.groupId : dev.mic.map(q => q.deviceId).join(); };
    function stop(s = 'off', w = '') {
      run++; if (stream) for (const t of stream.getTracks()) { t.onended = t.onmute = null; t.stop(); } if (dsp && dsp.port) try { dsp.port.postMessage('stop'); } catch (e) {} if (grab) { if (grab.port) try { grab.port.postMessage('stop'); } catch (e) {} } if (enc) try { enc.close(); } catch (e) {} for (const n of [src, dsp, feed, grab]) if (n) try { n.disconnect(); } catch (e) {}
      stream = src = dsp = soft = feed = grab = enc = null; for (const [w, h] of mouths) if (!h.wire) { Snd.hush(h.live); mouths.delete(w); } for (const c of chains.values()) if (c.fed && !c.wire) c.fed = null; heard.speaking = false; heard.loud = heard.level = 0; tell(s, w);
    }
    async function start() {
      if (state === 'asking') return; stop('asking'); const me = ++run; Snd.unlock(); const ctx = Snd.ctx;
      if (!ctx || !global.navigator || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return tell('no', 'There is no microphone access here.');
      const want = id => navigator.mediaDevices.getUserMedia({audio: Object.assign({echoCancellation: !!set.echo, noiseSuppression: false, autoGainControl: false, channelCount: 1}, id ? {deviceId: {exact: id}} : {})}); let s = null;
      try { try { s = await want(set.mic); } catch (e) { if (!set.mic || !/Overconstrained|NotFound/.test(e.name)) throw e; s = await want(''); } }
      catch (e) { if (me !== run) return; return tell('no', /NotAllowed|Security/.test(e.name) ? 'The microphone wasn\u2019t allowed.' : /NotFound|Overconstrained/.test(e.name) ? 'No microphone found.' : /NotReadable|Abort/.test(e.name) ? 'Another program is using the microphone.' : 'The microphone didn\u2019t start.'); }
      if (me !== run) { for (const t of s.getTracks()) t.stop(); return; }
      // what comes out of the loudspeakers is no microphone: if that's the computer's default, take a real one
      const name = () => (s.getAudioTracks()[0] || {}).label || ''; let note = ''; const chosen = set.mic && (s.getAudioTracks()[0].getSettings() || {}).deviceId === set.mic;
      if (LOOP.test(name())) {
        const bad = name().replace(/^(default|communications) - /i, ''); if (chosen) note = `\u201c${bad}\u201d records what you hear, not your voice: choose another one`; else {
          let L = []; try { L = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default' && !LOOP.test(d.label)); } catch (e) { /* none, then */ } const rank = d => d.deviceId === 'communications' ? 0 : MICLIKE.test(d.label) ? 1 : 2; let got = null; for (const d of L.sort((a, b) => rank(a) - rank(b))) { try { got = await want(d.deviceId); break; } catch (e) { /* the next one */ } }
          if (me !== run) { for (const t of [...s.getTracks(), ...(got ? got.getTracks() : [])]) t.stop(); return; } if (got) { for (const t of s.getTracks()) t.stop(); s = got; note = `Your computer\u2019s default is \u201c${bad}\u201d, which records what you hear. Using \u201c${name().replace(/^(default|communications) - /i, '')}\u201d instead`; } else note = `\u201c${bad}\u201d records what you hear, not your voice, and there is no other microphone`;
        }
      }
      stream = s; said0 = note; quietT = 0; for (const t of s.getTracks()) { t.onended = () => stop('no', 'The microphone was unplugged.'); t.onmute = () => setTimeout(() => { if (stream === s && t.muted && now - againT > 10) { againT = now; start(); } }, 1500); }          // (nothing comes any more, though it's still there: another program took it, or its format was changed. Once more from the beginning)
      try {
        src = ctx.createMediaStreamSource(s);
        try { await mods(ctx); if (me !== run) return; dsp = new AudioWorkletNode(ctx, 'voice-dsp', {numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 1, channelCountMode: 'explicit'}); dsp.port.onmessage = e => { [heard.speaking, heard.loud, heard.level] = e.data; }; dsp.port.postMessage({nr: set.nr}); }
        catch (e) { if (me !== run) return; ctx.voiceMod = null; soft = new global.VoiceDSP(ctx.sampleRate); soft.nr = set.nr; dsp = ctx.createScriptProcessor(512, 1, 1); dsp.onaudioprocess = q => { const o = q.outputBuffer.getChannelData(0); soft.run(q.inputBuffer.getChannelData(0), o); if (slow) slow(o); heard.speaking = soft.speaking; heard.loud = soft.loud; heard.level = soft.level; }; }
        feed = ctx.createGain(); feed.gain.value = 0; src.connect(dsp); dsp.connect(feed); low = null; if (deepOn) sink(true); const still = ctx.createGain(); still.gain.value = 0; feed.connect(still); wire(ctx, still); still.connect(ctx.destination);           // (it only runs if it leads somewhere)
      } catch (e) { return stop('no', 'The microphone didn\u2019t start.'); }
      tell('on', said0); setOut(set.out, true); await devices(); if (me === run) was = usual();
    }
    // ---------------------------------------------------------------- over the network: Opus, twenty milliseconds at a time, two to a packet, and the two before them once more, so that a lost packet costs nothing.
    // Packet: number of its first piece (2 bytes), how many are new | how many old ones << 2, then each with its length (2 bytes) in front, old ones first
    function wire(ctx, still) {
      slow = null; if (!C.send || !global.AudioEncoder) return; if (soft) {          // (no sound thread for it: cut up here)
        if (!line()) return; const c = new MessageChannel(), n = Math.round(ctx.sampleRate / 50); lineW.postMessage({mic: c.port2}, [c.port2]); let b = new Float32Array(n), k = 0; slow = o => { const g = feed && feed.want ? 1 : 0; for (let i = 0; i < o.length; i++) { b[k++] = o[i] * g; if (k === n) { c.port1.postMessage(b, [b.buffer]); b = new Float32Array(n); k = 0; } } }; grab = {disconnect() { slow = null; c.port1.close(); }}; return;
      }
      if (!dsp.port) return; try {
        if (line()) { grab = new AudioWorkletNode(ctx, 'voice-grab', {numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit'}); const c = new MessageChannel(); grab.port.postMessage({port: c.port1}, [c.port1]); lineW.postMessage({mic: c.port2}, [c.port2]); feed.connect(grab); grab.connect(still); return; }
        let t = 0, old = [], cur = [], n0 = 0, oldN = -9; const order = [], put = (n, b) => {
          if (cur.length && n !== n0 + cur.length) cur = []; if (!cur.length) n0 = n; cur.push(b); if (cur.length < 2) return; if (oldN + old.length !== n0) old = []; const L = [...old, ...cur], o = new Uint8Array(3 + L.reduce((a, q) => a + q.length + 2, 0)); o[0] = n0 >> 8 & 255; o[1] = n0 & 255; o[2] = cur.length | old.length << 2; let at = 3; for (const q of L) { o[at] = q.length >> 8; o[at + 1] = q.length & 255; o.set(q, at + 2); at += q.length + 2; }
          C.send(o, heard.speaking, heard.loud); old = cur; oldN = n0; cur = [];
        };
        enc = new AudioEncoder({error: () => { enc = null; }, output: c => { const b = new Uint8Array(c.byteLength); c.copyTo(b); put(order.length ? order.shift() : t, b); }}); enc.configure({codec: 'opus', sampleRate: 48000, numberOfChannels: 1, bitrate: 26000, opus: {application: 'voip', frameDuration: 20000}});
        grab = new AudioWorkletNode(ctx, 'voice-grab', {numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit'}); feed.connect(grab); grab.connect(still);
        grab.port.onmessage = e => { t++; if (!enc || enc.state !== 'configured' || !feed || !feed.want || !C.linked() || enc.encodeQueueSize > 25) return; let d = e.data; if (d.length !== 960) { const o = new Float32Array(960), k = d.length / 960; for (let i = 0; i < 960; i++) { const x = i * k, j = Math.floor(x), f = x - j; o[i] = d[j] * (1 - f) + (d[Math.min(d.length - 1, j + 1)]) * f; } d = o; } const a = new AudioData({format: 'f32', sampleRate: 48000, numberOfFrames: 960, numberOfChannels: 1, timestamp: t * 20000, data: d}); order.push(t); enc.encode(a); a.close(); };          /* (t counts the time gone by, sent or not) */
      } catch (e) { enc = null; }
    }
    /** a packet of what somebody else says. Every piece has its place in time (q.t0 + n x 20 ms). If pieces come too late, because the line, his computer or yours held them up, everything after them is played that much later:
     *  so the wait is as long as the worst hold-up of the last dozen seconds and a hair, no more. When it could be shorter, pieces are left out until it is: quiet ones (between words nobody misses 20 ms),
     *  and if he never pauses, now and then a loud one */
    function said(w, bytes, speaking, loud) {
      const ctx = Snd.ctx; if (!ctx || !global.AudioDecoder || bytes.length < 3) return; if (line() && C.idOf) { mods(ctx); const o = new Uint8Array(bytes.length + 4); o[0] = 4; o[1] = C.idOf(w); o[2] = speaking ? 1 : 0; o[3] = Math.round(loud * 255); o.set(bytes, 4); lineW.postMessage({in: o.buffer}, [o.buffer]); return; } let q = wires.get(w);
      if (!q) { q = {node: ctx.createGain(), n: -1, t0: null, hold: new Map(), top: -1, often: 0, order: [], done: -1, win: [], avg: 0, cutT: 0, cut: false, late: 0, lateT: -99, lost: 0, speaking: false, loud: 0, until: 0}; q.dec = new AudioDecoder({error: () => { wires.delete(w); }, output: a => heardPiece(ctx, q, a)}); q.dec.configure({codec: 'opus', sampleRate: 48000, numberOfChannels: 1}); wires.set(w, q); }
      q.speaking = speaking; q.loud = loud; q.until = now + 0.3; if (q.dec.state !== 'configured') return; const fresh = bytes[2] & 3, old = bytes[2] >> 2 & 3, first = bytes[0] << 8 | bytes[1]; let n = q.n < 0 ? first : q.n + ((first - q.n) << 16 >> 16), at = 3; if (q.n >= 0 && (n < q.n - 60 || n > q.n + 3000)) { q.n = q.top = q.done = -1; q.t0 = null; q.hold.clear(); }          // (he started again)
      n -= old; for (let k = 0; k < old + fresh; k++, n++) { const l = bytes[at] << 8 | bytes[at + 1], b = bytes.subarray(at + 2, at + 2 + l); at += 2 + l; if (n <= q.n || q.n < 0 && k < old || !b.length || q.hold.has(n)) continue; if (q.n < 0) q.n = n - 1; q.hold.set(n, b); if (n > q.top || q.top - n > 200) q.top = n; } onward(ctx, q);
    }
    /** give the decoder what's there, in order. If one is missing and there's still time, wait for it: it may only have been overtaken */
    function onward(ctx, q) {
      while (q.hold.size) { const n = q.n + 1, b = q.hold.get(n); if (!b) { if (q.t0 !== null && q.top - n < 50 && q.t0 + n * 0.02 - ctx.currentTime > 0.045) return; q.n = n; if (q.top < n) { q.hold.clear(); return; } continue; } if (q.dec.state !== 'configured') return; q.hold.delete(n); q.n = n; q.order.push(n); q.dec.decode(new EncodedAudioChunk({type: 'key', timestamp: n * 20000, duration: 20000, data: b})); }
    }
    function heardPiece(ctx, q, a) {
      const len = a.numberOfFrames, b = ctx.createBuffer(1, len, a.sampleRate), d = b.getChannelData(0), n = q.order.shift(), t = ctx.currentTime; a.copyTo(d, {planeIndex: 0, format: 'f32-planar'}); a.close(); if (n === undefined) return; if (ctx.state !== 'running') { q.t0 = null; return; }
      const play = (buf, when, g) => { const s = ctx.createBufferSource(); s.buffer = buf; let o = q.node; if (g !== undefined) { o = ctx.createGain(); o.gain.value = g; o.connect(q.node); } s.connect(o); s.start(when); s.onended = () => { s.disconnect(); if (o !== q.node) o.disconnect(); }; }, soft = () => { for (let i = 0; i < 144 && i < len; i++) d[i] *= i / 144; };
      if (q.t0 === null || q.t0 + n * 0.02 - t > 0.7) { q.t0 = t + 0.05 - n * 0.02; q.win.length = 0; soft(); }
      const W = q.win, sec = Math.floor(t), off = t - n * 0.02; if (W.length && W[W.length - 1][0] === sec) W[W.length - 1][1] = Math.max(W[W.length - 1][1], off); else { W.push([sec, off]); while (W[0][0] < sec - 12) W.shift(); }          // (how late the latest piece of each second was)
      let room = q.t0 + n * 0.02 - t; if (room < 0.004) { q.often = t - q.lateT < 4 ? Math.min(5, q.often + 1) : 0; q.lateT = t; const to = 0.02 + 0.012 * q.often; q.t0 += to - room; room = to; q.late++; soft(); }          /* (again and again: a bit more to spare each time) */
      let e2 = 0; for (let i = 0; i < len; i += 4) e2 += d[i] * d[i]; e2 = Math.sqrt(e2 * 4 / len); const quiet = !q.speaking || e2 < q.avg * 0.35; q.avg += (e2 - q.avg) * (e2 > q.avg ? 0.2 : 0.01);
      let worst = -1e9; for (const [, v] of W) if (v > worst) worst = v; const spare = q.t0 - worst - 0.02 - 0.012 * (t - q.lateT < 12 ? q.often : 0); if (q.cut) { q.cut = false; soft(); }
      if (spare > 0.02 && t - q.cutT > (quiet ? 0.08 : 0.35) && (quiet || spare > 0.05)) { q.cutT = t; q.cut = true; q.t0 -= 0.02; q.done = n; q.last = b; return; }
      const gone = q.done < 0 ? 0 : n - q.done - 1; if (gone > 0) { q.lost += gone; if (gone < 4 && q.last) for (let k = 1; k <= gone; k++) { const when = q.t0 + (n - gone + k - 1) * 0.02; if (when > t) play(q.last, when, Math.pow(0.6, k)); } else soft(); }          // (nothing of it came: the last piece again, fading)
      play(b, q.t0 + n * 0.02); q.last = b; q.done = n;
    }
    /** which loudspeakers or headphones the game plays through */
    async function setOut(id, quiet) { const ctx = Snd.ctx; if (!ctx || !ctx.setSinkId) return false; if (quiet && !id) return true; try { await ctx.setSinkId(id); set.out = id; if (!quiet) save(); return true; } catch (e) { if (!quiet) why = said0 = 'That output didn\u2019t work.'; set.out = ''; onChange(); return false; } }

    // ---------------------------------------------------------------- the radio: a narrow, driven sound with a breath of hiss
    function makeRadio() {
      const ctx = Snd.ctx, inn = ctx.createGain(), hp = ctx.createBiquadFilter(), hp2 = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), mid = ctx.createBiquadFilter(), sh = ctx.createWaveShaper(), out = ctx.createGain(), hiss = ctx.createGain(); inn.gain.value = 0; hiss.gain.value = 0;
      for (const f of [hp, hp2]) { f.type = 'highpass'; f.frequency.value = 480; } lp.type = 'lowpass'; lp.frequency.value = 2700; lp.Q.value = 0.9; mid.type = 'peaking'; mid.frequency.value = 1500; mid.gain.value = 6; mid.Q.value = 0.8;
      const c = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; c[i] = Math.round(Math.tanh(x * 5) * 40) / 40 * 0.62; } sh.curve = c;
      const n = ctx.sampleRate * 2, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let k = 0; for (let i = 0; i < n; i++) { k = Math.max(0, k * 0.99 - 0.0001); if (Math.random() < 0.0001) k = 1; d[i] = (Math.random() * 2 - 1) * (0.5 + k); } const noise = ctx.createBufferSource(); noise.buffer = b; noise.loop = true;
      inn.connect(hp); hp.connect(hp2); hp2.connect(mid); mid.connect(sh); noise.connect(hiss); hiss.connect(sh); sh.connect(lp); lp.connect(out); noise.start();
      return {inn, out, hiss, end() { noise.stop(); for (const x of [inn, hp, hp2, mid, sh, noise, hiss, lp, out]) x.disconnect(); }};
    }
    const FX = {radioon: ['radio', 0.09, (t, r) => (t < 0.012 ? r() * 0.9 : 0) + (t > 0.02 ? r() * 0.22 * Math.exp(-(t - 0.02) * 30) : 0)], radiooff: ['radio', 0.2, (t, r) => (t < 0.13 ? r() * 0.34 : r() * 0.6 * Math.exp(-(t - 0.13) * 90))]};
    const beep = (k, o) => { if (Snd.make && !Snd.has(k)) Snd.make(k, ...FX[k]); Snd.play(k, o); };

    // ---------------------------------------------------------------- what your walkie picks up round you, for the others: which sounds, not the sound itself (ten bytes each). They play it from their own bank, so it works however far off you are
    const picked = []; let bang = 0; const pickedUp = q => { const n = Snd.number(q.name); if (n < 0 || picked.length >= 40) return; picked.push([n, q]); if (q.loud > 0.25) bang = 1; }, u8 = v => clamp(Math.round(v), 0, 255);
    function sendAir() { if (!picked.length) return; const b = new DataView(new ArrayBuffer(1 + picked.length * 11)); b.setUint8(0, bang); picked.forEach(([n, q], i) => { const o = 1 + i * 11; b.setUint16(o, n); b.setUint8(o + 2, u8(q.g * 150)); b.setUint8(o + 3, Math.min(3, q.w)); b.setUint8(o + 4, u8(q.rate * 64)); b.setUint8(o + 5, u8(q.delay * 50)); b.setUint16(o + 6, Math.min(65535, Math.round(q.off * 100))); b.setUint16(o + 8, Math.min(65535, Math.round(q.len * 100))); b.setUint8(o + 10, u8(q.loud * 100)); }); picked.length = 0; bang = 0; C.sendAir(new Uint8Array(b.buffer)); }
    /** the same, from somebody else's */
    function air(w, bytes) { const c = chains.get(w); if (!c || !c.used || !tx.has(w)) return 0; const b = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); let n = 0; for (let o = 1; o + 11 <= bytes.byteLength; o += 11) { const name = Snd.names[b.getUint16(o)]; if (name && !Snd.muted && Snd.onAir(c.tap, {name, g: b.getUint8(o + 2) / 150, w: b.getUint8(o + 3), rate: Math.max(0.1, b.getUint8(o + 4) / 64), delay: b.getUint8(o + 5) / 50, off: b.getUint16(o + 6) / 100, len: b.getUint16(o + 8) / 100, loud: b.getUint8(o + 10) / 100})) n++; } return n; }

    // ---------------------------------------------------------------- every frame
    const gain = (n, v, t = 0.02) => n.gain.setTargetAtTime(v, Snd.ctx.currentTime, t);
    /** the sound comes out here from now on */
    function from(map, w, node, cls) { let h = map.get(w); if (h && node && h.live.node !== node) { Snd.hush(h.live); map.delete(w); h = null; }          /* (he has a new outlet) */ if (!h && node && Snd.ctx) { h = {live: Snd.live(node, cls)}; map.set(w, h); } return h; }
    let gated = '', oopsT = -99;
    /** one voice at a time: if something is wrong with one of them, the others are still heard */
    const each = f => { try { f(); } catch (e) { if (now - oopsT > 5) { oopsT = now; if (C.oops) C.oops(e && e.stack || e); } } };
    /** every few seconds: is the thread still there, and does every outlet play what comes in? */
    function care() {
      if (!lineW || !lineOK || A.careless) return; if (pingT < now) { pingT = now + 3; lineW.postMessage({ping: 1}); if (now - pongAt > 20) { pongAt = now; const w = lineW; lineW = null; lineOK = false; gated = ''; try { w.terminate(); } catch (e) { /* gone */ } for (const [q, x] of [...wires]) if (x.out) each(() => drop(q, x)); if (state === 'on') start(); else line(); return; } }          // (it hangs: a new one, and what the server sends comes by the other line)
      if (statT < now) { statT = now + 1; for (const q of wires.values()) if (q.out && !q.broken && q.speaking && now < q.until && now - q.at > 1.5 && Snd.ctx && Snd.ctx.state === 'running') { q.asked = (q.asked || 0) + 1; if (q.asked > 5) q.broken = true; each(() => q.out.port.postMessage('stat')); } }
    }
    function tick(dt) {
      now += dt; care(); if (state === 'on' && !sim) { quietT = heard.level > 1e-6 ? 0 : quietT + dt; const w = quietT > 4 ? 'Nothing at all comes from this microphone. Is it muted, or is it another one?' : said0; if (w !== why) { why = w; onChange(); } }
      const me = C.me(), mate = C.echo(), D = sim || heard, spirit = w => !!C.ghost && C.ghost(w), gone = spirit(me), muted = C.out(me) && !gone || C.away() || set.mute, open = (sim || state === 'on') && !muted && (set.mode === 'open' || key), speaks = open && D.speaking;
      if (feed) { const g = open ? 1 : 0; if (feed.want !== g) { feed.want = g; gain(feed, g, g ? 0.008 : 0.015); } if (lineW && grab) { const to = !!g && !!C.linked && C.linked(), k = to + '|' + heard.speaking + '|' + Math.round(heard.loud * 20); if (k !== gated) { gated = k; lineW.postMessage({gate: [to, heard.speaking, heard.loud]}); } } }
      if ((hadT -= dt) <= 0) { hadT = 0.25; has.clear(); for (const w of C.folk()) if (C.has(w)) has.add(w); }
      const folk = C.folk(), far = !!C.linked && C.linked(), others = far ? folk.filter(w => w.net && !w.net.foe) : mate ? [mate] : [], mine = C.holds(me), mateOn = mate && !C.out(mate), says = new Set(), byRadio = mine && mateOn && has.has(mate) && !C.holds(mate); if (speaks && !gone) says.add(me); A.ghosts.length = 0; if (gone) for (const [w, q] of wires) if (spirit(w) && now < q.until && q.speaking) A.ghosts.push(w);
      if (speaks && mateOn && !byRadio) says.add(mate);             // (you're on the radio to him: then it comes out of his radio, not his mouth)
      for (const [w, q] of wires) if (q.hold.size && Snd.ctx) onward(Snd.ctx, q); for (const [w, q] of wires) if (!folk.includes(w)) drop(w, q); else if (now < q.until && q.speaking && !C.out(w)) says.add(w);
      me.muted = set.mute && !C.out(me) && !!(sim || state === 'on') && D.speaking && (set.mode === 'open' || key);                 // talking to nobody
      for (const w of folk) { w.talking = says.has(w); if (w.talking) w.talkLoud = wires.has(w) ? wires.get(w).loud : D.loud; }
      // who is sending: whoever has one in his hand. You, unless you're muted (or, holding B to talk, while you do)
      const sends = w => C.holds(w) && !C.out(w) && (!w.net || w.radioOn) && (w !== me || !C.away() && !set.mute && (set.mode === 'open' || key));
      for (const w of [me, ...others]) if (sends(w)) { if (!tx.has(w)) squelch('radioon', w); tx.set(w, now + 0.15); } for (const [w, t] of tx) if (now > t || !folk.includes(w) || C.out(w) || !C.holds(w)) { tx.delete(w); squelch('radiooff', w); }
      me.radioOn = tx.has(me); const spots = [];           // where it comes out: k whose radio, s who is sending
      for (const s of tx.keys()) { for (const w of has) if (w !== s && (!C.chan || C.chan(w) === C.chan(s)) && !(tx.has(w) && w !== me)) spots.push({k: w, s, x: w.x, y: w.y, own: w === me, hand: C.holds(w)}); for (const g of C.items()) if (spots.length < 8) spots.push({k: g, s, x: g.x, y: g.y, hand: true}); }
      const mineOut = q => far && q.s === me;              // (your own voice out of somebody else's radio: he hears it, you don't)
      if (speaks) hissT = now + 0.6; if (far && picked.length) sendAir();
      if (Snd.ctx) {
        const place = (posT -= dt) <= 0; if (place) posT = 0.06; const vol = Math.pow(set.vol / 100, 1.7) * LOUD, taps = [];
        for (const s of tx.keys()) each(() => { let c = chains.get(s); if (!c) { c = makeRadio(); c.tap = {node: c.inn, heard: g => { if (g > 0.02) hissT = Math.max(hissT, now + 0.5); if (g > 0.25) bangT = now + 0.4; }}; c.inn.gain.value = 1; chains.set(s, c); } c.last = now; const from1 = s === me || !far ? feed : wires.has(s) ? wires.get(s).node : null; if (from1 && c.fed && c.fed !== from1) { try { c.fed.disconnect(c.inn); } catch (e) { /* gone already */ } c.fed = null; } if (from1 && !c.fed) { c.fed = from1; c.wire = from1 !== feed; from1.connect(c.inn); } Object.assign(c.tap, {x: s.x, y: s.y, own: s === me, send: far && s === me ? pickedUp : null}); if ((!far || s === me) && !(C.clean && C.clean(s))) taps.push(c.tap); c.used = spots.some(q => q.s === s && !mineOut(q));          /* (what somebody else's picks up he tells us himself: air) */  const hs = (now < hissT ? 1 : 0) + set.vol * 2; if (c.hs !== hs) { c.hs = hs; gain(c.hiss, (now < hissT ? 0.02 : 0.0015) / Math.max(1, Math.pow(vol / LOUD, 0.8)), 0.06); } });
        Snd.taps = taps; for (const [s, c] of chains) if (now - c.last > 1.2) { if (c.fed) try { c.fed.disconnect(c.inn); } catch (e) {} for (const [q, h] of radios) if (h.s === s) { Snd.hush(h.live); radios.delete(q); } const old = c; setTimeout(() => old.end(), 300); chains.delete(s); }
        if (mateOn && feed && !far) from(mouths, mate, feed, 'voice'); for (const [w, q] of wires) each(() => { const h = from(mouths, w, q.node, 'voice'); if (h) h.wire = true; }); for (const [w, h] of mouths) each(() => { if (!folk.includes(w)) { mouths.delete(w); Snd.hush(h.live); return; } const both = h.wire && gone && spirit(w), v = h.wire ? (both ? vol * 0.8 : C.out(w) ? 0 : vol) : open && w === mate && mateOn && !byRadio ? vol : 0; if (place || h.v !== v) { if (both) Snd.place(h.live, me.x, me.y, v, true); else Snd.place(h.live, w.x, w.y, v); h.v = v; } });
        for (const s of spots) each(() => { if (mineOut(s)) return; let h = [...radios.values()].find(q => q.k === s.k && q.s === s.s); if (!h && chains.has(s.s)) { h = {live: Snd.live(chains.get(s.s).out, 'radio'), k: s.k, s: s.s}; radios.set(h, h); } if (h) h.spot = s; });
        for (const h of radios.values()) each(() => { const s = spots.find(q => q.k === h.k && q.s === h.s); if (!s) { if (h.gone === undefined) { h.gone = now; Snd.place(h.live, h.spot.x, h.spot.y, 0, h.spot.own); } else if (now - h.gone > 0.8) { radios.delete(h); Snd.hush(h.live); } return; } h.gone = undefined; if (place) Snd.place(h.live, s.x, s.y, vol * (s.own ? s.hand ? 0.62 : 0.45 : s.hand ? 1.1 : 0.75), s.own, s.hand ? 0 : 1900); });
      }
      // what the zombies and the enemies hear: 5 metres for a whisper, 14 for talking, 40 for a shout
      if ((noiseT -= dt) <= 0 && (says.size || now < bangT && spots.length)) { noiseT = 0.3; const r = 70 + 620 * D.loud * D.loud; for (const w of says) C.noise(w, w.x, w.y, r, false); for (const s of spots) if (says.has(me) || now < bangT) C.noise(s.s, s.x, s.y, s.own && !s.hand ? 40 : 110, true, s.k); }
      if (!says.size && now >= bangT) noiseT = Math.min(noiseT, 0.05);
    }
    const squelch = (k, w) => { if (!Snd.ctx) return; const v = Math.min(2, set.vol / 100); if (w === C.me()) beep(k, {vol: 0.16 * v}); if (w === C.me() && C.linked && C.linked()) return; for (const q of has) if (q !== w) beep(k, q === C.me() ? {vol: 0.35 * v} : {x: q.x, y: q.y, vol: 0.7 * v}); for (const g of C.items()) beep(k, {x: g.x, y: g.y, vol: 0.7 * v}); };

    const A = {
      ghosts: [], deep: on => { if (on !== deepOn) sink(on); }, get isDeep() { return deepOn; }, said, air, line: ch => { const w = line(); if (!w) return false; if (Snd.ctx) mods(Snd.ctx); w.postMessage({ch}, [ch]); return true; }, get lined() { return !!lineW && lineOK; }, wires, set, tick, start, stop, setOut, devices, ICON: icon(), NOICON: icon(true), get state() { return state; }, get why() { return why; }, get dev() { return dev; }, get heard() { return sim || heard; }, get sending() { return tx.size > 0; }, get senders() { return [...tx.keys()]; }, chains, get radios() { return radios; }, get mouths() { return mouths; }, get node() { return dsp; }, get soft() { return !!soft; },
      set onChange(f) { onChange = f; }, get canOut() { return !!(global.AudioContext && AudioContext.prototype.setSinkId); },
      /** a bit of what you hear of him anyway (or of yourself), that many seconds of it: cb(pieces, rate). Nothing of it goes anywhere */
      grab(w, secs, cb) { const ctx = Snd.ctx, q = w === C.me() ? {node: dsp} : wires.get(w); if (!ctx || !q || !q.node || soft || !ctx.voiceMod) return null; try { const L = [], G = new AudioWorkletNode(ctx, 'voice-grab', {numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit'}), z = ctx.createGain(); let on = true; z.gain.value = 0; G.port.onmessage = e => L.push(e.data); q.node.connect(G); G.connect(z); z.connect(ctx.destination); const stop = keep => { if (!on) return; on = false; try { G.port.postMessage('stop'); q.node.disconnect(G); G.disconnect(); z.disconnect(); } catch (e) { /* gone already */ } if (keep) cb(L, ctx.sampleRate); }; setTimeout(() => stop(true), secs * 1000); return {stop: () => stop(false)}; } catch (e) { return null; } },
      turn(on) { set.on = !!on; save(); if (on) start(); else stop(); }, MOST, change(k, v) { if (k === 'vol') v = Math.max(0, Math.min(MOST, Math.round(v))); set[k] = v; save(); if (k === 'vol' && Snd.vocal) Snd.vocal(v); if (k === 'nr') { if (dsp && dsp.port) dsp.port.postMessage({nr: v}); if (soft) soft.nr = v; } if ((k === 'mic' || k === 'echo') && state === 'on') start(); if (k === 'out') setOut(v); onChange(); },
      /** the first click or key: on again if it was on last time */
      wake() { if (set.on && state === 'off') start(); }, press(on) { key = on; }, mute(v) { set.mute = v === undefined ? !set.mute : !!v; save(); onChange(); return set.mute; }, get held() { return key; },
      /** what the others get to hear of you: three seconds of it, then you hear them. say(what's happening now, or '') */
      async hear(say) {
        if (A.hearing) return; A.hearing = true; try {
          if (state !== 'on') { await start(); if (state !== 'on') return; } const ctx = Snd.ctx, rate = ctx.sampleRate, L = []; if (soft || !ctx.voiceMod) return; const g = new AudioWorkletNode(ctx, 'voice-grab', {numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit'}); g.port.onmessage = e => L.push(e.data); const z = ctx.createGain(); z.gain.value = 0; dsp.connect(g); g.connect(z); z.connect(ctx.destination);
          say('Speak now\u2026'); await new Promise(r => setTimeout(r, 3000)); g.port.postMessage('stop'); g.disconnect(); z.disconnect(); const b = ctx.createBuffer(1, Math.max(1, L.reduce((a, d) => a + d.length, 0)), rate); let at = 0; for (const d of L) { b.copyToChannel(d, 0, at); at += d.length; } const s = ctx.createBufferSource(); s.buffer = b; s.connect(Snd.out || ctx.destination); s.start(); say('This is how you sound\u2026'); await new Promise(r => { s.onended = r; setTimeout(r, b.duration * 1000 + 500); }); A.heardMe = b;
        } catch (e) { /* not now */ } finally { A.hearing = false; say(''); }
      }, get usual() { return usual(); },
      /** (tests) as if somebody spoke: {speaking, loud}, or null */
      pretend(o) { sim = o; }, careless: false,
    };
    if (global.navigator && navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange', async () => { if (state !== 'on') return; await devices(); const u = usual(), back = set.mic && dev.mic.some(d => d.deviceId === set.mic) && stream && (stream.getAudioTracks()[0].getSettings() || {}).deviceId !== set.mic; if (state === 'on' && (back || !set.mic && u !== was)) { was = u; start(); } });          // (another microphone is the default now, or yours is back)
    return A;
  }

  /** the settings, in a box in the corner of the game */
  function panel(V, box, back) {
    box.innerHTML = '<div class="vc-h"><b>Voice chat</b><button type="button" data-x aria-label="Close">Close</button></div><button type="button" class="vc-on" data-on></button><button type="button" data-mute></button><p data-why role="status"></p><label>Microphone<select data-mic></select></label><div class="vc-m" aria-hidden="true"><i></i></div><button type="button" data-hear>Hear yourself</button><label>Speakers<select data-out></select></label><div class="vc-r" role="group" aria-label="When it listens"><button type="button" data-mode="open">Always on</button><button type="button" data-mode="hold">Hold B to talk</button></div><button type="button" data-nr></button><button type="button" data-echo></button><label class="vc-v">Voices<input type="range" min="0" max="500" step="5" data-vol2><output></output></label>';
    const q = s => box.querySelector(s), on = q('[data-on]'), why = q('[data-why]'), mic = q('[data-mic]'), out = q('[data-out]'), nr = q('[data-nr]'), mute = q('[data-mute]'), echo = q('[data-echo]'), ear = q('[data-hear]'), vol = q('[data-vol2]'), vo = q('.vc-v output'), bar = q('.vc-m i');
    const fill = (sel, L, cur, first) => { const sig = L.map(d => d.deviceId + d.label).join('|') + first; if (sel.sig !== sig) { sel.sig = sig; sel.textContent = ''; const add = (v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.appendChild(o); }; add('', first); L.forEach((d, i) => { if (d.deviceId !== 'default') add(d.deviceId, (d.label || 'Device ' + (i + 1)) + (LOOP.test(d.label) && sel === mic ? ' (records the game, not you)' : '')); }); } sel.value = [...sel.options].some(o => o.value === cur) ? cur : ''; };
    const P0 = () => P && P.desk;
    /** desk: in the settings a change is laid down there first ({has, get, put}) and counts when it's applied; without one it counts at once */
    const real = {on: x => V.turn(x), mute: x => V.mute(x)}, is = k => k === 'on' ? V.state === 'on' : k === 'mute' ? !!V.set.mute : V.set[k], val = k => P.desk && P.desk.has(k) ? P.desk.get(k) : is(k), put = (k, x) => { const f = real[k] || (y => V.change(k, y)); if (P.desk) { P.desk.put(k, x, is(k), f); show(); } else f(x); };
    let saying = '', P = null;
    const show = () => {
      { const wait = !!P0() && (P0().has('mic') || P0().has('on')); ear.textContent = saying || (wait ? 'Hear yourself: apply first' : 'Hear yourself'); ear.disabled = !!saying || wait; }
      const set = {}; for (const k of ['on', 'mic', 'out', 'mode', 'nr', 'echo', 'mute', 'vol']) set[k] = val(k);
      on.textContent = V.state === 'asking' ? 'Starting\u2026' : set.on ? 'Microphone on' : 'Turn the microphone on'; on.setAttribute('aria-pressed', String(!!set.on)); why.textContent = V.why; why.hidden = !V.why;
      fill(mic, V.dev.mic, set.mic, 'System default'); fill(out, V.canOut ? V.dev.out : [], set.out, 'System default'); mic.disabled = !V.dev.mic.length; out.disabled = !(V.canOut && V.dev.out.length);
      for (const b of box.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === set.mode)); nr.textContent = 'Noise suppression: ' + (set.nr ? 'on' : 'off'); nr.setAttribute('aria-pressed', String(!!set.nr)); echo.textContent = 'Echo cancelling: ' + (set.echo ? 'on' : 'off'); echo.setAttribute('aria-pressed', String(!!set.echo)); mute.textContent = set.mute ? 'Muted' : set.mode === 'open' ? 'Mute (B)' : 'Mute'; mute.setAttribute('aria-pressed', String(!!set.mute)); vol.value = set.vol; vo.textContent = set.vol;
    };
    ear.addEventListener('click', () => V.hear(t => { saying = t; show(); }));
    on.addEventListener('click', () => put('on', !val('on'))); mic.addEventListener('change', () => put('mic', mic.value)); out.addEventListener('change', () => put('out', out.value)); nr.addEventListener('click', () => put('nr', !val('nr'))); echo.addEventListener('click', () => put('echo', !val('echo'))); mute.addEventListener('click', () => put('mute', !val('mute'))); vol.addEventListener('input', () => put('vol', +vol.value)); for (const b of box.querySelectorAll('[data-mode]')) b.addEventListener('click', () => put('mode', b.dataset.mode));
    P = {el: box, desk: null, show, toggle(v) { box.hidden = v === undefined ? !box.hidden : !v; if (!box.hidden) { show(); on.focus({preventScroll: true}); } else back(); }, frame() { if (box.hidden) return; const h = V.heard, w = clamp(V.state === 'on' ? 1 + Math.log10(Math.max(1e-5, h.level)) / 3.4 : 0, 0, 1); bar.style.transform = `scaleX(${w.toFixed(3)})`; bar.className = h.speaking ? 'go' : ''; }};
    q('[data-x]').addEventListener('click', () => P.toggle(false)); box.addEventListener('keydown', e => { if (e.key === 'Escape') P.toggle(false); e.stopPropagation(); }); for (const k of ['pointerdown', 'pointermove', 'pointerup', 'click', 'wheel', 'contextmenu', 'keyup']) box.addEventListener(k, e => e.stopPropagation());
    V.onChange = () => { show(); if (P.also) P.also(); }; show(); return P;
  }
  global.Voice = {create, panel};
})(typeof window !== 'undefined' ? window : globalThis);
