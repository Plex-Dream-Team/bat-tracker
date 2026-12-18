"""Patch 1.66 checks (site fax numbers, and the fax and email boxes following the site), called by run-tests.py.
`ONLY=patch166 python3 tests/run-tests.py` runs just these. Made-up data only."""
import os

SEED = """(function(){ var T = window.__MOCK__.T;
  T.sites.push({ id: "s166a", code: "TFXA", name: "Fax Clinic A", phone: "555-166-0001", city: "Fresno, CA", email: "a@clinica.com", fax: "555-166-9001" });
  T.sites.push({ id: "s166b", code: "TFXB", name: "Fax Clinic B", phone: "555-166-0002", city: "Reno, NV", email: "", fax: "" });
  T.quest_sites.push({ code: "TFXB", name: "Fax Clinic B", city: "Reno", state: "NV", phone: "555-166-0002", fax: "555-166-9002", removed_on: null });
  T.quest_sites.push({ code: "TFXC", name: "Fax Clinic C", city: "Boise", state: "ID", phone: "555-166-0003", fax: "", removed_on: null });
  T.quest_sites.push({ code: "TFXD", name: "Fax Clinic D", city: "Boise", state: "ID", phone: "555-166-0004", fax: "0", removed_on: null });
})();"""


def fresh_form(p):
    p.click("#addBtn"); p.wait_for_selector("#fSiteName"); p.wait_for_timeout(150)


def leave(p, box, val):
    p.fill(box, val); p.press(box, "Tab"); p.wait_for_timeout(300)


def close(p):
    p.click("[data-ed-close]"); p.wait_for_timeout(200)


def site(p, code, k):
    return p.evaluate("([c, k]) => { var s = window.__MOCK__.T.sites.find(x => x.code === c); return s ? (s[k] || '') : null; }", [code, k])


def run_follow(p, check):
    """The email bug that was there before 1.66: changing the site kept the first clinic's email and saved it onto the second."""
    fresh_form(p); leave(p, "#fSiteCode", "TFXA")
    check("clinic A's code fills its email", p.input_value("#fSiteEmail") == "a@clinica.com", p.input_value("#fSiteEmail"))
    leave(p, "#fSiteCode", "TFXB")
    check("changing to clinic B drops clinic A's email", p.input_value("#fSiteEmail") == "", p.input_value("#fSiteEmail"))
    p.fill("#fDonor", "Swap Testcase"); p.fill("#fSpec", "1660001"); p.fill("#fSitePhone", "555-166-0002"); p.click("#edSave"); p.wait_for_selector('.row:has-text("Swap Testcase")'); p.wait_for_timeout(300)
    check("clinic A's email isn't saved onto clinic B", site(p, "TFXB", "email") == "", site(p, "TFXB", "email"))


def run(b, page_for, check, OUT):
    print("Site fax numbers (Patch 1.66)")
    p, errs = page_for(b, 1366, 900, extra=SEED); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    V = p.input_value

    # saving, remembering, checking
    fresh_form(p); p.fill("#fDonor", "Faye Faxtest"); p.fill("#fSpec", "1660101"); leave(p, "#fSiteName", "Sample Health Clinic")
    check("a site with no fax leaves the box empty", V("#fSiteFax") == "")
    p.fill("#fSiteFax", "555-20"); p.click("#edSave"); p.wait_for_timeout(200)
    check("an incomplete fax number is caught", "fax number doesn’t look complete" in p.inner_text("#edErr"), p.inner_text("#edErr"))
    leave(p, "#fSiteFax", "(555) 201 0099")
    check("the number tidies up when you leave the box", V("#fSiteFax") == "555-201-0099", V("#fSiteFax"))
    p.screenshot(path=os.path.join(OUT, "p166-form-1366.png"))
    p.click("#edSave"); p.wait_for_selector('.row:has-text("Faye Faxtest")'); p.wait_for_timeout(300)
    fax = "window.__MOCK__.T.sites.find(s => s.name === 'Sample Health Clinic').fax"
    check("the site remembers its fax", p.evaluate(fax) == "555-201-0099", p.evaluate(fax))
    r = p.locator('.row:has-text("Faye Faxtest")')
    check("the list shows it, labeled Fax, click to copy", "Fax 555-201-0099" in r.inner_text().replace("\xa0", " ") and r.locator('.site-fax [data-copy="555-201-0099"]').count() == 1)
    check("every other entry for that site shows it too", p.locator(".site-fax").count() == 3, p.locator(".site-fax").count())
    eid = p.evaluate("S.entries.find(e => e.donor_name === 'Faye Faxtest').id")
    p.click('.row[data-id="' + eid + '"] [data-got]'); p.click("#riYes"); p.wait_for_timeout(500)
    check("removing the entry keeps the fax", p.evaluate(fax) == "555-201-0099")
    fresh_form(p); leave(p, "#fSiteName", "sample health clinic")
    check("the next entry for that site fills it in, tinted", V("#fSiteFax") == "555-201-0099" and p.evaluate("document.getElementById('fSiteFax').closest('.fld').classList.contains('filled')"))
    p.fill("#fSiteName", ""); p.fill("#fDonor", "Ned Nosite"); p.fill("#fSpec", "1660102"); p.click("#edSave"); p.wait_for_timeout(200)
    check("a fax needs a site name to be remembered", "site’s name" in p.inner_text("#edErr"))
    close(p)

    # changing and clearing it from Edit Entry
    p.evaluate("openEntry('e1')"); p.wait_for_timeout(200)
    check("Edit Entry shows the site's fax", V("#fSiteFax") == "555-201-0099")
    check("opening it isn't a change", not p.evaluate("edDirty()"))
    leave(p, "#fSiteFax", "555-201-0077"); check("changing the fax counts as a change", p.evaluate("edDirty()"))
    p.click("#edSave"); p.wait_for_timeout(500); check("Edit Entry updates the site's fax", p.evaluate(fax) == "555-201-0077", p.evaluate(fax))
    p.evaluate("openEntry('e1')"); p.wait_for_timeout(200)
    p.evaluate("window.__MOCK__.T.sites.find(s => s.name === 'Sample Health Clinic').fax = '555-201-0088'")
    p.fill("#fFile", "600099"); p.click("#edSave"); p.wait_for_timeout(500)
    check("saving another field doesn't put an older fax back over a teammate's", p.evaluate(fax) == "555-201-0088", p.evaluate(fax))
    p.evaluate("openEntry('e1')"); p.wait_for_timeout(200); p.fill("#fSiteFax", ""); p.click("#edSave"); p.wait_for_timeout(500)
    check("clearing it removes it from the site", p.evaluate(fax) == "" and p.locator(".site-fax").count() == 0, p.evaluate(fax))

    # Quest's list
    fresh_form(p); leave(p, "#fSiteCode", "tfxb")
    check("a code fills the fax from Quest's list when the team hasn't saved one", V("#fSiteFax") == "555-166-9002", V("#fSiteFax"))
    leave(p, "#fSiteFax", "555-166-7777"); leave(p, "#fSiteName", "Fax Clinic B "); check("a fax someone typed isn't replaced by Quest's", V("#fSiteFax") == "555-166-7777", V("#fSiteFax"))
    p.fill("#fDonor", "Quincy Questfax"); p.fill("#fSpec", "1660103"); p.click("#edSave"); p.wait_for_selector('.row:has-text("Quincy Questfax")'); p.wait_for_timeout(300)
    check("the team's number wins over Quest's on the row", "555-166-7777" in p.locator('.row:has-text("Quincy Questfax") .site-fax').inner_text())
    p.evaluate("window.__MOCK__.T.sites.find(s => s.code === 'TFXB').fax = ''; refreshAll()"); p.wait_for_timeout(400)
    tip = p.locator('.row:has-text("Quincy Questfax") .site-fax b').get_attribute("title")
    check("with none saved, the row shows Quest's and says so on hover", "555-166-9002" in p.locator('.row:has-text("Quincy Questfax") .site-fax').inner_text() and "Quest" in tip, tip)
    check("Quest's blanks and zeros are ignored", p.evaluate("[{fax:''},{fax:'0'},{fax:'000-000-0000'},null].every(q => questFax(q) === '') && questFax({fax:'15551234567'}) === '555-123-4567'"))
    fresh_form(p); leave(p, "#fSiteCode", "TFXD"); check("a site whose Quest fax is 0 stays empty", V("#fSiteFax") == "" and V("#fSiteName") == "Fax Clinic D"); close(p)

    # the form's own fills follow the site
    run_follow(p, check)
    fresh_form(p); leave(p, "#fSiteName", "Fax Clinic A")
    check("a saved name fills code, phone, city, fax and email", [V("#" + i) for i in ("fSiteCode", "fSitePhone", "fSiteCity", "fSiteFax", "fSiteEmail")] == ["TFXA", "555-166-0001", "Fresno, CA", "555-166-9001", "a@clinica.com"])
    leave(p, "#fSiteName", "Fax Clinic B")
    check("picking another saved name switches all of them", [V("#" + i) for i in ("fSiteCode", "fSitePhone", "fSiteCity", "fSiteFax", "fSiteEmail")] == ["TFXB", "555-166-0002", "Reno, NV", "555-166-9002", ""], [V("#" + i) for i in ("fSiteCode", "fSitePhone", "fSiteCity", "fSiteFax", "fSiteEmail")])
    leave(p, "#fSiteCode", "TFXA"); leave(p, "#fSiteCode", "TFXC")
    check("changing to a Quest clinic never saved drops the first one's fax and email", V("#fSiteFax") == "" and V("#fSiteEmail") == "" and V("#fSitePhone") == "555-166-0003", (V("#fSiteFax"), V("#fSiteEmail"), V("#fSitePhone")))
    leave(p, "#fSiteCode", "TFXA"); p.fill("#fSiteFax", ""); p.focus("#fSiteName"); p.focus("#fSiteCode"); p.focus("#fDonor"); p.wait_for_timeout(200)
    check("a fax you cleared stays cleared while tabbing through the site boxes", V("#fSiteFax") == "")
    leave(p, "#fSiteName", "Fax Clinic A North"); check("fixing a name's spelling keeps the details", V("#fSitePhone") == "555-166-0001" and V("#fSiteEmail") == "a@clinica.com")
    close(p)
    fresh_form(p); p.fill("#fSitePhone", "555-999-0000"); p.fill("#fSiteEmail", "typed@example.com"); leave(p, "#fSiteCode", "TFXA"); leave(p, "#fSiteCode", "TFXB")
    check("phone and email typed by hand are never replaced", V("#fSitePhone") == "555-999-0000" and V("#fSiteEmail") == "typed@example.com"); close(p)

    # adding the code to a site saved without one keeps what the site has
    p.evaluate("Object.assign(window.__MOCK__.T.sites.find(s => s.id === 's1'), { email: 's@example.com', fax: '555-201-0055' }); refreshAll()"); p.wait_for_timeout(300)
    p.evaluate("openEntry('e1')"); p.wait_for_timeout(200); leave(p, "#fSiteCode", "NEW01")
    check("adding a missing code keeps the site's fax and email", V("#fSiteFax") == "555-201-0055" and V("#fSiteEmail") == "s@example.com", (V("#fSiteFax"), V("#fSiteEmail")))
    p.click("#edSave"); p.wait_for_timeout(400)
    check("and it stays one site, now with its code", p.evaluate("(() => { const a = window.__MOCK__.T.sites.filter(s => s.name === 'Sample Health Clinic'); return a.length === 1 && a[0].code === 'NEW01' && a[0].fax === '555-201-0055'; })()"))

    # two clinics, two codes, one phone
    p.evaluate("rememberSite('TFXE', 'Fax Clinic E', '555-166-0001', '', '', false, '555-166-9005')"); p.wait_for_timeout(300)
    check("a different code with the same phone is its own clinic, and clinic A keeps its fax", site(p, "TFXE", "fax") == "555-166-9005" and site(p, "TFXA", "fax") == "555-166-9001", (site(p, "TFXE", "fax"), site(p, "TFXA", "fax")))
    p.evaluate("refreshAll()"); p.wait_for_timeout(300)
    check("with no code or name, a shared phone picks neither", p.evaluate("siteFor('', '555-166-0001', '') === null && siteFor('', '555-166-0001', 'Fax Clinic E').code === 'TFXE'"))

    # paste and download
    fresh_form(p); p.evaluate("fillFields(parseTemplate('site: Paste Clinic\\nsite fax: 5551664444\\nphone: 555-166-4443'))"); p.wait_for_timeout(200)
    check("pasted details can carry a fax", V("#fSiteFax") == "555-166-4444" and V("#fSitePhone") == "555-166-4443" and V("#fSiteName") == "Paste Clinic", (V("#fSiteFax"), V("#fSitePhone"), V("#fSiteName"))); close(p)
    with p.expect_download() as d: p.evaluate("exportCsv()")
    csv = open(d.value.path(), encoding="utf-8-sig").read().split("\r\n"); h = csv[0].split(",")
    check("the download has a fax column after the phone, and account numbers stay text", h.index("Collection Site Fax") == h.index("Collection Site Phone") + 1 and [h[i] for i in p.evaluate("CSV_ID_COLS")] == ["File Number", "Primary ID", "Drug Specimen ID", "Client Account #"] and "555-166-9002" in "".join(csv), h)

    for w, hgt in ((1920, 1000), (1366, 900), (1024, 900), (440, 916)):
        p.set_viewport_size({"width": w, "height": hgt}); p.wait_for_timeout(250)
        check(f"no sideways scrolling at {w}", p.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        p.screenshot(path=os.path.join(OUT, f"p166-list-{w}.png"))
    check("no page errors", not errs, errs)
    p.context.close()

    # Quest's weekly upload: fills blanks, follows Quest's own changes, leaves the team's numbers alone
    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    out = p.evaluate("""async () => { const T = window.__MOCK__.T, q = (c, f) => questRow({ code: c, name: 'Wk ' + c, fax: f });
      T.quest_sites.push(...[q('WK1', '555-177-0001'), q('WK2', '555-177-0002'), q('WK3', '')]);
      T.quest_imports.push({ id: 'qi', list_date: '2026-12-01', imported_by_name: 'Josh' });
      [['WK1', ''], ['WK2', '555-177-0002'], ['WK3', '555-177-8888']].forEach(([c, f]) => T.sites.push({ id: c, code: c, name: 'Wk ' + c, phone: '', fax: f }));
      const real = readQuestFile; readQuestFile = async () => ({ sites: [q('WK1', '555-177-0001'), q('WK2', '555-177-2222'), q('WK3', '555-177-0003')], removedSheet: [], listDate: '2026-12-08', fileName: 'x.zip' });
      try { await importQuest({ name: 'x.zip' }, () => {}); } finally { readQuestFile = real; }
      return ['WK1', 'WK2', 'WK3'].map(c => T.sites.find(s => s.code === c).fax); }""")
    check("the weekly list fills a blank fax, updates Quest's own old one, keeps the team's", out == ["555-177-0001", "555-177-2222", "555-177-8888"], out)
    check("no page errors (weekly list)", not errs, errs)
    p.context.close()
