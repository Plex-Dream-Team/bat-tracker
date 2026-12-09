"""Patch 1.54 checks (site instructions: the icon beside the phone, hover card, editor, kept on the site), called by
run-tests.py. `ONLY=patch154 python3 tests/run-tests.py` runs just these. All names and numbers are made up."""
import os


def run(b, page_for, check, OUT):
    print("Site instructions beside the phone (Patch 1.54)")
    T = "window.__MOCK__.T"
    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    row_sel = '.row:has(.phone-l b[data-copy="555-201-0000"])'
    check("without the database column there's no icon", p.locator(".si-btn").count() == 0)
    p.evaluate(f"{T}.sites.forEach(s => s.instructions = ''); refreshAll()"); p.wait_for_timeout(400)
    check("with the column, a faint icon sits beside the phone", p.locator(f"{row_sel} .phone-l .si-btn:not(.has)").count() >= 1)
    first = p.locator(f"{row_sel} .si-btn").first
    first.click(); p.wait_for_timeout(200)
    check("clicking it opens Site Instructions for that site", p.is_visible("#siText") and "Sample Health Clinic" in p.inner_text("#auxBody"))
    p.fill("#siText", "Select option 4.\nAsk to be transferred to the lab.")
    p.click("#siSave"); p.wait_for_timeout(600)
    saved = p.evaluate(f"{T}.sites.find(s => s.name === 'Sample Health Clinic').instructions")
    check("Save keeps them on the site", saved == "Select option 4.\nAsk to be transferred to the lab." and not p.evaluate("$('#auxDialog').open"), saved)
    n_rows = p.evaluate("liveEntries().filter(e => siteName(e) === 'Sample Health Clinic' && phoneOf(e)).length")
    check("every entry for that site shows the filled icon", p.locator(f"{row_sel} .si-btn.has").count() == n_rows and n_rows >= 2, n_rows)
    p.locator(f"{row_sel} .si-btn.has").first.hover(); p.wait_for_timeout(250)
    tip = p.inner_text("#siTip") if p.is_visible("#siTip") else ""
    check("hovering shows the instructions on their own lines", "Select option 4." in tip and "Ask to be transferred to the lab." in tip and "Click to edit" in tip, tip)
    box = p.evaluate("(() => { const r = document.getElementById('siTip').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, innerWidth, innerHeight]; })()")
    check("the card stays on screen", box[0] >= 0 and box[1] >= 0 and box[2] <= box[4] and box[3] <= box[5], box)
    p.screenshot(path=os.path.join(OUT, "site-instr-hover-1366.png"))
    p.mouse.move(5, 5); p.wait_for_timeout(150)
    check("moving away hides it", not p.is_visible("#siTip"))
    p.locator(f"{row_sel} .si-btn.has").first.click(); p.wait_for_timeout(200)
    check("clicking again opens them for editing", p.input_value("#siText").startswith("Select option 4."))
    p.screenshot(path=os.path.join(OUT, "site-instr-edit-1366.png"))
    p.fill("#siText", ""); p.click("#siSave"); p.wait_for_timeout(600)
    check("clearing removes them and the icon goes back to faint", p.evaluate(f"{T}.sites.find(s => s.name === 'Sample Health Clinic').instructions") == "" and p.locator(f"{row_sel} .si-btn.has").count() == 0)
    # a site the tracker hasn't remembered yet gets a new site record
    p.evaluate(f"(() => {{ const e = {T}.entries.find(x => x.site_name && x.site_name !== 'Sample Health Clinic' && x.site_phone); window.__siE = e.id; window.__siN = e.site_name; {T}.sites = {T}.sites.filter(s => s.name !== e.site_name); refreshAll(); return 1; }})()"); p.wait_for_timeout(400)
    p.click(f'.row[data-id="{p.evaluate("window.__siE")}"] .si-btn'); p.wait_for_timeout(200)
    p.fill("#siText", "Ask for Dana at the front desk."); p.click("#siSave"); p.wait_for_timeout(600)
    check("a site with no record yet is added with the instructions", p.evaluate(f"({T}.sites.find(s => s.name === window.__siN) || {{}}).instructions") == "Ask for Dana at the front desk.")
    # the database is missing the column: the editor says so instead of pretending
    p.evaluate("window.__MOCK__.missingCols = ['sites.instructions']")
    p.click(f'.row[data-id="{p.evaluate("window.__siE")}"] .si-btn'); p.wait_for_timeout(200)
    p.fill("#siText", "Something new"); p.click("#siSave"); p.wait_for_timeout(600)
    check("if the column is missing, the editor says the database needs the update", p.is_visible("#siErr") and "sql/17" in p.inner_text("#siErr"), p.inner_text("#siErr") if p.is_visible("#siErr") else "")
    p.evaluate("window.__MOCK__.missingCols = []; $('#auxDialog').close()")
    for w in (1024, 440):
        p.set_viewport_size({"width": w, "height": 900}); p.wait_for_timeout(200)
        check(f"nothing scrolls sideways at {w}", p.evaluate("document.documentElement.scrollWidth <= innerWidth"))
    p.screenshot(path=os.path.join(OUT, "site-instr-440.png"))
    check("no page errors", not errs, errs)


HOLD_SEED = r"""(() => {
  const T = window.__MOCK__.T, base = T.entries[0], now = new Date();
  const ago = n => { let d = new Date(now); while (businessDaysSince(d.toISOString()) < n) d.setDate(d.getDate() - 1); return d; };
  const ymd = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  T.entries.length = 0; T.entry_events.length = 0;
  [["h1", 30], ["h2", 20], ["h3", 10], ["h4", 8]].forEach(([id, bd]) => { const c = ago(bd);
    T.entries.push(Object.assign({}, base, { id, donor_name: "Hold " + id, specimen_id: "88" + id, file_number: "", collected: "", collected_on: ymd(c), status: "new",
      client_account: "11135419", client_name: "COUNTY OF KINGS", site_name: "Site " + id, site_phone: "", created_at: c.toISOString(), touched_at: c.toISOString() })); });
  refreshAll(); return 1;
})()"""


def run_hold(b, page_for, check, OUT):
    print("A row being worked on keeps its place in a filtered list (Patch 1.54)")
    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    p.evaluate(HOLD_SEED); p.wait_for_timeout(400)
    p.evaluate("S.f.sort = 'next'; S.f.dir = 'asc'; render()")
    ids = lambda: p.evaluate("Array.from(document.querySelectorAll('#list .row')).map(r => r.dataset.id)")
    note = lambda i, t: (p.click(f'.row[data-id="{i}"] [data-note]'), p.fill(f"#nt-{i}", t), p.click(f'[data-note-save="{i}"]'), p.wait_for_timeout(600))
    p.select_option("#fClient", index=1); p.wait_for_timeout(250)
    check("Next Up puts the oldest first", ids() == ["h1", "h2", "h3", "h4"], ids())
    note("h1", "Left a voicemail for the lab")
    check("after a note the top row stays on top instead of dropping to the bottom (client filter)", ids() == ["h1", "h2", "h3", "h4"] and p.locator(".kept-l").count() == 0, ids())
    p.select_option('.row[data-id="h2"] select.status-sel', "voicemail"); p.wait_for_timeout(300); note("h2", "Voicemail again")
    check("a second row worked on holds its place too", ids() == ["h1", "h2", "h3", "h4"], ids())
    p.evaluate("KEEP.forEach((v, k) => KEEP.set(k, Date.now() - 1)); render()"); p.wait_for_timeout(200)
    check("once the few minutes pass, the sort moves them down", ids() == ["h3", "h4", "h1", "h2"], ids())
    p.evaluate("clearFilters()"); p.wait_for_timeout(200)
    p.click('#counts [data-chip="never"]'); p.wait_for_timeout(250)
    check("Never Contacted shows the other two", ids() == ["h3", "h4"], ids())
    note("h3", "Called, no answer")
    check("in a pill filter it stays in its place with the leaving line", ids() == ["h3", "h4"] and p.locator('.row[data-id="h3"] .kept-l').count() == 1, ids())
    p.evaluate("clearFilters()"); p.wait_for_timeout(200)
    note("h4", "Called the clinic")
    check("with no filter on nothing is held (the list just sorts)", p.evaluate("KEEP.size") == 0)
    check("no page errors", not errs, errs)
