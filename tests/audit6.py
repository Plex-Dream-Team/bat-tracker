"""Audit 6 checks (Dec 30, 2026), called by run-tests.py. `ONLY=audit6 python3 tests/run-tests.py` runs just these.
Each check describes the fixed behavior; they were run on 1.73 first to confirm each bug. All data is made up."""
import os

T = "window.__MOCK__.T"


def run(b, page_for, check, OUT):
    print("Audit 6 (Dec 30, 2026)")
    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row"); p.wait_for_timeout(250)
    is_open = lambda: p.evaluate("$('#auxDialog').open")
    shut = lambda: (p.evaluate("RQ = null; $('#auxDialog').open && $('#auxDialog').close()"), p.wait_for_timeout(80))
    p.evaluate(T + ".settings.push({ key: 'request', value: { email: 'team@example.com', fax: '555-700-0001', phone: '', cc: 'team@example.com' } }); " + T + ".sites[0].city = 'Fresno, CA'; refreshAll()"); p.wait_for_timeout(300)

    # F1: a request with typed changes closed without asking
    how = {"clicking outside": lambda: p.mouse.click(8, 450), "Escape": lambda: p.keyboard.press("Escape"), "Close": lambda: p.click("#auxBody [data-aux-close]")}
    for name, go in how.items():
        p.evaluate("openRequest('e1')"); p.wait_for_timeout(80); p.click("#rqEdit"); p.fill("#rqBody", "Hello,\n\nA rewritten message."); go(); p.wait_for_timeout(120)
        kept = is_open() and "rewritten" in p.input_value("#rqBody")
        check(f"F1: {name} asks before throwing away an edited request", kept)
        if kept:
            go(); p.wait_for_timeout(120); check(f"F1: and {name} again closes it", not is_open())
        shut()
    p.evaluate("openRequest('e1')"); p.fill("#rqTo", "typed@example.com"); p.keyboard.press("Escape"); p.wait_for_timeout(100); check("F1: a typed address counts too", is_open()); shut()
    p.evaluate("openRequest('e1')"); p.wait_for_timeout(60); p.keyboard.press("Escape"); p.wait_for_timeout(100); check("F1: an untouched request just closes", not is_open()); shut()

    # F2: collection times typed another way kept the wrong time zone in the message, with no warning
    tz = lambda c, city="Fresno, CA": p.evaluate("([c, city]) => { const r = rqCollected({ collected: c, site_city: city }); return [r.text, r.note]; }", [c, city])
    for c in ("12/1/26 11:15 AM CT", "12/01/2026, 11:15 AM CT", "12/01/2026 11:15 A.M. CT", "12/01/2026 11:15 AM (CT)", "12/01/2026 11:15 CT", "12/01/2026 11:15:00 AM CT", "12-01-2026 11:15 AM CT"):
        r = tz(c); check(f"F2: {c} is shown in the clinic's zone, or as the date alone", "9:15 AM PT" in r[0] or (":" not in r[0] and bool(r[1])), r)
    r = tz("12/01/2026 13:15 CT"); check("F2: 24-hour times too", "11:15 AM PT" in r[0], r)

    # F3: letters outside Western European turned into ? on the fax
    p.evaluate("openRequest('e1')"); p.wait_for_timeout(60)
    got = p.evaluate("async () => { RQ.text = 'Donor: Zoë Dvořák Łuczak Nun\\u0303ez Šimić'; RQ.fax = '555-202-0099'; const b = new Uint8Array(await rqPdf(rqEntry()).arrayBuffer()); const d = await pdfjsLib.getDocument({ data: b }).promise; return (await (await d.getPage(1)).getTextContent()).items.map(i => i.str).join(' '); }")
    check("F3: accented names are readable on the fax", "?" not in got and "Zoë" in got and "Dvo" in got and "Nuñez" in got, got); shut()

    # F4: a failed log, then sending it the other way, skipped the second note
    p.evaluate("openRequest('e1')"); p.fill("#rqTo", "one@example.com")
    with p.expect_download(): p.click("#rqGo")
    p.wait_for_timeout(200); p.evaluate("window.__up = API.update; API.update = async () => { throw new Error('Failed to fetch'); }; 1"); p.click("#rqYes"); p.wait_for_timeout(200); p.evaluate("API.update = window.__up; 1")
    p.click("#rqBack"); p.click('[data-rq-way="fax"]'); p.fill("#rqTo", "555-202-0088")
    with p.expect_download(): p.click("#rqGo")
    p.wait_for_timeout(200); p.click("#rqYes"); p.wait_for_timeout(400)
    n = p.evaluate(T + ".entry_events.filter(v => v.entry_id === 'e1' && /results request/.test(v.body)).map(v => v.body)")
    check("F4: both sends are in the history", len(n) == 2 and any("Faxed" in x for x in n), n); shut()

    # F5: saving a fax leaves the clinic's saved email alone, and the other way round
    s = p.evaluate(T + ".sites[0]"); check("F5: the clinic keeps both its email and its fax", s["email"] == "one@example.com" and s["fax"] == "555-202-0088", s)

    # F6: Admin Settings, Requests: a teammate's change arriving mid-typing wiped the boxes
    p.evaluate("SET_TAB = 'requests'; renderSettings(); $('#setDialog').showModal()"); p.wait_for_timeout(80); p.fill("#rsEmail", "half-typed@"); p.fill("#rsCc", "half2@")
    p.evaluate(T + ".clients.push({ account: '99999901', name: 'TEST CLIENT SIX' }); refreshAll()"); p.wait_for_timeout(400)
    v = [p.input_value("#rsEmail"), p.input_value("#rsCc")]; check("F6: typing in the Requests settings survives a live update", v == ["half-typed@", "half2@"], v)
    p.evaluate("document.activeElement.blur(); reloadFor(['settings', 'clients'])"); p.wait_for_timeout(400)
    v = [p.input_value("#rsEmail"), p.input_value("#rsCc")]; check("F6: even after clicking away from the box", v == ["half-typed@", "half2@"], v)
    p.evaluate("$('#setDialog').close()")

    # F7: a pasted address in the form Outlook copies it
    p.evaluate("openRequest('e3')"); p.wait_for_timeout(60); p.fill("#rqTo", "Results Desk <Results@Sample.com>; lab@sample.com")
    try:
        with p.expect_download(timeout=2500): p.click("#rqGo")
    except Exception: pass
    check("F7: an address pasted from Outlook, name and all, works", p.evaluate("RQ && RQ.email") == "results@sample.com, lab@sample.com", p.evaluate("[RQ.email, RQ.step]")); shut()

    # crawl: every pop-up at several widths
    check("no page errors", not [e for e in errs if "Failed to fetch" not in e], errs)
    opens = {"request": "openRequest('e1')", "sites": "openSites()", "site": "csOpen({ entry: 'e1' })", "report": "openReport()", "entry": "openEntry('e1')", "new": "openEntry(null)", "quest": "openQuest()"}
    for w, h in ((440, 916), (768, 900), (1024, 768), (1280, 720), (1920, 1000)):
        p.set_viewport_size({"width": w, "height": h}); bad = []
        for k, js in opens.items():
            p.evaluate(js); p.wait_for_timeout(250)
            if not p.evaluate("(() => { const d = document.querySelector('dialog[open]'); return !!d && d.scrollWidth <= d.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; })()"): bad.append(k)
            if w in (440, 1280): p.screenshot(path=os.path.join(OUT, f"a6-{k}-{w}.png"))
            p.evaluate("RQ = null; ED = null; document.querySelectorAll('dialog[open]').forEach(d => d.close())"); p.wait_for_timeout(50)
        for t in ("clients", "timing", "requests", "team"):
            p.evaluate(f"SET_TAB = '{t}'; renderSettings(); $('#setDialog').showModal()"); p.wait_for_timeout(120)
            if not p.evaluate("(() => { const d = $('#setDialog'); return d.scrollWidth <= d.clientWidth + 1; })()"): bad.append("settings " + t)
            if w == 440: p.screenshot(path=os.path.join(OUT, f"a6-set-{t}-440.png"))
            p.evaluate("$('#setDialog').close()")
        check(f"every pop-up fits at {w} wide", not bad, bad)
    p.evaluate(T + ".entries = []; " + T + ".entry_events = []; refreshAll()"); p.wait_for_timeout(300)
    for js in ("openSites()", "openReport()"): p.evaluate(js); p.wait_for_timeout(150); p.evaluate("$('#auxDialog').close()")
    check("an empty tracker has no errors", not [e for e in errs if "Failed to fetch" not in e], errs)
    p.context.close()
