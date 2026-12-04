"""Quick check of real results PDFs (Patch 1.22). For each PDF: which page holds the CCF, how the DOB was found
(text, read, or guess), how long reading took, and the site city read from the CCF. Writes <name>-zoom.png next to
each PDF showing exactly what the DOB zoom will display. Real PDFs hold donor data: keep them in /home/claude/private,
never in the repo. MODE=nolabel tests the landmark backups alone; MODE=dateonly only the collection-date one.
Usage: python3 tests/check-real-pdfs.py /home/claude/private/a.pdf [more.pdf ...]"""
import sys, os, http.server, socketserver, threading, functools, json, base64
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Q, directory=ROOT)); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
MOCK = open(os.path.join(ROOT, "tests/mock-api.js")).read()
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--no-sandbox"])
    ctx = b.new_context(); ctx.add_init_script(MOCK)
    p = ctx.new_page(); p.goto(f"http://127.0.0.1:{port}/index.html"); p.wait_for_selector(".row")
    MODE = os.environ.get("MODE", "")
    if MODE in ("nolabel", "dateonly"): p.evaluate("(() => { window.findDobLabel = function(){ return null; }; return 1; })()")
    if MODE == "dateonly": p.evaluate("(() => { const orig = anchorDobBox; window.anchorDobBox = function(rd, c){ return orig(Object.assign({}, rd, { words: rd.words.filter(w => !/even|day|phone/i.test(w.text)) }), c); }; return 1; })()")
    p.evaluate("(() => { openEntry(null); return 1; })()")
    for f in sys.argv[1:]:
        b64 = base64.b64encode(open(f, "rb").read()).decode()
        out = p.evaluate("""async (b64) => {
          const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
          const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
          const dp = await findDobPage(pdf); if (!dp.page) return { dp };
          const o = parseResultPdf(await pdfLines(pdf, 1), pdf.numPages > 1 ? await pdfLines(pdf, 2) : []); document.getElementById('fColl').value = o.collected || '';
          const page = await pdf.getPage(dp.page), t0 = performance.now();
          const bx = await dobBox(page), ms = Math.round(performance.now() - t0);
          const sc = Math.min(8, 1600 / (bx.x1 - bx.x0)), c = document.createElement('canvas');
          c.width = Math.ceil((bx.x1 - bx.x0) * sc); c.height = Math.ceil((bx.y1 - bx.y0) * sc);
          const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
          await page.render({ canvasContext: ctx, viewport: page.getViewport({ scale: sc, offsetX: -bx.x0 * sc, offsetY: -bx.y0 * sc }) }).promise;
          const site = await siteFromCcf(pdf, dp.page), code = o.code || '';
          return { dp, how: page._dobHow + (page._ocrBy ? '/' + page._ocrBy : ''), ms, city: site.city, name: site.name, code, img: c.toDataURL('image/png') };
        }""", b64)
        img = out.pop("img", None)
        if img:
            open(f.replace(".pdf", "-zoom" + (("-" + MODE) if MODE else "") + ".png"), "wb").write(base64.b64decode(img.split(",")[1]))
        print(os.path.basename(f), json.dumps(out))
    b.close()
