"""Audit 5 checks (Dec 22, 2026), called by run-tests.py. `ONLY=audit5 python3 tests/run-tests.py` runs just these.
Each check describes the fixed behavior; they were run on 1.68 first to confirm each bug. All data is made up."""
import os

T = "window.__MOCK__.T"
SEED = """(function(){ var T = window.__MOCK__.T, base = T.entries[0], add = function(o){ T.entries.push(Object.assign({}, base, { dob: null, file_number: "", site_city: "", site_phone: "", site_code: "", doc_path: "", status: "new" }, o)); };
  T.sites.push({ id: "z1", code: "ZZ", name: "Alpha Test Mobile", phone: "555-501-0001", city: "Fresno, CA", email: "alpha@example.com", fax: "555-501-9001" });
  T.sites.push({ id: "z2", code: "90001", name: "Bravo Test Clinic", phone: "555-501-0002", city: "Tulare, CA", email: "bravo@example.com", fax: "" });
  T.sites.push({ id: "k1", code: "TK901", name: "Testcentra", phone: "555-502-0001", city: "Reno, NV", email: "", fax: "" });
  T.sites.push({ id: "k2", code: "TK902", name: "Testcentra", phone: "555-502-0002", city: "Boise, ID", email: "", fax: "" });
  add({ id: "k-1", donor_name: "Kay Testone", specimen_id: "A5K1", site_code: "TK901", site_name: "Testcentra", site_phone: "555-502-0001" });
  add({ id: "k-2", donor_name: "Kay Testtwo", specimen_id: "A5K2", site_code: "TK901", site_name: "Testcentra", site_phone: "555-502-0001" });
  add({ id: "k-3", donor_name: "Kay Testthree", specimen_id: "A5K3", site_code: "TK902", site_name: "Testcentra", site_phone: "555-502-0002" });
})();"""


def run(b, page_for, check, OUT):
    print("Audit 5 (Dec 22, 2026)")
    val = lambda i: p.input_value(i)

    # E1: some results print "ZZ" or a ZIP where the site code goes. Those were trusted as a clinic's code.
    p, errs = page_for(b, 1366, 900, extra=SEED); p.wait_for_selector(".row"); p.wait_for_timeout(250)
    for bad in ("ZZ", "90001"):
        r = p.evaluate("c => { const s = siteFor(c, '555-599-0009', 'Someone Else Clinic'); return s && s.name; }", bad)
        check(f"E1: {bad} doesn't point at the clinic saved with it", r is None, r)
    check("E1: the clinic itself is still found by phone or name", p.evaluate("siteFor('ZZ', '555-501-0001', '').id + siteFor('90001', '', 'Bravo Test Clinic').id") == "z1z2")
    check("E1: real codes still work", p.evaluate("siteFor('tk902', '', '').id") == "k2")
    p.click("#addBtn"); p.wait_for_selector("#fSiteCode")
    p.evaluate("fillFields({ donor: 'Test, Zed', code: 'ZZ', phone: '5555990009', specimen: 'A5Z1' })"); p.wait_for_timeout(200)
    got = [val("#fSiteName"), val("#fSiteCity"), val("#fSiteEmail"), val("#fSiteFax")]
    check("E1: a PDF with ZZ doesn't fill in the other clinic's name, city, email and fax", got == ["", "", "", ""], got)
    check("E1: ZZ isn't kept as the code", val("#fSiteCode") == "", val("#fSiteCode"))
    p.evaluate("ED = null; $('#entryDialog').close()"); p.wait_for_timeout(100)
    p.evaluate("rememberSite('ZZ', 'Charlie Test Lab', '555-599-0009', 'Elko, NV', 'charlie@example.com')"); p.wait_for_timeout(300)
    a = p.evaluate(T + ".sites.find(s => s.id === 'z1')")
    check("E1: saving a second ZZ clinic leaves the first one's record alone", [a["name"], a["city"], a["email"]] == ["Alpha Test Mobile", "Fresno, CA", "alpha@example.com"], a)
    c = p.evaluate(T + ".sites.find(s => s.name === 'Charlie Test Lab')")
    check("E1: and remembers it on its own, without the made-up code", bool(c) and not c["code"], c)

    # E2: clinics that share a name but have different codes were counted and filtered as one
    p.evaluate("S.f.sort = 'next'; render()"); p.wait_for_timeout(100)
    row = lambda i: p.inner_text(f'.row[data-id="{i}"]')
    check("E2: N at This Site counts one clinic, not every clinic with that name", "2 at This Site" in row("k-1") and "at This Site" not in row("k-3"), [row("k-1")[-160:], row("k-3")[-160:]])
    p.click('.row[data-id="k-1"] [data-site]'); p.wait_for_timeout(250)
    ids = p.evaluate("Array.from(document.querySelectorAll('#list .row')).map(r => r.dataset.id).sort()")
    check("E2: clicking it shows only that clinic", ids == ["k-1", "k-2"], ids)
    labels = [x for x in p.locator("#fSite option").all_inner_texts() if x.startswith("Testcentra")]
    check("E2: the Site filter lists them apart, with the city", sorted(labels) == ["Testcentra (Boise, ID)", "Testcentra (Reno, NV)"], labels)
    p.evaluate("clearFilters(); S.f.sort = 'site'; render()"); p.wait_for_timeout(100)
    check("E2: sorted by site, the shading changes between them", p.evaluate("(() => { const c = i => document.querySelector(`.row[data-id=\"${i}\"]`).classList.contains('b1'); return c('k-1') === c('k-2') && c('k-1') !== c('k-3'); })()"))
    p.evaluate("S.f.sort = 'next'; render()")

    # E3: a collection date typed with next year's date said "Collected today" and sat in Waiting until that day
    p.click("#addBtn"); p.wait_for_selector("#fColl"); p.fill("#fDonor", "Fay Testfuture"); p.fill("#fSpec", "A5F1")
    p.fill("#fColl", p.evaluate("(() => { const d = new Date(Date.now() + 200 * 864e5); return (d.getMonth() + 1) + '/' + d.getDate() + '/' + d.getFullYear() + ' 9:00 AM PT'; })()"))
    p.click("#edSave"); p.wait_for_timeout(300)
    check("E3: a collection date in the future is refused", p.evaluate("$('#entryDialog').open") and "future" in p.inner_text("#edErr"), p.evaluate(T + ".entries.some(e => e.specimen_id === 'A5F1')"))
    p.evaluate("if ($('#entryDialog').open){ ED = null; $('#entryDialog').close(); }"); p.wait_for_timeout(100)

    # E5: with a filter hiding the other entry, Open That One closed the form and nothing else happened
    p.select_option("#fStatus", "escalate"); p.wait_for_timeout(150)
    p.click("#addBtn"); p.wait_for_selector("#fSpec"); p.fill("#fSpec", "A5K3"); p.wait_for_timeout(100)
    p.click("[data-ed-goto]"); p.wait_for_timeout(400)
    check("E5: Open That One opens the entry even when a filter hides it", p.evaluate("$('#entryDialog').open") and p.locator("#fDonor").count() == 1 and val("#fDonor") == "Kay Testthree")
    p.evaluate("if ($('#entryDialog').open){ ED = null; $('#entryDialog').close(); } clearFilters()"); p.wait_for_timeout(150)

    # E6: pasted labels the tracker itself uses went into the wrong box
    o = p.evaluate("parseTemplate(['Collection Site Name: Delta Test Clinic', 'Site Email: results@delta.com', 'Site City, State: Reno, NV', 'Client Account #: 11140231', 'Collection Date: 12/01/2026 9:00 AM PT'].join('\\n'))")
    check("E6: Site Email and Site City don't land in the site's name", o.get("site") == "Delta Test Clinic" and o.get("email") == "results@delta.com" and o.get("city") == "Reno, NV", o)
    check("E6: Client Account # and Collection Date are understood", o.get("account") == "11140231" and o.get("collected") == "12/01/2026 9:00 AM PT" and not o.get("client"), o)
    o = p.evaluate("parseTemplate('Site Email: results@delta.com\\nsite: Delta Test Clinic\\nEmail: x@y.com')")
    check("E6: whichever order they come in", o.get("site") == "Delta Test Clinic", o)

    # E7: the clinic notes hover card stayed on screen after its row went away
    p.evaluate(T + ".site_notes.push({ id: 90, site_id: 'k2', body: 'Closed at lunch', author: 'u-mayra', author_name: 'Mayra', created_at: new Date().toISOString(), edited_at: null }); refreshAll()"); p.wait_for_timeout(300)
    p.hover('.row[data-id="k-3"] .cn-btn.has'); p.wait_for_timeout(200)
    was = p.is_visible("#siTip")
    p.evaluate(T + ".entries = " + T + ".entries.filter(e => e.id !== 'k-3'); refreshAll()"); p.wait_for_timeout(400)
    check("E7: the hover card goes away with its row", was and not p.is_visible("#siTip"), was)

    # E8: renaming a client in Admin Settings left pending entries (and the Client filter) on the old name
    p.evaluate(T + ".clients.find(c => c.account === '11151279').name = 'GLOBAL ELITE TEST'; refreshAll()"); p.wait_for_timeout(300)
    check("E8: a renamed client shows its new name on pending entries", "GLOBAL ELITE TEST" in row("e2"), row("e2"))
    check("E8: and in the Client filter", "GLOBAL ELITE TEST" in p.locator("#fClient option").all_inner_texts())
    p.fill("#fSearch", "elite test"); p.wait_for_timeout(300)
    check("E8: and in the search", p.evaluate("Array.from(document.querySelectorAll('#list .row')).map(r => r.dataset.id)") == ["e2"])
    p.evaluate("clearFilters()")

    # E9: small pop-ups from the Suggestion Box stayed extra wide after the Clinic Report or Collection Sites
    p.evaluate("openReport()"); p.wait_for_timeout(200); p.evaluate("$('#auxDialog').close(); openAux('<p>hi</p>')"); p.wait_for_timeout(100)
    check("E9: a small pop-up isn't left extra wide", not p.evaluate("$('#auxDialog').classList.contains('wide')")); p.evaluate("$('#auxDialog').close()")

    # E10: a teammate removes the entry while its PDF is still uploading
    p.evaluate("(() => { window.__MOCK__.docDelay = 500; S.docUp.add('k-2'); keepDoc('k-2', new File(['x'], 'a.pdf'), 'Kay Testtwo'); setTimeout(() => { API.remove('entries', 'k-2').then(refreshAll); }, 100); })()"); p.wait_for_timeout(1000)
    msg = p.inner_text("#toastMsg")
    check("E10: removing an entry mid-upload doesn't tell anyone to drop its PDF again", "drop the PDF again" not in msg, msg)

    # E12: every redraw rebuilt the filter menus, which closes or resets one that's open
    check("E12: a redraw leaves an unchanged filter menu alone", p.evaluate("(() => { const o = $('#fClient').options[0], s = $('#fSite').options[0], t = $('#fStatus').options[0]; render(); return o === $('#fClient').options[0] && s === $('#fSite').options[0] && t === $('#fStatus').options[0]; })()"))

    # the year turning over
    check("New Year: Dec 24 to Jan 4 is 5 business days", p.evaluate("businessDaysBetween('2026-12-24', new Date(2027, 0, 4))") == 5, p.evaluate("businessDaysBetween('2026-12-24', new Date(2027, 0, 4))"))
    check("no page errors", not errs, errs)
    p.context.close()

    # E4: saving while a dropped PDF is still being read closed the form and quietly lost the PDF
    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    p.evaluate("""() => { window.pdfLines = async () => [['Name', 'Test, Pia', '11140231'], ['Specimen ID', 'A5P1'], ['Collected', '12/01/2026 9:00 AM PT']];
      window.pdfjsLib = { getDocument: () => ({ promise: new Promise(r => setTimeout(() => r({ numPages: 2, getPage: async () => ({}) }), 1200)) }) };
      window.findDobPage = () => new Promise(r => setTimeout(() => r({ page: 0, how: 'none' }), 900)); openEntry(null); readPdfInto(new File(['%PDF'], 'made-up.pdf', { type: 'application/pdf' })); }""")
    p.wait_for_timeout(100); p.fill("#fDonor", "Pia Testearly"); p.click("#edSave"); p.wait_for_timeout(100)
    check("E4: Save waits while the PDF is being opened", p.evaluate("$('#entryDialog').open") and "reading" in p.inner_text("#edErr").lower(), p.evaluate(T + ".entries.length"))
    if p.evaluate("$('#entryDialog').open"):
        p.wait_for_function("document.getElementById('fSpec').value === 'A5P1'"); p.click("#edSave"); p.wait_for_timeout(700)
    check("E4: saved as soon as the boxes fill, the PDF still goes with it", p.evaluate("(() => { const e = window.__MOCK__.T.entries.find(x => x.specimen_id === 'A5P1'); return !!(e && e.doc_path); })()"))
    check("E4: no page errors", not errs, errs)
    p.context.close()
