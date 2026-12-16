"""Audit 4 checks (Dec 16, 2026, the weekly bug audit), called by run-tests.py.
`ONLY=audit4 python3 tests/run-tests.py` runs just these. Each check describes the fixed behavior; they were run on
1.64 first to confirm each bug. All data is made up."""
import json, time, base64


def run(b, page_for, check, OUT):
    print("Audit 4 (Dec 16, 2026)")
    T = "window.__MOCK__.T"

    # D2: ticking "Added by Mistake" set skip_log before the delete. If the delete then failed, the flag stayed on the
    # entry, so a later normal Result In (box unticked) was silently left out of the Clinic Report.
    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    eid = p.evaluate(T + ".entries[0].id")
    p.evaluate("""() => { const real = API.remove; let n = 0;
        API.remove = async function(t, id, k){ if (t === 'entries' && n++ === 0) throw new Error('Failed to fetch'); return real.apply(this, arguments); }; }""")
    before = p.evaluate(T + ".clinic_log.length")
    p.evaluate("id => resultIn(id)", eid); p.wait_for_selector("#riSkip"); p.check("#riSkip"); p.click("#riYes"); p.wait_for_timeout(300)
    check("D2: a failed removal with the mistake box ticked keeps the entry", p.evaluate("id => " + T + ".entries.some(e => e.id === id)", eid))
    p.click("#riNo"); p.wait_for_timeout(200)
    p.evaluate("id => resultIn(id)", eid); p.wait_for_selector("#riYes"); p.click("#riYes"); p.wait_for_timeout(400)
    check("D2: removing it again without the box ticked counts it in the Clinic Report",
          p.evaluate(T + ".clinic_log.length") == before + 1, p.evaluate(T + ".clinic_log.length"))
    check("D2: no page errors", not [e for e in errs if "Failed to fetch" not in e], errs)
    p.context.close()

    # D3: typing a saved site name filled the code, phone, city and email of the FIRST saved site with that name. Quest's
    # network has hundreds of sites sharing a name with another (49 names, 363 sites on Dec 16), so two saved clinics
    # with the same name would fill the wrong clinic. A name matching more than one saved site must fill nothing.
    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    p.evaluate("""() => { const T = window.__MOCK__.T;
        T.sites.push({ id: 'sA', code: 'ZZ901', name: 'Testwell Occupational', phone: '555-301-0001', city: 'Fresno, CA', email: 'a@example.com' });
        T.sites.push({ id: 'sB', code: 'ZZ902', name: 'TESTWELL OCCUPATIONAL', phone: '555-301-0002', city: 'Reno, NV', email: 'b@example.com' });
        T.sites.push({ id: 'sC', code: 'ZZ903', name: 'Onlyone Clinic', phone: '555-301-0003', city: 'Boise, ID' });
        refreshAll(); }""")
    p.wait_for_timeout(300)
    p.click("#addBtn"); p.wait_for_selector("#fSiteName")
    p.fill("#fSiteName", "Testwell Occupational"); p.focus("#fDonor"); p.wait_for_timeout(300)
    vals = p.evaluate("['fSiteCode','fSitePhone','fSiteCity','fSiteEmail'].map(i => document.getElementById(i).value)")
    check("D3: a name shared by two saved sites fills nothing", vals == ["", "", "", ""], vals)
    check("D3: and says to use the site code", p.evaluate("!!document.querySelector('#siteSame') && !document.querySelector('#siteSame').hidden && /site code/i.test(document.querySelector('#siteSame').textContent)"))
    p.fill("#fSiteName", "Onlyone Clinic"); p.focus("#fDonor"); p.wait_for_timeout(300)
    vals = p.evaluate("['fSiteCode','fSitePhone','fSiteCity'].map(i => document.getElementById(i).value)")
    check("D3: a name only one saved site has still fills it (1.63)", vals[0] == "ZZ903" and vals[1] == "555-301-0003" and vals[2] == "Boise, ID", vals)
    check("D3: and the note goes away", p.evaluate("!document.querySelector('#siteSame') || document.querySelector('#siteSame').hidden"))
    p.fill("#fSiteName", ""); p.fill("#fSiteCode", ""); p.fill("#fSitePhone", ""); p.fill("#fSiteCity", "")
    p.fill("#fSiteName", "Testwell Occupational"); p.focus("#fDonor"); p.wait_for_timeout(200)
    p.screenshot(path=OUT + "/audit4-same-name.png", clip={"x": 0, "y": 0, "width": 1366, "height": 900})
    p.fill("#fSiteCode", "ZZ902"); p.focus("#fDonor"); p.wait_for_timeout(200)
    check("D3: typing the code hides the note", p.evaluate("document.querySelector('#siteSame').hidden"))
    # an entry for a third same-named clinic, not saved yet, must not borrow another clinic's details or overwrite them
    p.evaluate("""() => { const T = window.__MOCK__.T; T.entries[0].site_code = 'ZZ904'; T.entries[0].site_name = 'Testwell Occupational'; T.entries[0].site_city = ''; T.entries[0].site_phone = ''; }""")
    p.keyboard.press("Escape"); p.keyboard.press("Escape"); p.wait_for_timeout(200); p.evaluate("refreshAll()"); p.wait_for_timeout(300)
    e0 = p.evaluate("window.__MOCK__.T.entries[0].id")
    check("D3: an unsaved clinic with a shared name shows no other clinic's city or email",
          p.evaluate("id => { const e = S.entries.find(x => x.id === id); return cityOf(e) === '' && emailOf(e) === '' && !siteOf(e); }", e0))
    p.evaluate("rememberSite('ZZ904', 'Testwell Occupational', '555-301-0004', 'Elko, NV', 'c@example.com')"); p.wait_for_timeout(300)
    a = p.evaluate("window.__MOCK__.T.sites.find(s => s.id === 'sA')")
    check("D3: saving it leaves the other clinic's city and email alone", a["city"] == "Fresno, CA" and a.get("email") == "a@example.com", a)
    check("D3: and remembers it as its own site", p.evaluate("window.__MOCK__.T.sites.some(s => s.code === 'ZZ904' && s.city === 'Elko, NV')"))
    check("D3: no page errors", not errs, errs)
    p.context.close()


def jwt(hours_ago, sid="sess-a4"):
    enc = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip("=")
    now = int(time.time())
    return ".".join([enc({"alg": "HS256", "typ": "JWT"}),
                     enc({"sub": "u-a4", "session_id": sid, "exp": now + 1800, "role": "authenticated",
                          "amr": [{"method": "password", "timestamp": now - int(hours_ago * 3600)}]}), "sig"])


def run_tabs(b, url, check):
    """D1: the real api.js and supabase-js against a fake server, two tabs on one computer. The 10-hour limit lets someone
    still typing finish (1.64), but only tab by tab: an idle second tab ended the sign-in for the whole computer, and the
    library then signed the busy tab out too, losing the half-typed entry."""
    KEY = "sb-pqibwmxoeltuxwtxwiem-auth-token"
    ctx = b.new_context(viewport={"width": 1366, "height": 900})
    cors = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}

    def server(route):
        if route.request.method == "OPTIONS" or "/logout" in route.request.url:
            return route.fulfill(status=204, headers=cors)
        return route.fulfill(status=200, headers=cors, content_type="application/json", body="[]")

    ctx.route("**/fonts.googleapis.com/**", lambda r: r.abort())
    ctx.route("**/fonts.gstatic.com/**", lambda r: r.abort())
    ctx.route("**/*.supabase.co/**", server)
    saved = {"access_token": jwt(2), "refresh_token": "r", "token_type": "bearer", "expires_in": 1800,
             "expires_at": int(time.time()) + 1800, "user": {"id": "u-a4", "email": "x@example.com", "user_metadata": {"pw_set": True}}}
    ctx.add_init_script("if (!localStorage.getItem('a4seeded')){ localStorage.setItem('a4seeded','1'); localStorage.setItem(%s, %s); }" % (json.dumps(KEY), json.dumps(json.dumps(saved))))
    busy = ctx.new_page(); idle = ctx.new_page(); errs = []
    for p in (busy, idle):
        p.on("pageerror", lambda e: errs.append(str(e)))
        p.goto(url); p.wait_for_selector("#appView:not([hidden])", timeout=8000)
    busy.click("#addBtn"); busy.wait_for_selector("#fDonor"); busy.fill("#fDonor", "Testy Mctestface")
    busy.evaluate("UPD.last = Date.now()")
    idle.evaluate("UPD.last = Date.now() - 6 * 60000")
    idle.evaluate("localStorage.setItem('bat.signedIn', JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('bat.signedIn')), {at: Date.now() - 10 * 3600000 - 60000})))")
    busy.evaluate("sessionCheck()"); idle.evaluate("sessionCheck()")
    busy.wait_for_timeout(2500)
    still = busy.evaluate("!!document.querySelector('#entryDialog[open]') && document.getElementById('fDonor').value") if not busy.is_closed() else False
    check("D1: a second, idle tab doesn't end the sign-in while someone is typing in the other", still == "Testy Mctestface", still)
    check("D1: the idle tab waits too", idle.is_hidden("#loginView"))
    busy.evaluate("UPD.last = Date.now() - 6 * 60000"); busy.keyboard.press("Escape"); busy.keyboard.press("Escape")
    busy.evaluate("UPD.last = Date.now() - 6 * 60000; sessionCheck()")
    busy.wait_for_selector("#loginView:not([hidden])", timeout=8000)
    check("D1: once nobody is typing, the sign-in ends as before", busy.is_visible("#liNote"))
    idle.wait_for_selector("#loginView:not([hidden])", timeout=8000)
    check("D1: and the other tab is signed out with it", idle.is_visible("#loginView"))
    check("D1: no page errors", not errs, errs)
    ctx.close()
