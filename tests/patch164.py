"""Patch 1.64 checks (a sign-in ends 10 hours after the password was typed), called by run-tests.py.
`ONLY=patch164 python3 tests/run-tests.py` runs just these. Made-up data only."""
import os, json, time, base64

H = 3600000


def age(p, hours):
    """Make this sign-in look that many hours old."""
    p.evaluate("h => localStorage.setItem('bat.signedIn', JSON.stringify({id: S.session.user.id, at: Date.now() - h}))", int(hours * H))


def signed_out_view(p):
    p.wait_for_selector("#loginView:not([hidden])", timeout=8000)


def run(b, page_for, check, OUT):
    print("Sign-in time limit (Patch 1.64)")
    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    url = p.url
    check("a new sign-in shows no sign-out line", p.is_hidden("#outLine"))
    p.click("#meBtn")
    check("the name menu says when the sign-in ends", p.inner_text("#meUntil").startswith("Signed in until "), p.inner_text("#meUntil"))
    p.click("#meBtn")

    age(p, 9.9); p.evaluate("sessionCheck()")
    check("the last 10 minutes show when they'll be asked again", p.is_visible("#outLine") and "sign in again at" in p.inner_text("#outLine"), p.inner_text("#outLine"))
    p.wait_for_timeout(500); p.screenshot(path=os.path.join(OUT, "p164-warning-1366.png"))

    p.click("#addBtn"); p.wait_for_selector("#fSiteName"); p.fill("#fSiteName", "Half Typed Clinic")
    age(p, 10.1); p.evaluate("UPD.last = Date.now(); sessionCheck()"); p.wait_for_timeout(300)
    check("someone still typing in an entry isn't cut off at 10 hours", p.is_visible("#fSiteName") and p.is_hidden("#loginView"))
    p.evaluate("UPD.last = Date.now() - 6 * 60000; sessionCheck()")
    signed_out_view(p)
    check("5 minutes without touching it ends the sign-in, pop-up and all", p.is_hidden("#appView"))
    check("the sign-in screen says why", p.is_visible("#liNote") and "10 hours" in p.inner_text("#liNote"))
    p.screenshot(path=os.path.join(OUT, "p164-signin-1366.png"))
    p.set_viewport_size({"width": 440, "height": 916}); p.wait_for_timeout(200)
    p.screenshot(path=os.path.join(OUT, "p164-signin-440.png"))

    p.fill("#liEmail", "josh@example.com"); p.fill("#liPw", "password1"); p.click("#liBtn"); p.wait_for_selector(".row")
    p.wait_for_timeout(300)
    check("signing in again starts a new 10 hours", p.is_hidden("#outLine") and p.evaluate("sessionEndsAt() - Date.now() > 9.9 * 3600000"))
    check("and clears the message for next time", p.evaluate("!localStorage.getItem('bat.timedOut')"))

    p.set_viewport_size({"width": 1366, "height": 900})
    p.click("#addBtn"); p.wait_for_selector("#fSiteName"); p.fill("#fSiteName", "Half Typed Clinic")
    age(p, 10.6); p.evaluate("UPD.last = Date.now(); sessionCheck()")
    signed_out_view(p)
    check("30 minutes over is the limit, even while typing", p.is_visible("#liNote"))
    check("no page errors", not errs, errs)
    p.context.close()

    real_library(b, url, check)


def jwt(hours_ago, sid="sess-164"):
    enc = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip("=")
    now = int(time.time())
    return ".".join([enc({"alg": "HS256", "typ": "JWT"}),
                     enc({"sub": "u-164", "session_id": sid, "exp": now + 1800, "role": "authenticated",
                          "amr": [{"method": "password", "timestamp": now - int(hours_ago * 3600)}]}), "sig"])


def real_library(b, url, check):
    """The real api.js and supabase-js against a fake server: a saved sign-in from before this patch (no stamp, only
    the time inside the token), with the server answering and with no network at all."""
    KEY = "sb-pqibwmxoeltuxwtxwiem-auth-token"
    for label, hours, online in (("2 days old, online", 48, True), ("2 days old, no network", 48, False), ("2 hours old", 2, True)):
        ctx = b.new_context(viewport={"width": 1366, "height": 900})
        calls = []

        def server(route, online=online):
            calls.append(route.request.method + " " + route.request.url.split(".co", 1)[1])
            if not online:
                return route.abort()
            cors = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}
            if route.request.method == "OPTIONS" or "/logout" in route.request.url:
                return route.fulfill(status=204, headers=cors)
            return route.fulfill(status=200, headers=cors, content_type="application/json", body="[]")

        ctx.route("**/fonts.googleapis.com/**", lambda r: r.abort())
        ctx.route("**/fonts.gstatic.com/**", lambda r: r.abort())
        ctx.route("**/*.supabase.co/**", server)
        saved = {"access_token": jwt(hours), "refresh_token": "r", "token_type": "bearer", "expires_in": 1800,
                 "expires_at": int(time.time()) + 1800, "user": {"id": "u-164", "email": "x@example.com", "user_metadata": {"pw_set": True}}}
        ctx.add_init_script("if (!sessionStorage.getItem('seeded')){ sessionStorage.setItem('seeded','1'); localStorage.setItem(%s, %s); }" % (json.dumps(KEY), json.dumps(json.dumps(saved))))
        p = ctx.new_page(); errs = []
        p.on("pageerror", lambda e: errs.append(str(e)))
        p.goto(url)
        if hours > 10:
            signed_out_view(p); p.wait_for_timeout(300)
            check(f"real library, {label}: asked to sign in", p.is_visible("#liNote"))
            check(f"real library, {label}: the saved sign-in is gone from the computer", p.evaluate("k => !localStorage.getItem(k)", KEY))
            check(f"real library, {label}: nothing from the tracker was read", not any("/rest/v1/" in c for c in calls), calls)
            if online:
                out = [c for c in calls if "/logout" in c]
                check(f"real library, {label}: only this computer is signed out (scope=local)", out and all("scope=local" in c for c in out), out)
        else:
            p.wait_for_timeout(1500)
            check(f"real library, {label}: stays signed in", p.is_visible("#appView") and p.is_hidden("#loginView"))
        check(f"real library, {label}: no page errors", not errs, errs)
        ctx.close()
