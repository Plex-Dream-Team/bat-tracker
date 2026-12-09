"""Patch 1.47 checks (Primary ID, Clear Search), called by run-tests.py. `ONLY=patch147 python3 tests/run-tests.py` runs just these.
All IDs are made up."""
import os, subprocess, sys

def run(b, page_for, check, OUT):
    print("Primary ID and Clear Search (Patch 1.47)")
    T = "window.__MOCK__.T"
    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    head = '["Primary ID","Donor Name","Reported","Test Reason","Testing Status","Account #","Collected"]'
    pid = lambda row, p2="[]": p.evaluate(f'parseResultPdf([["Result Detail Report"],{head},{row}], {p2}).pid')
    check("finished result: the first column is read", pid('["CAD0000001","TESTCASE, PENNY","12/5/2026 CT","RANDOM","Negative","11135419","12/04/2026 PT"]', '[["Name:","TESTCASE, PENNY","11135419"]]') == "CAD0000001")
    check("pending result (nothing under Reported) too", pid('["CAD0000001","Testcase, Penny","RANDOM","Collected","11135419","12/03/2026 PT"]') == "CAD0000001")
    check("a blank Primary ID doesn't pick up the donor's name", pid('["TESTCASE, PENNY","12/5/2026 CT","RANDOM","Negative","11135419","12/04/2026 PT"]') == "")
    check("no table, no ID and no error", p.evaluate('parseResultPdf([["Something else"]], []).pid') == "")
    # Patch 1.53: Test Reason from the same table
    rsn = lambda row: p.evaluate(f'parseResultPdf([["Result Detail Report"],{head},{row}], []).reason')
    check("finished result: Test Reason read by its column, in title case (1.53)", rsn('["CAD0000001","TESTCASE, PENNY","12/5/2026 CT","PRE-EMPLOYMENT","Negative","11135419","12/04/2026 PT"]') == "Pre-Employment")
    check("pending result with a blank column: found by name instead", rsn('["CAD0000001","Testcase, Penny","RETURN TO DUTY","Collected","11135419","12/03/2026 PT"]') == "Return to Duty")
    check("a status never passes for a reason", rsn('["CAD0000001","Testcase, Penny","Pending MRO Review","11135419","12/03/2026 PT"]') == "")
    check("an unusual reason in its own column is kept", rsn('["CAD0000001","TESTCASE, PENNY","12/5/2026 CT","PRE-SITE ACCESS","Negative","11135419","12/04/2026 PT"]') == "Pre-Site Access")
    check("paste understands Test Reason", p.evaluate('parseTemplate("Test Reason: RANDOM").reason') == "RANDOM")

    pdf = os.path.join(OUT, "form-pending.pdf")
    if not os.path.exists(pdf): subprocess.run([sys.executable, os.path.join(os.path.dirname(OUT), "make_test_pdfs.py")])
    if os.path.exists(pdf):
        p.click("#addBtn"); p.set_input_files("#edFile", pdf)
        p.wait_for_function("document.getElementById('fPid').value !== ''", timeout=20000)
        check("dropping a PDF fills Primary ID in green", p.input_value("#fPid") == "CAD0000001" and p.evaluate("document.getElementById('fPid').closest('.fld').classList.contains('filled')"))
        check("dropping a PDF fills Test Reason too (1.53)", p.input_value("#fReason") == "Random", p.input_value("#fReason"))
        p.wait_for_function("document.getElementById('fCollector').placeholder !== 'Reading the CCF…'", timeout=90000); p.wait_for_timeout(500)
        p.screenshot(path=os.path.join(OUT, "primary-id-form.png"))
        # a different donor's PDF must not keep the first one's ID
        p.evaluate("pdfUndo(ED.snap)"); check("a second donor's PDF clears the first one's Primary ID and Test Reason", p.input_value("#fPid") == "" and p.input_value("#fReason") == "")
        p.evaluate("fillFields({pid: 'CAD0000001', specimen: '1000501', donor: 'Testcase, Penny', collected: '12/03/2026 PT', reason: 'RANDOM'})")
        p.click("#edSave"); p.wait_for_selector('.row:has-text("Penny Testcase")')
        check("the test reason is saved and shown as Test Reason (1.53)", p.evaluate(f"{T}.entries.find(e => e.donor_name === 'Penny Testcase').test_reason") == "Random" and "Test Reason Random" in p.inner_text('.row:has-text("Penny Testcase")').replace("\xa0", " "))
        check("it's saved and shown on the row", p.evaluate(f"{T}.entries.find(e => e.donor_name === 'Penny Testcase').primary_id") == "CAD0000001" and "CAD0000001" in p.inner_text('.row:has-text("Penny Testcase")'))
    else:
        p.evaluate(f"{T}.entries[0].donor_name = 'Penny Testcase'; {T}.entries[0].primary_id = 'CAD0000001'; {T}.entries[0].test_reason = 'Random'; refreshAll()"); p.wait_for_timeout(300)

    # 1.53 (Josh): the row labels read "Primary ID" and "Specimen ID"
    row = p.locator('.row:has-text("Penny Testcase")')
    subs = [t.replace("\xa0", " ") for t in row.locator(".sub").all_inner_texts()]
    check("the row says Primary ID and Specimen ID (1.53)", any(t.startswith("Primary ID CAD0000001") for t in subs) and any(t.startswith("Specimen ID ") for t in subs) and not any(t.startswith("ID ") or (t.startswith("Specimen ") and not t.startswith("Specimen ID")) for t in subs), subs)
    for w in (1366, 1024, 440):
        p.set_viewport_size({"width": w, "height": 900}); p.wait_for_timeout(200)
        p.screenshot(path=os.path.join(OUT, f"labels-153-{w}.png"))
        check(f"no sideways scroll with the longer labels at {w}", p.evaluate("document.documentElement.scrollWidth <= innerWidth"))
    p.set_viewport_size({"width": 1366, "height": 900}); p.wait_for_timeout(200)

    n = p.locator(".row").count()
    check("Clear Search is hidden with nothing typed", not p.is_visible("#qClear"))
    def find(q): p.fill("#fSearch", q); p.wait_for_timeout(300); return p.locator("#list .row .main.sq").first.inner_text() if p.locator("#list .row").count() else ""
    for q in ["CAD0000001", "cad0000001", "D0000001"]:
        check(f"searching {q} finds only that donor", find(q) == "Penny Testcase" and p.locator("#list .row").count() == 1)
    check("the match is highlighted in the ID", p.locator("#list mark.hit").all_inner_texts() == ["D0000001"], p.locator("#list mark.hit").all_inner_texts())
    g = p.evaluate("(() => { const s = document.getElementById('fSearch').getBoundingClientRect(), c = document.getElementById('qClear').getBoundingClientRect(), k = document.getElementById('fClient').getBoundingClientRect(), a = document.getElementById('addBtn').getBoundingClientRect(); return { under: c.top >= s.bottom && c.top - s.bottom < 14, left: Math.abs(c.left - s.left) < 2, level: Math.abs(k.top - s.top) < 4 && Math.abs(a.top - s.top) < 4 }; })()")
    check("Clear Search shows right under the search box and the toolbar stays level", p.is_visible("#qClear") and all(g.values()), g)
    check("a search alone shows Clear All Filters in the toolbar and the header (1.50)", p.is_visible("#fClear") and p.is_visible('[data-chip="clear"]'))
    p.screenshot(path=os.path.join(OUT, "clear-search-1366.png"))
    p.evaluate("scrollTo(0, 400)"); p.wait_for_timeout(200)
    p.select_option("#fClient", index=1); p.wait_for_timeout(200); client = p.input_value("#fClient")
    p.click("#qClear"); p.wait_for_timeout(250)
    check("it clears the search, keeps the other filters and puts the cursor back", p.input_value("#fSearch") == "" and p.evaluate("S.f.q") == "" and p.input_value("#fClient") == client and client != "" and p.evaluate("document.activeElement.id") == "fSearch" and not p.is_visible("#qClear"))
    p.evaluate("clearFilters()"); p.wait_for_timeout(150)
    check("everything is back", p.locator(".row").count() == n)
    p.type("#fSearch", "pat"); p.click("#qClear"); p.wait_for_timeout(350)
    check("clicking it right after typing doesn't bring the search back", p.evaluate("S.f.q") == "" and p.locator(".row").count() == n)
    p.fill("#fSearch", "pat"); p.wait_for_timeout(250); p.evaluate("clearFilters()")
    check("Clear Filters hides it too", not p.is_visible("#qClear"))

    # editing, the Social Security guard, paste
    p.evaluate("openEntry('e2')"); p.wait_for_timeout(150)
    p.fill("#fPid", "900-12-3456"); p.locator("#fPid").blur(); p.wait_for_timeout(50)
    check("a Social Security number keeps only its last four and says so", p.input_value("#fPid") == "3456" and "last four" in p.inner_text("#pidHint"))
    p.screenshot(path=os.path.join(OUT, "primary-id-ssn.png"))
    p.click("#edSave"); p.wait_for_timeout(400)
    check("only the last four reach the database", p.evaluate(f"{T}.entries.find(e => e.id === 'e2').primary_id") == "3456")
    check("searching the full number still finds it", find("900-12-3456") == "Sam Placeholder" and find("900123456") == "Sam Placeholder")
    p.evaluate("clearFilters(); openEntry('e2')"); p.wait_for_timeout(150)
    p.fill("#fPid", "900123456"); p.press("#fPid", "Control+Enter"); p.wait_for_timeout(400)
    check("saving with Ctrl+Enter straight from the box trims it too", p.evaluate(f"{T}.entries.find(e => e.id === 'e2').primary_id") == "3456")
    check("pasted details can carry a Primary ID", p.evaluate("parseTemplate('Primary ID: NVX0000002\\nDonor Name: Testcase, Penny').pid") == "NVX0000002")
    csv = p.evaluate("""(() => { let csv = ''; const B = window.Blob, ck = HTMLAnchorElement.prototype.click; window.Blob = function(a, o){ csv = a.join(''); return new B(a, o); }; HTMLAnchorElement.prototype.click = function(){}; exportCsv(); HTMLAnchorElement.prototype.click = ck; window.Blob = B; return csv; })()""").lstrip("﻿").split("\r\n")
    h = csv[0].split(","); check("the download has a Primary ID column, lined up", h.index("Primary ID") == 3 and any(r.split(",")[3] == "CAD0000001" for r in csv[1:]) and [h[i] for i in p.evaluate("CSV_ID_COLS")] == ["File Number", "Primary ID", "Drug Specimen ID", "Client Account #"], csv[:2])
    # before the database update has run, saving still works and says what wasn't kept
    p.evaluate(f"window.__MOCK__.missingCols = ['entries.primary_id']; {T}.entries.forEach(e => delete e.primary_id); refreshAll()"); p.wait_for_timeout(300)
    p.evaluate("openEntry('e3')"); p.fill("#fPid", "CAD0000009"); p.fill("#fFile", "600033"); p.click("#edSave"); p.wait_for_timeout(400)
    check("without the column the rest saves and the message says so", p.evaluate(f"{T}.entries.find(e => e.id === 'e3').file_number") == "600033" and "Primary ID" in p.inner_text("#toast"), p.inner_text("#toast"))
    check("no page errors", errs == [], errs); p.context.close()

    for w, hgt in [(1920, 1000), (1180, 800), (1024, 768), (440, 916)]:
        p, errs = page_for(b, w, hgt); p.wait_for_selector(".row")
        p.evaluate(f"{T}.entries[0].primary_id = 'CAD0000001'; refreshAll()"); p.wait_for_timeout(250)
        p.fill("#fSearch", "cad0000001"); p.wait_for_timeout(300)
        under = p.evaluate("(() => { const s = document.getElementById('fSearch').getBoundingClientRect(), c = document.getElementById('qClear').getBoundingClientRect(), t = document.elementFromPoint(c.left + c.width/2, c.top + c.height/2); return c.top >= s.bottom && c.top - s.bottom < 14 && !!t.closest('#qClear'); })()")
        check(f"{w} wide: Clear Search is under the box, clickable, nothing scrolls sideways", under and p.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1") and errs == [], errs)
        p.screenshot(path=os.path.join(OUT, f"clear-search-{w}.png")); p.context.close()
