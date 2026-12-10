"""Patch 1.59 checks (header counts follow the search and filters; the database refuses a second entry with the same
specimen ID), called by run-tests.py. `ONLY=patch159 python3 tests/run-tests.py` runs just these. Made-up data only."""
import os


def run(b, page_for, check, OUT):
    print("Header counts follow filters, one entry per specimen ID (Patch 1.59)")
    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    T = "window.__MOCK__.T"
    num = lambda k: int(p.inner_text(f'#counts [data-chip="{k}"] b')) if p.locator(f'#counts [data-chip="{k}"]').count() else 0
    total = lambda: " ".join(p.inner_text("#counts .chip.total").split())
    n = p.evaluate("liveEntries().length")
    check("with no filters, pending is the plain total", total() == f"{n} pending", total())
    acct = p.evaluate("(() => { const c = {}; liveEntries().forEach(e => c[e.client_account + '|' + e.client_name] = (c[e.client_account + '|' + e.client_name] || 0) + 1); return Object.keys(c).sort((a, b) => c[a] - c[b])[0]; })()")
    p.select_option("#fClient", acct); p.wait_for_timeout(250)
    m = p.evaluate(f"liveEntries().filter(e => e.client_account + '|' + e.client_name === {acct!r}).length")
    check("with a client picked, pending reads 'X of N'", total() == f"{m} of {n} pending" and m < n, [total(), m, n])
    check("the pills count only that client's entries and add up to X", num("never") + num("due") + num("wait") == m, [num("never"), num("due"), num("wait"), m])
    k = next((t for t in ("never", "due", "wait") if num(t)), None)
    before = [num("never"), num("due"), num("wait")]
    p.click(f'#counts [data-chip="{k}"]'); p.wait_for_timeout(250)
    check("turning a pill on doesn't change the other pills' numbers", [num("never"), num("due"), num("wait")] == before and total() == f"{m} of {n} pending", [before, [num("never"), num("due"), num("wait")]])
    p.click("#fClear"); p.wait_for_timeout(250)
    p.fill("#fSearch", "zzzz-nothing"); p.wait_for_timeout(300)
    check("a search that matches nothing shows 0 of N and hides the empty pills", total() == f"0 of {n} pending" and p.locator('#counts [data-chip]').count() == 0, total())
    p.screenshot(path=os.path.join(OUT, "counts-159.png"), clip={"x": 0, "y": 0, "width": 900, "height": 64})
    p.click("#fClear"); p.wait_for_timeout(250)
    check("clearing puts the plain total back", total() == f"{n} pending")

    # duplicate specimen added by someone else a moment ago (this tracker doesn't know yet)
    p.evaluate(f"{T}.entries.push(Object.assign({{}}, {T}.entries[0], {{ id: 'race1', donor_name: 'Rita Testcase', specimen_id: '00-RACE-777' }})); 0")
    p.click("#addBtn"); p.fill("#fDonor", "Rita Testcase"); p.fill("#fColl", "12/01/2026 9:00 AM PT"); p.fill("#fSpec", "race 777"); p.wait_for_timeout(150)
    p.click("#edSave"); p.wait_for_timeout(900)
    err = p.inner_text("#edErr") if p.is_visible("#edErr") else ""
    check("the database's refusal shows a plain message and the form stays open", "already in the tracker" in err and "Someone may have just added it" in err and p.evaluate("$('#entryDialog').open"), err)
    check("only one entry has that specimen ID", p.evaluate(f"{T}.entries.filter(e => specKey(e.specimen_id) === 'RACE777').length") == 1)
    p.wait_for_timeout(600)
    check("the tracker reloads, so the other person's entry shows up", p.evaluate("S.entries.some(e => e.id === 'race1')"))
    p.click("[data-ed-close]"); p.wait_for_timeout(300)
    if p.evaluate("$('#entryDialog').open"): p.click("[data-ed-close]"); p.wait_for_timeout(300)
    check("no page errors", not errs, errs)
