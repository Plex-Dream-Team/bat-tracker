"""Patch 1.69 checks (a clinic note from the entry form), called by run-tests.py.
`ONLY=patch169 python3 tests/run-tests.py` runs just these. Made-up data only."""
import os

T = "window.__MOCK__.T"


def run(b, page_for, check, OUT):
    print("Clinic notes from the entry form (Patch 1.69)")
    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    is_open = lambda: p.evaluate("$('#entryDialog').open")
    notes = lambda: p.evaluate(T + ".site_notes.map(n => [n.site_id, n.body])")
    p.evaluate(T + ".site_notes.push(...[1, 2, 3, 4].map(i => ({ id: i, site_id: 's1', body: 'Old note ' + i, author: 'u-mayra', author_name: 'Mayra', created_at: new Date(Date.now() - (9 - i) * 864e5).toISOString(), edited_at: null }))); refreshAll()"); p.wait_for_timeout(300)

    p.evaluate("openEntry('e1')"); p.wait_for_timeout(150)
    txt = p.inner_text("#edNotes")
    check("Edit Entry shows the clinic's newest notes", "4 notes on Sample Health Clinic" in txt and "Old note 4" in txt and "Old note 1" not in txt and "1 more" in txt, txt)
    p.locator("#fClinicNote").scroll_into_view_if_needed(); p.screenshot(path=os.path.join(OUT, "p169-edit-1366.png"))
    ev0 = p.evaluate(T + ".entry_events.length"); t0 = p.evaluate(T + ".entries[0].touched_at")
    p.fill("#fClinicNote", "Select option 4.\nAsk for the lab."); p.keyboard.press("Escape"); p.wait_for_timeout(80)
    check("Escape asks before losing a typed clinic note", is_open())
    p.click("#edSave"); p.wait_for_timeout(500)
    check("Save Changes adds it to the clinic", not is_open() and ["s1", "Select option 4.\nAsk for the lab."] in notes(), notes())
    check("it isn't added to the entry, and the entry isn't touched", p.evaluate(T + ".entry_events.length") == ev0 and p.evaluate(T + ".entries[0].touched_at") == t0)
    check("the message says what happened", p.inner_text("#toastMsg") == "Clinic note added", p.inner_text("#toastMsg"))
    check("the row counts it", "5 Clinic Notes" in p.inner_text('.row[data-id="e1"]'))

    p.evaluate("openEntry('e3')"); p.wait_for_timeout(150)
    check("a clinic with no notes shows none", not p.is_visible("#edNotes"))
    p.fill("#fClinicNote", "Closed Fridays"); p.click("#edSave"); p.wait_for_timeout(500)
    sid = p.evaluate(f"(({T}.sites.find(s => s.name === 'Another Test Site')) || {{}}).id")
    check("a clinic that isn't saved yet is saved along with its note", bool(sid) and [sid, "Closed Fridays"] in notes(), notes())

    p.click("#addBtn"); p.wait_for_selector("#fClinicNote")
    p.fill("#fDonor", "Nia Testnew"); p.fill("#fSpec", "P169A"); p.fill("#fClinicNote", "Ask for Dana"); p.click("#edSave"); p.wait_for_timeout(150)
    check("a note with no site name is stopped", is_open() and "name" in p.inner_text("#edErr"))
    p.fill("#fSiteName", "Sample Health Clinic"); p.focus("#fDonor"); p.wait_for_timeout(200)
    check("typing a saved site shows its notes", "5 notes on" in p.inner_text("#edNotes"))
    p.evaluate(T + ".site_notes.push({ id: 60, site_id: 's1', body: 'Live one', author: 'u-john', author_name: 'John', created_at: new Date().toISOString(), edited_at: null }); refreshAll()"); p.wait_for_timeout(300)
    check("a teammate's new note appears without losing what's typed", "Live one" in p.inner_text("#edNotes") and p.input_value("#fClinicNote") == "Ask for Dana")
    p.click("#edSave"); p.wait_for_timeout(500)
    check("Add an Entry can add one too", ["s1", "Ask for Dana"] in notes() and p.evaluate(T + ".entries.some(e => e.specimen_id === 'P169A')"))

    # the note fails, the entry doesn't
    n0 = p.evaluate(T + ".entries.length")
    p.evaluate("window.__ins = API.insert; API.insert = async function(t){ if (t === 'site_notes') throw new Error('Failed to fetch'); return window.__ins.apply(API, arguments); }; openEntry('e1')"); p.wait_for_timeout(150)
    p.fill("#fFile", "77777"); p.fill("#fClinicNote", "Don't lose me"); p.click("#edSave"); p.wait_for_timeout(600)
    check("a note that fails is kept in Site Details, and the entry is saved", p.evaluate(T + ".entries[0].file_number") == "77777" and p.locator("#csNote").count() == 1 and p.input_value("#csNote") == "Don't lose me" and p.evaluate(T + ".entries.length") == n0)
    p.evaluate("API.insert = window.__ins; 1"); p.click("#csNoteAdd"); p.wait_for_timeout(400)
    check("and Add Note saves it", ["s1", "Don't lose me"] in notes())
    p.evaluate("$('#auxDialog').close()")

    # two saved clinics share the name and there's no code to tell them apart
    p.evaluate(T + ".sites.push({ id: 't1', code: 'TK1A', name: 'Twin Test', phone: '555-601-0001' }, { id: 't2', code: 'TK2A', name: 'Twin Test', phone: '555-601-0002' }); refreshAll()"); p.wait_for_timeout(300)
    k = p.evaluate(T + ".site_notes.length"); p.click("#addBtn"); p.wait_for_selector("#fClinicNote")
    p.fill("#fDonor", "Tia Testtwin"); p.fill("#fSiteName", "Twin Test"); p.fill("#fClinicNote", "Which one"); p.click("#edSave"); p.wait_for_timeout(200)
    check("a shared name asks for the code instead of guessing", is_open() and "Site Code" in p.inner_text("#edErr") and p.evaluate(T + ".site_notes.length") == k)
    p.fill("#fSiteCode", "TK2A"); p.click("#edSave"); p.wait_for_timeout(500)
    check("with the code it goes to the right one", ["t2", "Which one"] in notes(), notes()[-1])
    check("no page errors", not errs, errs)
    for w in (1024, 440):
        p.set_viewport_size({"width": w, "height": 900}); p.evaluate("openEntry('e1')"); p.wait_for_timeout(200)
        check(f"the form fits at {w}", p.evaluate("(() => { const d = $('#entryDialog'); return d.scrollWidth <= d.clientWidth + 1; })()"))
        p.locator("#fClinicNote").scroll_into_view_if_needed(); p.screenshot(path=os.path.join(OUT, f"p169-edit-{w}.png")); p.evaluate("ED = null; $('#entryDialog').close()"); p.wait_for_timeout(100)
    p.context.close()
