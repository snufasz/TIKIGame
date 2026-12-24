/*
 * updater.js — keeps the game's files the newest ones. Shared by the game and the server.
 *
 * On GitHub there's a branch for each channel (test: every change; stable: when it's said to be good). A branch holds game/ and manifest.json:
 *   {v: 12, date, label, files: {'game.js': ['<sha256>', <bytes>], ...}}
 * Here every file is kept once, under the name of its hash, in <dir>/files; <dir>/<channel>.json is the manifest in use. So an update fetches only what changed, a
 * half-finished one changes nothing, and without internet the last good version runs.
 */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
class Updater {
  /** o: {repo: 'owner/name', channel, dir, bundled: folder with the files the exe came with, base: another address (for trying it out), get(url, ms) -> Buffer} */
  constructor(o) { Object.assign(this, o); this.files = path.join(o.dir, 'files'); fs.mkdirSync(this.files, {recursive: true}); this.now = this._read(this._cur()) || null; this._seed(); }
  _cur() { return path.join(this.dir, this.channel + '.json'); }
  _read(p) { try { const m = JSON.parse(fs.readFileSync(p, 'utf8')); return m && m.files && m.files['index.html'] ? m : null; } catch (e) { return null; } }
  _has(h, size) { try { return fs.statSync(path.join(this.files, h)).size === size; } catch (e) { return false; } }
  _whole(m) { return Object.values(m.files).every(([h, n]) => this._has(h, n)); }
  _write(p, data) { const t = p + '.' + process.pid + '.tmp'; fs.writeFileSync(t, data); fs.renameSync(t, p); }
  /** the files the exe was made with: used the first time, or if they're newer than what's here */
  _seed() {
    if (this.now && !this._whole(this.now)) this.now = null; const m = this.bundled && this._read(path.join(this.bundled, 'manifest.json')); if (!m || this.now && this.now.v >= m.v) return;
    for (const [f, [h, n]] of Object.entries(m.files)) if (!this._has(h, n)) this._write(path.join(this.files, h), fs.readFileSync(path.join(this.bundled, 'game', f))); this._write(this._cur(), JSON.stringify(m)); this.now = m;
  }
  /** the file behind a path of the game, or null */
  file(f) { const q = this.now && Object.prototype.hasOwnProperty.call(this.now.files, f) && this.now.files[f]; return q ? path.join(this.files, q[0]) : null; }
  /** where the newest files are: an address with the commit in it, so that nothing old can come out of a cache on the way */
  async _where() {
    if (this.base) return this.base; const t = (await this.get(`https://github.com/${this.repo}.git/info/refs?service=git-upload-pack`, 8000)).toString('latin1'), m = new RegExp('([0-9a-f]{40}) refs/heads/' + this.channel + '\\n').exec(t); if (!m) throw new Error('no ' + this.channel + ' version yet'); return `https://raw.githubusercontent.com/${this.repo}/${m[1]}`;
  }
  /** is there a newer one? -> its manifest with .at, or null */
  async look() {
    const at = await this._where(); if (at === this.seenAt && !this.base) return null; const m = JSON.parse((await this.get(at + '/manifest.json', 8000)).toString('utf8')); if (!m || typeof m.v !== 'number' || !m.files || !m.files['index.html']) throw new Error('bad manifest');
    for (const [f, q] of Object.entries(m.files)) if (!/^[\w-]+(?:[./][\w-]+)*$/.test(f) || !Array.isArray(q) || !/^[0-9a-f]{64}$/.test(q[0]) || !(q[1] >= 0 && q[1] < 2e8)) throw new Error('bad manifest');
    if (this.now && this.now.v === m.v && JSON.stringify(this.now.files) === JSON.stringify(m.files)) { this.seenAt = at; return null; } m.at = at; return m;
  }
  /** fetch what's missing of it (and check every byte), then it's the one in use. tell(done, all, bytes left) */
  async take(m, tell = () => {}) {
    const todo = [...new Map(Object.entries(m.files).filter(([, [h, n]]) => !this._has(h, n)).map(([f, q]) => [q[0], [f, ...q]])).values()], all = todo.length; let done = 0; tell(0, all);
    const one = async () => { for (let q = todo.shift(); q; q = todo.shift()) { const [f, h, n] = q; let b = null; for (let k = 0; k < 3 && !b; k++) { try { const d = await this.get(m.at + '/game/' + f, 60000); if (d.length === n && sha(d) === h) b = d; } catch (e) { if (k === 2) throw e; } if (!b) await new Promise(r => setTimeout(r, 400 * (k + 1))); } if (!b) throw new Error(f + ' came out wrong'); this._write(path.join(this.files, h), b); tell(++done, all); } };
    await Promise.all(Array.from({length: 6}, one)); const {at, ...rest} = m, was = this.now; this._write(this._cur(), JSON.stringify(rest)); this.now = rest; this.seenAt = at; this._tidy(was); return rest;
  }
  /** files no version in use needs any more */
  _tidy(was) { try { const keep = new Set(); for (const p of fs.readdirSync(this.dir)) if (p.endsWith('.json')) { const m = this._read(path.join(this.dir, p)); if (m) for (const q of Object.values(m.files)) keep.add(q[0]); } if (was) for (const q of Object.values(was.files)) keep.add(q[0]); for (const f of fs.readdirSync(this.files)) if (!keep.has(f)) fs.unlinkSync(path.join(this.files, f)); } catch (e) { /* next time */ } }
}
module.exports = {Updater, sha};
