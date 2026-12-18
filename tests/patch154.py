"""Patch 1.54 checks (a row being worked on keeps its place), called by run-tests.py. `ONLY=patch154 python3
tests/run-tests.py` runs just these. The site instructions half went away with the feature in 1.68 (see patch168.py).
All names and numbers are made up."""
import os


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
