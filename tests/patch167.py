"""Patch 1.67 checks (Collection Sites, Site Details and Clinic Notes), called by run-tests.py.
`ONLY=patch167 python3 tests/run-tests.py` runs just these. Made-up data only."""
import os

T = "window.__MOCK__.T"
SEED = """(function(){ var T = window.__MOCK__.T;
  T.sites.push({ id: "s167a", code: "TCNA", name: "Valley Test Lab", phone: "555-167-0001", city: "Fresno, CA", email: "a@valleytest.com", fax: "555-167-9001", instructions: "" });
  T.sites.push({ id: "s167b", code: "", name: "Harbor Test Clinic", phone: "555-167-0002", city: "Reno, NV", email: "", fax: "", instructions: "Option 2" });
  T.quest_sites.push({ code: "TCNA", name: "Valley Test Lab", city: "Fresno", state: "CA", phone: "555-167-0001", fax: "555-167-9001", removed_on: null });
  T.quest_sites.push({ code: "TCNQ", name: "Summit Test Center", city: "Boise", state: "ID", phone: "555-167-0003", fax: "555-167-9003", removed_on: null });
  T.quest_sites.push({ code: "TCNR", name: "Summit Test Annex", city: "Provo", state: "UT", phone: "555-167-0004", fax: "", removed_on: null });
  T.quest_sites.push({ code: "TCNX", name: "Summit Test Closed", city: "Boise", state: "ID", phone: "", fax: "", removed_on: "2026-12-11" });
  var base = T.entries[0];
  T.entries.push(Object.assign({}, base, { id: "e167", donor_name: "Terry Valleytest", specimen_id: "1670001", site_code: "TCNA", site_name: "Valley Test Lab", site_phone: "555-167-0001", site_city: "", doc_path: "" }));
  T.entries.push(Object.assign({}, base, { id: "e168", donor_name: "Robin Harbortest", specimen_id: "1670002", site_code: "", site_name: "Harbor Test Clinic", site_phone: "555-167-0002", site_city: "Reno, NV", doc_path: "" }));
})();"""


def site(p, sid, k):
    return p.evaluate(f"([i, k]) => ({T}.sites.find(s => s.id === i) || {{}})[k]", [sid, k])


def open_list(p):
    p.click("#meBtn"); p.click('[data-menu="sites"]'); p.wait_for_selector("#csQ"); p.wait_for_timeout(120)


def find(p, q):
    p.fill("#csQ", q); p.wait_for_timeout(450)


def shut(p):
    p.evaluate("$('#auxDialog').close()"); p.wait_for_timeout(80)


def run(b, page_for, check, OUT):
    print("Collection Sites and Clinic Notes (Patch 1.67)")
    V, txt = (lambda i: p.input_value(i)), (lambda i: p.inner_text(i))
    is_open = lambda: p.evaluate("$('#auxDialog').open")
    p, errs = page_for(b, 1366, 900, extra=SEED); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    shot = lambda n: p.screenshot(path=os.path.join(OUT, n))

    # the list
    open_list(p)
    check("Collection Sites lists every saved site", p.locator("[data-cs-open]").count() == 3 and "Saved by the Team 3" in txt("#csList"), txt("#csList"))
    check("a site with pending entries says how many", "1 Pending" in txt('[data-cs-open="s167a"]'))
    shot("p167-list-1366.png")
    find(p, "valley fresno")
    check("words can match the name and the city", p.locator("[data-cs-open]").count() == 1)
    find(p, "5551670002")
    check("a phone number finds its site, with or without dashes", p.locator('[data-cs-open="s167b"]').count() == 1 and p.locator("[data-cs-open]").count() == 1)
    find(p, "summit")
    check("searching also finds sites on Quest's list, not dropped ones", p.locator("[data-cs-quest]").count() == 2 and "Not Saved Yet" in txt("#csList"), txt("#csList"))
    shot("p167-search-1366.png")
    find(p, "valley")
    check("a saved site isn't listed twice", p.locator("[data-cs-quest]").count() == 0 and p.locator("[data-cs-open]").count() == 1)
    find(p, "zzqq")
    check("no match says so", "No saved site matches" in txt("#csList") and "Nothing else on Quest" in txt("#csList"))

    # a site with nothing pending, from Quest's list
    find(p, "summit boise"); p.click('[data-cs-quest="TCNQ"]'); p.wait_for_selector("#csName"); p.wait_for_timeout(120)
    check("a Quest site opens filled in", [V("#csName"), V("#csPhone"), V("#csCity"), V("#csFax")] == ["Summit Test Center", "555-167-0003", "Boise, ID", "555-167-9003"])
    check("Quest's name is locked", p.evaluate("$('#csName').readOnly"))
    check("it says nothing is pending", "No pending entries" in txt("#csRoot"))
    p.fill("#csEmail", "results@summittest"); p.click("#csSave"); p.wait_for_timeout(150)
    check("a bad email is caught", "doesn’t look right" in txt("#csErr"))
    p.fill("#csEmail", "Results@SummitTest.com"); p.click("#csSave"); p.wait_for_timeout(400)
    got = p.evaluate(f"{T}.sites.find(s => s.code === 'TCNQ')")
    check("saving adds the site with its details", got and got["email"] == "results@summittest.com" and got["phone"] == "555-167-0003", got)
    check("and goes back to the list with the search kept", V("#csQ") == "summit boise" and p.locator("[data-cs-open]").count() == 1)

    # notes, from the list, with no pending entry
    p.click("[data-cs-open]"); p.wait_for_selector("#csNote"); p.wait_for_timeout(120)
    p.fill("#csNote", "Front desk is short with callers.\nAsk the client first."); p.click("#csNoteAdd"); p.wait_for_timeout(300)
    check("a note is added with the person and the time", "Front desk is short" in txt("#csNotes") and "Josh ·" in txt("#csNotes") and V("#csNote") == "", txt("#csNotes"))
    check("it belongs to the site", p.evaluate(f"{T}.site_notes[0].site_id") == got["id"])
    p.click("[data-cs-nedit]"); p.fill("#csNoteEd", "Front desk is slow."); p.click("[data-cs-nsave]"); p.wait_for_timeout(300)
    check("your own note can be edited", "Front desk is slow." in txt("#csNotes") and "edited" in txt("#csNotes"))
    p.click("[data-cs-ndel]"); p.wait_for_timeout(80)
    check("Remove asks first", p.evaluate(f"{T}.site_notes.length") == 1 and "Remove it?" in txt("#csNotes"))
    p.click("[data-cs-ndel]"); p.wait_for_timeout(300)
    check("then removes it", p.evaluate(f"{T}.site_notes.length") == 0 and "No notes about this clinic yet" in txt("#csNotes"))

    # closing with something unsaved
    p.fill("#csNote", "half typed"); p.click(".ed-head [data-aux-close]"); p.wait_for_timeout(80)
    check("closing with a half-typed note asks once", is_open() and "Nothing is saved yet" in txt("#csErr"))
    p.evaluate("CS.armed = 0"); p.keyboard.press("Escape"); p.wait_for_timeout(80)
    check("Escape asks too", is_open())
    p.evaluate("CS.armed = 0"); p.click("[data-cs-back]"); p.wait_for_timeout(80)
    check("so does All Sites", p.locator("#csNote").count() == 1)
    p.click("[data-cs-back]"); p.wait_for_timeout(120)
    check("the second time it goes", p.locator("#csQ").count() == 1)
    p.click("[data-aux-close]"); p.wait_for_timeout(80)
    check("the list closes right away", not is_open())

    # from the tracker row
    row = '.row[data-id="e167"] '
    check("a site with no notes has the faint icon", p.locator(row + ".cn-btn:not(.has)").count() == 1)
    p.click(row + ".cn-btn"); p.wait_for_selector("#csNote"); p.wait_for_timeout(150)
    check("it opens that site with the cursor in the note box", V("#csName") == "Valley Test Lab" and p.evaluate("document.activeElement.id") == "csNote")
    check("no All Sites button when opened from a row", p.locator("[data-cs-back]").count() == 0)
    shot("p167-site-1366.png")
    p.fill("#csNote", "Owner prefers email. Ask the client first if they already have the BAT."); p.fill("#csPhone", "5551670099"); p.click("#csSave"); p.wait_for_timeout(400)
    check("Save Changes saves a half-typed note too, and closes", not is_open() and p.evaluate(f"{T}.site_notes.length") == 1)
    check("the new phone is on the site and on the pending entry", site(p, "s167a", "phone") == "555-167-0099" and "555-167-0099" in txt(row), txt(row))
    check("the entry isn't marked as touched or given a note", p.evaluate(f"{T}.entry_events.filter(v => v.entry_id === 'e167').length") == 0)
    check("the row shows a Clinic Note button", txt(row + ".cn-btn.has").strip() == "Clinic Note")
    p.hover(row + ".cn-btn.has"); p.wait_for_timeout(200)
    check("hovering shows the note, who and when", "Owner prefers email" in txt("#siTip") and "Josh ·" in txt("#siTip"))
    shot("p167-hover-1366.png"); p.mouse.move(3, 3)
    p.hover(row + ".si-btn"); p.wait_for_timeout(100)

    # a teammate
    p.evaluate(f"{T}.site_notes.push({{ id: 50, site_id: 's167a', body: 'Called Tuesday, lab is closed for lunch.', author: 'u-mayra', author_name: 'Mayra', created_at: new Date().toISOString(), edited_at: null }}); __MOCK__.setMe('u-john'); refreshAll()"); p.wait_for_timeout(400)
    check("two notes are counted", "2 Clinic Notes" in txt(row))
    p.click(row + ".cn-btn"); p.wait_for_selector("#csNotes .ev"); p.wait_for_timeout(100)
    check("the newest note is first", "Called Tuesday" in p.locator("#csNotes .ev").first.inner_text())
    p.evaluate("S.session = { user: { id: 'u-john', user_metadata: { pw_set: true } } }; S.me = S.profiles.find(x => x.id === 'u-john'); csPaintNotes()")
    check("a teammate can't edit or remove someone else's", p.locator("[data-cs-nedit],[data-cs-ndel]").count() == 0)
    p.fill("#csEmail", "typing@"); p.evaluate(f"{T}.site_notes.push({{ id: 51, site_id: 's167a', body: 'Live note', author: 'u-mayra', author_name: 'Mayra', created_at: new Date(Date.now() + 1000).toISOString(), edited_at: null }}); refreshAll()"); p.wait_for_timeout(300)
    check("a teammate's new note appears without losing what's being typed", "Live note" in txt("#csNotes") and V("#csEmail") == "typing@")
    shut(p)

    # removing the entry keeps the site and its notes
    p.evaluate("API.remove('entries', 'e167').then(() => refreshAll())"); p.wait_for_timeout(300)
    check("notes stay after the entry is removed", p.evaluate("notesForSite('s167a').length") == 3)
    open_list(p); check("the list shows the count", "3 Notes" in txt('[data-cs-open="s167a"]'))

    # a site without a code: renaming it, clearing its city
    p.click('[data-cs-open="s167b"]'); p.wait_for_selector("#csName"); p.wait_for_timeout(100)
    check("a site with no code can be renamed", not p.evaluate("$('#csName').readOnly") and V("#csInstr") == "Option 2")
    p.fill("#csName", "Harbor Test Clinic North"); p.fill("#csInstr", "Option 3"); p.fill("#csCity", ""); p.click("#csSave"); p.wait_for_timeout(400)
    e = p.evaluate(f"{T}.entries.find(x => x.id === 'e168')")
    check("the pending entry follows the new name and the cleared city", e["site_name"] == "Harbor Test Clinic North" and e["site_city"] == "", [e["site_name"], e["site_city"]])
    check("and still belongs to the site", p.evaluate("siteOf(S.entries.find(x => x.id === 'e168')).id") == "s167b" and site(p, "s167b", "instructions") == "Option 3")
    check("details nobody changed are left alone", site(p, "s167b", "phone") == "555-167-0002" and e["site_phone"] == "555-167-0002")

    # adding by hand, and not twice
    p.click("[data-cs-new]"); p.wait_for_selector("#csCode"); p.wait_for_timeout(100)
    p.click("#csSave"); p.wait_for_timeout(100); check("a new site needs a name", "Add the clinic’s name" in txt("#csErr"))
    p.fill("#csCode", "tcnr"); p.press("#csCode", "Tab"); p.wait_for_timeout(200)
    check("typing a code fills in the rest from Quest", V("#csName") == "Summit Test Annex" and V("#csCity") == "Provo, UT")
    p.fill("#csCode", "TCNQ"); p.press("#csCode", "Tab"); p.wait_for_timeout(200)
    check("changing the code replaces what it filled in", [V("#csName"), V("#csPhone"), V("#csCity")] == ["Summit Test Center", "555-167-0003", "Boise, ID"])
    p.click("#csSave"); p.wait_for_timeout(200)
    check("a clinic already saved is refused, with a way to open it", "already saved with that code" in txt("#csErr") and p.locator("#csErr [data-cs-open]").count() == 1, txt("#csErr"))
    shot("p167-twin-1366.png")
    p.fill("#csCode", "NOPE1"); p.press("#csCode", "Tab"); p.wait_for_timeout(200)
    check("a code Quest doesn't know clears what the last one filled in and unlocks the name", V("#csName") == "" and V("#csPhone") == "" and not p.evaluate("$('#csName').readOnly"))
    p.fill("#csCode", ""); p.fill("#csName", "harbor test clinic north"); p.fill("#csPhone", "555-167-7777"); p.click("#csSave"); p.wait_for_timeout(200)
    check("the same name with no code is refused", "already saved" in txt("#csErr"), txt("#csErr"))
    p.fill("#csName", "Brand New Test Lab"); p.fill("#csNote", "First note with the site"); p.click("#csNoteAdd"); p.wait_for_timeout(400)
    new = p.evaluate(f"{T}.sites.find(s => s.name === 'Brand New Test Lab')")
    check("Add Note on a new site saves the site with it and stays open", new and is_open() and "First note with the site" in txt("#csNotes") and txt("#csSave") == "Save Changes", new)
    p.click("[data-cs-back]"); p.wait_for_timeout(100)
    n0 = p.evaluate(f"{T}.sites.length")

    # a save that fails keeps everything on screen
    p.click('[data-cs-open="s167b"]'); p.wait_for_selector("#csName"); p.wait_for_timeout(100)
    p.evaluate("window.__upd = API.update; API.update = async () => { throw new Error('Failed to fetch'); }; 1"); p.fill("#csEmail", "x@harbor.com"); p.click("#csSave"); p.wait_for_timeout(200)
    check("a failed save says so and keeps what was typed", "Couldn’t save. Failed to fetch" in txt("#csErr") and V("#csEmail") == "x@harbor.com" and not p.evaluate("$('#csSave').disabled"))
    p.evaluate("API.update = window.__upd; 1"); p.click("#csSave"); p.wait_for_timeout(300)
    check("trying again works", site(p, "s167b", "email") == "x@harbor.com" and p.evaluate(f"{T}.sites.length") == n0)
    shut(p)

    # an entry whose site was never saved
    p.evaluate(f"(() => {{ {T}.sites = {T}.sites.filter(s => s.name !== 'Another Test Site'); return refreshAll(); }})()"); p.wait_for_timeout(300)
    eid = p.evaluate("S.entries.find(e => e.site_name === 'Another Test Site').id")
    p.click(f'.row[data-id="{eid}"] .cn-btn'); p.wait_for_selector("#csNote"); p.wait_for_timeout(120)
    check("a site the tracker hasn't saved opens with the entry's details", V("#csName") == "Another Test Site" and V("#csPhone") == "555-202-0000" and txt("#csSave") == "Save Site")
    p.fill("#csNote", "New here"); p.keyboard.press("Control+Enter"); p.wait_for_timeout(400)
    check("Ctrl+Enter adds the note and the site", p.locator(f'.row[data-id="{eid}"] .cn-btn.has').count() == 1)
    shut(p)
    check("no page errors", not errs, errs)

    for w in (1920, 1024, 440):
        p.set_viewport_size({"width": w, "height": 900}); p.wait_for_timeout(150)
        check(f"the tracker doesn't scroll sideways at {w}", p.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        open_list(p)
        fits = "(() => { const d = $('#auxDialog'); return d.scrollWidth <= d.clientWidth + 1; })()"
        check(f"the list fits at {w}", p.evaluate(fits)); shot(f"p167-list-{w}.png")
        p.click('[data-cs-open="s167a"]'); p.wait_for_selector("#csName"); p.wait_for_timeout(100)
        check(f"Site Details fits at {w}", p.evaluate(fits)); shot(f"p167-site-{w}.png"); shut(p)
    p.close()
    run_real_search(b, page_for, check)


def run_real_search(b, page_for, check):
    """The real data layer and Supabase library, answering from a fake server: every word must reach the query."""
    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row")
    seen = []
    p.route("**/rest/v1/**", lambda r: (seen.append(r.request.url), r.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"}, body="[]")))
    p.evaluate("""async () => { const t = await (await fetch('api.js')).text(), was = window.API, m = window.__BAT_API__; window.__BAT_API__ = null; (0, eval)(t);
      try { await window.API.query('quest_sites', { cols: 'code,name', search: csWords('St. Test, 5551670003'), searchCols: ['name', 'phone'], order: 'name', limit: 5 }); } finally { window.API = was; window.__BAT_API__ = m; } }""")
    from urllib.parse import urlparse, parse_qsl
    ors = [v for k, v in parse_qsl(urlparse(seen[-1]).query) if k == "or"] if seen else []
    check("the real search asks for every word, each in any column", ors == [f"(name.ilike.*{w}*,phone.ilike.*{w}*)" for w in ("st", "test", "555", "167", "0003")], ors)
    p.close()
