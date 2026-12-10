"""Patch 1.61 checks (backwards names: weighs how common each word is, and asks again when a PDF or pasted details
bring back a name saved last name first). Called by run-tests.py; `ONLY=patch161 python3 tests/run-tests.py` runs just
these. Made-up names only (none of them are in the old short lists)."""
import os


def run(b, page_for, check, OUT):
    print("Backwards names from re-uploaded PDFs and the Census lists (Patch 1.61)")
    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    T = "window.__MOCK__.T"
    rv = lambda n: p.evaluate(f"reversedName({n!r})")

    check("names.js loaded the Census lists", p.evaluate("nameMaps().first.size > 5000 && nameMaps().last.size >= 10000"))
    check("a less common first name after a common surname asks", rv("Pruitt Lorene") == "Lorene Pruitt" and rv("Hargrove Delphine") == "Delphine Hargrove", [rv("Pruitt Lorene"), rv("Hargrove Delphine")])
    ok = ["Lorene Pruitt", "Delphine Hargrove", "Juan Torres", "Sofia Garza", "Thomas James", "James Thomas", "Jordan Ramos",
          "Kelly Morgan", "Michael Christian", "Maria Elena Garza", "Jose Luis Ramirez", "Priya Patel", "Shelby Grant", "Allen Leslie"]
    asked = [n for n in ok if rv(n)]
    check("ordinary First Last names and names that work both ways don't ask", not asked, asked)
    bad = {"Garza Sofia": "Sofia Garza", "Navarro Eddie": "Eddie Navarro", "Morales Victor": "Victor Morales", "Smith John": "John Smith",
           "Ramirez Jose Luis": "Jose Luis Ramirez", "Garza Lopez Sofia": "Sofia Garza Lopez", "Sanchez Maria Jr": "Maria Sanchez Jr"}
    wrong = {n: rv(n) for n, want in bad.items() if rv(n) != want}
    check("backwards names, two surnames and Jr still ask the right way round", not wrong, wrong)
    check("a surname that isn't on any list followed by a first name asks", rv("Zarvoskiwitz Lorene") == "Lorene Zarvoskiwitz", rv("Zarvoskiwitz Lorene"))
    check("an unknown last name after a first name doesn't", rv("Lorene Zarvoskiwitz") is None)
    check("an unknown last name after a first name that's also a surname doesn't either", rv("Quinn Questtest") is None and rv("Harper Zarvoskiwitz") is None, [rv("Quinn Questtest"), rv("Harper Zarvoskiwitz")])

    # an entry already saved last name first, the way the lab sent it
    p.evaluate(f"{T}.entries.find(e => e.id === 'e1').donor_name = 'Pruitt Lorene'; 0")
    p.evaluate("reloadFor(['entries'])"); p.wait_for_timeout(500)
    p.evaluate("openEntry('e1')"); p.wait_for_selector("#fDonor"); p.wait_for_timeout(150)
    check("just opening the saved entry doesn't ask", p.input_value("#fDonor") == "Pruitt Lorene" and not p.is_visible("#nameAsk"), p.input_value("#fDonor"))
    p.click("details.pz summary")
    p.fill("#edPaste", "Donor Name: LORENE , PRUITT\nSpecimen ID 5550161"); p.click("#edPasteGo"); p.wait_for_timeout(150)
    check("details that bring back the same backwards name ask now", p.input_value("#fDonor") == "Pruitt Lorene" and p.is_visible("#nameAsk") and "Change to Lorene Pruitt" in p.inner_text("#nameAsk"), [p.input_value("#fDonor"), p.inner_text("#nameAsk") if p.is_visible("#nameAsk") else ""])
    p.locator("#fDonor").focus(); p.locator("#fDonor").blur(); p.wait_for_timeout(100)
    check("tabbing through the name box doesn't make the question go away", p.is_visible("#nameAsk"))
    p.wait_for_timeout(300); p.screenshot(path=os.path.join(OUT, "name-ask-161.png"))
    p.click("#edSave"); p.wait_for_timeout(250)
    check("Save waits for an answer", "Check the donor's name" in p.inner_text("#edErr") and p.evaluate(f"{T}.entries.find(e => e.id === 'e1').donor_name") == "Pruitt Lorene")
    p.click("[data-name-flip]"); p.wait_for_timeout(50)
    check("Change fixes it", p.input_value("#fDonor") == "Lorene Pruitt" and not p.is_visible("#nameAsk"))
    p.click("#edSave"); p.wait_for_timeout(600)
    check("and saves the corrected name", p.evaluate(f"{T}.entries.find(e => e.id === 'e1').donor_name") == "Lorene Pruitt", p.evaluate(f"{T}.entries.find(e => e.id === 'e1').donor_name"))

    # corrected before: the details' backwards order doesn't undo the fix
    p.evaluate("openEntry('e1')"); p.wait_for_selector("#fDonor"); p.wait_for_timeout(150)
    p.click("details.pz summary")
    p.fill("#edPaste", "Donor Name: LORENE , PRUITT\nSpecimen ID 5550161"); p.click("#edPasteGo"); p.wait_for_timeout(150)
    check("a name someone already fixed keeps its order and doesn't ask", p.input_value("#fDonor") == "Lorene Pruitt" and not p.is_visible("#nameAsk"), p.input_value("#fDonor"))
    p.click("[data-ed-close]"); p.wait_for_timeout(200)

    # Keep sticks for the rest of the form, even if the details are filled in again
    p.click("#addBtn"); p.wait_for_selector("#fDonor"); p.click("details.pz summary")
    p.fill("#edPaste", "Donor Name: LORENE , PRUITT"); p.click("#edPasteGo"); p.wait_for_timeout(100)
    p.click("[data-name-keep]"); p.wait_for_timeout(50)
    p.fill("#edPaste", "Donor Name: LORENE , PRUITT"); p.click("#edPasteGo"); p.wait_for_timeout(100)
    check("after Keep, filling the same details again doesn't ask twice", not p.is_visible("#nameAsk"))
    p.click("[data-ed-close]")
    check("no page errors", not errs, errs)
    p.context.close()
