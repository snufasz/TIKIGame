"""which free go-betweens (TURN) are there at all?"""
import http.server, threading, functools, os, socket
from playwright.sync_api import sync_playwright
L = [['turn:staticauth.openrelay.metered.ca:80', None], ['turn:staticauth.openrelay.metered.ca:443?transport=tcp', None], ['turn:openrelay.metered.ca:80', ['openrelayproject', 'openrelayproject']], ['turn:openrelay.metered.ca:443?transport=tcp', ['openrelayproject', 'openrelayproject']], ['turn:standard.relay.metered.ca:80', ['openrelayproject', 'openrelayproject']], ['turn:freestun.net:3478', ['free', 'free']], ['turns:freestun.net:5350', ['free', 'free']]]
for h in sorted({q[0].split(':')[1] for q in L}):
    try: print('dns', h, sorted({a[4][0] for a in socket.getaddrinfo(h, 80)})[:3])
    except Exception as e: print('dns', h, 'NO', e)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=os.path.dirname(os.path.abspath(__file__)))); threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as pw:
    b = pw.chromium.launch(); p = b.new_page(); p.goto(f'http://127.0.0.1:{srv.server_port}/net.js'); p.set_content('<body></body>'); p.add_script_tag(url=f'http://127.0.0.1:{srv.server_port}/net.js')
    for url, c in L:
        r = p.evaluate("""async([url,c])=>{let s;if(c)s={urls:[url],username:c[0],credential:c[1]};else s={...(await Net.opt.helpers()).find(s=>s.credential),urls:[url]};const A=new RTCPeerConnection({iceServers:[s],iceTransportPolicy:'relay'}),B=new RTCPeerConnection({iceServers:[s],iceTransportPolicy:'relay'}),err=[];let n=0;A.onicecandidate=e=>{if(e.candidate){n++;B.addIceCandidate(e.candidate).catch(()=>{})}};B.onicecandidate=e=>{if(e.candidate)A.addIceCandidate(e.candidate).catch(()=>{})};A.onicecandidateerror=e=>err.push(e.errorCode+' '+e.errorText);const d=A.createDataChannel('x');const t0=performance.now();const ok=new Promise(r=>{B.ondatachannel=e=>e.channel.onmessage=m=>e.channel.send(m.data);d.onopen=()=>{const t=performance.now();d.onmessage=()=>r(['works',Math.round(t-t0)+' ms to open','ping '+Math.round(performance.now()-t)]);d.send('hi')};setTimeout(()=>r(['no',n+' ways',err.slice(0,2)]),14000)});await A.setLocalDescription(await A.createOffer());await B.setRemoteDescription(A.localDescription);await B.setLocalDescription(await B.createAnswer());await A.setRemoteDescription(B.localDescription);const r=await ok;A.close();B.close();return r}""", [url, c]); print('turn', url, r, flush=True)
    b.close()
