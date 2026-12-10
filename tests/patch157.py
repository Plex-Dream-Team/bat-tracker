"""Patch 1.57 checks (simpler filtering: one Clear All Filters, an x inside the search box, header pills only filter and
leave the sort alone, pending is a plain count, "N at This Site" picks the site and keeps the other filters, no Back to
Previous View), called by run-tests.py. `ONLY=patch157 python3 tests/run-tests.py` runs just these. Made-up data only."""
import os


def run(b, page_for, check, OUT):
    print("Simpler filtering (Patch 1.57)")
    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    ids = lambda: p.evaluate("Array.from(document.querySelectorAll('#list .row')).map(r => r.dataset.id)")
    check("only one clear control in the header and toolbar: Clear All Filters", p.locator('#counts [data-chip="clear"]').count() == 0 and p.locator("#fBack").count() == 0 and p.locator(".q-clear").count() == 0)
    check("Chrome's own clear x in the search box is hidden", p.evaluate("Array.from(document.styleSheets).some(ss => { try { return Array.from(ss.cssRules).some(r => r.cssText.includes('-webkit-search-cancel-button') && r.cssText.includes('none')); } catch(e){ return false; } })"))
    # sort stays put
    p.select_option("#fSort", "client"); p.wait_for_timeout(150)
    k = p.evaluate("['never','due','wait'].find(t => document.querySelector('#counts [data-chip=\"' + t + '\"]'))")
    p.click(f'#counts [data-chip="{k}"]'); p.wait_for_timeout(250)
    check("a pill filters without changing the sort or saving a new one", p.input_value("#fSort") == "client" and p.evaluate("S.f.tier") == k and p.evaluate("localStorage.getItem(sortKeyFor())") == "client:asc", [p.input_value("#fSort"), k])
    p.click(f'#counts [data-chip="{k}"]'); p.wait_for_timeout(250)
    check("clicking it again turns it off, sort still the same", p.evaluate("S.f.tier") == "" and p.input_value("#fSort") == "client")
    # site flag keeps other filters
    p.select_option("#fSort", "next"); p.wait_for_timeout(150)
    first = p.evaluate("(() => { const b = document.querySelector('#list .site-more'); return b && b.closest('.row').dataset.id; })()")
    check("a row has the site button", bool(first))
    st = p.evaluate(f"S.entries.find(e => e.id === '{first}').status")
    p.select_option("#fStatus", st); p.fill("#fSearch", "e"); p.wait_for_timeout(300)
    site_key = p.evaluate(f"norm(siteName(S.entries.find(e => e.id === '{first}')))")
    if p.locator(f'.row[data-id="{first}"] .site-more').count():
        p.click(f'.row[data-id="{first}"] .site-more'); p.wait_for_timeout(300)
    else:
        p.evaluate(f"showSite('{site_key}')"); p.wait_for_timeout(300)
    check("N at This Site picks the site and keeps the status filter and search", p.input_value("#fSite") == site_key and p.input_value("#fStatus") == st and p.input_value("#fSearch") == "e", [p.input_value("#fSite"), p.input_value("#fStatus")])
    check("every row shown is at that site", all(p.evaluate("liveEntries().filter(e => document.querySelector('#list .row[data-id=\"' + e.id + '\"]')).map(e => norm(siteName(e)))")[i] == site_key for i in range(len(ids()))))
    check("the toast says to pick All Sites to go back", "All Sites" in p.inner_text("#toast"), p.inner_text("#toast"))
    p.select_option("#fSite", ""); p.wait_for_timeout(250)
    check("All Sites goes back, keeping the rest", p.input_value("#fStatus") == st and p.input_value("#fSearch") == "e" and p.evaluate("S.f.site") == "")
    # the x in the search box
    p.click("#qClear"); p.wait_for_timeout(250)
    check("the x clears just the search", p.input_value("#fSearch") == "" and p.input_value("#fStatus") == st and not p.is_visible("#qClear"))
    p.fill("#fSearch", "a very long search that runs right up to the end of the box"); p.wait_for_timeout(300)
    check("typed text doesn't run under the x", p.evaluate("(() => { const i = document.getElementById('fSearch'); return parseFloat(getComputedStyle(i).paddingRight) >= 30; })()"))
    p.screenshot(path=os.path.join(OUT, "filters-157-1366.png"), clip={"x": 0, "y": 0, "width": 1366, "height": 200})
    for w in (1920, 1024, 440):
        p.set_viewport_size({"width": w, "height": 900}); p.wait_for_timeout(200)
        check(f"at {w} nothing scrolls sideways and the x is clickable", p.evaluate("document.documentElement.scrollWidth <= innerWidth") and p.evaluate("(() => { const c = document.getElementById('qClear').getBoundingClientRect(), t = document.elementFromPoint(c.left + c.width/2, c.top + c.height/2); return !!t && !!t.closest('#qClear'); })()"))
        p.screenshot(path=os.path.join(OUT, f"filters-157-{w}.png"), clip={"x": 0, "y": 0, "width": w, "height": 320 if w < 700 else 200})
    p.set_viewport_size({"width": 1366, "height": 900}); p.wait_for_timeout(200)
    p.click("#fClear"); p.wait_for_timeout(250)
    check("Clear All Filters clears everything", p.evaluate("JSON.stringify([S.f.q, S.f.client, S.f.site, S.f.status, S.f.tier])") == '["","","","",""]' and not p.is_visible("#fClear"))
    check("no page errors", not errs, errs)
