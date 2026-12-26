/*
 * discord.js — what you're doing in the game, on your Discord profile. Talks to the Discord program on this computer (a named pipe; nothing goes over the internet from here):
 *   frames of [kind, length, JSON]; first {v: 1, client_id}, then SET_ACTIVITY whenever something changed. No Discord running: tries again now and then, and nobody hears about it.
 *
 *   const d = new Discord(log); d.show({id, details, state, start, party: [2, 12]});  d.show(null);  d.end();
 */
const net = require('net'), path = require('path'), crypto = require('crypto');
const PICTURE = 'https://raw.githubusercontent.com/snufasz/TIKIGame/main/desktop/shell/icon.png', GAP = 5000, AGAIN = 20000;
const pipe = n => process.platform === 'win32' ? '\\\\?\\pipe\\discord-ipc-' + n : path.join(process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || '/tmp', 'discord-ipc-' + n);
const line = s => { s = String(s === undefined || s === null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 120); return s.length >= 2 ? s : undefined; };
class Discord {
  constructor(log = () => {}) { this.log = log; this.want = null; this.sent = ''; this.at = 0; this.sock = null; this.up = false; this.t = null; this.wait = 0; this.party = crypto.randomBytes(8).toString('hex'); }
  /** only what's allowed gets through, whatever the page says */
  static tidy(q, party = 'x') {
    if (!q || typeof q !== 'object' || !/^\d{17,20}$/.test(q.id)) return null; const a = {instance: false, assets: {large_image: PICTURE, large_text: 'Tiki Invasion'}}, d = line(q.details), s = line(q.state), t = Math.round(+q.start); if (d) a.details = d; if (s) a.state = s; if (t > 1e12 && t <= Date.now() + 5000) a.timestamps = {start: t};
    if (Array.isArray(q.party) && q.party[0] >= 1 && q.party[1] >= q.party[0] && q.party[1] <= 64) a.party = {id: party, size: [q.party[0] | 0, q.party[1] | 0]}; return {id: q.id, a};
  }
  show(q) { const w = Discord.tidy(q, this.party); if (w && this.want && w.id !== this.want.id) this._shut(); this.want = w; this._soon(); }
  end() { clearTimeout(this.t); this.want = null; this._shut(); }
  _soon(ms = 0) { if (this.t) return; const free = Math.max(ms, this.at + GAP - Date.now(), this.wait - Date.now(), 0); this.t = setTimeout(() => { this.t = null; this._go(); }, free); if (this.t.unref) this.t.unref(); }
  _go() {
    if (!this.sock) { if (this.want) this._open(0); return; } if (!this.up) return; const s = JSON.stringify(this.want && this.want.a); if (s === this.sent) return; this.sent = s; this.at = Date.now();          // (Discord takes about five of these in twenty seconds)
    this._send(1, {cmd: 'SET_ACTIVITY', args: {pid: process.pid, ...(this.want ? {activity: this.want.a} : {})}, nonce: crypto.randomUUID()});
  }
  _open(n) {
    if (n > 9) { this.wait = Date.now() + AGAIN; this._soon(); return; } const s = net.createConnection(pipe(n)); this.sock = s; let got = Buffer.alloc(0), was = false;
    s.on('connect', () => { was = true; this._send(0, {v: 1, client_id: this.want ? this.want.id : ''}); });
    s.on('data', b => { got = Buffer.concat([got, b]); while (got.length >= 8) { const k = got.readInt32LE(0), l = got.readInt32LE(4); if (l < 0 || l > 1e6) return s.destroy(); if (got.length < 8 + l) return; const t = got.subarray(8, 8 + l).toString('utf8'); got = got.subarray(8 + l); let m = null; try { m = JSON.parse(t); } catch (e) { /* not for us */ } if (k === 3) this._send(4, m); else if (k === 2) { this.log('discord closed:', t.slice(0, 200)); s.destroy(); } else if (m && m.evt === 'READY') { this.up = true; this.sent = ''; this.at = 0; this.log('on Discord'); this._go(); } else if (m && m.evt === 'ERROR') this.log('discord:', t.slice(0, 300)); } });
    s.on('error', () => {}); s.on('close', () => { if (this.sock !== s) return; this.sock = null; this.up = false; this.sent = ''; if (!was) { if (this.want) this._open(n + 1); } else { this.wait = Date.now() + AGAIN; if (this.want) this._soon(); } });
  }
  _send(k, o) { if (!this.sock) return; const b = Buffer.from(JSON.stringify(o)), h = Buffer.alloc(8); h.writeInt32LE(k, 0); h.writeInt32LE(b.length, 4); try { this.sock.write(Buffer.concat([h, b])); } catch (e) { /* it's closing */ } }
  _shut() { const s = this.sock; this.sock = null; this.up = false; this.sent = ''; if (s) s.destroy(); }
}
module.exports = {Discord, pipe};
