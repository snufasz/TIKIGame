// node smoke_update.js <installed exe> <folder with a newer installer> <its version>: starts the installed one, which has to fetch the newer program, put it in place and open again by itself
const {spawn, execSync} = require('child_process'), http = require('http'), fs = require('fs'), path = require('path'); const [exe, dir, v] = process.argv.slice(2), wait = ms => new Promise(r => setTimeout(r, ms));
const srv = http.createServer((q, r) => { const f = path.join(dir, decodeURIComponent(q.url.split('?')[0])); console.log('asked for', q.url, q.headers.range || ''); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } const n = fs.statSync(f).size; r.writeHead(200, {'content-length': n}); fs.createReadStream(f).pipe(r); });
srv.listen(0, '127.0.0.1', async () => {
  const name = path.basename(exe, '.exe'), log = path.join(process.env.APPDATA, name, 'log.txt'), read = () => { try { return fs.readFileSync(log, 'utf8'); } catch (e) { return ''; } }; try { fs.unlinkSync(log); } catch (e) { /* none */ }
  const p = spawn(exe, [], {env: {...process.env, TIKI_FEED: `http://127.0.0.1:${srv.address().port}`}, stdio: 'ignore', detached: true}); p.unref(); let ok = false; const t0 = Date.now();
  while (Date.now() - t0 < 240000 && !ok) { await wait(2000); ok = new RegExp('start \\w+ \\d+ program ' + v.replace(/\./g, '\\.')).test(read()); }
  console.log(read()); let run = ''; try { run = execSync('tasklist /FI "IMAGENAME eq ' + name + '.exe"').toString(); } catch (e) { /* no matter */ } console.log(run, ok ? 'opened again by itself after ' + Math.round((Date.now() - t0) / 1000) + ' s' : 'NOT UPDATED'); try { execSync('taskkill /F /IM "' + name + '.exe"'); } catch (e) { /* closed */ } process.exit(ok && run.includes(name) ? 0 : 1);
});
