"""Audit 2, B1: the real vendor/supabase.js and api.js against a fake Supabase (everything stays on this computer).
Does Live come back after an ordinary drop, after the server closes the channel, and after it refuses a rejoin?
    python3 tests/live-reconnect.py <repo> drop|close|refuse 60
1.45: drop came back in 2 s; close and refuse never did. 1.46: all three come back, within about 30 s."""
import sys, os, json, time, functools, threading, http.server, socketserver
from playwright.sync_api import sync_playwright
ROOT=sys.argv[1]; MODE=sys.argv[2]; WAIT=float(sys.argv[3])
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
h=socketserver.ThreadingTCPServer(("127.0.0.1",0),functools.partial(Q,directory=ROOT)); threading.Thread(target=h.serve_forever,daemon=True).start()
URL=f"http://127.0.0.1:{h.server_address[1]}/index.html"
import base64
b64=lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip("=")
exp=int(time.time())+3600; U={"id":"00000000-0000-0000-0000-000000000001","aud":"authenticated","role":"authenticated","email":"t@example.com","user_metadata":{"pw_set":True}}
tok=b64({"alg":"HS256","typ":"JWT"})+"."+b64({"sub":U["id"],"exp":exp,"role":"authenticated"})+".c2ln"
sess={"access_token":tok,"token_type":"bearer","expires_in":3600,"expires_at":exp,"refresh_token":"r","user":U}
joins=[]; cur={}
def ws(w):
    cur["w"]=w
    def on(m):
        d=json.loads(m); ev=d["event"]
        if ev=="phx_join":
            joins.append(time.time()); d0=d["payload"]["config"]["postgres_changes"]
            if MODE=="refuse" and len(joins)==2: w.send(json.dumps({"topic":d["topic"],"event":"phx_reply","ref":d["ref"],"payload":{"status":"error","response":{"reason":"Token has expired"}}})); return
            w.send(json.dumps({"topic":d["topic"],"event":"phx_reply","ref":d["ref"],"payload":{"status":"ok","response":{"postgres_changes":[dict(x,id=i+1) for i,x in enumerate(d0)]}}})); cur["t"]=d["topic"]; cur["r"]=d["ref"]
        elif ev in("heartbeat","phx_leave"): w.send(json.dumps({"topic":d["topic"],"event":"phx_reply","ref":d["ref"],"payload":{"status":"ok","response":{}}}))
    w.on_message(on)
with sync_playwright() as pw:
    b=pw.chromium.launch(); c=b.new_context(); p=c.new_page()
    p.route("**/rest/v1/**",lambda r:r.fulfill(status=200,content_type="application/json",headers={"access-control-allow-origin":"*","access-control-allow-headers":"*"},body="[]"))
    p.route("**/auth/v1/**",lambda r:r.fulfill(status=200,content_type="application/json",headers={"access-control-allow-origin":"*","access-control-allow-headers":"*"},body=json.dumps(sess)))
    p.route("**/fonts.g*/**",lambda r:r.abort())
    p.route_web_socket("**/realtime/v1/websocket**",ws)
    p.add_init_script("localStorage.setItem('sb-pqibwmxoeltuxwtxwiem-auth-token', "+json.dumps(json.dumps(sess))+")")
    errs=[]; p.on("pageerror",lambda e:errs.append(str(e)))
    p.goto(URL); p.wait_for_timeout(2500); print("start  live:",p.evaluate("S.live"),"| joins:",len(joins),"|",p.inner_text("#syncTxt"))
    if MODE=="close": cur["w"].send(json.dumps({"topic":cur["t"],"event":"phx_close","ref":cur["r"],"payload":{}}))
    else: cur["w"].close()
    p.wait_for_timeout(1500); print("dropped live:",p.evaluate("S.live"))
    t=time.time()
    while time.time()-t<WAIT:
        p.wait_for_timeout(1000)
        if p.evaluate("S.live"): break
    print(f"after {time.time()-t:.0f}s live:",p.evaluate("S.live"),"| joins:",len(joins),"| errors:",errs)
