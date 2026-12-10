"""Audit 3 checks (Dec 9, 2026), called by run-tests.py. `ONLY=audit3 python3 tests/run-tests.py` runs just these.
Each check describes the fixed behavior; they were run on 1.57 first to confirm each bug. All data is made up."""
import os

SEED = r"""(() => {
  const T = window.__MOCK__.T, base = T.entries[0], now = new Date();
  const ago = n => { let d = new Date(now); while (businessDaysSince(d.toISOString()) < n) d.setDate(d.getDate() - 1); return d; };
  const ymdOf = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  let ev = 3900;
  T.entries.length = 0; T.entry_events.length = 0;
  T.settings.find(x => x.key === "aging").value = { amber: 3, red: 5 };
  const add = (id, name, collBd, status, notes) => {
    const c = ago(collBd);
    T.entries.push(Object.assign({}, base, { id, donor_name: name, specimen_id: "88" + id, file_number: "", collected: "", collected_on: ymdOf(c), status,
      client_account: "11135419", client_name: "COUNTY OF KINGS", site_name: "Site " + id, site_code: "", site_phone: "", created_at: c.toISOString(), touched_at: c.toISOString() }));
    (notes || []).forEach(n => T.entry_events.push({ id: ev++, entry_id: id, kind: "note", body: "Test note", author: null, author_name: "Imported", edited_at: null, created_at: ago(n).toISOString() }));
  };
  add("k1", "Alma Testcase", 9, "voicemail", [6]);
  add("k2", "Bruno Testcase", 8, "voicemail", [5]);
  add("k3", "Cora Testcase", 7, "new");
  refreshAll(); return 1;
})()"""

def run(b, page_for, check, OUT):
    print("Audit 3 (Dec 9, 2026)")
    T = "window.__MOCK__.T"
    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    ids = lambda: p.evaluate("Array.from(document.querySelectorAll('#list .row')).map(r => r.dataset.id)")

    # C1: suggestions used to wait for the live connection, so on a network that blocks it they never left the computer
    p.evaluate("onLive('__status', 'CHANNEL_ERROR'); addSugg('Audit three outbox check', 'idea', 'tracker'); 0"); p.wait_for_timeout(800)
    check("C1: a suggestion is sent even while live updates are reconnecting", p.evaluate(f"{T}.suggestions.some(s => s.text === 'Audit three outbox check')") and p.evaluate("suggLocal.length") == 0, p.evaluate("suggLocal.length"))
    p.evaluate("onLive('__status', 'SUBSCRIBED'); 0"); p.wait_for_timeout(300)

    # C2: a PDF that can't be read, dropped after a good one, quietly dropped the good one's file from the save
    bad = os.path.join(OUT, "broken-audit3.pdf"); open(bad, "wb").write(b"%PDF-1.4\nthis is not really a pdf\n")
    good = os.path.join(OUT, "form-text.pdf")
    if os.path.exists(good):
        p.evaluate("(() => { window.__prp3 = parseResultPdf; parseResultPdf = function(){ return { donor:'Sample, Delta', collected:'12/01/2026 9:00 AM PT', specimen:'DD4444', code:'', phone:'', collector:'', account:'' }; }; return 1; })()")
        p.click("#addBtn"); p.set_input_files("#edFile", good); p.wait_for_function("document.querySelector('#edDropT').textContent.indexOf('Filled in') === 0"); p.wait_for_timeout(600)
        had = p.evaluate("!!(ED && ED.file)")
        p.set_input_files("#edFile", bad); p.wait_for_function("document.querySelector('#edDropT').textContent.indexOf(\"Couldn't read\") === 0"); p.wait_for_timeout(300)
        check("C2: after an unreadable PDF, the good PDF is still the one kept with the entry", had and p.evaluate("!!(ED && ED.file && ED.pdf)") and p.evaluate("ED.file.name") == "form-text.pdf", [had, p.evaluate("ED && ED.file && ED.file.name")])
        check("C2: the form says which PDF is still in use", "Still using form-text.pdf" in p.inner_text("#edDropS") and "broken-audit3.pdf" in p.inner_text("#edDropT"), [p.inner_text("#edDropT"), p.inner_text("#edDropS")])
        p.evaluate("parseResultPdf = window.__prp3; 0")
        p.click("[data-ed-close]"); p.wait_for_timeout(300)
    else:
        check("C2: sample PDFs exist (tests/make_test_pdfs.py)", False)

    p.evaluate(SEED); p.wait_for_timeout(500)
    # C3: adding an entry with a filter on: it saved but vanished at once (a brand-new entry is Waiting), so the flash and
    # "added" message pointed at nothing
    p.select_option("#fClient", label="COUNTY OF KINGS"); p.wait_for_timeout(200)
    p.click('#counts [data-chip="due"]'); p.wait_for_timeout(250)
    today = p.evaluate("(() => { const d = new Date(); return String(d.getMonth()+1).padStart(2,'0') + '/' + String(d.getDate()).padStart(2,'0') + '/' + d.getFullYear() + ' 9:00 AM PT'; })()")
    p.click("#addBtn"); p.fill("#fDonor", "Maria Testcase"); p.fill("#fColl", today); p.fill("#fSpec", "AU3NEW001"); p.fill("#fClientEd", "11135419"); p.wait_for_timeout(100)
    p.click("#edSave"); p.wait_for_timeout(900)
    nid = p.evaluate(f"({T}.entries.find(e => e.specimen_id === 'AU3NEW001') || {{}}).id")
    check("C3: a new entry added while a filter is on stays in view for a few minutes, labeled", bool(nid) and nid in ids() and p.locator(f'.row[data-id="{nid}"] .kept-l').count() == 1, [nid, ids()])
    check("C3: its label says it doesn't match (it was never in the filter)", nid in ids() and "Doesn’t match this filter" in p.inner_text(f'.row[data-id="{nid}"] .kept-l'))
    p.screenshot(path=os.path.join(OUT, "audit3-kept-new.png"))
    p.evaluate("clearFilters()"); p.wait_for_timeout(200)

    # C4: with rows kept, changing the sort left them stuck in their old spots (the list looked unsorted for 3 minutes)
    p.select_option("#fClient", label="COUNTY OF KINGS"); p.select_option("#fSort", "donor"); p.wait_for_timeout(250)
    p.click('.row[data-id="k1"] [data-note]'); p.fill("#nt-k1", "Left another voicemail"); p.click('[data-note-save="k1"]'); p.wait_for_timeout(600)
    p.click('#list .lh [data-sort="donor"]'); p.wait_for_timeout(250)
    want = p.evaluate("sortEntries(filtered()).map(e => e.id)")
    check("C4: after changing the sort, rows being worked on take their place in the new order", ids() == want and p.evaluate("S.f.dir") == "desc", [ids(), want])
    p.evaluate("clearFilters()"); p.wait_for_timeout(200)

    # C5: the pill in use disappeared when its count hit zero, leaving a filter on that nothing in the header showed
    p.click('#counts [data-chip="never"]'); p.wait_for_timeout(250)
    one = ids()
    for i in one:
        p.click(f'.row[data-id="{i}"] [data-note]'); p.fill(f"#nt-{i}", "Called, no answer"); p.click(f'[data-note-save="{i}"]'); p.wait_for_timeout(500)
    check("C5: the Never Contacted pill stays (showing 0, still on) while its filter is on", p.locator('#counts [data-chip="never"][aria-pressed="true"]').count() == 1 and "0" in p.inner_text('#counts [data-chip="never"]'), [one, p.inner_text("#counts")])
    p.click('#counts [data-chip="never"]'); p.wait_for_timeout(250)
    check("C5: clicking it turns the filter off, and then the empty pill goes away", p.evaluate("S.f.tier") == "" and p.locator('#counts [data-chip="never"]').count() == 0)
    p.screenshot(path=os.path.join(OUT, "audit3-zero-pill.png"), clip={"x": 0, "y": 0, "width": 1366, "height": 70})
    check("no page errors", not errs, errs)


UNIT = r"""(() => {
  const r = {};
  r.leapOk = parseDob('02/29/2024') === '2024-02-29';
  r.leapBad = parseDob('02/29/2025') === undefined;
  r.twoDigit = parseDob('01/02/99') === '1999-01-02';
  r.futureDob = parseDob('01/01/2099') === undefined;
  r.coll2 = collectedOn('12/09/26 9:00 AM PT') === '2026-12-09';
  r.collBad = collectedOn('02/30/2026') === null;
  r.spec0 = specKey('000') === '0' && specKey('00-12 3a') === '123A';
  r.city1 = fmtCity('st. louis mo') === 'St. Louis, MO' && fmtCity('ELK GROVE VILLAGE, IL') === 'Elk Grove Village, IL' && fmtCity('Chico') === 'Chico';
  r.pid = tidyPid('900-12-3456') === '3456' && tidyPid('cad 123 4567') === 'CAD1234567';
  // business days across New Year (Jan 1 2027 is a Friday holiday)
  r.newYear = ymd(addBusinessDays(new Date(2026, 11, 31), 1)) === '2027-01-04';
  r.bdBetween = businessDaysBetween('2026-12-31', new Date(2027, 0, 4)) === 1;
  r.thanks = isHoliday(new Date(2026, 10, 26)) && isHoliday(new Date(2026, 11, 25)) && !isHoliday(new Date(2026, 11, 24));
  r.observedSat = isHoliday(new Date(2027, 5, 18)) && isHoliday(new Date(2027, 11, 24)) && isHoliday(new Date(2027, 11, 31));   // Juneteenth, Christmas and New Year's 2028 on Saturdays
  r.futureColl = (() => { const e = { id: 'zz', collected_on: '2099-01-01', created_at: new Date().toISOString(), status: 'new' }; S.entries.push(e); const t = followState(e).tier; S.entries.pop(); return t === 'young'; })();
  r.zoneSaint = !!siteZone({ site_city: 'Saint John, IN' }) && siteZone({ site_city: 'Saint John, IN' }).tz === 'America/Chicago';
  r.zoneNoState = siteZone({ site_city: 'Chico' }) === null && siteZone({ site_city: '' }) === null;
  r.zoneBadState = siteZone({ site_city: 'Somewhere, ZZ' }) === null;
  r.zoneNavajo = siteZone({ site_city: 'Window Rock, AZ' }).tz === 'America/Denver' && siteZone({ site_city: 'Tucson, AZ' }).tz === 'America/Phoenix' && siteZone({ site_city: 'Tucson, AZ' }).sure;
  r.reason = fmtReason('RETURN TO DUTY') === 'Return to Duty' && fmtReason('PRE-EMPLOYMENT') === 'Pre-Employment' && fmtReason('random') === 'random';
  r.csv = csvCell('=1+2') === "'=1+2" && csvCell('007', true) === String.fromCharCode(34) + '=' + String.fromCharCode(34, 34) + '007' + String.fromCharCode(34, 34, 34);
  r.name = fixName('TESTCASE, MARIA') === 'Maria Testcase' && fixName("O'BRIEN, SEAN") === "Sean O'Brien";
  return r;
})()"""

def run_unit(b, page_for, check, OUT):
    print("Audit 3: helper edge cases")
    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row")
    r = p.evaluate(UNIT)
    for k, v in r.items(): check(f"helper: {k}", v is True, v)
    check("no page errors", not errs, errs); p.context.close()
