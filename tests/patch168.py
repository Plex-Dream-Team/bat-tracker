"""Patch 1.68 checks (Clinic Notes replaced Site Instructions), called by run-tests.py.
`ONLY=patch168 python3 tests/run-tests.py` runs just these. Made-up data only."""
import os


def run(b, page_for, check, OUT):
    print("Clinic Notes replaced Site Instructions (Patch 1.68)")
    T = "window.__MOCK__.T"
    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row"); p.wait_for_timeout(200)
    # the live table still has the old, empty column
    p.evaluate(f"{T}.sites.forEach(s => s.instructions = ''); refreshAll()"); p.wait_for_timeout(400)
    row = '.row:has(.phone-l b[data-copy="555-201-0000"]) '
    n = p.locator(row).count()
    check("one icon beside each phone, and it's the clinic note one", n >= 2 and p.locator(row + ".phone-l button").count() == n and p.locator(row + ".phone-l .cn-btn").count() == n, n)
    check("the instructions icon is gone", p.locator(".si-btn,[data-si]").count() == 0)
    icon = p.evaluate("""r => { const i = document.querySelector(r + '.phone-l .cn-btn').getBoundingClientRect(), t = document.querySelector(r + '.phone-l b').getBoundingClientRect(); return [i.left - t.right, Math.abs((i.top + i.bottom) / 2 - (t.top + t.bottom) / 2)]; }""", row)
    check("it sits right after the number, on the same line", 0 <= icon[0] < 14 and icon[1] < 4, icon)
    p.screenshot(path=os.path.join(OUT, "p168-row-1366.png"))
    p.locator(row + ".phone-l .cn-btn").first.click(); p.wait_for_selector("#csNote"); p.wait_for_timeout(150)
    txt = p.inner_text("#csRoot")
    check("Site Details has no instructions box", p.locator("#csInstr").count() == 0 and "Instructions" not in txt and "SITE INSTRUCTIONS" not in txt.upper())
    check("the note box says phone steps go there, with the cursor in it", "How to get through" in txt and "Select option 4" in p.get_attribute("#csNote", "placeholder") and p.evaluate("document.activeElement.id") == "csNote")
    p.screenshot(path=os.path.join(OUT, "p168-site-1366.png"))
    p.evaluate("window.__sent = []; window.__u = API.update; API.update = (t, i, r, k) => { if (t === 'sites') window.__sent.push(Object.keys(r)); return window.__u(t, i, r, k); }; 1")
    p.fill("#csNote", "Select option 4.\nAsk to be transferred to the lab."); p.fill("#csEmail", "lab@samplehealth.com"); p.click("#csSave"); p.wait_for_timeout(500)
    sent = p.evaluate("window.__sent")
    check("saving a site doesn't touch the old instructions column", len(sent) == 1 and "email" in sent[0] and "instructions" not in sent[0], sent)
    check("every entry for that clinic shows the note", p.locator(row + ".cn-btn.has").count() == n and p.locator(row + ".phone-l button").count() == 0)
    p.locator(row + ".cn-btn.has").first.hover(); p.wait_for_timeout(250)
    tip = p.inner_text("#siTip") if p.is_visible("#siTip") else ""
    check("hovering shows the steps on their own lines", "Select option 4.\nAsk to be transferred to the lab." in tip and "Click to open" in tip, tip)
    box = p.evaluate("(() => { const r = document.getElementById('siTip').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, innerWidth, innerHeight]; })()")
    check("the card stays on screen", box[0] >= 0 and box[1] >= 0 and box[2] <= box[4] and box[3] <= box[5], box)
    p.screenshot(path=os.path.join(OUT, "p168-hover-1366.png"))
    p.mouse.move(5, 5); p.wait_for_timeout(150)
    check("moving away hides it", not p.is_visible("#siTip"))
    for w in (1024, 440):
        p.set_viewport_size({"width": w, "height": 900}); p.wait_for_timeout(200)
        check(f"nothing scrolls sideways at {w}", p.evaluate("document.documentElement.scrollWidth <= innerWidth"))
    check("no page errors", not errs, errs)
    p.close()
