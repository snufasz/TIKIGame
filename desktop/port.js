/* The server's open port: WebSocket connections for people who come by address, and asking the router to let them through (UPnP). The page does the talking, this only carries it. */
const http = require('http'), dgram = require('dgram'), os = require('os'); const P = {on: () => {}}; let srv = null, wss = null, n = 0, undo = null; const S = new Map();
P.open = async (port, router) => {
  P.shut(); const {WebSocketServer} = require('ws'), notes = []; try { srv = http.createServer((q, r) => { r.writeHead(200, {'content-type': 'text/plain'}); r.end('Tiki Invasion server'); }); await new Promise((ok, no) => { srv.once('error', no); srv.listen(port, () => ok()); }); } catch (e) { srv = null; return {ok: false, why: e.code === 'EADDRINUSE' ? `port ${port} is taken by another program` : e.message}; }
  wss = new WebSocketServer({server: srv, maxPayload: 4e6, perMessageDeflate: false}); wss.on('connection', w => { if (S.size > 40) return w.close(); const id = ++n; S.set(id, w); w._socket.setNoDelay(true); P.on(id, 'open'); w.on('message', (d, bin) => P.on(id, 'msg', bin ? new Uint8Array(d) : d.toString())); w.on('close', () => { S.delete(id); P.on(id, 'close'); }); w.on('error', () => w.terminate()); }); let ip = '';
  if (router) try { const r = await map(port); ip = r.ip; undo = r.undo; notes.push(`The router lets people in on port ${port}`); } catch (e) { notes.push(`The router did not open port ${port} (${e.message}). The join code works without it for most people`); }
  return {ok: true, ip, notes};
};
P.send = (id, d) => { const w = S.get(id); if (!w || w.readyState !== 1) return; if (typeof d !== 'string' && w.bufferedAmount > 2e5) return; w.send(d); }; P.drop = id => { const w = S.get(id); if (w) w.close(); };
P.shut = () => { for (const w of S.values()) w.terminate(); S.clear(); if (wss) wss.close(); if (srv) srv.close(); wss = srv = null; if (undo) { undo().catch(() => {}); undo = null; } };
// ---- UPnP: find the router, ask what it calls itself, then ask it for the port
const ask = (url, o = {}) => new Promise((ok, no) => { const q = http.request(url, {method: o.body ? 'POST' : 'GET', headers: o.headers, timeout: 4000}, r => { let t = ''; r.setEncoding('utf8'); r.on('data', c => { t += c; if (t.length > 3e5) r.destroy(); }); r.on('end', () => r.statusCode < 300 ? ok({t, from: r.socket}) : no(new Error('it said no, ' + r.statusCode))); }); let mine = ''; q.on('socket', s => s.once('connect', () => { mine = s.localAddress; q.mine = mine; })); q.on('timeout', () => q.destroy(new Error('no answer'))); q.on('error', no); q.end(o.body); ask.last = q; });
function find() {
  return new Promise((ok, no) => {
    const s = dgram.createSocket({type: 'udp4', reuseAddr: true}), t = setTimeout(() => { s.close(); no(new Error('no answer from it')); }, 3500); s.on('error', e => { clearTimeout(t); s.close(); no(e); });
    s.on('message', (b, from) => { const m = /^location:\s*(http:\/\/\S+)/im.exec(b.toString()); if (!m || !/InternetGateway|WANIP|WANPPP/i.test(b.toString())) return; try { if (new URL(m[1]).hostname !== from.address) return; } catch (e) { return; } clearTimeout(t); s.close(); ok(m[1]); });
    s.bind(() => { for (const st of ['urn:schemas-upnp-org:device:InternetGatewayDevice:1', 'urn:schemas-upnp-org:service:WANIPConnection:1', 'urn:schemas-upnp-org:service:WANPPPConnection:1']) { const b = Buffer.from(`M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: ${st}\r\n\r\n`); s.send(b, 1900, '239.255.255.250'); setTimeout(() => { try { s.send(b, 1900, '239.255.255.250'); } catch (e) { /* closed */ } }, 700); } });
  });
}
async function map(port) {
  const at = await find(), d = (await ask(at)).t, mine = ask.last.mine || Object.values(os.networkInterfaces()).flat().find(q => q.family === 'IPv4' && !q.internal)?.address; const sv = d.split('<service>').slice(1).find(q => /WAN(IP|PPP)Connection:\d/.test(q)); if (!sv) throw new Error('it cannot do that');
  const type = /<serviceType>\s*([^<\s]+)/.exec(sv)[1], ctl = new URL(/<controlURL>\s*([^<\s]+)/.exec(sv)[1], at).href, call = (a, x) => ask(ctl, {headers: {'content-type': 'text/xml; charset="utf-8"', soapaction: `"${type}#${a}"`}, body: `<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:${a} xmlns:u="${type}">${Object.entries(x).map(([k, v]) => `<${k}>${v}</${k}>`).join('')}</u:${a}></s:Body></s:Envelope>`});
  await call('AddPortMapping', {NewRemoteHost: '', NewExternalPort: port, NewProtocol: 'TCP', NewInternalPort: port, NewInternalClient: mine, NewEnabled: 1, NewPortMappingDescription: 'Tiki Invasion', NewLeaseDuration: 0}); let ip = ''; try { ip = /<NewExternalIPAddress>([^<]*)/.exec((await call('GetExternalIPAddress', {})).t)[1]; } catch (e) { /* the page finds out */ }
  return {ip, undo: () => call('DeletePortMapping', {NewRemoteHost: '', NewExternalPort: port, NewProtocol: 'TCP'})};
}
module.exports = P;
