/*
 * net.js — two games talking to each other, wherever they are. Nothing about the game itself is in here (that's sync.js).
 *
 *   const H = Net.host({code, on: {open(conn), status(text)}, info: () => ({...}), direct: 'ip:port' or ''})      a server: it can be joined by its code
 *   const conn = await Net.join('ABCD-EFGH' or '12.34.56.78:27115', {status(text), info: {...}})                    somebody joining
 *   conn.voice(bytes)              like fast, on the line that is for voice alone, if there is one (its other end may be a thread of its own: Net.opt.voice(channel) -> it was taken)
 *   conn.send(text or bytes)        arrives, in order          conn.fast(bytes)    arrives at once or not at all (positions)
 *   conn.on = {msg(data), close(why)}      conn.rtt (ms)       conn.how ('direct' | 'port')       conn.close(why)
 *
 * How two of them find each other: the code is a secret both know. It gives them a place to meet (a topic on public message relays) and a key. All that ever
 * goes through a relay is one sealed note each way: "this is how to reach me". After that they talk directly (WebRTC, encrypted by the browser), nothing in between.
 * Where a router won't have that, the server's open port is used (WebSocket): by its address, or by itself when the code finds one.
 */
(function (global) {
  'use strict';
  // (each with other doors to the same place: some networks only let the usual ports through. What's said there is sealed, so a plain one will do)
  const RELAYS = [['wss://broker.emqx.io:8084/mqtt', 'ws://broker.emqx.io:8083/mqtt'], ['wss://broker.hivemq.com:8884/mqtt', 'ws://broker.hivemq.com:8000/mqtt'], ['wss://mqtt.eclipseprojects.io/mqtt', 'ws://mqtt.eclipseprojects.io/mqtt'], ['wss://test.mosquitto.org:8081/mqtt', 'ws://test.mosquitto.org:8080/mqtt']];
  const STUN = [{urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478', 'stun:stun.nextcloud.com:443']}];
  // for two routers that won't have each other at all: Open Relay, a free public go-between (metered.ca/tools/openrelay, its key is public). Used only when nothing direct works, and it can't read what it carries
  const TURN = {urls: ['turn:staticauth.openrelay.metered.ca:80', 'turn:staticauth.openrelay.metered.ca:443?transport=tcp'], secret: 'openrelayprojectsecret'};
  const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', PORT = 27115, te = new TextEncoder(), td = new TextDecoder(), BIG = 60000, now = () => performance.now(), hex = b => [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, '0')).join(''), rand = n => crypto.getRandomValues(new Uint8Array(n));
  const newCode = () => { const b = rand(8); let s = ''; for (let i = 0; i < 8; i++) s += (i === 4 ? '-' : '') + LETTERS[b[i] % LETTERS.length]; return s; }, tidy = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), isAddress = s => /[.:]/.test(s) || /^localhost$/i.test(s.trim());

  // ---------------------------------------------------------------- the sealed notes
  async function secret(code) {
    const raw = te.encode('tiki invasion ' + tidy(code)), base = await crypto.subtle.importKey('raw', raw, 'PBKDF2', false, ['deriveKey', 'deriveBits']), salt = te.encode('klopsz studios'), P = {name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 60000};
    const bits = new Uint8Array(await crypto.subtle.deriveBits(P, base, 512)), key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
    return {topic: 'tikiinv/' + hex(bits.slice(32, 48)), async seal(o) { const iv = rand(12), c = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, te.encode(JSON.stringify(o)))), out = new Uint8Array(12 + c.length); out.set(iv); out.set(c, 12); return out; }, async open(b) { try { return JSON.parse(td.decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: b.slice(0, 12)}, key, b.slice(12)))); } catch (e) { return null; } }};
  }

  /** the helpers for a direct connection; the go-between wants a name and a password that last a day */
  async function helpers() {
    const L = opt.stun.slice(), T = opt.turn; if (!T) return L; try { const username = String(Math.floor(Date.now() / 1000) + 86400), k = await crypto.subtle.importKey('raw', te.encode(T.secret), {name: 'HMAC', hash: 'SHA-1'}, false, ['sign']), b = new Uint8Array(await crypto.subtle.sign('HMAC', k, te.encode(username))); L.push({urls: T.urls, username, credential: btoa(String.fromCharCode(...b))}); } catch (e) { /* without it then */ } return L;
  }

  // ---------------------------------------------------------------- a relay: just enough MQTT to leave a note and hear one
  class Relay {
    constructor(url, topic, heard, up) { this.urls = [].concat(url); this.door = 0; this.topic = topic; this.heard = heard; this.up = up; this.ok = false; this.dead = false; this.wait = 1500; this.open(); }
    open() {
      if (this.dead) return; let w; try { w = this.ws = new WebSocket(this.urls[this.door % this.urls.length], 'mqtt'); } catch (e) { this.door++; return this.again(); } clearTimeout(this.late); this.late = setTimeout(() => { if (!this.ok && this.ws === w) this.drop(w); }, 5000);          // (no answer at all: some firewalls just swallow it)
      w.binaryType = 'arraybuffer'; let buf = new Uint8Array(0);
      const str = s => { const b = te.encode(s); return [b.length >> 8, b.length & 255, ...b]; }, pack = (t, body) => { const L = []; let n = body.length; do { let d = n % 128; n = (n / 128) | 0; if (n) d |= 128; L.push(d); } while (n); const o = new Uint8Array(1 + L.length + body.length); o[0] = t; o.set(L, 1); o.set(body, 1 + L.length); return o; }; this.pack = pack; this.str = str;
      w.onopen = () => w.send(pack(0x10, [...str('MQTT'), 4, 2, 0, 50, ...str('tiki' + hex(rand(8)))]));
      w.onmessage = e => { const a = new Uint8Array(e.data), j = new Uint8Array(buf.length + a.length); j.set(buf); j.set(a, buf.length); buf = j; for (;;) { let n = 0, m = 1, p = 1, d; if (buf.length < 2) return; do { if (p >= buf.length) return; d = buf[p++]; n += (d & 127) * m; m *= 128; } while (d & 128); if (buf.length < p + n) return; this.got(buf[0], buf.slice(p, p + n)); buf = buf.slice(p + n); } };
      w.onclose = () => this.drop(w); w.onerror = () => {};
    }
    /** this line is no good any more: another one, by another door if it never worked */
    drop(w) { if (this.ws !== w) return; w.onopen = w.onmessage = w.onclose = null; try { w.close(); } catch (e) { /* was already */ } this.ws = null; clearInterval(this.ping); clearTimeout(this.late); if (!this.ok) this.door++; this.ok = false; this.again(); }
    again() { if (this.dead) return; setTimeout(() => this.open(), this.wait); this.wait = Math.min(30000, this.wait * 1.7); }
    got(t, b) {
      this.alive = now();
      if (t >> 4 === 2) { if (b[1]) { this.ws.close(); return; } this.ws.send(this.pack(0x82, [0, 1, ...this.str(this.topic), 0])); clearInterval(this.ping); this.alive = now(); const w = this.ws; this.ping = setInterval(() => { if (now() - this.alive > 55000) return this.drop(w);          /* (it looks open and isn't: the computer slept, the router started again. A server would sit there and never hear anybody) */ try { w.send(new Uint8Array([0xc0, 0])); } catch (e) { /* closing */ } }, 20000); }
      else if (t >> 4 === 9) { this.ok = true; this.wait = 1500; this.up(this); } else if (t >> 4 === 3) { const n = b[0] << 8 | b[1]; this.heard(b.slice(2 + n + (t & 6 ? 2 : 0)), this); }
    }
    say(topic, bytes) { if (!this.ok) return false; const s = this.str(topic), o = new Uint8Array(s.length + bytes.length); o.set(s); o.set(bytes, s.length); try { this.ws.send(this.pack(0x30, o)); return true; } catch (e) { return false; } }
    close() { this.dead = true; clearInterval(this.ping); clearTimeout(this.late); try { this.ws.close(); } catch (e) { /* was already */ } }
  }

  // ---------------------------------------------------------------- a connection, whatever it runs over. raw: {send(data), fast(bytes) or null, room(): bytes waiting, close()}
  class Conn {
    constructor(raw, how) { this.raw = raw; this.how = how; this.on = {}; this.rtt = 0; this.open = true; this.parts = new Map(); this.seq = 0; this.heardAt = now(); this.queue = []; this.sent = this.got = 0; let beat = now(); this.beat = setInterval(() => { const t = now(); if (t - beat > 4000) this.heardAt = t; beat = t; /* (this computer itself stood still: loading) */ if (t - this.heardAt > 45000) return this.close('lost');          /* (a slow computer can be quiet for a long while when it loads a town) */ this._r('!p' + now().toFixed(1)); }, 1500); }
    _r(d) { if (this.open) try { this.raw.send(d); this.sent += d.length || d.byteLength || 0; } catch (e) { /* closing */ } }
    send(d) { if (typeof d !== 'string' || d.length < BIG) return this._r(d); const id = ++this.seq, n = Math.ceil(d.length / BIG); for (let i = 0; i < n; i++) this._r('!c' + id + ',' + i + ',' + n + ',' + d.slice(i * BIG, (i + 1) * BIG)); }
    fast(b) { if (!this.open) return false; if (this.raw.room() > 200000) return false; this.sent += b.byteLength; if (this.raw.fast) return this.raw.fast(b); this._r(b); return true; }
    voice(b) { if (!this.open) return false; if (this.raw.voice && !this.noV && this.raw.voice(b)) { this.vs = (this.vs || 0) + 1; this.sent += b.byteLength; return true; } return this.fast(b); }
    /** he says how many pieces of voice have come by their own line. Many sent and none arrived: with everything else from now on */
    voiced(n) { const s = this.vs || 0; if (s - (this.vs0 || 0) > 40 && n <= (this.vn0 || 0)) this.noV = true; if (s - (this.vs0 || 0) > 40 || n > (this.vn0 || 0)) { this.vs0 = s; this.vn0 = n; } }
    heard(d) {
      this.heardAt = now(); this.got += d.length || d.byteLength || 0; if (typeof d === 'string' && d[0] === '!') {
        if (d[1] === 'p') return this._r('!q' + d.slice(2)); if (d[1] === 'q') { const r = now() - +d.slice(2); this.rtt = this.rtt ? this.rtt * 0.7 + r * 0.3 : r; return; } if (d[1] === 'x') return this.end(d.slice(2) || 'closed');
        if (d[1] === 'c') { let a = 2; const q = []; for (let k = 0; k < 3; k++) { const b = d.indexOf(',', a); q.push(+d.slice(a, b)); a = b + 1; } const [id, i, n] = q; let P = this.parts.get(id); if (!P) this.parts.set(id, P = {n: 0, L: new Array(n)}); P.L[i] = d.slice(a); if (++P.n < n) return; this.parts.delete(id); d = P.L.join(''); }
      }
      if (this.on.msg) this.on.msg(d); else this.queue.push(d);
    }
    /** from now on, everything goes there (and what came before that) */
    listen(on) { this.on = on; const Q = this.queue; this.queue = []; for (const d of Q) if (on.msg) on.msg(d); if (!this.open && on.close) on.close(this.why); }
    close(why = 'closed') { if (!this.open) return; this._r('!x' + why); const r = this.raw; setTimeout(() => r.close(), 120); this.end(why); }
    end(why) { if (!this.open) return; this.open = false; this.why = why; clearInterval(this.beat); if (this.on.close) this.on.close(why); try { if (why !== 'closed') this.raw.close(); else setTimeout(() => { try { this.raw.close(); } catch (e) { /* gone */ } }, 1500); } catch (e) { /* gone */ } }          // (always: a server kept what was left of everybody who had ever gone)
  }
  function overRTC(pc, done, fail) {
    const ch = {}; let c = null, over = false; const ready = () => { if (c || !ch.r || !ch.u || ch.r.readyState !== 'open' || ch.u.readyState !== 'open') return; c = new Conn({send: d => ch.r.send(d), fast: b => { if (ch.u.bufferedAmount > 120000) return false; ch.u.send(b); return true; }, voice: b => { const v = ch.v; if (!v || v.readyState !== 'open' || v.bufferedAmount > 60000) return false; v.send(b); return true; }, room: () => ch.r.bufferedAmount, close: () => pc.close()}, 'direct'); for (const k of ['r', 'u']) { ch[k].onmessage = e => c.heard(e.data); ch[k].onclose = () => c.end('lost'); } for (const d of early) c.heard(d); done(c); }, early = [];
    const take = d => { if (d.label === 'v') { ch.v = d; d.binaryType = 'arraybuffer'; d.onmessage = e => { if (c) c.heard(e.data); }; return; } const k = d.label === 'u' ? 'u' : 'r'; ch[k] = d; d.binaryType = 'arraybuffer'; d.onopen = ready; d.onmessage = e => early.push(e.data); ready(); };
    pc.oniceconnectionstatechange = () => { const s = pc.iceConnectionState; if (c && s !== 'closed') { if (c.path) c.path(s); return; }          /* (the way broke, the two are still the same: whoever came mends it, mend(). Nobody does: 45 seconds without a word end it) */ if (s === 'failed' || s === 'closed') { if (c) c.end('lost'); else if (!over) { over = true; fail('no way through'); } } }; return take;
  }
  /** all the ways to reach us, or as many as turned up in time. Twice as long if the way in from outside isn't among them yet */
  const gathered = (pc, ms) => new Promise(r => { let t = 0; const ok = () => { clearTimeout(t); r(); }; if (pc.iceGatheringState === 'complete') return r(); t = setTimeout(() => { if (/ typ (srflx|relay) /.test(sdp(pc)) || !opt.stun.length) ok(); else t = setTimeout(ok, ms); }, ms); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') ok(); }); });
  const sdp = pc => pc.localDescription.sdp;
  /** new ways to reach us, for a line whose way broke (the internet was away, the router started again, another wifi): the same line afterwards, nothing on it is lost */
  const regather = async (pc, ms) => { await new Promise(r => setTimeout(r, 60)); await gathered(pc, ms); };
  /** keeps an eye on the way from here to the server, and finds another when it breaks. K, id: how the two talk through the relays */
  function mend(pc, c, K, id) {
    let on = false, n = 0, quiet = 0; const good = () => /connected|completed/.test(pc.iceConnectionState) && now() - c.heardAt < 9000; c.mended = 0;
    const go = async () => {
      if (on || !c.open) return; on = true; let R = [], hear = null, note = null; const tell = () => { if (note) for (const r of R) r.say(K.topic + '/s', note); }, again = setInterval(tell, 2000);
      try {
        for (const url of opt.relays) R.push(new Relay(url, K.topic + '/' + id, async b => { const a = await K.open(b); if (a && hear && a.n === hear.n) hear.ok(a); }, tell));
        while (c.open && !good()) {
          const k = 'r' + ++n; let a = null; try {
            try { pc.setConfiguration({iceServers: await helpers()}); } catch (e) { /* the old ones, then */ } await pc.setLocalDescription(await pc.createOffer({iceRestart: true})); await regather(pc, 1500); if (!c.open || good()) break; const heard = new Promise(ok => { hear = {n: k, ok}; }); note = await K.seal({id, n: k, mend: true, sdp: sdp(pc)}); tell();
            a = await Promise.race([heard, new Promise(ok => setTimeout(() => ok(null), 9000))]); note = null; hear = null; if (a && a.gone) { c.end('lost'); break; } if (!a || !a.sdp) continue; await pc.setRemoteDescription({type: 'answer', sdp: a.sdp}); for (let q = 0; q < 36 && c.open && !good(); q++) await new Promise(r => setTimeout(r, 250)); if (good()) c.mended++;
          } catch (e) { note = null; await new Promise(r => setTimeout(r, 1500)); }
        }
      } finally { clearInterval(again); for (const r of R) r.close(); on = false; }
    };
    c.path = s => { if (s === 'failed') go(); }; const look = setInterval(() => { if (!c.open) return clearInterval(look); quiet = good() ? 0 : quiet + 1; if (quiet >= 3) { quiet = 0; go(); } }, 1000); c.mend = go;
  }
  function overSocket(ws) { const c = new Conn({send: d => ws.send(d), fast: null, room: () => ws.bufferedAmount, close: () => ws.close()}, 'port'); ws.onmessage = e => c.heard(e.data); ws.onclose = () => c.end('lost'); return c; }

  /** can the two play together? f: a mark of everything that has to be the same on both sides (game.js, fit). Without it: the very same version */
  const fits = (a, b) => !a || !b ? true : a.f !== undefined && b.f !== undefined ? a.f === b.f : a.v === undefined || b.v === undefined || a.v === b.v;
  const opt = {relays: RELAYS, stun: STUN, turn: TURN, policy: 'all', helpers};          // (policy: 'relay' to try the go-between alone)
  /** be somewhere people can come to */
  function host(o) {
    const H = {code: o.code || newCode(), relays: 0, close() { H.dead = true; clearInterval(H.look); for (const r of R) r.close(); }}, seen = new Map(), alive = new Map(), R = []; const say = t => o.on.status && o.on.status(t);
    secret(H.code).then(K => {
      if (H.dead) return; for (const url of opt.relays) R.push(new Relay(url, K.topic + '/s', async (b, relay) => {
        const q = await K.open(b); if (!q || !q.id || H.dead) return; const key = q.id + (q.n || ''), was = seen.get(key); if (was) { if (was.answer) relay.say(K.topic + '/' + q.id, was.answer); return; } const me = {t: now(), answer: null}; seen.set(key, me); for (const [k, L] of alive) if (L.c && !L.c.open || L.pc.signalingState === 'closed') alive.delete(k); for (const [k, v] of seen) if (now() - v.t > 120000) seen.delete(k);
        const back = async a => { me.answer = await K.seal({...a, n: q.n || 0}); for (const r of R) r.say(K.topic + '/' + q.id, me.answer); }, info = o.info ? o.info() : {};
        if (q.mend) { const L = alive.get(q.id); if (!L || !L.c || !L.c.open) return back({gone: true}); try { try { L.pc.setConfiguration({iceServers: await helpers()}); } catch (e) { /* the old ones, then */ } await L.pc.setRemoteDescription({type: 'offer', sdp: q.sdp}); await L.pc.setLocalDescription(await L.pc.createAnswer()); await regather(L.pc, 1500); await back({sdp: sdp(L.pc)}); } catch (e) { seen.delete(key); } return; } if (!fits(q, info) || info.full) return back({info});
        try { const pc = new RTCPeerConnection({iceServers: await helpers(), iceTransportPolicy: opt.policy}); const L = {pc, c: null}; alive.set(q.id, L); const take = overRTC(pc, c => { L.c = c; o.on.open(c); }, () => {}); pc.ondatachannel = e => take(e.channel); await pc.setRemoteDescription({type: 'offer', sdp: q.sdp}); await pc.setLocalDescription(await pc.createAnswer()); await gathered(pc, 2500); await back({sdp: sdp(pc), info, port: o.direct ? o.direct() : ''}); setTimeout(() => { if (!L.c) { pc.close(); alive.delete(q.id); } }, 40000); } catch (e) { say('could not answer: ' + e.message); await back({info, port: o.direct ? o.direct() : ''}); }
      }, () => { H.relays = R.filter(r => r.ok).length; say('ready'); })); let off = 0; H.look = setInterval(() => { const n = R.filter(r => r.ok).length; if (n === H.relays && !(off && n)) { if (!n && ++off === 3) say('offline'); return; } H.relays = n; off = n ? 0 : 1; if (n) say('ready'); }, 4000);
    }); return H;
  }
  const NOBODY = 'No answer from that address. The server may be off, or its port ' + PORT + ' is closed.';
  const byPort = (a, ms) => new Promise((ok, no) => { let ws; const s = a.trim().replace(/^ws:\/\//, ''), at = /:\d+$/.test(s) ? s : s + ':' + PORT; try { ws = new WebSocket('ws://' + at); } catch (e) { return no(new Error('Not an address.')); } ws.binaryType = 'arraybuffer'; const t = setTimeout(() => { ws.onclose = null; ws.close(); no(new Error(NOBODY)); }, ms); ws.onopen = () => { clearTimeout(t); ok(overSocket(ws)); }; ws.onclose = () => { clearTimeout(t); no(new Error(NOBODY)); }; });
  /** go to it: by its code, or by its address. The error's text is for people to read; error.info: what the server said about itself */
  /** this computer's address as the internet sees it, or '' */
  const myAddress = () => new Promise(ok => { let pc; const end = v => { try { pc.close(); } catch (e) { /* gone */ } ok(v); }; try { pc = new RTCPeerConnection({iceServers: opt.stun}); pc.createDataChannel('x'); pc.onicecandidate = e => { const c = e.candidate && e.candidate.candidate; if (c && / typ srflx /.test(c)) end(c.split(' ')[4]); }; pc.createOffer().then(o => pc.setLocalDescription(o)); setTimeout(() => end(''), 5000); } catch (e) { ok(''); } });
  /** why two versions of the game don't go together, in words */
  const other = (a, b) => { const x = /^(\D*)(\d+)$/.exec(a && a.v || ''), y = /^(\D*)(\d+)$/.exec(b && b.v || ''); return x && y && x[1] === y[1] ? `The server has version ${x[2]} of the game, you have ${y[2]}. ${+x[2] < +y[2] ? 'It will get the new one when nobody is on it.' : 'Start your game again to get the new one.'}` : 'The server has another version of the game.'; };
  async function join(where, o = {}) {
    let said = ''; const say = t => { if (o.status && t !== said) o.status(said = t); }; where = String(where || '').trim(); if (!where) throw new Error('Type a code first.'); if (isAddress(where)) { say('Connecting'); return byPort(where, 12000); }
    if (tidy(where).length !== 8) throw new Error('A code has eight letters and numbers.'); say('Looking for the server'); const K = await secret(where), id = hex(rand(8)), R = [], ice = await helpers(), waits = new Map(), t0 = now(); let note = null, over = false;
    const tell = () => { if (note) for (const r of R) r.say(K.topic + '/s', note); }, again = setInterval(tell, 2500);
    /** ask once: our note out, the server's note back. n: the how-many-eth try */
    const ask = async (pc, n) => { note = await K.seal(Object.assign({id, n, sdp: sdp(pc)}, o.info || {})); const heard = new Promise(ok => waits.set(n, ok)); tell(); return heard.finally(() => { note = null; }); };
    /** the two computers to each other: straight, and after a few seconds by the server's open port as well; the first way that opens is it */
    const reach = (pc, got, a, ms) => new Promise((ok, no) => {
      let left = 1, done = false; const won = c => { if (done) return c.close('closed'); done = true; clearTimeout(t); clearTimeout(p); if (c.how === 'port') pc.close(); ok(c); }, lost = () => { if (--left <= 0 && !done) { done = true; clearTimeout(t); clearTimeout(p); no(new Error('no way')); } }, port = () => { if (done || !a.port || port.was) return; port.was = true; left++; byPort(a.port, 9000).then(won, lost); };
      const t = setTimeout(() => { got.off = true; lost(); }, ms), p = setTimeout(port, a.sdp ? 4500 : 0); if (!a.sdp) return void (port(), lost()); got.then(c => { if (got.off && done) c.close('closed'); else won(c); }, () => { port(); if (!got.off) { got.off = true; lost(); } }); pc.setRemoteDescription({type: 'answer', sdp: a.sdp}).catch(() => { port(); if (!got.off) { got.off = true; lost(); } });
    });
    const line = async () => { const pc = new RTCPeerConnection({iceServers: ice, iceTransportPolicy: opt.policy}), got = new Promise((ok, no) => { const take = overRTC(pc, ok, () => no(new Error('blocked'))); take(pc.createDataChannel('r')); take(pc.createDataChannel('u', {ordered: false, maxRetransmits: 0})); if (opt.voice) try { opt.voice(pc.createDataChannel('v', {ordered: false, maxRetransmits: 0})); } catch (e) { /* voice goes with the rest, then */ } }); got.catch(() => {}); await pc.setLocalDescription(await pc.createOffer()); await gathered(pc, 2500); return [pc, got]; };
    try {
      for (const url of opt.relays) R.push(new Relay(url, K.topic + '/' + id, async b => { const a = await K.open(b); if (!a) return; const n = a.n || 0, w = waits.get(n); if (w) { waits.delete(n); w(a); } }, tell));
      const soon = setInterval(() => { if (over) return; const up = R.some(r => r.ok), t = now() - t0; if (waits.size && t > 11000) say(up ? 'Still looking. Is the server running?' : 'Still looking. This connection blocks some of the ways'); }, 1000);
      try {
        for (let n = 0; ; n++) {
          const [pc, got] = await line(); let a, c;
          try { a = await Promise.race([ask(pc, n), new Promise((_, no) => setTimeout(() => no(new Error(R.some(r => r.ok) ? 'No server answered to that code. Look at the code once more, and whether the server is running.' : 'Could not reach any of the places where servers are found. A firewall or a VPN may be in the way. The address of the server works without them.')), o.wait || (n ? 12000 : 26000)))]); } catch (e) { pc.close(); throw n ? Object.assign(new Error(GONE), {again: true}) : Object.assign(e, {again: true}); }
          if (a.info && a.info.full) { pc.close(); throw Object.assign(new Error('The server is full.'), {info: a.info}); } if (!a.sdp && !a.port) { pc.close(); throw Object.assign(new Error(other(a.info, o.info)), {info: a.info}); }
          say(n ? 'Found it. Connecting, second try' : 'Found it. Connecting'); try { c = await reach(pc, got, a, n ? 20000 : 13000); c.info = a.info; if (c.how === 'direct') mend(pc, c, K, id); return c; } catch (e) { pc.close(); if (n) throw Object.assign(new Error(why(a)), {again: true}); say('Found it. Trying another way'); }
        }
      } finally { clearInterval(soon); }
    } finally { over = true; clearInterval(again); for (const r of R) r.close(); }
  }
  const GONE = 'The server was there a moment ago and does not answer now. Its internet connection may be away for a moment.';
  /** neither the direct way nor the port: whose turn it is to do something about it (info.door: what the server knows about its port, host.js) */
  const why = a => { const d = a.info && a.info.door; return d === 'shared' ? 'Found the server, but the two internet connections do not let each other through. Its owner has the port open on the router, but his internet provider gives several homes the same address, so nobody gets in that way. A VPN on both sides, or somebody else running the server, helps.' : d === 'refused' ? 'Found the server, but the two internet connections do not let each other through, and its router did not open the port. The owner can open port ' + PORT + ' (TCP) on the router by hand.' : a.port && d !== 'off' ? 'Found the server, but nothing gets through to it: not directly, and not by its open port either. Usually a firewall on the server\u2019s computer (it has to allow Tiki Invasion Server) or a VPN.' : FAR; };
  const FAR = 'Found the server, but the two internet connections do not let each other through. If its owner turns on "Open the port on the router" in the server window, it works for everybody.';
  global.Net = {myAddress, other, fits, host, join, newCode, tidy, isAddress, Conn, overSocket, PORT, opt};
})(typeof window !== 'undefined' ? window : globalThis);
