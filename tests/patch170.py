"""Patch 1.70 to 1.73 checks (Request Results), called by run-tests.py. `ONLY=patch170 python3 tests/run-tests.py` runs just these.
Made-up data only."""
import email, email.policy, os

T = "window.__MOCK__.T"


def run(b, page_for, check, OUT):
    print("Request Results (Patch 1.70)")
    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    aux = lambda: p.inner_text("#auxBody")
    V = lambda i: p.input_value(i)
    shut = lambda: (p.evaluate("$('#auxDialog').open && $('#auxDialog').close()"), p.wait_for_timeout(80))
    notes = lambda i: p.evaluate(f"{T}.entry_events.filter(v => v.entry_id === '{i}' && v.kind === 'note').map(v => v.body)")
    ent = lambda i: p.evaluate(f"{T}.entries.find(e => e.id === '{i}')")
    p.context.grant_permissions(["clipboard-read", "clipboard-write"])
    def eml():
        with p.expect_download() as d: p.click("#rqGo")
        f = os.path.join(OUT, "p170-request.eml"); d.value.save_as(f); p.wait_for_timeout(300)
        raw = open(f, "rb").read(); return d.value.suggested_filename, raw, email.message_from_bytes(raw, policy=email.policy.default)
    p.evaluate(T + ".settings.push({ key: 'request', value: { email: '', fax: '555-700-0001', phone: '', cc: 'team@example.com' } }); " + T + ".sites[0].city = 'Fresno, CA'; refreshAll()"); p.wait_for_timeout(300)
    p.screenshot(path=os.path.join(OUT, "p170-row-1366.png"))

    # nothing saved yet
    check("every entry has a Request button", p.locator(".row [data-rq]").count() == p.locator(".row").count())
    p.click('.row[data-id="e1"] [data-rq]'); p.wait_for_timeout(150)
    check("with no fax or email it says to call and shows the phone", "No fax or email saved" in aux() and "Call 555-201-0000" in aux())
    m = V("#rqBody")
    check("the message has what the clinic needs", all(x in m for x in ["Donor: Pat Example", "DOB: 02/03/1980", "Collected: 11/02/2026, 9:00 AM PT", "Specimen ID: 1000001", "Collector: Alex Collector"]), m)
    check("it asks for email first, with the fax as the fallback", "Please use Reply All and attach a copy of the completed alcohol testing form." in m and "If you can’t email it, fax it to 555-700-0001" in m and m.index("Reply All") < m.index("fax it to"))
    check("the subject has the donor's name", V("#rqSubj") == "BAT Result Needed: Pat Example, Specimen ID 1000001", V("#rqSubj"))
    check("it says BAT, and is signed by Plexus only", "If no BAT was done" in m and "breath test" not in m and m.endswith("Thank you,\nPlexus Global Inc."), m[-160:])
    check("the CC is filled in", V("#rqCc") == "team@example.com")
    check("the details show as a table", p.locator("#rqPrev tr").count() == 1 + sum(1 for l in m.split("\n") if l.split(":")[0] in ("Donor", "DOB", "Collected", "Specimen ID", "Test Reason", "Collector")) and p.is_hidden("#rqBody"))
    p.screenshot(path=os.path.join(OUT, "p170-email-1366.png"))
    p.click("#rqGo"); p.wait_for_timeout(100)
    check("no address is stopped", p.is_visible("#rqErr") and p.locator("#rqYes").count() == 0)
    p.fill("#rqTo", "not an email"); p.click("#rqGo"); p.wait_for_timeout(80)
    check("so is a bad one", "doesn’t look right" in p.inner_text("#rqErr"))
    p.fill("#rqTo", "Records@Sample.com; lab@sample.com"); p.fill("#rqCc", "nope"); p.click("#rqGo"); p.wait_for_timeout(80)
    check("a bad CC is stopped", "CC address" in p.inner_text("#rqErr"))
    p.fill("#rqCc", "team@example.com"); p.click("#rqEdit"); p.fill("#rqBody", V("#rqBody").replace("Hello,", "Hello <b>& all,")); p.click("#rqEdit")
    check("edited wording shows in the email, safely", "Hello <b>& all," in p.inner_text("#rqPrev") and p.is_visible("#rqPrev"))
    n0 = len(notes("e1")); name, raw, m = eml(); body = m.get_content()
    check("the email file opens as a new message", raw.startswith(b"X-Unsent: 1\r\n") and m.get_content_type() == "text/html")
    check("it has the addresses, CC and subject", m["To"] == "records@sample.com, lab@sample.com" and m["Cc"] == "team@example.com" and m["Subject"] == "BAT Result Needed: Pat Example, Specimen ID 1000001", str(m.items()))
    check("and the formatted message", "<table" in body and "Collection Details" in body and "Pat Example" in body and "Hello &lt;b&gt;&amp; all," in body and "Thank you,<br>Plexus Global Inc." in body, body[:300])
    check("its name has no donor in it", name == "BAT Request 1000001.eml", name)
    check("every line is short and ends the way mail needs", all(len(l) < 990 for l in raw.split(b"\r\n")) and raw.count(b"\n") == raw.count(b"\r\n"))
    check("there is no paste step", "Ctrl" not in aux() and "ready to send" in aux(), aux())
    check("the new address is saved for the clinic", p.evaluate(T + ".sites[0].email") == "records@sample.com, lab@sample.com")
    check("nothing is logged until you say it was sent", len(notes("e1")) == n0 and ent("e1")["status"] == "voicemail")
    p.screenshot(path=os.path.join(OUT, "p170-sent-1366.png"))
    shut(); check("closing logs nothing", len(notes("e1")) == n0)
    p.evaluate("openRequest('e1')"); p.wait_for_timeout(100)
    check("next time the address is filled in", V("#rqTo") == "records@sample.com, lab@sample.com" and "No fax or email" not in aux())
    p.click("#rqGo"); p.wait_for_timeout(200); p.dblclick("#rqYes"); p.wait_for_timeout(500)
    check("Yes adds one note and sets Emailed Request", notes("e1").count("Emailed a results request to records@sample.com, lab@sample.com.") == 1 and ent("e1")["status"] == "emailed", notes("e1"))
    check("and says when it's due again", "Next follow-up" in p.inner_text("#toastMsg"), p.inner_text("#toastMsg"))

    # the time is always in the clinic's own zone
    tz = lambda c, city: p.evaluate("([c, city]) => { const r = rqCollected({ collected: c, site_city: city }); return [r.text, r.note]; }", [c, city])
    for c, city, want in [("12/01/2026 11:15 AM CT", "Fresno, CA", "12/01/2026, 9:15 AM PT"), ("07/14/2026 11:15 AM CT", "Phoenix, AZ", "07/14/2026, 9:15 AM MT"), ("12/01/2026 11:15 AM CT", "Phoenix, AZ", "12/01/2026, 10:15 AM MT"),
                          ("12/02/2026 12:30 AM CT", "Fresno, CA", "12/01/2026, 10:30 PM PT"), ("01/01/2027 12:30 AM ET", "Austin, TX", "12/31/2026, 11:30 PM CT"), ("12/01/2026 12:05 PM CST", "Macon, GA", "12/01/2026, 1:05 PM ET")]:
        r = tz(c, city); check(f"{c} at {city} becomes {want}", r[0] == want and "check it against the CCF" in r[1], r)
    r = tz("12/01/2026 9:15 AM PST", "Fresno, CA"); check("a matching zone is left alone", r == ["12/01/2026, 9:15 AM PT", ""], r)
    r = tz("12/01/2026 PT", "Fresno, CA"); check("a date with no time shows just the date", r == ["12/01/2026", ""], r)

    # fax, with its PDF
    p.evaluate("openRequest('e3')"); p.wait_for_timeout(100)
    check("a missing DOB is pointed out", "no DOB" in aux() and "DOB:" not in V("#rqBody"))
    check("a clinic with no city sends the date without the time", "Collected: 12/01/2026\n" in V("#rqBody") and "Only the date is included" in aux(), V("#rqBody")[:260])
    p.click('[data-rq-way="fax"]'); p.wait_for_timeout(80)
    check("the fax asks for an email reply to the sender", "to josh@example.com." in V("#rqBody"), V("#rqBody"))
    check("the fax shows its details as a black and white table", p.is_visible("#rqPrev") and p.is_hidden("#rqBody") and "Collection Details" in p.inner_text("#rqPrev") and "487f68" not in p.inner_html("#rqPrev") and "EAF2EE" not in p.inner_html("#rqPrev"))
    p.screenshot(path=os.path.join(OUT, "p170-fax-1366.png")); p.click("#rqEdit"); check("its wording can be edited", p.inner_text("#rqEdit") == "Show the Fax")
    p.fill("#rqBody", V("#rqBody") + "\nPlease call if you’re closed."); p.click('[data-rq-way="email"]'); p.wait_for_timeout(60); p.click('[data-rq-way="fax"]'); p.wait_for_timeout(60)
    check("switching keeps an edited message", "if you’re closed" in V("#rqBody"))
    p.fill("#rqTo", "5552020"); p.click("#rqGo"); p.wait_for_timeout(80); check("a short fax number is stopped", "10 digits" in p.inner_text("#rqErr"))
    p.fill("#rqTo", "(555) 202-0099")
    with p.expect_download() as d: p.click("#rqGo")
    path = os.path.join(OUT, "p170-fax.pdf"); d.value.save_as(path); p.wait_for_timeout(300)
    check("the PDF's name has no donor in it", d.value.suggested_filename == "Fax Request 1000003.pdf", d.value.suggested_filename)
    data = open(path, "rb").read()
    txt = p.evaluate("""async b => { const d = await pdfjsLib.getDocument({ data: new Uint8Array(b) }).promise, c = await (await d.getPage(1)).getTextContent(); return d.numPages + '|' + c.items.map(i => i.str).join(' '); }""", list(data))
    check("the fax is one readable page", txt.startswith("1|") and all(x in txt for x in ["Collection Details", "Another Test Site", "555-202-0099", "Jordan Testcase", "Drug Screening Team", "1000003", "josh@example.com", "555-700-0001", "you’re closed", "1 of 1"]), txt)
    check("the clinic is saved with its fax", p.evaluate(T + ".sites.some(s => s.name === 'Another Test Site' && s.fax === '555-202-0099')"))
    p.click("#rqYes"); p.wait_for_timeout(500)
    check("Yes logs the fax", ent("e3")["status"] == "faxed" and "Faxed a results request to 555-202-0099." in notes("e3"))
    n = p.evaluate("(() => { RQ.text = Array(120).fill('A long line of words for the clinic to read.').join('\\n'); return rqPdf(S.entries[0]).text().then(t => (t.match(/Type \\/Page /g) || []).length); })()")
    check("a long message runs onto more pages", n > 1, n)

    # accents, a line break in the subject, and no CC
    p.evaluate("openRequest('e1')"); p.fill("#rqCc", ""); p.fill("#rqSubj", "BAT Result Needed: José Ñandú-Example de la Peña, Specimen ID 1000001"); _, raw, m = eml()
    check("accents survive in the subject", m["Subject"] == "BAT Result Needed: José Ñandú-Example de la Peña, Specimen ID 1000001" and all(c < 128 for c in raw), m["Subject"])
    check("an empty CC is left out", m["Cc"] is None); shut()
    check("a subject can't add header lines", p.evaluate("emlText('Hi\\r\\nBcc: x@example.com')") == "Hi Bcc: x@example.com")
    # Copy Email, the fallback
    p.evaluate("openRequest('e1')"); p.click("#rqCopy"); p.wait_for_timeout(200)
    clip = p.evaluate("navigator.clipboard.read().then(async i => [await (await i[0].getType('text/html')).text(), await (await i[0].getType('text/plain')).text()])")
    check("Copy Email copies it formatted", "<table" in clip[0] and "Donor: Pat Example" in clip[1] and "Paste it" in aux()); shut()
    p.evaluate("window.__rc = rqClip; window.rqClip = () => Promise.reject(new Error('no')); openRequest('e1')"); p.click("#rqCopy"); p.wait_for_timeout(150)
    check("a browser that won't copy says so", "won’t copy" in p.inner_text("#rqErr") and p.is_visible("#rqBody")); shut(); p.evaluate("window.rqClip = window.__rc; 1")

    # escalated, failures, removed
    p.evaluate(T + ".entries.find(e => e.id === 'e2').status = 'escalate'; refreshAll()"); p.wait_for_timeout(300)
    p.evaluate("openRequest('e2')"); p.click("#rqGo"); p.wait_for_timeout(150); check("an escalated entry says its status stays", "leaves the status" in aux())
    p.evaluate("window.__u = API.insert; API.insert = async () => { throw new Error('Failed to fetch'); }; 1"); p.click("#rqYes"); p.wait_for_timeout(200)
    check("a failed log can be tried again", p.inner_text("#rqYes") == "Try Again" and p.is_visible("#rqErr"))
    p.evaluate("API.insert = window.__u; 1"); p.click("#rqYes"); p.wait_for_timeout(400)
    check("and an escalated entry stays escalated", ent("e2")["status"] == "escalate" and len([x for x in notes("e2") if x.startswith("Emailed")]) == 1)
    p.evaluate("openRequest('e3')"); p.wait_for_timeout(60); p.click('[data-rq-way="fax"]')
    p.evaluate(T + ".entries = " + T + ".entries.filter(e => e.id !== 'e3'); refreshAll()"); p.wait_for_timeout(300); p.click("#rqGo"); p.wait_for_timeout(200)
    check("an entry removed meanwhile says so", "already removed" in p.inner_text("#toastMsg"))

    # settings
    p.evaluate("SET_TAB = 'requests'; renderSettings(); $('#setDialog').showModal()"); p.wait_for_timeout(100)
    check("Admin Settings has the reply details", V("#rsFax") == "555-700-0001"); p.screenshot(path=os.path.join(OUT, "p170-settings-1366.png"))
    p.fill("#rsEmail", "results@example.com"); p.fill("#rsFax", "5557000002"); p.fill("#rsCc", "Other@example.com"); p.click("#rsSave"); p.wait_for_timeout(300); p.evaluate("$('#setDialog').close(); openRequest('e1')"); p.wait_for_timeout(100)
    check("a shared reply email and new fax show in the message", "results@example.com" in V("#rqBody") and "555-700-0002" in V("#rqBody") and V("#rqCc") == "other@example.com")
    p.click('[data-rq-way="fax"]'); p.wait_for_timeout(60); check("the fax asks for replies at the shared email", "form to results@example.com." in V("#rqBody"))
    p.evaluate("S.settings.request.cc = 'results@example.com'; openRequest('e1')"); p.wait_for_timeout(60); check("the email doesn't repeat an address that's on the CC line", "You can also" not in V("#rqBody"))
    for w in (1024, 440):
        p.set_viewport_size({"width": w, "height": 900}); p.wait_for_timeout(150)
        check(f"it fits at {w}", p.evaluate("(() => { const d = $('#auxDialog'); return d.scrollWidth <= d.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth; })()"))
        p.screenshot(path=os.path.join(OUT, f"p170-email-{w}.png"))
    errs = [e for e in errs if "Failed to fetch" not in e]
    check("no page errors", not errs, errs); p.context.close()
