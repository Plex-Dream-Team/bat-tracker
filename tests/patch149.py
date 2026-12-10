"""Patch 1.49 checks (smarter follow-up: wait times by status, Next Up order, reason line, header groups, escalation
reminder, priority clients), called by run-tests.py. `ONLY=patch149 python3 tests/run-tests.py` runs just these.
All names and numbers are made up."""
import os

SEED = r"""(() => {
  const T = window.__MOCK__.T, base = T.entries[0], now = new Date();
  const ago = n => { let d = new Date(now); while (businessDaysSince(d.toISOString()) < n) d.setDate(d.getDate() - 1); return d; };
  const ymdOf = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  let ev = 900;
  T.entries.length = 0; T.entry_events.length = 0;
  const add = (id, name, collBd, status, acct, client, notes) => {
    const c = ago(collBd);
    T.entries.push(Object.assign({}, base, { id, donor_name: name, specimen_id: "77" + id.length + id, file_number: "", collected: "", collected_on: ymdOf(c), status,
      client_account: acct, client_name: client, site_name: "Site " + id, site_phone: "", created_at: c.toISOString(), touched_at: c.toISOString() }));
    (notes || []).forEach(n => T.entry_events.push({ id: ev++, entry_id: id, kind: "note", body: "Test note", author: null, author_name: "Imported", edited_at: null, created_at: ago(n).toISOString() }));
  };
  add("n1", "Never Oldcase", 30, "new", "11140231", "COUNTY OF SANTA BARBARA");
  add("n2", "Priority Newcase", 5, "new", "11151279", "GLOBAL ELITE");
  add("d1", "Due Voicemail", 20, "voicemail", "11135419", "COUNTY OF KINGS", [6, 3]);
  add("nu", "Nudge Emailcase", 10, "emailed", "11135419", "COUNTY OF KINGS", [8, 5, 2]);
  add("es", "Escalated Case", 25, "escalate", "11140231", "COUNTY OF SANTA BARBARA", [9, 6, 4, 1]);
  add("w1", "Waiting Incoming", 8, "incoming_email", "12142501", "CITY OF YUBA CITY", [0]);
  add("y1", "Young Case", 0, "new", "12142501", "CITY OF YUBA CITY");
  const pr = T.settings.find(x => x.key === "priority");
  if (pr) pr.value = { accounts: ["11151279"] }; else T.settings.push({ key: "priority", value: { accounts: ["11151279"] } });
  refreshAll(); return 1;
})()"""

def run(b, page_for, check, OUT):
    print("Smarter follow-up: waits by status, Next Up, reasons, header groups, priority clients (Patch 1.49)")
    T = "window.__MOCK__.T"
    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    p.evaluate(SEED); p.wait_for_timeout(500)
    ids = lambda: p.evaluate("Array.from(document.querySelectorAll('#list .row')).map(r => r.dataset.id)")
    nxt = lambda i: p.inner_text(f'.row[data-id="{i}"] .next')
    day = lambda n: p.evaluate(f"shortDay(addBusinessDays(new Date(), {n}))")

    p.select_option("#fSort", "next"); p.wait_for_timeout(200)
    check("Next Up order: priority client first, then never contacted, then due by oldest collection, then waiting by date due", ids() == ["n2", "n1", "d1", "nu", "es", "w1", "y1"], ids())
    tiers = p.evaluate("['n1','n2','d1','nu','es','w1','y1'].map(i => followState(S.entries.find(e => e.id === i)).tier)")
    check("each entry lands in the right group", tiers == ["never", "never", "due", "due", "wait", "wait", "young"], tiers)
    counts = " ".join(p.inner_text("#counts").split())
    check("header shows pending, never contacted, due now and waiting, adding up", "7 pending" in counts and "2 never contacted" in counts and "2 due now" in counts and "3 waiting" in counts, counts)
    check("the reason lines say why", nxt("n1") == "Never contacted" and nxt("d1") == "Voicemail left 3 business days ago, no callback" and nxt("nu") == "Emailed 2 business days ago, no reply", [nxt("n1"), nxt("d1"), nxt("nu")])
    check("waiting entries say when they're next due (Results Incoming waits 1 business day, Escalated 2)", nxt("w1") == "Next follow-up " + day(1) and nxt("es") == "Next follow-up " + day(1), [nxt("w1"), nxt("es"), day(1)])
    check("a too-new entry says when it's due (1.56: worded like the other waiting rows)", nxt("y1") == "Next follow-up " + day(2), [nxt("y1"), day(2)])
    check("the priority client is tagged on its row only", p.locator('.row[data-id="n2"] .prio').count() == 1 and p.locator("#list .prio").count() == 1)
    check("3 notes with no result suggests escalating; not once it's escalated", "3 notes so far. Escalate to Quest?" in p.inner_text('.row[data-id="nu"]') and p.locator("#list .nudge").count() == 1)
    check("no page errors so far", not errs, errs)
    p.screenshot(path=os.path.join(OUT, "next-up-1366.png"))
    p.screenshot(path=os.path.join(OUT, "chips-1366.png"), clip={"x": 0, "y": 0, "width": 1366, "height": 70})

    p.select_option("#fSort", "site"); p.wait_for_timeout(150)
    p.click('#counts [data-chip="due"]'); p.wait_for_timeout(250)
    check("Due Now shows just those and leaves the sort alone (1.57)", sorted(ids()) == ["d1", "nu"] and p.input_value("#fSort") == "site", ids())
    check("Due Now's pill shows it's on, and Clear All Filters shows in the toolbar only", p.get_attribute('#counts [data-chip="due"]', "aria-pressed") == "true" and p.locator('#counts [data-chip="clear"]').count() == 0 and p.is_visible("#fClear"))
    p.select_option("#fSort", "next"); p.wait_for_timeout(150)
    check("the sort still changes while a pill is on", ids() == ["d1", "nu"] and p.get_attribute('#counts [data-chip="due"]', "aria-pressed") == "true", ids())
    p.click('#list .lh [data-sort="donor"]'); p.wait_for_timeout(200)
    check("and so do the column headings", p.evaluate("S.f.sort") == "donor" and p.evaluate("S.f.tier") == "due", p.evaluate("S.f.sort"))
    p.select_option("#fSort", "next"); p.wait_for_timeout(150)
    p.click('#counts [data-chip="wait"]'); p.wait_for_timeout(250)
    check("Waiting shows the rest, by the day they're due", ids() == ["es", "w1", "y1"], ids())
    # Patch 1.50 (Josh): the toolbar's Needs Follow-Up toggle is gone, and a second click on a pill turns it off
    check("the toolbar has no Needs Follow-Up toggle (1.50)", p.locator("#fDue").count() == 0 and "Needs Follow-Up" not in p.inner_text(".bar"))
    p.click('#counts [data-chip="wait"]'); p.wait_for_timeout(250)
    check("clicking the pill that's on turns it off (1.50)", len(ids()) == 7 and not p.is_visible("#fClear") and p.get_attribute('#counts [data-chip="wait"]', "aria-pressed") == "false", ids())
    p.click('#counts [data-chip="never"]'); p.wait_for_timeout(250)
    check("a pill still turns on after that", sorted(ids()) == ["n1", "n2"] and p.get_attribute('#counts [data-chip="never"]', "aria-pressed") == "true", ids())
    p.click('#counts [data-chip="due"]'); p.wait_for_timeout(250)
    check("clicking a different pill switches to it instead of turning off", ids() == ["d1", "nu"] and p.get_attribute('#counts [data-chip="due"]', "aria-pressed") == "true", ids())
    p.select_option("#fClient", index=1); p.wait_for_timeout(200)
    cv = p.eval_on_selector("#fClient", "s => s.value")
    p.click('#counts [data-chip="due"]'); p.wait_for_timeout(250)
    check("turning a pill off keeps a filter added after it (1.50, Josh)", cv != "" and p.eval_on_selector("#fClient", "s => s.value") == cv and p.locator('#counts [data-chip="due"][aria-pressed="true"]').count() == 0 and p.evaluate("S.f.tier") == "", cv)
    check("the filter in use is tinted and Clear All Filters shows in the toolbar", p.eval_on_selector("#fClient", "s => s.classList.contains('on')") and p.is_visible("#fClear") and "Clear All Filters" in p.inner_text("#fClear"))
    p.select_option("#fStatus", index=1); p.select_option("#fSite", index=1); p.fill("#fSearch", "a"); p.wait_for_timeout(300)
    for w in (1366, 1920, 1024, 440):
        p.set_viewport_size({"width": w, "height": 900}); p.wait_for_timeout(200)
        add_y = p.evaluate("Math.round(document.querySelector('#addBtn').getBoundingClientRect().top)")
        clr_y = p.evaluate("Math.round(document.querySelector('#fClear').getBoundingClientRect().top)")
        sel_y = p.evaluate("Math.round(document.querySelector('#fClient').getBoundingClientRect().top)")
        wide = p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if w >= 1366: check(f"at {w} every filter on still fits one line with Add Entry", add_y == clr_y == sel_y and wide, [add_y, clr_y, sel_y])
        else: check(f"at {w} nothing scrolls sideways with every filter on", wide and p.is_visible("#fClear"))
        p.screenshot(path=os.path.join(OUT, f"toolbar-150-{w}.png"), clip={"x": 0, "y": 0, "width": w, "height": 260})
    p.set_viewport_size({"width": 1366, "height": 900}); p.wait_for_timeout(200)
    # 1.52 (Josh): turning a pill ON must not clear filters either. Filters picked first, then the pill on and off.
    p.click("#fClear"); p.wait_for_timeout(250)
    # 1.59: the pills count within the filters, so these are picked to leave both a Never Contacted and a Waiting entry
    p.select_option("#fStatus", "new"); p.fill("#fSearch", "o"); p.wait_for_timeout(300)
    before = p.evaluate("JSON.stringify([S.f.client, S.f.status, S.f.q])")
    p.click('#counts [data-chip="never"]'); p.wait_for_timeout(250)
    check("turning a pill on keeps the search and filters already picked (1.52)", p.evaluate("JSON.stringify([S.f.client, S.f.status, S.f.q])") == before and p.evaluate("S.f.tier") == "never" and p.input_value("#fSearch") == "o", before)
    p.click('#counts [data-chip="wait"]'); p.wait_for_timeout(250)
    check("switching to another pill keeps them too", p.evaluate("JSON.stringify([S.f.client, S.f.status, S.f.q])") == before and p.evaluate("S.f.tier") == "wait")
    p.click('#counts [data-chip="wait"]'); p.wait_for_timeout(250)
    check("and turning it off keeps them", p.evaluate("JSON.stringify([S.f.client, S.f.status, S.f.q])") == before and p.evaluate("S.f.tier") == "" and p.eval_on_selector("#fStatus", "s => s.value") != "" and p.is_visible("#fClear"))
    p.click("#counts .chip.total"); p.wait_for_timeout(250)
    check("clicking pending clears nothing (1.57)", p.evaluate("JSON.stringify([S.f.client, S.f.status, S.f.q])") == before)
    p.click("#fClear"); p.wait_for_timeout(250)
    check("Clear All Filters clears everything", len(ids()) == 7 and p.input_value("#fSearch") == "" and p.locator(".bar select.on").count() == 0)
    p.select_option("#fClient", index=1); p.fill("#fSearch", "o"); p.wait_for_timeout(300)
    p.click("#fClear"); p.wait_for_timeout(250)
    check("Clear All Filters in the toolbar clears the search and every filter", len(ids()) == 7 and p.input_value("#fSearch") == "" and not p.is_visible("#fClear") and p.locator(".bar select.on").count() == 0)
    # Patch 1.53 (Josh): a row worked on stays in the filtered list for a few minutes
    p.evaluate("clearFilters()"); p.wait_for_timeout(200)
    p.click('#counts [data-chip="never"]'); p.wait_for_timeout(250)
    before_order = ids()
    p.click('.row[data-id="n1"] [data-note]'); p.fill("#nt-n1", "Called the clinic, they'll fax it"); p.click('[data-note-save="n1"]'); p.wait_for_timeout(600)
    check("it stays in the same place, not moved to the bottom (1.54)", ids() == before_order, [before_order, ids()])
    check("after a note in Never Contacted the row stays, saying it no longer matches (1.53)", "n1" in ids() and p.locator('.row[data-id="n1"] .kept-l').count() == 1 and p.evaluate("tierGroup(S.entries.find(e => e.id === 'n1'))") != "never", ids())
    p.screenshot(path=os.path.join(OUT, "kept-row-1366.png"))
    p.select_option('.row[data-id="n1"] select.status-sel', "incoming_fax"); p.wait_for_timeout(500)
    check("its status can still be changed and it's still there", "n1" in ids() and p.evaluate("S.entries.find(e => e.id === 'n1').status") == "incoming_fax")
    check("still in the same place after the status change", ids() == before_order, ids())
    # Next Up with a client filter: the row still matches but its sort place changes; it holds its place too
    p.click('#counts [data-chip="never"]'); p.wait_for_timeout(250)
    p.select_option("#fClient", label="COUNTY OF SANTA BARBARA"); p.wait_for_timeout(250)
    kings = ids()
    check("two rows to work with", sorted(kings) == ["es", "n1"], kings)
    p.select_option('.row[data-id="es"] select.status-sel', "faxed"); p.wait_for_timeout(500)
    p.click('.row[data-id="es"] [data-note]'); p.fill("#nt-es", "Faxed the request again"); p.click('[data-note-save="es"]'); p.wait_for_timeout(600)
    check("a row that still matches holds its place too, with no leaving line", ids() == kings and p.locator('.row[data-id="es"] .kept-l').count() == 0, [kings, ids()])
    p.evaluate("KEEP.forEach((v, k) => KEEP.set(k, Date.now() - 1)); render()"); p.wait_for_timeout(200)
    check("after the few minutes the sort takes over again", sorted(ids()) == sorted(kings))
    p.evaluate("clearFilters()"); p.wait_for_timeout(200)
    p.click('#counts [data-chip="never"]'); p.wait_for_timeout(250)
    check("rows that still match don't get the line", p.locator('.row[data-id="n2"] .kept-l').count() == 0)
    p.evaluate("KEEP.forEach((v, k) => KEEP.set(k, Date.now() - 1)); render()"); p.wait_for_timeout(200)
    check("after a few minutes it leaves the list", "n1" not in ids(), ids())
    p.click('#counts [data-chip="never"]'); p.wait_for_timeout(250)
    p.click('#counts [data-chip="due"]'); p.wait_for_timeout(250)
    p.select_option('.row[data-id="d1"] select.status-sel', "faxed"); p.wait_for_timeout(400)
    p.click('#counts [data-chip="wait"]'); p.wait_for_timeout(250)
    check("changing the filter drops kept rows", p.evaluate("KEEP.size") == 0 and p.locator(".kept-l").count() == 0)
    p.evaluate("clearFilters()"); p.wait_for_timeout(200)
    check("with no filter on nothing is kept or labeled", p.evaluate("(() => { keepInView('d1'); render(); return KEEP.size; })()") == 0 and p.locator(".kept-l").count() == 0)
    p.evaluate("clearFilters()"); p.wait_for_timeout(200)
    check("Clear Filters brings all 7 back", len(ids()) == 7 and not p.is_visible("#fClear"))

    # a note restarts the wait for that status
    p.click('.row[data-id="d1"] [data-note]'); p.fill("#nt-d1", "Called again, left another voicemail"); p.click('[data-note-save="d1"]'); p.wait_for_timeout(500)
    check("a new note on a voicemail entry moves it to waiting for 2 business days", nxt("d1") == "Next follow-up " + day(2) and "1 due now" in " ".join(p.inner_text("#counts").split()), nxt("d1"))
    # status change alone doesn't restart the wait, but changes its length
    p.select_option('.row[data-id="w1"] select.status-sel', "voicemail"); p.wait_for_timeout(500)
    check("changing the status changes the wait length, counted from the last note", nxt("w1") == "Next follow-up " + day(2), nxt("w1"))

    # priority clients from Admin Settings
    p.click("#setBtn"); p.wait_for_timeout(200)
    check("the client list has a star for each client, Global Elite on", p.get_attribute('[data-cl-prio="11151279"]', "aria-pressed") == "true" and p.get_attribute('[data-cl-prio="12142501"]', "aria-pressed") == "false")
    p.screenshot(path=os.path.join(OUT, "clients-stars.png"))
    p.click('[data-cl-prio="12142501"]'); p.wait_for_timeout(400)
    check("starring a client saves it", p.evaluate(f"{T}.settings.find(x => x.key === 'priority').value.accounts") == ["11151279", "12142501"])
    p.click('[data-cl-prio="11151279"]'); p.wait_for_timeout(400)
    check("un-starring removes it", p.evaluate(f"{T}.settings.find(x => x.key === 'priority').value.accounts") == ["12142501"])
    p.click('[data-tab="timing"]'); p.wait_for_timeout(150)
    check("timing shows a wait box per status (all but New, 1.56) with Josh's numbers", p.input_value("#agW-voicemail") == "2" and p.input_value("#agW-incoming_email") == "1" and p.input_value("#agW-escalate") == "2" and p.locator("[data-wait]").count() == 7 and p.input_value("#agW-follow_up") == "2" and p.input_value("#agN") == "3")
    check("the old Hide After a Note box is gone", p.locator("#agS").count() == 0)
    p.screenshot(path=os.path.join(OUT, "timing-1366.png"))
    p.fill("#agN", "0"); p.click("#agSave"); p.wait_for_timeout(400); p.click("[data-set-close]"); p.wait_for_timeout(200)
    check("the escalation reminder can be turned off", p.locator("#list .nudge").count() == 0)
    check("priority moved with the stars", p.locator('.row[data-id="n2"] .prio').count() == 0 and p.locator('.row[data-id="y1"] .prio').count() == 1)

    for w in (1920, 1024, 440):
        p.set_viewport_size({"width": w, "height": 900}); p.wait_for_timeout(250)
        check(f"no sideways scrolling at {w}", p.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"))
        p.screenshot(path=os.path.join(OUT, f"next-up-{w}.png"))
    p.click("#setBtn"); p.click('[data-tab="timing"]'); p.wait_for_timeout(200)
    check("the timing tab fits at 440", p.evaluate("(() => { const d = document.getElementById('setDialog'); return d.scrollWidth <= d.clientWidth + 1; })()"))
    p.screenshot(path=os.path.join(OUT, "timing-440.png"))
    p.click('[data-tab="clients"]'); p.wait_for_timeout(150)
    check("the client list fits at 440", p.evaluate("(() => { const d = document.getElementById('setDialog'); return d.scrollWidth <= d.clientWidth + 1; })()"))
    p.screenshot(path=os.path.join(OUT, "clients-440.png"))
    check("no page errors", not errs, errs)
    p.context.close()
