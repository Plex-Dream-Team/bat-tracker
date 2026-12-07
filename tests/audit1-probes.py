"""Audit 1 (Dec 6, 2026) probes. Each P-number matches an item in CHANGELOG.md, "Audit 1". Run from anywhere:
    python3 -I tests/audit1-probes.py /home/claude/bat-tracker
It prints what it found; after a fix, the matching line should change (see the "Expected after fix" notes in the changelog)."""
import sys, os, json, functools, threading, http.server, socketserver
from playwright.sync_api import sync_playwright
ROOT = sys.argv[1]
MOCK = open(os.path.join(ROOT, "tests", "mock-api.js")).read()
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
httpd = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Q, directory=ROOT))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{httpd.server_address[1]}/index.html"
R = {}
def page(b, w=1366, h=900):
    ctx = b.new_context(viewport={"width": w, "height": h})
    ctx.route("**/fonts.g*/**", lambda r: r.abort())
    ctx.add_init_script(MOCK + "\nwindow.__nofx = true;")
    p = ctx.new_page(); errs = []
    p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto(URL); p.wait_for_selector(".row"); return p, errs
T = "window.__MOCK__.T"
with sync_playwright() as pw:
    b = pw.chromium.launch()
    # P1 client name wiped when the account is no longer on the client list
    p, errs = page(b)
    p.evaluate(f"{T}.clients = {T}.clients.filter(c => c.account !== '11135419')")
    p.evaluate("API.load('clients').then(r => { applyTable('clients', r); })"); p.wait_for_timeout(200)
    p.click('.row[data-id="e3"] [data-edit="e3"].ghost'); p.wait_for_timeout(200)
    R["P1 client box shows"] = p.input_value("#fClientEd"); R["P1 client message"] = p.inner_text("#clRes")
    p.fill("#fDob", "01/02/1990"); p.click("#edSave"); p.wait_for_timeout(500)
    R["P1 client after saving a DOB fix"] = p.evaluate(f"(({{a,n}}) => a + ' | ' + n)(({{a: {T}.entries.find(e=>e.id==='e3').client_account, n: {T}.entries.find(e=>e.id==='e3').client_name}}))")
    R["P1 errors"] = errs; p.context.close()
    # P2 a teammate's status change is undone by saving the edit form
    p, errs = page(b)
    p.click('.row[data-id="e1"] [data-edit="e1"].ghost'); p.wait_for_timeout(200)
    p.evaluate("API.update('entries', 'e1', { status: 'faxed' })"); p.wait_for_timeout(500)
    R["P2 status shown in list while form open"] = p.evaluate(f"{T}.entries.find(e=>e.id==='e1').status")
    p.fill("#fFile", "600099"); p.click("#edSave"); p.wait_for_timeout(500)
    R["P2 status after saving the form"] = p.evaluate(f"{T}.entries.find(e=>e.id==='e1').status")
    p.context.close()
    # P3 Escape closes the Add Entry form and loses what was typed
    p, errs = page(b)
    p.click("#addBtn"); p.wait_for_timeout(200); p.fill("#fDonor", "Riley Sample"); p.fill("#fSpec", "1234567"); p.keyboard.press("Escape"); p.wait_for_timeout(200)
    R["P3 dialog open after Escape"] = p.evaluate("$('#entryDialog').open")
    p.click("#addBtn"); p.wait_for_timeout(200); R["P3 donor box after reopening"] = p.input_value("#fDonor")
    p.keyboard.press("Escape"); p.context.close()
    # P4 editing an existing note loses the cursor when anything re-renders
    p, errs = page(b)
    p.click('.row[data-id="e2"] [data-note="e2"]'); p.fill("#nt-e2", "First call"); p.click('[data-note-save="e2"]'); p.wait_for_timeout(500)
    p.click('.row[data-id="e2"] [data-ev-edit]'); p.wait_for_timeout(200)
    p.keyboard.type(" and second")
    p.evaluate("API.update('entries', 'e3', { file_number: '600333' })"); p.wait_for_timeout(600)
    R["P4 focus after a teammate change"] = p.evaluate("document.activeElement && (document.activeElement.id || document.activeElement.tagName)")
    p.keyboard.type(" XYZ"); p.wait_for_timeout(100)
    R["P4 edit box text after typing more"] = p.evaluate("(document.querySelector('[data-ev-input]')||{}).value")
    p.context.close()
    # P5 date checks
    p, errs = page(b)
    R["P5 parseDob 02/31/1990"] = p.evaluate("parseDob('02/31/1990')"); R["P5 parseDob 01/01/2030"] = p.evaluate("parseDob('01/01/2030')"); R["P5 parseDob 1/1/28"] = p.evaluate("parseDob('1/1/28')")
    R["P5 collectedOn 02/30/2026"] = p.evaluate("collectedOn('02/30/2026 9:00 AM PT')")
    # P6 Ctrl+Enter pressed twice adds the entry twice
    p.click("#addBtn"); p.wait_for_timeout(200); p.fill("#fDonor", "Riley Sample"); p.fill("#fClientEd", "11140231"); p.wait_for_timeout(100)
    n0 = p.evaluate(f"{T}.entries.length")
    p.evaluate("""() => { const t = document.getElementById('fDonor'); for (let i = 0; i < 2; i++) t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true })); }""")
    p.wait_for_timeout(800); R["P6 entries added by a double Ctrl+Enter"] = p.evaluate(f"{T}.entries.length") - n0
    # P6b same for notes
    p.click('.row[data-id="e2"] [data-note="e2"]'); p.fill("#nt-e2", "Double note")
    m0 = p.evaluate(f"{T}.entry_events.filter(v=>v.kind==='note').length")
    p.evaluate("""() => { const t = document.getElementById('nt-e2'); for (let i = 0; i < 2; i++) t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true })); }""")
    p.wait_for_timeout(800); R["P6b notes added by a double Ctrl+Enter"] = p.evaluate(f"{T}.entry_events.filter(v=>v.kind==='note').length") - m0
    p.context.close()
    # P7 first note fails: retry makes a second entry
    p, errs = page(b)
    p.evaluate("""() => { const ins = API.insert; let failed = false; API.insert = async function(t, r){ if (t === 'entry_events' && !failed){ failed = true; throw new Error('network hiccup'); } return ins.apply(this, arguments); }; }""")
    p.click("#addBtn"); p.wait_for_timeout(200); p.fill("#fDonor", "Riley Sample"); p.fill("#fFirstNote", "Called the clinic")
    n0 = p.evaluate(f"{T}.entries.length"); p.click("#edSave"); p.wait_for_timeout(600)
    R["P7 message after the note failed"] = p.evaluate("$('#edErr').hidden ? '(none)' : $('#edErr').textContent")
    p.click("#edSave"); p.wait_for_timeout(600)
    R["P7 entries after clicking Save again"] = p.evaluate(f"{T}.entries.length") - n0
    p.context.close()
    # P8 dropping the Quest zip on the bottom bar (narrow screens) also says "Drop a results PDF"
    p, errs = page(b, 1024, 900)
    p.evaluate("QUEST.loadedHist = true; paintQuestStale()")
    p.evaluate("""() => { const dt = new DataTransfer(); dt.items.add(new File(['PK'], 'CollSite_Export_20261204_Complete.zip', { type: 'application/zip' }));
       document.getElementById('questBar').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }""")
    p.wait_for_timeout(700)
    R["P8 toast"] = p.inner_text("#toastMsg") if p.evaluate("$('#toast').classList.contains('show')") else "(no toast)"
    R["P8 quest dialog open"] = p.evaluate("$('#auxDialog').open")
    p.context.close()
    # P9 snooze box left empty becomes 0 (turns the feature off)
    p, errs = page(b)
    p.click("#setBtn"); p.click('[data-tab="timing"]'); p.fill("#agS", ""); p.click("#agSave"); p.wait_for_timeout(300)
    R["P9 saved aging when the snooze box is empty"] = p.evaluate(f"JSON.stringify({T}.settings[0].value)")
    p.fill("#agA", "500"); p.click("#agSave"); p.wait_for_timeout(300)
    R["P9 amber typed as 500"] = p.evaluate(f"JSON.stringify({T}.settings[0].value)")
    p.context.close()
    # P10 CSV cells
    p, errs = page(b)
    R["P10 csv"] = p.evaluate("[csvCell('=HYPERLINK(1)'), csvCell('00123')].join(' ; ')")
    p.context.close()
    b.close()
print(json.dumps(R, indent=1))
