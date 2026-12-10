"""Patch 1.60 checks (Clinic Report: a donor-free log line for every removed entry, "Added by Mistake, Don't Count",
and the report itself), called by run-tests.py. `ONLY=patch160 python3 tests/run-tests.py` runs just these. Made-up data only."""
import os

DONOR_KEYS = ["donor_name", "dob", "specimen_id", "file_number", "primary_id", "collector", "site_phone", "doc_path", "body"]

# Three older log lines for "Another Test Site": 10, 45 and 120 days ago (one in each range)
SEED = """(function(){ var T = window.__MOCK__.T, d = 86400000, n = Date.now();
  function line(daysAgo, notes, esc){ T.clinic_log.push({ id: T.clinic_log.length + 1, site_code: "", site_name: "Another Test Site", site_city: "Fresno, CA",
    client_account: "11135419", client_name: "COUNTY OF KINGS", test_reason: "Random", collected_on: new Date(n - (daysAgo + 7) * d).toISOString().slice(0, 10),
    added_at: new Date(n - (daysAgo + 4) * d).toISOString(), removed_at: new Date(n - daysAgo * d).toISOString(), removed_by_name: "Mayra",
    notes: notes, escalated: esc, last_status: "voicemail", imported: false }); }
  line(10, 3, true); line(45, 1, false); line(120, 2, false); })();"""


def open_report(p):
    p.click("#meBtn"); p.click('[data-menu="report"]'); p.wait_for_selector("#crBody .cr-list, #crBody .hint"); p.wait_for_timeout(150)


def row_for(p, name):
    return p.evaluate("""(n) => { const r = [...document.querySelectorAll('#crBody .cr-row:not(.cr-head)')].find(x => x.querySelector('.cr-name b').textContent === n);
        return r ? [...r.querySelectorAll('.cr-v')].map(v => v.childNodes[v.childNodes.length - 1].textContent.trim()) : null; }""", name)


def run(b, page_for, check, OUT):
    print("Clinic Report (Patch 1.60)")
    T = "window.__MOCK__.T"

    # ---- removing an entry leaves one donor-free line ----
    p, errs = page_for(b, 1366, 900, extra=SEED); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    eid = p.evaluate("liveEntries().find(e => e.site_name === 'Sample Health Clinic' && e.donor_name === 'Pat Example').id")
    p.click(f'[data-got="{eid}"]'); p.wait_for_selector("#auxDialog[open] #riSkip")
    check("the Remove dialog offers Added by Mistake, Don't Count, unticked", not p.is_checked("#riSkip") and "Added by Mistake, Don't Count" in p.inner_text("#auxBody"))
    p.click("#riYes"); p.wait_for_timeout(500)
    line = p.evaluate(f"{T}.clinic_log[{T}.clinic_log.length - 1]")
    check("Result In adds one clinic log line", p.evaluate(f"{T}.clinic_log.length") == 4 and line["site_name"] == "Sample Health Clinic", line)
    check("the log line keeps no donor details", not any(k in line for k in DONOR_KEYS) and "Pat Example" not in str(line), line)
    check("the log line counts the notes and keeps the client", line["notes"] == 2 and line["client_name"] == "COUNTY OF SANTA BARBARA" and line["last_status"] == "voicemail", line)

    # ---- ticking the box leaves it out ----
    eid2 = p.evaluate("liveEntries().find(e => e.donor_name === 'Sam Placeholder').id")
    p.click(f'[data-got="{eid2}"]'); p.wait_for_selector("#auxDialog[open] #riSkip"); p.check("#riSkip"); p.click("#riYes"); p.wait_for_timeout(500)
    check("an entry removed as a mistake isn't logged", p.evaluate(f"{T}.clinic_log.length") == 4 and p.evaluate(f"!{T}.entries.some(e => e.id === '{eid2}')"))

    # ---- the report ----
    open_report(p)
    check("the report opens from the name menu, wide", p.evaluate("document.getElementById('auxDialog').classList.contains('wide')") and p.locator("#crBody .cr-row:not(.cr-head)").count() >= 2)
    check("Last 90 Days is the default", p.get_attribute('[data-cr-range="90"]', "aria-selected") == "true")
    a = row_for(p, "Another Test Site")
    check("a site's row shows entries, avg follow-ups, escalated and pending now", a is not None and a[0] == "2" and a[2] == "2.0" and a[3] == "1" and a[4] == "1", a)
    s = row_for(p, "Sample Health Clinic")
    check("the entry just removed counts for its site", s is not None and s[0] == "1" and s[2] == "2.0", s)
    p.click('[data-cr-range="0"]'); p.wait_for_timeout(100)
    check("All Time adds the oldest line", row_for(p, "Another Test Site")[0] == "3", row_for(p, "Another Test Site"))
    check("All Time puts the site with the most entries first", p.inner_text("#crBody .cr-row:not(.cr-head) .cr-name b") == "Another Test Site")
    p.click('[data-cr-range="30"]'); p.wait_for_timeout(100)
    check("Last 30 Days leaves the 45-day-old line out", row_for(p, "Another Test Site")[0] == "1")
    p.screenshot(path=os.path.join(OUT, "p160-report-1366.png"))
    p.click('[data-cr-sort="label"]'); p.wait_for_timeout(100)
    names = p.evaluate("[...document.querySelectorAll('#crBody .cr-row:not(.cr-head) .cr-name b')].map(x => x.textContent)")
    check("clicking a heading sorts by it", names == sorted(names), names)
    p.click('[data-cr-view="client"]'); p.wait_for_timeout(100)
    c = row_for(p, "COUNTY OF KINGS")
    check("By Client groups by client", c is not None and p.inner_text("#crBody .cr-head [data-cr-sort=label]").startswith("Client"), c)
    with p.expect_download() as dl:
        p.click("#crCsv")
    path = dl.value.path(); txt = open(path, encoding="utf-8-sig").read()
    check("Download the Report (CSV) saves the current view", dl.value.suggested_filename.startswith("BAT Clinic Report") and txt.startswith("Client,Account,Entries") and "COUNTY OF KINGS" in txt, txt[:120])
    check("the report fits with no sideways scroll at 1366", p.evaluate("(() => { const d = document.getElementById('auxDialog'); return d.scrollWidth <= d.clientWidth + 1; })()"))
    p.click("[data-aux-close]"); p.wait_for_timeout(100)
    eid3 = p.evaluate("liveEntries()[0].id"); p.click(f'[data-got="{eid3}"]'); p.wait_for_selector("#auxDialog[open] #riNo")
    check("other dialogs aren't left wide", not p.evaluate("document.getElementById('auxDialog').classList.contains('wide')"))
    p.click("#riNo")
    check("no page errors on the Clinic Report", not errs, errs)
    p.context.close()

    # ---- empty, and on a phone ----
    p, errs = page_for(b, 440, 916); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    open_report(p)
    check("before anything is logged, open entries still show under Pending Now", p.locator("#crBody .cr-row:not(.cr-head)").count() >= 1 and "Counting starts with the next entry removed" in p.inner_text("#crBody"))
    check("the report fits a phone with no sideways scroll", p.evaluate("(() => { const d = document.getElementById('auxDialog'); return d.scrollWidth <= d.clientWidth + 1; })()"))
    p.screenshot(path=os.path.join(OUT, "p160-report-440.png"))
    p.evaluate("S.entries = []"); p.click('[data-cr-range="30"]'); p.wait_for_timeout(100)
    check("with nothing at all, the report says counting starts with the next removal", "Nothing in this period yet" in p.inner_text("#crBody") and p.is_disabled("#crCsv"))
    check("no page errors on the phone report", not errs, errs)
    p.context.close()
