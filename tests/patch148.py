"""Patch 1.48 checks (donor name opens the entry, results PDF kept with the entry), called by run-tests.py.
`ONLY=patch148 python3 tests/run-tests.py` runs just these. The mock copies the rules in sql/15. All details are made up."""
import os, subprocess, sys

def run(b, page_for, check, OUT):
    print("Donor name opens the entry; results PDF kept with it (Patch 1.48)")
    M, T = "window.__MOCK__", "window.__MOCK__.T"
    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    is_open = lambda: p.evaluate("document.getElementById('entryDialog').open")
    docs = lambda: p.evaluate(f"Object.keys({M}.docs)")
    toast = lambda: p.inner_text("#toast")

    p.click('.row[data-id="e1"] .name-edit'); p.wait_for_timeout(150)
    check("clicking the donor's name opens Edit Entry for that donor", is_open() and p.inner_text("#edTitle") == "Edit Entry" and p.input_value("#fDonor") == "Pat Example")
    check("no View PDF on an entry without one", p.locator("#edBody [data-doc]").count() == 0 and p.locator('.row [data-doc]').count() == 0)
    p.click("[data-ed-close]"); p.focus('.row[data-id="e2"] .name-edit'); p.keyboard.press("Enter"); p.wait_for_timeout(150)
    check("Enter on the name works too", is_open() and p.input_value("#fDonor") == "Sam Placeholder"); p.click("[data-ed-close]")
    p.evaluate("(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('.row[data-id=\"e1\"] .name-edit')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.querySelector('.row[data-id=\"e1\"] .name-edit').click(); })()")
    check("selecting a name to copy it doesn't open the entry", not is_open()); p.evaluate("getSelection().removeAllRanges()")
    p.fill("#fSearch", "pat"); p.wait_for_timeout(300)
    check("names are still highlighted by the search", p.locator('.row[data-id="e1"] .name-edit mark.hit').count() == 1)
    p.click('.row[data-id="e1"] .name-edit mark.hit'); p.wait_for_timeout(150)
    check("clicking the highlighted part opens it too", is_open()); p.click("[data-ed-close]"); p.evaluate("clearFilters()")

    # Save and Cancel/Close at the top (Josh), on screen while the form scrolls
    p.evaluate("openEntry('e1')"); p.wait_for_timeout(200)
    check("one Cancel/Close button, up top with Save Changes", p.locator("#edBody [data-ed-close]").all_inner_texts() == ["Cancel/Close"] and p.locator(".ed-head #edSave").inner_text() == "Save Changes" and p.locator(".ed-form > .row-btns").count() == 0)
    check("Cancel/Close has the focus at first, so a stray Enter doesn't save", p.evaluate("document.activeElement.hasAttribute('data-ed-close')"))
    def hit(sel): return p.evaluate("(s) => { const r = document.querySelector(s).getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width/2, r.top + r.height/2); return !!t && !!t.closest(s); }", sel)
    p.set_viewport_size({"width": 1366, "height": 600}); p.evaluate("document.getElementById('entryDialog').scrollTop = 9999"); p.wait_for_timeout(150)
    check("both stay on screen when the form is scrolled to the bottom", p.evaluate("document.getElementById('entryDialog').scrollTop") > 50 and hit("#edSave") and hit("#edBody [data-ed-close]"))
    p.fill("#fDob", "99/99/1999"); p.evaluate("document.getElementById('entryDialog').scrollTop = 9999"); p.click("#edSave"); p.wait_for_timeout(200)
    check("an error shows by the buttons and the box it's about isn't hidden behind them", p.is_visible(".ed-head #edErr") and hit("#edErr") and p.evaluate("document.activeElement.id") == "fDob" and hit("#fDob"))
    p.screenshot(path=os.path.join(OUT, "edit-top-bar.png")); p.click("[data-ed-close]"); p.set_viewport_size({"width": 1366, "height": 900})
    check("Cancel/Close closes without saving", not is_open() and p.evaluate(f"{T}.entries.find(e => e.id === 'e1').dob") == "1980-02-03")

    pdf, pdf2 = os.path.join(OUT, "form-pending.pdf"), os.path.join(OUT, "form-none.pdf")
    if not os.path.exists(pdf): subprocess.run([sys.executable, os.path.join(os.path.dirname(OUT), "make_test_pdfs.py")])
    if not os.path.exists(pdf): print("  no test PDFs; skipping the rest"); p.context.close(); return
    def drop(path):
        p.set_input_files("#edFile", path); p.wait_for_function("ED && ED.file", timeout=20000)

    p.click("#addBtn"); check("the drop box says the PDF is kept, then deleted", "deleted when the entry is removed" in p.inner_text("#edDropS") and "never uploaded" not in p.inner_text("#edDrop"))
    drop(pdf); p.click("[data-ed-close]"); p.wait_for_timeout(200)
    check("closing the form without saving keeps nothing", docs() == [])
    p.evaluate(f"{M}.docDelay = 900")
    p.click("#addBtn"); drop(pdf); p.click("#edSave"); p.wait_for_selector('.row:has-text("Penny Testcase")')
    row = '.row:has-text("Penny Testcase")'
    check("the form closes right away and the row says Saving PDF", not is_open() and p.locator(row + " .doc-up").count() == 1)
    check("the tracker won't update itself while a PDF is saving", p.evaluate("updateBusy()") is True)
    p.wait_for_selector(row + " [data-doc]", timeout=5000); p.evaluate(f"{M}.docDelay = 0")
    pid = p.evaluate(f"{T}.entries.find(e => e.donor_name === 'Penny Testcase').id"); first = docs()
    check("it's saved under the entry's id, with no donor name in the file name", len(first) == 1 and first[0].startswith(pid + ".") and first[0].endswith(".pdf") and p.evaluate(f"{T}.entries.find(e => e.id === '{pid}').doc_path") == first[0], first)
    check("the saved file is the whole PDF", p.evaluate(f"{M}.docs['{first[0]}'].file.size") == os.path.getsize(pdf))
    p.wait_for_timeout(300); p.locator(row).scroll_into_view_if_needed(); p.screenshot(path=os.path.join(OUT, "view-pdf-1366.png"))
    p.evaluate("window.__urls = []; const c = URL.createObjectURL; URL.createObjectURL = function(x){ window.__urls.push([x.type, x.size]); return c.call(URL, x); }; 0")
    with p.context.expect_page() as np: p.click(row + " [data-doc]")
    p.wait_for_timeout(500)
    check("View PDF opens it in a new tab as a PDF", p.evaluate("window.__urls") == [["application/pdf", os.path.getsize(pdf)]], p.evaluate("window.__urls")); 
    try: np.value.close()
    except Exception: pass

    p.click(row + " .name-edit"); p.wait_for_timeout(200)
    check("Edit Entry has View PDF and says another one replaces it", p.locator("#edBody [data-doc]").count() == 1 and "replaces" in p.inner_text("#edDropS")); p.screenshot(path=os.path.join(OUT, "edit-with-pdf.png"))
    drop(pdf); check("dropping a PDF counts as a change (Escape asks first)", p.evaluate("edDirty()") is True)
    p.click("#edSave"); p.wait_for_function(f"{T}.entries.find(e => e.id === '{pid}').doc_path !== '{first[0]}'", timeout=5000); p.wait_for_timeout(400)
    second = docs(); check("a replacement deletes the old file", len(second) == 1 and second != first, second)
    p.evaluate(f"sweepDocs()"); p.wait_for_timeout(200); check("the cleanup leaves files in use alone", docs() == second)

    p.evaluate("openEntry('e3')"); drop(pdf2); p.fill("#fDonor", "Jordan Testcase"); p.evaluate(f"{M}.docFail = true"); p.fill("#fFile", "600044"); p.click("#edSave"); p.wait_for_timeout(600)
    check("if the PDF can't be saved, the details still are, and it says so", p.evaluate(f"{T}.entries.find(e => e.id === 'e3').file_number") == "600044" and "wasn't kept" in toast() and p.locator('.row[data-id="e3"] .doc-up').count() == 0, toast())
    p.evaluate(f"{M}.docFail = false")
    p.evaluate("keepDoc('e3', { size: 26 * 1024 * 1024 }, 'x')"); p.wait_for_timeout(100); check("a PDF over 25 MB is refused with a reason", "25 MB" in toast() and docs() == second)

    p.click(row + " [data-got]"); p.wait_for_timeout(150)
    check("Result In says the PDF goes too", "results PDF" in p.inner_text("#auxDialog"))
    p.click("#riNo"); check("Cancel keeps it", docs() == second)
    p.click(row + " [data-got]"); p.click("#riYes"); p.wait_for_timeout(600)
    check("Result In deletes the entry and its PDF", docs() == [] and p.locator(row).count() == 0 and not p.evaluate(f"{T}.entries.some(e => e.id === '{pid}')"))

    # the delete fails partway: the tracker says so and clears it later
    p.evaluate("openEntry('e2')"); drop(pdf2); p.fill("#fDonor", "Sam Placeholder"); p.click("#edSave"); p.wait_for_selector('.row[data-id="e2"] [data-doc]', timeout=5000)
    p.evaluate(f"{M}.docDelFail = true; RETRY_MS = 500; 0"); p.click('.row[data-id="e2"] [data-got]'); p.click("#riYes"); p.wait_for_timeout(300)
    check("if the PDF can't be deleted yet, it says it'll keep trying", "keep trying" in toast() and len(docs()) == 1, toast())
    p.evaluate(f"{M}.docDelFail = false"); p.wait_for_timeout(700); check("and the leftover is deleted on the next try", docs() == [])
    # leftovers from other computers; a teammate's upload in progress is left alone
    p.evaluate(f"{M}.docs = {{ 'zz9.a.pdf': {{ file: null, created_at: new Date().toISOString() }}, 'e1.new.pdf': {{ file: null, created_at: new Date().toISOString() }}, 'e1.old.pdf': {{ file: null, created_at: new Date(Date.now() - 2 * 3600000).toISOString() }} }}; sweepDocs()"); p.wait_for_timeout(200)
    check("cleanup removes files whose entry is gone or that were replaced, not one just uploaded", docs() == ["e1.new.pdf"], docs())
    p.evaluate(f"{M}.docs = {{}}; {M}.docDelay = 500; keepDoc('e1', new Blob(['x']), 'Pat'); {T}.entries = {T}.entries.filter(e => e.id !== 'e1'); 0"); p.wait_for_timeout(800)
    check("an entry removed while its PDF is saving leaves no file behind", docs() == [])
    # before sql/15 has run: nothing is uploaded, no warnings, and the old wording stays
    p.evaluate(f"{M}.docs = {{}}; {M}.docDelay = 0; {T}.entries.forEach(e => delete e.doc_path); refreshAll()"); p.wait_for_timeout(300)
    p.evaluate("openEntry('e3')"); check("without the database update the drop box says never uploaded", "never uploaded" in p.inner_text("#edDropS"))
    drop(pdf2); p.fill("#fDonor", "Jordan Testcase"); p.fill("#fFile", "600055"); p.click("#edSave"); p.wait_for_timeout(500)
    check("and the PDF isn't uploaded, with no warning", docs() == [] and toast() == "Changes saved" and p.evaluate("S.docUp.size") == 0, toast())
    check("no page errors", errs == [], errs); p.context.close()

    for w, hgt in [(1920, 1000), (1024, 768), (440, 916)]:
        p, errs = page_for(b, w, hgt); p.wait_for_selector(".row")
        p.evaluate(f"{T}.entries[0].doc_path = 'e1.x.pdf'; {T}.entries[0].primary_id = 'CAD0000001'; refreshAll()"); p.wait_for_selector('.row[data-id="e1"] [data-doc]')
        check(f"{w} wide: View PDF fits, nothing scrolls sideways", p.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1") and errs == [], errs)
        p.locator('.row[data-id="e1"] [data-doc]').scroll_into_view_if_needed(); p.screenshot(path=os.path.join(OUT, f"view-pdf-{w}.png"))
        p.evaluate("openEntry('e1')"); p.wait_for_timeout(250)
        check(f"{w} wide: the top bar fits in the form", p.evaluate("(() => { const d = document.getElementById('entryDialog'); return d.scrollWidth <= d.clientWidth + 1 && d.querySelector('.ed-head').offsetHeight < 120; })()")); p.screenshot(path=os.path.join(OUT, f"edit-bar-{w}.png")); p.context.close()
