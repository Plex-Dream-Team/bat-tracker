"""Patch 1.63 checks (typing a saved collection site name also fills its site code, then the Quest lookup runs),
called by run-tests.py. `ONLY=patch163 python3 tests/run-tests.py` runs just these. Made-up data only."""
import os

SEED = """(function(){ var T = window.__MOCK__.T;
  T.sites.push({ id: "s163", code: "tst163", name: "Coded Test Clinic", phone: "555-163-0000", city: "Fresno, CA", email: "" });
  T.quest_sites.push({ code: "TST163", name: "Coded Test Clinic Quest", city: "Fresno", state: "CA", phone: "555-163-0000", removed_on: null });
})();"""


def fresh_form(p):
    p.click("#addBtn"); p.wait_for_selector("#fSiteName"); p.wait_for_timeout(150)


def run(b, page_for, check, OUT):
    print("Saved site name fills its code (Patch 1.63)")
    p, errs = page_for(b, 1366, 900, extra=SEED); p.wait_for_selector(".row"); p.wait_for_timeout(200)

    fresh_form(p)
    p.fill("#fSiteName", "coded test CLINIC"); p.press("#fSiteName", "Tab"); p.wait_for_timeout(400)
    check("a typed saved name (any capitals) fills the site code", p.input_value("#fSiteCode") == "TST163", p.input_value("#fSiteCode"))
    check("and still fills city and phone", p.input_value("#fSiteCity") == "Fresno, CA" and "163" in p.input_value("#fSitePhone"),
          (p.input_value("#fSiteCity"), p.input_value("#fSitePhone")))
    check("the Quest lookup runs on the filled code (Quest's name wins, as when a code is typed)", p.input_value("#fSiteName") == "Coded Test Clinic Quest", p.input_value("#fSiteName"))
    check("code, city and phone all show the filled-in tint", p.evaluate("['fSiteCode','fSiteCity','fSitePhone'].every(i => document.getElementById(i).closest('.fld').classList.contains('filled'))"))
    p.screenshot(path=os.path.join(OUT, "p163-filled-1366.png"))
    p.click("[data-ed-close]"); p.wait_for_timeout(200)

    fresh_form(p)
    p.fill("#fSiteCode", "CA999"); p.fill("#fSiteName", "Coded Test Clinic"); p.press("#fSiteName", "Tab"); p.wait_for_timeout(400)
    check("a code already in the box (from the PDF) is never replaced", p.input_value("#fSiteCode") == "CA999", p.input_value("#fSiteCode"))
    p.click("[data-ed-close]"); p.wait_for_timeout(200)

    fresh_form(p)
    p.fill("#fSiteName", "Sample Health Clinic"); p.press("#fSiteName", "Tab"); p.wait_for_timeout(300)
    check("a saved site with no code fills its phone and leaves the code empty", p.input_value("#fSiteCode") == "" and p.input_value("#fSitePhone") != "")
    p.click("[data-ed-close]"); p.wait_for_timeout(200)

    fresh_form(p)
    p.fill("#fSiteName", "Brand New Clinic"); p.press("#fSiteName", "Tab"); p.wait_for_timeout(300)
    check("a name that isn't saved fills nothing", p.input_value("#fSiteCode") == "" and p.input_value("#fSiteCity") == "")
    p.click("[data-ed-close]"); p.wait_for_timeout(200)

    check("no page errors", not errs, errs)
    p.context.close()
