"""joining by code over the real relays and the real internet (this can't be tried on the machine the game is made on)"""
import threading, http.server, functools, os, sys
from playwright.sync_api import sync_playwright
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=os.path.dirname(os.path.abspath(__file__)))); threading.Thread(target=srv.serve_forever, daemon=True).start(); bad = 0
with sync_playwright() as pw:
    b = pw.chromium.launch(); pages = [b.new_context().new_page() for _ in range(2)]; A, B = pages
    for p in pages: p.goto(f'http://127.0.0.1:{srv.server_port}/net.js'); p.set_content('<body></body>'); p.add_script_tag(url=f'http://127.0.0.1:{srv.server_port}/net.js')
    print('relays', A.evaluate('Net.opt.relays'), 'stun', A.evaluate('Net.opt.stun')); print('address', A.evaluate("Net.myAddress().then(a=>a?a.replace(/\\d+$/,'x'):'none')"))
    for url in A.evaluate('Net.opt.relays'):
        code = A.evaluate("url=>{window.G=[];Net.opt.relays=[url];window.H&&H.close();window.S='';window.H=Net.host({code:'',info:()=>({v:'t3',name:'Test'}),on:{status:t=>window.S=t,open(c){c.listen({msg(d){c.send('hello '+d)},close(){}})}}});return H.code}", url)
        try: A.wait_for_function("window.S==='ready'", timeout=15000)
        except Exception: print('NO  ', url, 'does not answer'); bad += 1; continue
        r = B.evaluate("async([c,url])=>{Net.opt.relays=[url];const t=performance.now();try{const k=await Net.join(c,{info:{v:'t3'}});const ms=Math.round(performance.now()-t),got=await new Promise(r=>{k.listen({msg:r,close:()=>r('closed')});k.send('bob');setTimeout(()=>r('nothing'),5000)});k.close();return [k.how,ms+' ms',got]}catch(e){return [e.message]}}", [code, url]); print('ok  ' if r[-1] == 'hello bob' else 'NO  ', url, r); bad += r[-1] != 'hello bob'
    # the go-between for two routers that won't have each other: is it there, and does a whole game connection fit through it?
    print('go-between', A.evaluate("""async()=>{const out=[];for(const urls of [...Net.opt.turn.urls.map(u=>[u])]){const all=await Net.opt.helpers(),T=all.find(s=>s.credential);const pc=new RTCPeerConnection({iceServers:[{...T,urls}],iceTransportPolicy:'relay'});const got=[],err=[];pc.onicecandidate=e=>{if(e.candidate)got.push(e.candidate.type)};pc.onicecandidateerror=e=>err.push(e.errorCode+' '+e.errorText);pc.createDataChannel('x');await pc.setLocalDescription(await pc.createOffer());await new Promise(r=>setTimeout(r,9000));pc.close();out.push([urls[0],got.length,err.slice(0,2)])}return out}"""))
    U = A.evaluate('window.RELAYS0') or None
    r = None
    for url in [['wss://broker.emqx.io:8084/mqtt'], ['wss://broker.hivemq.com:8884/mqtt']]:
        for p in pages: p.evaluate("u=>{Net.opt.policy='relay';Net.opt.relays=[u]}", url)
        code = A.evaluate("()=>{window.H&&H.close();window.S='';window.H=Net.host({code:'',info:()=>({v:'t3',name:'Test'}),on:{status:t=>window.S=t,open(c){c.listen({msg(d){c.send('hello '+d)},close(){}})}}});return H.code}")
        try: A.wait_for_function("window.S==='ready'", timeout=15000)
        except Exception: continue
        r = B.evaluate("async c=>{const t=performance.now();try{const k=await Net.join(c,{info:{v:'t3'}});const ms=Math.round(performance.now()-t),got=await new Promise(r=>{k.listen({msg:r,close:()=>r('closed')});k.send('bob');setTimeout(()=>r('nothing'),6000)});await new Promise(r=>setTimeout(r,4000));const rtt=Math.round(k.rtt);k.close();return [k.how,ms+' ms','ping '+rtt,got]}catch(e){return [e.message]}}", code); break
    print('a whole connection through it alone:', r)
    b.close()
sys.exit(bad == 3)
