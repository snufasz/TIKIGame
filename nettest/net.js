/*
 * net.js — two games talking to each other, wherever they are. Nothing about the game itself is in here (that's sync.js).
 *
 *   const H = Net.host({code, on: {open(conn), status(text)}, info: () => ({...}), direct: 'ip:port' or ''})      a server: it can be joined by its code
 *   const conn = await Net.join('ABCD-EFGH' or '12.34.56.78:27115', {status(text), info: {...}})                    somebody joining
 *   conn.send(text or bytes)        arrives, in order          conn.fast(bytes)    arrives at once or not at all (positions)
 *   conn.on = {msg(data), close(why)}      conn.rtt (ms)       conn.how ('direct' | 'port')       conn.close(why)
 *
 * How two of them find each other: the code is a secret both know. It gives them a place to meet (a topic on public message relays) and a key. All that ever
 * goes through a relay is one sealed note each way: "this is how to reach me". After that they talk directly (WebRTC, encrypted by the browser), nothing in between.
 * Where a router won't have that, the server's open port is used (WebSocket): by its address, or by itself when the code finds one.
 */
(function (global) {
  'use strict';
  const RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'], STUN = [{urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302']}, {urls: 'stun:stun.cloudflare.com:3478'}];
  const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', PORT = 27115, te = new TextEncoder(), td = new TextDecoder(), BIG = 60000, now = () => performance.now(), hex = b => [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, '0')).join(''), rand = n => crypto.getRandomValues(new Uint8Array(n));
  const newCode = () => { const b = rand(8); let s = ''; for (let i = 0; i < 8; i++) s += (i === 4 ? '-' : '') + LETTERS[b[i] % LETTERS.length]; return s; }, tidy = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), isAddress = s => /[.:]/.test(s) || /^localhost$/i.test(s.trim());

  // ---------------------------------------------------------------- the sealed notes
  async function secret(code) {
    const raw = te.encode('tiki invasion ' + tidy(code)), base = await crypto.subtle.importKey('raw', raw, 'PBKDF2', false, ['deriveKey', 'deriveBits']), salt = te.encode('klopsz studios'), P = {name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 60000};
    const bits = new Uint8Array(await crypto.subtle.deriveBits(P, base, 512)), key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
    return {topic: 'tikiinv/' + hex(bits.slice(32, 48)), async seal(o) { const iv = rand(12), c = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, te.encode(JSON.stringify(o)))), out = new Uint8Array(12 + c.length); out.set(iv); out.set(c, 12); return out; }, async open(b) { try { return JSON.parse(td.decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: b.slice(0, 12)}, key, b.slice(12)))); } catch (e) { return null; } }};
  }

  // ---------------------------------------------------------------- a relay: just enough MQTT to leave a note and hear one
  class Relay {
    constructor(url, topic, heard, up) { this.url = url; this.topic = topic; this.heard = heard; this.up = up; this.ok = false; this.dead = false; this.wait = 1500; this.open(); }
    open() {
      if (this.dead) return; let w; try { w = this.ws = new WebSocket(this.url, 'mqtt'); } catch (e) { return this.again(); } w.binaryType = 'arraybuffer'; let buf = new Uint8Array(0);
      const str = s => { const b = te.encode(s); return [b.length >> 8, b.length & 255, ...b]; }, pack = (t, body) => { const L = []; let n = body.length; do { let d = n % 128; n = (n / 128) | 0; if (n) d |= 128; L.push(d); } while (n); const o = new Uint8Array(1 + L.length + body.length); o[0] = t; o.set(L, 1); o.set(body, 1 + L.length); return o; }; this.pack = pack; this.str = str;
      w.onopen = () => w.send(pack(0x10, [...str('MQTT'), 4, 2, 0, 50, ...str('tiki' + hex(rand(8)))]));
      w.onmessage = e => { const a = new Uint8Array(e.data), j = new Uint8Array(buf.length + a.length); j.set(buf); j.set(a, buf.length); buf = j; for (;;) { let n = 0, m = 1, p = 1, d; if (buf.length < 2) return; do { if (p >= buf.length) return; d = buf[p++]; n += (d & 127) * m; m *= 128; } while (d & 128); if (buf.length < p + n) return; this.got(buf[0], buf.slice(p, p + n)); buf = buf.slice(p + n); } };
      w.onclose = () => { this.ok = false; clearInterval(this.ping); this.again(); }; w.onerror = () => {};
    }
    again() { if (this.dead) return; setTimeout(() => this.open(), this.wait); this.wait = Math.min(30000, this.wait * 1.7); }
    got(t, b) {
      if (t >> 4 === 2) { if (b[1]) { this.ws.close(); return; } this.ws.send(this.pack(0x82, [0, 1, ...this.str(this.topic), 0])); this.ping = setInterval(() => { try { this.ws.send(new Uint8Array([0xc0, 0])); } catch (e) { /* closing */ } }, 25000); }
      else if (t >> 4 === 9) { this.ok = true; this.wait = 1500; this.up(this); } else if (t >> 4 === 3) { const n = b[0] << 8 | b[1]; this.heard(b.slice(2 + n + (t & 6 ? 2 : 0)), this); }
    }
    say(topic, bytes) { if (!this.ok) return false; const s = this.str(topic), o = new Uint8Array(s.length + bytes.length); o.set(s); o.set(bytes, s.length); try { this.ws.send(this.pack(0x30, o)); return true; } catch (e) { return false; } }
    close() { this.dead = true; clearInterval(this.ping); try { this.ws.close(); } catch (e) { /* was already */ } }
  }

  // ---------------------------------------------------------------- a connection, whatever it runs over. raw: {send(data), fast(bytes) or null, room(): bytes waiting, close()}
  class Conn {
    constructor(raw, how) { this.raw = raw; this.how = how; this.on = {}; this.rtt = 0; this.open = true; this.parts = new Map(); this.seq = 0; this.heardAt = now(); this.queue = []; this.sent = this.got = 0; let beat = now(); this.beat = setInterval(() => { const t = now(); if (t - beat > 4000) this.heardAt = t; beat = t; /* (this computer itself stood still: loading) */ if (t - this.heardAt > 20000) return this.close('lost'); this._r('!p' + now().toFixed(1)); }, 1500); }
    _r(d) { if (this.open) try { this.raw.send(d); this.sent += d.length || d.byteLength || 0; } catch (e) { /* closing */ } }
    send(d) { if (typeof d !== 'string' || d.length < BIG) return this._r(d); const id = ++this.seq, n = Math.ceil(d.length / BIG); for (let i = 0; i < n; i++) this._r('!c' + id + ',' + i + ',' + n + ',' + d.slice(i * BIG, (i + 1) * BIG)); }
    fast(b) { if (!this.open) return false; if (this.raw.room() > 200000) return false; this.sent += b.byteLength; if (this.raw.fast) return this.raw.fast(b); this._r(b); return true; }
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
    end(why) { if (!this.open) return; this.open = false; this.why = why; clearInterval(this.beat); if (this.on.close) this.on.close(why); try { if (why !== 'closed') this.raw.close(); } catch (e) { /* gone */ } }
  }
  function overRTC(pc, done, fail) {
    const ch = {}; let c = null, over = false; const ready = () => { if (c || !ch.r || !ch.u || ch.r.readyState !== 'open' || ch.u.readyState !== 'open') return; c = new Conn({send: d => ch.r.send(d), fast: b => { if (ch.u.bufferedAmount > 120000) return false; ch.u.send(b); return true; }, room: () => ch.r.bufferedAmount, close: () => pc.close()}, 'direct'); for (const k of ['r', 'u']) { ch[k].onmessage = e => c.heard(e.data); ch[k].onclose = () => c.end('lost'); } for (const d of early) c.heard(d); done(c); }, early = [];
    const take = d => { const k = d.label === 'u' ? 'u' : 'r'; ch[k] = d; d.binaryType = 'arraybuffer'; d.onopen = ready; d.onmessage = e => early.push(e.data); ready(); };
    pc.oniceconnectionstatechange = () => { const s = pc.iceConnectionState; if (s === 'failed' || s === 'closed') { if (c) c.end('lost'); else if (!over) { over = true; fail('no way through'); } } }; return take;
  }
  /** all the ways to reach us, or as many as turned up in time */
  const gathered = (pc, ms) => new Promise(r => { let t = 0; const ok = () => { clearTimeout(t); r(); }; if (pc.iceGatheringState === 'complete') return r(); t = setTimeout(ok, ms); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') ok(); }); });
  const sdp = pc => pc.localDescription.sdp;
  function overSocket(ws) { const c = new Conn({send: d => ws.send(d), fast: null, room: () => ws.bufferedAmount, close: () => ws.close()}, 'port'); ws.onmessage = e => c.heard(e.data); ws.onclose = () => c.end('lost'); return c; }

  const opt = {relays: RELAYS, stun: STUN};
  /** be somewhere people can come to */
  function host(o) {
    const H = {code: o.code || newCode(), relays: 0, close() { H.dead = true; clearInterval(H.look); for (const r of R) r.close(); }}, seen = new Map(), R = []; const say = t => o.on.status && o.on.status(t);
    secret(H.code).then(K => {
      if (H.dead) return; for (const url of opt.relays) R.push(new Relay(url, K.topic + '/s', async (b, relay) => {
        const q = await K.open(b); if (!q || !q.id || H.dead) return; const was = seen.get(q.id); if (was) { if (was.answer) relay.say(K.topic + '/' + q.id, was.answer); return; } const me = {t: now(), answer: null}; seen.set(q.id, me); for (const [k, v] of seen) if (now() - v.t > 120000) seen.delete(k);
        const back = async a => { me.answer = await K.seal(a); for (const r of R) r.say(K.topic + '/' + q.id, me.answer); }, info = o.info ? o.info() : {}; if (q.v !== undefined && info.v !== undefined && q.v !== info.v || info.full) return back({info});
        try { const pc = new RTCPeerConnection({iceServers: opt.stun}); const take = overRTC(pc, c => o.on.open(c), () => {}); pc.ondatachannel = e => take(e.channel); await pc.setRemoteDescription({type: 'offer', sdp: q.sdp}); await pc.setLocalDescription(await pc.createAnswer()); await gathered(pc, 2500); await back({sdp: sdp(pc), info, port: o.direct ? o.direct() : ''}); setTimeout(() => { if (pc.connectionState !== 'connected') pc.close(); }, 40000); } catch (e) { say('could not answer: ' + e.message); await back({info, port: o.direct ? o.direct() : ''}); }
      }, () => { H.relays = R.filter(r => r.ok).length; say('ready'); })); let off = 0; H.look = setInterval(() => { const n = R.filter(r => r.ok).length; if (n === H.relays && !(off && n)) { if (!n && ++off === 3) say('offline'); return; } H.relays = n; off = n ? 0 : 1; if (n) say('ready'); }, 4000);
    }); return H;
  }
  const byPort = (a, ms) => new Promise((ok, no) => { let ws; const s = a.trim().replace(/^ws:\/\//, ''), at = /:\d+$/.test(s) ? s : s + ':' + PORT; try { ws = new WebSocket('ws://' + at); } catch (e) { return no(new Error('Not an address.')); } ws.binaryType = 'arraybuffer'; const t = setTimeout(() => { ws.onclose = null; ws.close(); no(new Error('No answer from that address.')); }, ms); ws.onopen = () => { clearTimeout(t); ok(overSocket(ws)); }; ws.onclose = () => { clearTimeout(t); no(new Error('No answer from that address.')); }; });
  /** go to it: by its code, or by its address. The error's text is for people to read; error.info: what the server said about itself */
  /** this computer's address as the internet sees it, or '' */
  const myAddress = () => new Promise(ok => { let pc; const end = v => { try { pc.close(); } catch (e) { /* gone */ } ok(v); }; try { pc = new RTCPeerConnection({iceServers: opt.stun}); pc.createDataChannel('x'); pc.onicecandidate = e => { const c = e.candidate && e.candidate.candidate; if (c && / typ srflx /.test(c)) end(c.split(' ')[4]); }; pc.createOffer().then(o => pc.setLocalDescription(o)); setTimeout(() => end(''), 5000); } catch (e) { ok(''); } });
  /** why two versions of the game don't go together, in words */
  const other = (a, b) => { const x = /^(\D*)(\d+)$/.exec(a && a.v || ''), y = /^(\D*)(\d+)$/.exec(b && b.v || ''); return x && y && x[1] === y[1] ? `The server has version ${x[2]} of the game, you have ${y[2]}. ${+x[2] < +y[2] ? 'It will get the new one when nobody is on it.' : 'Start your game again to get the new one.'}` : 'The server has another version of the game.'; };
  async function join(where, o = {}) {
    const say = t => o.status && o.status(t); where = String(where || '').trim(); if (!where) throw new Error('Type a code first.'); if (isAddress(where)) { say('Connecting'); return byPort(where, 9000); }
    if (tidy(where).length !== 8) throw new Error('A code has eight letters and numbers.'); say('Looking for the server'); const K = await secret(where), id = hex(rand(8)), R = [], pc = new RTCPeerConnection({iceServers: opt.stun}); let stop = null;
    try {
      const got = new Promise((ok, no) => { stop = no; const take = overRTC(pc, ok, () => no(Object.assign(new Error('blocked'), {way: true}))); take(pc.createDataChannel('r')); take(pc.createDataChannel('u', {ordered: false, maxRetransmits: 0})); }); got.catch(() => {});
      await pc.setLocalDescription(await pc.createOffer()); await gathered(pc, 2500); const note = await K.seal(Object.assign({id, sdp: sdp(pc)}, o.info || {})); let answered = null;
      const heard = new Promise(ok => { for (const url of opt.relays) R.push(new Relay(url, K.topic + '/' + id, async b => { const a = await K.open(b); if (a && !answered) { answered = a; ok(a); } }, r => r.say(K.topic + '/s', note))); }), again = setInterval(() => { if (!answered) for (const r of R) r.say(K.topic + '/s', note); }, 2500);
      const a = await Promise.race([heard, new Promise((_, no) => setTimeout(() => no(new Error(R.some(r => r.ok) ? 'No server with that code is running.' : 'Could not get online to look for it.')), o.wait || 16000))]).finally(() => clearInterval(again));
      if (a.info && a.info.full) throw Object.assign(new Error('The server is full.'), {info: a.info}); if (!a.sdp && !a.port) throw Object.assign(new Error(other(a.info, o.info)), {info: a.info}); say('Connecting');
      if (a.sdp) { try { await pc.setRemoteDescription({type: 'answer', sdp: a.sdp}); const c = await Promise.race([got, new Promise((_, no) => setTimeout(() => no(Object.assign(new Error('blocked'), {way: true})), 14000))]); c.info = a.info; return c; } catch (e) { if (!a.port) throw new Error('Found it, but the two connections could not reach each other. The server needs its port ' + PORT + ' opened.'); } }
      const c = await byPort(a.port, 9000); c.info = a.info; pc.close(); return c;
    } catch (e) { pc.close(); throw e; } finally { for (const r of R) r.close(); }
  }
  global.Net = {myAddress, other, host, join, newCode, tidy, isAddress, Conn, overSocket, PORT, opt};
})(typeof window !== 'undefined' ? window : globalThis);
