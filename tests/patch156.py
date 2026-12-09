"""Patch 1.56 checks (Follow Up waits 2 business days, New waits until 3 business days after collection, and each site's
local time from the state in Site City, State), called by run-tests.py. `ONLY=patch156 python3 tests/run-tests.py` runs
just these. All names, sites and numbers are made up."""
import os

SEED = r"""(() => {
  const T = window.__MOCK__.T, base = T.entries[0], now = new Date();
  const ago = n => { let d = new Date(now); while (businessDaysSince(d.toISOString()) < n) d.setDate(d.getDate() - 1); return d; };
  const ymdOf = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  let ev = 1900;
  T.entries.length = 0; T.entry_events.length = 0;
  T.settings.find(x => x.key === "aging").value = { amber: 3, red: 5 };
  const add = (id, name, collBd, status, city, notes) => {
    const c = ago(collBd);
    T.entries.push(Object.assign({}, base, { id, donor_name: name, specimen_id: "66" + id, file_number: "", collected: "", collected_on: ymdOf(c), status,
      site_name: "Site " + id, site_code: "", site_phone: "", site_city: city, created_at: c.toISOString(), touched_at: c.toISOString() }));
    (notes || []).forEach(n => T.entry_events.push({ id: ev++, entry_id: id, kind: "note", body: "Test note", author: null, author_name: "Imported", edited_at: null, created_at: ago(n).toISOString() }));
  };
  add("a0", "Fresh Newcase", 0, "new", "Chico, CA");
  add("a1", "Noted Newcase", 1, "new", "El Paso, TX", [0]);
  add("a3", "Ready Newcase", 3, "new", "Austin, TX", [0]);
  add("a4", "Silent Newcase", 4, "new", "Phoenix, AZ");
  add("f1", "Fresh Followup", 10, "follow_up", "Elk Grove Village, IL", [1]);
  add("f2", "Late Followup", 10, "follow_up", "Knoxville, TN", [2]);
  add("nc", "No State Case", 10, "voicemail", "Chico", [5]);
  refreshAll(); return 1;
})()"""

def run(b, page_for, check, OUT):
    print("Follow Up waits 2, New waits 3 days from collection, site local time (Patch 1.56)")
    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    p.evaluate(SEED); p.wait_for_timeout(500)
    tier = lambda i: p.evaluate(f"followState(S.entries.find(e => e.id === '{i}')).tier")
    group = lambda i: p.evaluate(f"tierGroup(S.entries.find(e => e.id === '{i}'))")
    nxt = lambda i: p.inner_text(f'.row[data-id="{i}"] .next')
    day3 = p.evaluate("shortDay(addBusinessDays(new Date(), 3))")

    # timing
    check("defaults: Follow Up waits 2 and New has no wait after a note", p.evaluate("WAIT_DEFAULT.follow_up === 2 && !('new' in WAIT_DEFAULT) && aging().waits.follow_up === 2"))
    check("a brand-new New entry is in Waiting until 3 business days after collection", tier("a0") == "young" and group("a0") == "wait" and nxt("a0") == "Next follow-up " + day3, [tier("a0"), nxt("a0"), day3])
    check("a New entry with a note still waits for 3 days from collection, not 2 from the note", tier("a1") == "young" and group("a1") == "wait", tier("a1"))
    check("at 3 business days a New entry with a note is due right away", tier("a3") == "due", tier("a3"))
    check("past 3 days a New entry with no note is Never Contacted", tier("a4") == "never", tier("a4"))
    check("Follow Up with a note 1 business day ago is waiting", tier("f1") == "wait", tier("f1"))
    check("Follow Up with a note 2 business days ago is due", tier("f2") == "due", tier("f2"))
    counts = " ".join(p.inner_text("#counts").split())
    check("the header counts match (2 waiting New, 1 waiting Follow Up)", "3 waiting" in counts and "1 never contacted" in counts, counts)

    # local time
    lt = lambda i: " ".join(p.inner_text(f'.row[data-id="{i}"] .lt').split()) if p.locator(f'.row[data-id="{i}"] .lt').count() else ""
    want = lambda tz: p.evaluate(f"new Date().toLocaleTimeString('en-US', {{ hour: 'numeric', minute: '2-digit', timeZone: '{tz}' }})")
    check("a California site shows Pacific time", lt("a0") == want("America/Los_Angeles") + " PT", [lt("a0"), want("America/Los_Angeles")])
    check("El Paso shows Mountain even though Texas is mostly Central", lt("a1") == want("America/Denver") + " MT", lt("a1"))
    check("another Texas city shows Central with a question mark and a muted look", lt("a3") == want("America/Chicago") + " CT?" and p.locator('.row[data-id="a3"] .lt.guess').count() == 1, lt("a3"))
    check("Arizona shows its own time (no daylight saving)", lt("a4") == want("America/Phoenix") + " MT", lt("a4"))
    check("Illinois shows Central", lt("f1") == want("America/Chicago") + " CT", lt("f1"))
    check("Knoxville shows Eastern though Tennessee defaults to Central", lt("f2") == want("America/New_York") + " ET", lt("f2"))
    check("a city with no state shows no time", lt("nc") == "" and "Chico" in p.inner_text('.row[data-id="nc"] .sub.city'))
    tip = p.get_attribute('.row[data-id="a3"] .lt', "title") or ""
    check("the unsure one's tooltip says why", "most of TX" in tip and "Site City, State" in tip, tip)
    check("ESP's time zone isn't used (local time follows the city only)", p.evaluate("siteZone({ site_city: 'Chico, CA', collected: '12/01/2026 9:00 AM CT' }).tz") == "America/Los_Angeles")
    check("a due New entry with a note says how long ago the note was (not 'null')", nxt("a3") == "Last note today", nxt("a3"))
    check("the time sits right under the city at 1366 (narrow column) and beside it at 1920", p.evaluate("(() => { const r = document.querySelector('.row[data-id=\"a0\"]'), a = r.querySelector('.sub.city .ct').getBoundingClientRect(), b = r.querySelector('.lt').getBoundingClientRect(); return b.top > a.top && b.top - a.bottom < 6 && Math.abs(a.left - b.left) < 3; })()"))
    p.screenshot(path=os.path.join(OUT, "local-time-1366.png"))
    p.set_viewport_size({"width": 1920, "height": 900}); p.wait_for_timeout(250)
    check("at 1920 the time is beside the city", p.evaluate("(() => { const r = document.querySelector('.row[data-id=\"a4\"]'), a = r.querySelector('.sub.city .ct').getBoundingClientRect(), b = r.querySelector('.lt').getBoundingClientRect(); return Math.abs(a.top - b.top) < 4; })()"))
    p.screenshot(path=os.path.join(OUT, "local-time-1920.png"), clip={"x": 0, "y": 230, "width": 1920, "height": 330})
    for w in (1024, 440):
        p.set_viewport_size({"width": w, "height": 900}); p.wait_for_timeout(250)
        check(f"no sideways scrolling at {w}", p.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"))
    p.screenshot(path=os.path.join(OUT, "local-time-440.png"))
    p.set_viewport_size({"width": 1366, "height": 900}); p.wait_for_timeout(200)

    # settings
    p.click("#setBtn"); p.click('[data-tab="timing"]'); p.wait_for_timeout(200)
    check("Admin Settings no longer lists a New wait, and says why", p.locator("#agW-new").count() == 0 and p.input_value("#agW-follow_up") == "2" and "New isn’t listed" in p.inner_text("#setBody"))
    p.screenshot(path=os.path.join(OUT, "timing-settings.png"))
    check("no page errors", not errs, errs)
