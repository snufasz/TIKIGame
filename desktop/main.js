/* The game's exe: a window, the newest files (updater.js), and the few things a web page can't do by itself. */
const {app, BrowserWindow, protocol, net, session, ipcMain, shell, Menu} = require('electron'); const path = require('path'), fs = require('fs'), {pathToFileURL} = require('url'); const {Updater} = require('./updater');
const CONF = {...JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'))}, TEST = CONF.channel === 'test', TITLE = CONF.name;
// (it was called Tiki Zombies: what somebody already had goes along with the new name)
if (!process.env.TIKI_DATA) { const a = app.getPath('appData'), was = path.join(a, TITLE.replace('Invasion', 'Zombies')), is = path.join(a, TITLE); if (was !== is && fs.existsSync(was) && !fs.existsSync(is)) try { fs.renameSync(was, is); } catch (e) { /* starts afresh */ } }
app.setName(TITLE); if (process.env.TIKI_DATA) app.setPath('userData', process.env.TIKI_DATA);
app.commandLine.appendSwitch('ignore-gpu-blocklist'); app.commandLine.appendSwitch('force_high_performance_gpu'); app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); app.commandLine.appendSwitch('disable-background-timer-throttling'); app.commandLine.appendSwitch('disable-renderer-backgrounding');
protocol.registerSchemesAsPrivileged([{scheme: 'tiki', privileges: {standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true}}]);
const MIME = {html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', mp3: 'audio/mpeg', png: 'image/png', woff2: 'font/woff2', wasm: 'application/wasm'}, GAME = 'tiki://game/index.html#popout', START = 'tiki://shell/start.html';
let win = null, up = null, busy = false, ready = null, state = {text: ''};
const log = (...a) => { try { const p = path.join(app.getPath('userData'), 'log.txt'); if (fs.existsSync(p) && fs.statSync(p).size > 3e5) fs.unlinkSync(p); fs.appendFileSync(p, new Date().toISOString() + ' ' + a.join(' ') + '\n'); } catch (e) { /* no matter */ } };
async function get(url, ms) { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await net.fetch(url, {signal: c.signal, cache: 'no-store', credentials: 'omit'}); if (!r.ok) throw new Error(r.status + ' ' + url); return Buffer.from(await r.arrayBuffer()); } finally { clearTimeout(t); } }
if (!app.requestSingleInstanceLock() && !process.env.TIKI_DATA) app.quit(); else app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

const boxFile = () => path.join(app.getPath('userData'), 'window.json'), box = () => { try { return JSON.parse(fs.readFileSync(boxFile(), 'utf8')); } catch (e) { return {}; } };
function open() {
  const b = box(); win = new BrowserWindow({width: b.width || 1456, height: b.height || 860, x: b.x, y: b.y, minWidth: 640, minHeight: 400, title: TITLE, backgroundColor: '#0d130f', icon: path.join(__dirname, 'shell', 'icon.png'), show: false, autoHideMenuBar: true, fullscreen: !!b.full,
    webPreferences: {preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false}});
  if (b.max) win.maximize(); win.once('ready-to-show', () => win.show()); win.on('page-title-updated', e => e.preventDefault()); const keep = () => { if (win && !win.isDestroyed()) try { fs.writeFileSync(boxFile(), JSON.stringify({...win.getNormalBounds(), max: win.isMaximized(), full: win.isFullScreen()})); } catch (e) { /* no matter */ } }; win.on('close', keep); win.on('closed', () => { win = null; });
  win.webContents.setWindowOpenHandler(({url}) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return {action: 'deny'}; }); win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('tiki://')) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  // F11: whole screen. F5: again from the start, with the newest version. F12: what a programmer wants to see, in the test version
  win.webContents.on('before-input-event', (e, i) => { if (i.type !== 'keyDown' || i.isAutoRepeat) return; if (i.key === 'F11' || i.key === 'Enter' && i.alt) { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } else if (i.key === 'F5') { e.preventDefault(); begin(); } else if (i.key === 'F12' && TEST) { win.webContents.toggleDevTools(); e.preventDefault(); } });
  win.webContents.on('render-process-gone', (e, d) => { log('page gone', d.reason); if (d.reason !== 'clean-exit') begin(); }); win.webContents.on('console-message', d => { if (d.level === 'error') log('page:', d.message, d.sourceId + ':' + d.lineNumber); });
}
const say = (text, k = null) => { state = {text, k}; if (win && !win.isDestroyed()) win.webContents.send('tiki:start', state); };
const title = () => { if (win && !win.isDestroyed()) win.setTitle(TITLE + (up.now ? ' ' + up.now.v : '') + (ready ? '  ·  version ' + ready.v + ' is ready, press F5' : '')); };
/** look for a newer version, get it, start the game. Not longer than a few seconds if there's no answer: then the last one starts */
async function begin() {
  if (busy) return; busy = true; if (!win) open(); ready = null; if (up.next) { up.now = up.next; up.next = null; } title(); await win.loadURL(START).catch(() => {}); say('Looking for a new version'); let gave = false;
  try { const m = await Promise.race([up.look(), new Promise((_, n) => setTimeout(() => n(new Error('no answer')), up.now ? 7000 : 30000))]); if (m) { log('new version', m.v); await up.take(m, (a, b) => say(b ? `Getting version ${m.v}: ${a} of ${b}` : `Getting version ${m.v}`, b ? a / b : 1)); } } catch (e) { gave = true; log('update:', e.message); }
  if (!up.now) { say('Could not get the game. Check your internet, then press F5.'); busy = false; return; } if (!win) { busy = false; return; } title(); log('start', up.channel, up.now.v, gave ? '(no update)' : ''); await win.loadURL(GAME).catch(e => log('load:', e.message)); busy = false;
}
/** while you play: look now and then, and have it here already when you press F5 (or start the game the next time) */
async function peek() { if (busy || !win) return; busy = true; try { const m = await up.look(); if (m && !(ready && ready.v === m.v)) { const now = up.now, take = await up.take(m); up.now = now; up.next = ready = take; log('ready', take.v); title(); if (win) win.webContents.send('tiki:ready', take.v); } } catch (e) { /* later */ } busy = false; }
app.whenReady().then(() => {
  Menu.setApplicationMenu(null); up = new Updater({repo: CONF.repo, channel: CONF.channel, dir: path.join(app.getPath('userData'), 'game'), bundled: path.join(process.resourcesPath && app.isPackaged ? process.resourcesPath : __dirname, 'bundled'), base: process.env.TIKI_UPDATE || '', get});
  protocol.handle('tiki', async r => { const u = new URL(r.url), f = decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html', p = u.host === 'game' ? up.file(f) : u.host === 'shell' && /^[\w.-]+$/.test(f) ? path.join(__dirname, 'shell', f) : null; if (!p || !fs.existsSync(p)) return new Response('', {status: 404}); return new Response(await fs.promises.readFile(p), {headers: {'content-type': MIME[f.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-store'}}); });
  const own = url => String(url || '').startsWith('tiki://'), S = session.defaultSession; S.setPermissionRequestHandler((w, k, ok, d) => ok(own(d.requestingUrl || w.getURL()) && ['media', 'fullscreen', 'speaker-selection', 'pointerLock', 'clipboard-sanitized-write'].includes(k) && !(k === 'media' && (d.mediaTypes || []).includes('video')))); S.setPermissionCheckHandler((w, k, from) => own(from) && ['media', 'fullscreen', 'speaker-selection', 'pointerLock', 'clipboard-sanitized-write'].includes(k));
  begin(); setInterval(peek, +process.env.TIKI_PEEK || (TEST ? 30000 : 600000)); selfUpdate();
});
app.on('window-all-closed', () => app.quit());
const from = e => e.senderFrame && String(e.senderFrame.url).startsWith('tiki://');
ipcMain.handle('tiki:info', e => from(e) ? {name: TITLE, channel: CONF.channel, version: up.now ? up.now.v : 0, label: up.now ? up.now.label : '', shell: app.getVersion(), ready: ready ? ready.v : 0, start: state, full: !!win && win.isFullScreen()} : null);
ipcMain.on('tiki:do', (e, what, v) => { if (!from(e) || !win) return; if (what === 'quit') app.quit(); else if (what === 'restart') begin(); else if (what === 'full') win.setFullScreen(v === undefined ? !win.isFullScreen() : !!v); });
/** the exe itself, which hardly ever changes: fetched quietly, put in place when you close the game */
function selfUpdate() { if (!app.isPackaged || process.platform !== 'win32') return; try { const {autoUpdater} = require('electron-updater'); autoUpdater.logger = null; autoUpdater.setFeedURL({provider: 'generic', url: `https://github.com/${CONF.repo}/releases/download/exe`, channel: CONF.exe || 'latest'}); autoUpdater.autoInstallOnAppQuit = true; autoUpdater.on('error', e => log('exe update:', e.message)); autoUpdater.checkForUpdates().catch(() => {}); } catch (e) { log('exe update:', e.message); } }
