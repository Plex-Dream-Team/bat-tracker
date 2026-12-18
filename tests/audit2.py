"""Audit 2 (Dec 6, 2026) checks, called by run-tests.py. `ONLY=audit2 python3 tests/run-tests.py` runs just these.
B-numbers match CHANGELOG.md, Patch 1.46. The live connection itself (B1) is checked with the real library by tests/live-reconnect.py."""
import os

def run(b, page_for, check, OUT):
    print("Audit 2 fixes (Patch 1.46)")
    T = "window.__MOCK__.T"
    p, errs = page_for(b, 1366, 900); p.wait_for_selector(".row"); p.wait_for_timeout(200)

    # B2 a failed refresh says "Trying again" and really does
    p.evaluate("window.RETRY_MS = 300; window.__la = API.loadAll; window.__n = 0; API.loadAll = async function(){ window.__n++; throw new Error('Failed to fetch'); }; refreshAll(); 0")
    p.wait_for_timeout(200)
    check("B2: a failed refresh says so", "Trying again" in p.inner_text("#syncTxt"))
    p.evaluate("API.loadAll = window.__la; 0"); p.wait_for_timeout(900)
    check("B2: and it tries again by itself until it works", "Trying again" not in p.inner_text("#syncTxt"), p.inner_text("#syncTxt"))

    # B1 (app side) stuck connection: restarts itself, and keeps the list fresh meanwhile
    p.evaluate("window.__subs = 0; window.__sub = API.subscribe; API.subscribe = function(fn){ window.__subs++; window.__fn = fn; return {}; }; onLive('__status', 'CLOSED'); 0")
    p.evaluate(f"{T}.entries.find(e => e.id === 'e1').file_number = '699001'; typeof liveWatch === 'function' && (S.downAt = Date.now() - 60000, liveWatch()); 0"); p.wait_for_timeout(400)
    check("B1: a stuck live connection is restarted", p.evaluate("window.__subs") >= 1)
    check("B1: the list still refreshes while it's down", "699001" in p.inner_text('.row[data-id="e1"]'))
    p.evaluate("window.__fn && window.__fn('__status', 'SUBSCRIBED'); API.subscribe = window.__sub; 0"); p.wait_for_timeout(300)
    check("B1: back to Live, banner gone", p.evaluate("S.live") and not p.is_visible("#offline"))

    # B3 a half-typed note survives its row leaving the list
    p.click('.row[data-id="e2"] [data-note="e2"]'); p.fill("#nt-e2", "Spoke with the front desk")
    p.fill("#fSearch", "zzzzqq"); p.wait_for_timeout(300); p.fill("#fSearch", ""); p.wait_for_timeout(300)
    check("B3: a half-typed note survives a search", p.locator("#nt-e2").count() == 1 and p.input_value("#nt-e2") == "Spoke with the front desk", p.locator("#nt-e2").count() and p.input_value("#nt-e2"))
    p.click('[data-note-cancel="e2"]'); p.click('.row[data-id="e2"] [data-note="e2"]')
    check("B3: Cancel still throws it away", p.input_value("#nt-e2") == "")

    # B4 a note that saved isn't reported as failed when only the refresh after it fails
    p.fill("#nt-e2", "B4 note"); p.evaluate("window.__l = API.load; API.load = async function(){ throw new Error('Failed to fetch'); }; 0")
    p.click('[data-note-save="e2"]'); p.wait_for_timeout(300); msg = p.inner_text("#toast")
    p.evaluate("API.load = window.__l; 0")
    check("B4: a saved note says saved even if the refresh after it fails", "Couldn't" not in msg and p.locator("#nt-e2").count() == 0, msg)
    p.wait_for_timeout(800)
    check("B4: and it's on the tracker once", p.evaluate(f"{T}.entry_events.filter(v => v.body === 'B4 note').length") == 1 and "B4 note" in p.inner_text('.row[data-id="e2"]'))

    # B5 a second PDF in the same form doesn't keep the first one's details
    txt, p5 = os.path.join(OUT, "form-text.pdf"), os.path.join(OUT, "form-none.pdf")
    if os.path.exists(txt) and os.path.exists(p5):
        p.evaluate("""(() => { window.__prp = parseResultPdf; window.__pn = 0;
          window.__docs = [{ donor:'Sample, Alpha', collected:'12/01/2026 9:00 AM PT', specimen:'AA1111', code:'ZZ901', phone:'5553000901', collector:'Pat Firstform', account:'' },
                           { donor:'Sample, Bravo', collected:'12/02/2026 9:00 AM PT', specimen:'BB2222', code:'ZZ902', phone:'', collector:'', account:'' }];
          parseResultPdf = function(){ return Object.assign({}, window.__docs[window.__pn++] || window.__docs[1]); }; return 1; })()""")
        p.click("#addBtn"); p.set_input_files("#edFile", txt); p.wait_for_function("document.querySelector('#edDropT').textContent.indexOf('Filled in') === 0"); p.wait_for_timeout(1500)
        p.fill("#fDob", "01/02/1980"); p.fill("#fFile", "600777")
        site1 = p.input_value("#fSiteName")
        p.set_input_files("#edFile", p5); p.wait_for_function("document.querySelector('#edDropT').textContent.indexOf('form-none') !== -1 && document.querySelector('#edDropT').textContent.indexOf('Filled in') === 0"); p.wait_for_timeout(1200)
        v = {k: p.input_value("#" + k) for k in ("fDonor", "fDob", "fSpec", "fSiteName", "fSiteCity", "fSitePhone", "fCollector", "fSiteCode", "fFile")}
        check("B5: a second, different PDF replaces the first donor's details", v["fDonor"] == "Bravo Sample" and v["fSpec"] == "BB2222" and v["fSiteCode"] == "ZZ902", v)
        check("B5: the first donor's birth date doesn't carry over", v["fDob"] == "", v)
        check("B5: nor the first site's name, city, phone or collector", v["fSiteName"] == "" and v["fSiteCity"] == "" and v["fSitePhone"] == "" and v["fCollector"] == "", (site1, v))
        p.evaluate("parseResultPdf = window.__prp; 0"); p.click("[data-ed-close]")

        # B6 the first PDF's birth date picture can't show up over the second one
        p.evaluate("""(() => { window.__prp = parseResultPdf; window.__pn = 0; parseResultPdf = function(){ return Object.assign({}, window.__docs[window.__pn++]); };
          window.__db = dobBox; window.__dn = 0; dobBox = async function(pg){ var n = ++window.__dn; if (n === 1) await new Promise(function(r){ setTimeout(r, 1500); }); var v = pg.getViewport({ scale: 1 }); return { x0: 0, y0: 0, x1: v.width * (n === 1 ? .5 : .9), y1: 50 }; }; return 1; })()""")
        p.click("#addBtn"); p.set_input_files("#edFile", txt); p.wait_for_function("window.__dn === 1"); p.wait_for_timeout(100)
        p.set_input_files("#edFile", os.path.join(OUT, "form-p5.pdf")); p.wait_for_function("window.__dn >= 2"); p.wait_for_timeout(500)
        h1 = p.evaluate("document.querySelector('#pvCanvas').height"); p.wait_for_timeout(1900); h2 = p.evaluate("document.querySelector('#pvCanvas').height")
        check("B6: a slow first PDF can't paint over the second one's picture", h1 == h2 and h1 > 0, (h1, h2))
        p.click("[data-ed-close]")
        p.evaluate("window.__dn = 0; window.__pn = 0; 0"); p.click("#addBtn"); p.set_input_files("#edFile", txt); p.wait_for_function("window.__dn === 1"); p.click("[data-ed-close]"); p.wait_for_timeout(1900)
        check("B6: closing the form while a PDF is being read causes no errors", not errs, errs)
        p.evaluate("dobBox = window.__db; parseResultPdf = window.__prp; 0")

    # B7 editing one field doesn't push an old site email or city back onto the remembered site
    p.evaluate(f"""(() => {{ const e = {T}.entries.find(x => x.id === 'e1'); window.__s = {T}.sites.find(s => s.code && s.code === e.site_code) || {T}.sites.find(s => s.name === e.site_name) || {T}.sites.find(s => s.phone && s.phone === e.site_phone);
      window.__s.email = 'old@example.com'; window.__s.city = 'Oldtown, CA'; e.site_city = 'Oldtown, CA'; return 1; }})()""")
    p.evaluate("refreshAll()"); p.wait_for_timeout(300)
    p.click('.row[data-id="e1"] [data-edit="e1"].ghost'); p.wait_for_timeout(150)
    p.evaluate("window.__s.email = 'new@example.com'; window.__s.city = 'Newtown, CA'; refreshAll()"); p.wait_for_timeout(300)
    p.fill("#fFile", "699002"); p.click("#edSave"); p.wait_for_timeout(500)
    got = p.evaluate("[window.__s.email, window.__s.city]")
    check("B7: saving a file number leaves a teammate's newer site email and city alone", got == ["new@example.com", "Newtown, CA"], got)

    # B8 a filter or search box left with the cursor in it doesn't hold off updates and redraws forever
    p.evaluate("window.__reloads = 0; window.__dr = doReload; doReload = function(){ window.__reloads++; }; sessionStorage.removeItem('bat.updTried'); UPD.pending = '9.9'; 0")
    p.focus("#fSearch"); p.evaluate("UPD.last = Date.now() - 90000; tryUpdate()")
    check("B8: the cursor in the search box still holds an update for a few minutes", p.evaluate("window.__reloads") == 0)
    p.evaluate("UPD.last = Date.now() - 11 * 60000; tryUpdate()")
    check("B8: after 10 idle minutes it updates anyway", p.evaluate("window.__reloads") == 1)
    p.evaluate("window.__reloads = 0; sessionStorage.removeItem('bat.updTried'); 0"); p.click('.row[data-id="e2"] [data-note="e2"]'); p.fill("#nt-e2", "half a note"); p.evaluate("UPD.last = Date.now() - 60 * 60000; tryUpdate()")
    check("B8: a half-typed note still holds it off, however long", p.evaluate("window.__reloads") == 0)
    p.click('[data-note-cancel="e2"]'); p.evaluate("doReload = window.__dr; UPD.pending = null; paintUpdate(); 0")
    p.focus("#st-e2"); p.evaluate("UPD.last = Date.now() - 5 * 60000; 0")
    p.evaluate(f"{T}.entries.find(e => e.id === 'e1').file_number = '699003'; refreshAll()"); p.wait_for_timeout(300)
    check("B8: a status menu left with the focus doesn't freeze the list", "699003" in p.inner_text('.row[data-id="e1"]'))

    # B9 a hiccup while checking Quest's uploads doesn't forget the current list; the big read is in a fixed order
    p.evaluate("QUEST.latest = { list_date: '2026-12-03', imported_by_name: 'Josh', imported_at: new Date().toISOString(), total: 5 }; window.__q = API.query; API.query = async function(){ throw new Error('Failed to fetch'); }; 0")
    p.evaluate("questHistory().catch(function(){})"); p.wait_for_timeout(100)
    check("B9: a failed check keeps showing the current Quest list", p.evaluate("!!QUEST.latest && QUEST.latest.list_date === '2026-12-03'"))
    r = p.evaluate("""(async () => { const rq = readQuestFile; readQuestFile = async () => ({ listDate: '2026-12-10', sites: [], removedSheet: [] }); let wrote = 0; const um = API.upsertMany, ins = API.insert; API.upsertMany = async () => { wrote++; }; API.insert = async () => { wrote++; return {}; };
      let err = ''; try { await importQuest({ name: 'x.zip' }, () => {}); } catch(e){ err = String(e.message || e); } readQuestFile = rq; API.upsertMany = um; API.insert = ins; return [wrote, err]; })()""")
    check("B9: an upload stops if it can't check the current list first", r[0] == 0 and r[1] != "", r)
    p.evaluate("API.query = window.__q; questHistory()"); p.wait_for_timeout(100)
    src = open(os.path.join(os.path.dirname(OUT), "..", "quest.js"), encoding="utf8").read()
    check("B9: comparing lists reads the 5,000+ sites in a fixed order", 'cols: "code,name,city,state,fax,removed_on", order: "code"' in src)

    # B10 the CSV has the phone the list shows
    r = p.evaluate(f"""(() => {{ const e = S.entries.find(x => x.id === 'e1'); e.site_phone = ''; e.site_code = 'ZZ950'; QUEST.byCode.set('ZZ950', {{ code: 'ZZ950', name: 'Quest Zed', phone: '5553000950', city: '', state: '' }});
      let csv = ''; const B = window.Blob; window.Blob = function(a, o){{ csv = a.join(''); return new B(a, o); }}; const ck = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function(){{}}; exportCsv(); HTMLAnchorElement.prototype.click = ck; window.Blob = B; return csv.indexOf('555-300-0950') !== -1; }})()""")
    check("B10: the download has Quest's phone when the list shows it", r)

    # B11 an older, slower load can't put back what a newer one replaced
    r = p.evaluate(f"""(async () => {{ const la = API.loadAll; API.loadAll = async function(){{ const d = await la(); await new Promise(r => setTimeout(r, 400)); return d; }}; const slow = loadEverything(); API.loadAll = la;
      await new Promise(r => setTimeout(r, 50)); await API.update('entries', 'e2', {{ file_number: '699004' }}); await reloadFor(['entries']); await slow; return S.entries.find(e => e.id === 'e2').file_number; }})()""")
    check("B11: a slow older refresh can't undo a newer save on screen", r == "699004", r)
    # B12 a stray file drop on the header doesn't replace the tracker
    r = p.evaluate("""(() => { const dt = new DataTransfer(); dt.items.add(new File(['x'], 'x.pdf', { type: 'application/pdf' })); const f = s => { const e = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }); document.querySelector(s).dispatchEvent(e); return e.defaultPrevented; }; return f('.brand'); })()""")
    check("B12: a file dropped on the header doesn't open in place of the tracker", r)
    check("no page errors in the Audit 2 checks", not errs, errs)
    p.context.close()
