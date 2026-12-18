/* Patch 1.28: Quest's weekly collection site list.
   Quest emails a zip each week (CollSite_Export_<YYYYMMDD>_Complete.zip) holding one .xlsx with the whole collection
   site network: code, name, address, phone, hours, site type, temporary closures, plus a "Removed from Prior Report"
   sheet. Anyone on the team can upload it (Josh, Dec 4, 2026) from the name menu, Quest Site List. The tracker then:
   - stores every site in quest_sites (sites that drop off are kept and marked removed_on),
   - records the upload in quest_imports (list date, who, when, what was added, removed or renamed), so everyone can
     see the latest list was already uploaded, and the same or an older list can't be imported again,
   - uses Quest's name for a site code wherever a site name shows (Josh: Quest's name wins), and fills in the name,
     phone and city when a site code comes up in the entry form or a PDF.
   The data is Quest's confidential information: it lives only in the sign-in-protected database, never in the repo.
   The .xlsx is read here directly (it's a zip of XML files), with fflate (vendor/fflate.min.js) to unzip. */

var QUEST = { byCode: new Map(), latest: null, history: [], loadedHist: false };
var QUEST_COLS = { "Collection Site Code": "code", "Name": "name", "Last Updated": "last_updated", "Temp closed": "temp_closed",
  "Address 1": "address1", "Address 2": "address2", "City": "city", "County": "county", "State": "state", "ZIP Code": "zip",
  "Phone Number": "phone", "Fax Number": "fax", "Hours of Operation": "hours", "Site Type": "site_type",
  "Temp Closure Message": "temp_message", "New Site Code": "new_code" };

function questKey(code){ return String(code || "").trim().toUpperCase(); }
function questOf(code){ var k = questKey(code); return k ? QUEST.byCode.get(k) || null : null; }
function questCity(q){ return q && q.city ? fmtCity(q.city + (q.state ? ", " + q.state : "")) : ""; }
function questClosedNote(q){ if (!q || !q.temp_closed) return ""; var parts = String(q.temp_message || "").split("|").map(function(x){ return x.trim(); }).filter(Boolean); return parts[parts.length - 1] || "Temporarily closed"; }
function fmtListDate(d){ if (!d) return ""; var p = String(d).slice(0, 10).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); }

/* ---------- reading the file ---------- */
async function questBytes(file){
  var buf = new Uint8Array(await file.arrayBuffer());
  if (!window.fflate) await loadScript("vendor/fflate.min.js?v=" + APP_BUILD);
  var isZip = buf[0] === 0x50 && buf[1] === 0x4b;
  if (!isZip) throw new Error("That isn't a zip or Excel file.");
  var files = fflate.unzipSync(buf);
  if (files["xl/workbook.xml"]) return { files: files, inner: "" };   /* the .xlsx itself */
  var inner = Object.keys(files).find(function(n){ return /\.xlsx$/i.test(n) && !/^__MACOSX\//.test(n); });
  if (!inner) throw new Error("No Excel file inside that zip.");
  return { files: fflate.unzipSync(files[inner]), inner: inner };
}
function xmlDoc(files, path){ var b = files[path]; return b ? new DOMParser().parseFromString(fflate.strFromU8(b), "application/xml") : null; }
function colIndex(ref){ var m = /^([A-Z]+)/.exec(ref || ""), n = 0; if (!m) return -1; for (var i = 0; i < m[1].length; i++) n = n * 26 + (m[1].charCodeAt(i) - 64); return n - 1; }
/* Patch 1.28: Quest's real file prefixes its tags ("x:sheet", "x:row"), so match by local name in any namespace */
function readSheets(files, wanted){
  var wb = xmlDoc(files, "xl/workbook.xml"), rels = xmlDoc(files, "xl/_rels/workbook.xml.rels"), ssDoc = xmlDoc(files, "xl/sharedStrings.xml");
  var shared = ssDoc ? Array.prototype.map.call(ssDoc.getElementsByTagNameNS("*", "si"), function(si){ return Array.prototype.map.call(si.getElementsByTagNameNS("*", "t"), function(t){ return t.textContent; }).join(""); }) : [];
  var target = {}; Array.prototype.forEach.call(rels.getElementsByTagNameNS("*", "Relationship"), function(r){ target[r.getAttribute("Id")] = r.getAttribute("Target"); });
  var out = {};
  Array.prototype.forEach.call(wb.getElementsByTagNameNS("*", "sheet"), function(sh){
    var name = sh.getAttribute("name"); if (wanted.indexOf(name) === -1) return;
    var rid = sh.getAttribute("r:id") || sh.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
    var path = String(target[rid] || "").replace(/^\/?(xl\/)?/, "xl/");
    var doc = xmlDoc(files, path); if (!doc) return;
    out[name] = Array.prototype.map.call(doc.getElementsByTagNameNS("*", "row"), function(row){
      var cells = [], pos = 0;
      Array.prototype.forEach.call(row.getElementsByTagNameNS("*", "c"), function(c){
        /* Quest's data cells have no column letter ("r"), so fall back to their position in the row */
        var ref = c.getAttribute("r"), i = ref ? colIndex(ref) : pos, t = c.getAttribute("t"), v = c.getElementsByTagNameNS("*", "v")[0], val = "";
        pos = i + 1;
        if (t === "s" && v) val = shared[+v.textContent] || "";
        else if (t === "inlineStr"){ val = Array.prototype.map.call(c.getElementsByTagNameNS("*", "t"), function(x){ return x.textContent; }).join(""); }
        else if (v) val = v.textContent;
        if (i >= 0) cells[i] = String(val);
      });
      return cells;
    });
  });
  return out;
}
/* Patch 1.29: every row carries every column. The "Removed from Prior Report" sheet has no hours (and other) columns,
   and a bulk save turns a missing field into null, which the database refuses ("null value in column hours"). */
var QUEST_FIELDS = ["code", "name", "address1", "address2", "city", "county", "state", "zip", "phone", "fax", "site_type", "hours", "temp_message", "last_updated", "new_code"];
function questRow(o){ var r = {}; QUEST_FIELDS.forEach(function(k){ r[k] = o[k] == null ? "" : String(o[k]); }); r.temp_closed = !!o.temp_closed; return r; }
function rowsToSites(rows){
  if (!rows || !rows.length) return [];
  var hdr = rows[0].map(function(h){ return String(h || "").trim(); });
  return rows.slice(1).map(function(r){
    var o = {};
    hdr.forEach(function(h, i){ var k = QUEST_COLS[h]; if (k) o[k] = String(r[i] == null ? "" : r[i]).trim(); });
    if (!o.code) return null;
    o.code = questKey(o.code);
    o.temp_closed = /^y/i.test(o.temp_closed || "");
    return questRow(o);
  }).filter(Boolean);
}
async function readQuestFile(file){
  var got = await questBytes(file), files = got.files;
  var sheets = readSheets(files, ["CollSite_Export", "Removed from Prior Report"]);
  var sites = rowsToSites(sheets["CollSite_Export"]);
  if (sites.length < 50) throw new Error("This doesn't look like Quest's collection site list (no CollSite_Export sheet).");
  var removedSheet = rowsToSites(sheets["Removed from Prior Report"]);
  /* Patch 1.43 (A12): the list's date comes from the zip's name, or the Excel file's inside it. With neither, it used to
     be "today" (in UTC, so tomorrow after 4 PM Pacific), which could make that week's real list look older and get refused. */
  var m = /(20\d{2})(\d{2})(\d{2})/.exec(file.name || "") || /(20\d{2})(\d{2})(\d{2})/.exec(got.inner || "");
  if (!m) throw new Error("Couldn't tell which week this list is from. Upload the zip from Quest's email without renaming it (its name has the date, like CollSite_Export_20261204_Complete.zip).");
  var listDate = m[1] + "-" + m[2] + "-" + m[3];
  return { sites: sites, removedSheet: removedSheet, listDate: listDate, fileName: file.name || "" };
}

/* ---------- loading what's stored ---------- */
/* Patch 1.43 (A13): builds a fresh lookup each time, so names a teammate's upload changed replace the old ones */
async function questRefresh(){
  try {
    var codes = Array.from(new Set(S.entries.map(function(e){ return questKey(e.site_code); }).filter(Boolean))), fresh = new Map();
    for (var i = 0; i < codes.length; i += 150){
      var rows = await API.query("quest_sites", { inCol: "code", inVals: codes.slice(i, i + 150) });
      rows.forEach(function(r){ fresh.set(r.code, r); });
    }
    QUEST.byCode = fresh;
  } catch(e){ /* the table may not exist yet; the tracker works without it */ }
}
/* Patch 1.46 (B9): a network hiccup keeps the list already shown; an upload (strict) stops instead of guessing */
async function questHistory(strict){
  try { QUEST.history = await API.query("quest_imports", { order: "list_date", desc: true, limit: 6 }); QUEST.latest = QUEST.history[0] || null; QUEST.loadedHist = true; }
  catch(e){ if (strict) throw e; }
  paintQuestStale();
  return QUEST.latest;
}
async function questLookup(code){
  var k = questKey(code); if (!k) return null;
  if (QUEST.byCode.has(k)) return QUEST.byCode.get(k);
  try { var r = await API.query("quest_sites", { inCol: "code", inVals: [k] }); if (r[0]){ QUEST.byCode.set(k, r[0]); return r[0]; } } catch(e){}
  return null;
}
/* Fills the entry form from Quest's list. Quest's name wins; phone, city and fax only fill boxes nobody typed in, and what the
   team saved for the site comes first (1.66: siteApply). */
async function questFillForm(code){
  var ed = ED, q = await questLookup(code);
  if (!q || !ED || ED !== ed || questKey($("#fSiteCode").value) !== questKey(code)) return null;   /* 1.46 (B6): the form moved on */
  var nm = $("#fSiteName"), s = siteFor(code, siteVal("fSitePhone"), siteVal("fSiteName"));
  if (nm && q.name && nm.value !== q.name) setField("fSiteName", q.name);
  siteApply(s || siteFor(code, "", q.name), q);
  siteSeen();
  return q;
}

/* ---------- uploading a new list ---------- */
async function importQuest(file, say){
  say("Reading " + file.name + "…");
  var data = await readQuestFile(file);
  var latest = await questHistory(true);
  if (latest && latest.list_date >= data.listDate){
    var same = latest.list_date === data.listDate;
    return { skipped: true, msg: same ? "This list (" + fmtListDate(data.listDate) + ") was already uploaded by " + (latest.imported_by_name || "a teammate") + " on " + fmtStamp(latest.imported_at) + ". Nothing to do."
      : "This list (" + fmtListDate(data.listDate) + ") is older than the one already uploaded (" + fmtListDate(latest.list_date) + ", by " + (latest.imported_by_name || "a teammate") + "). Nothing was changed." };
  }
  say("Comparing with the current list…");
  var cur = await API.query("quest_sites", { cols: "code,name,city,state,fax,removed_on", order: "code" });
  var curMap = new Map(cur.map(function(r){ return [r.code, r]; })), newMap = new Map(data.sites.map(function(s){ return [s.code, s]; }));
  /* 1.29: it's the first import until one has finished (an interrupted first try left sites behind but no record) */
  var first = !latest, added = [], removed = [], renamed = [];
  var brief = function(s){ return { code: s.code, name: s.name, city: questCity(s) }; };
  data.sites.forEach(function(s){
    var c = curMap.get(s.code);
    if (!c || c.removed_on) added.push(brief(s));
    else if ((c.name || "").trim() !== s.name) renamed.push({ code: s.code, from: c.name, to: s.name });
  });
  var newCode = new Map(data.removedSheet.map(function(r){ return [r.code, r.new_code || ""]; }));
  cur.forEach(function(c){ if (!c.removed_on && !newMap.has(c.code)) removed.push({ code: c.code, name: c.name, city: questCity(c), new_code: newCode.get(c.code) || "" }); });
  if (first){ data.removedSheet.forEach(function(r){ if (!newMap.has(r.code)) removed.push({ code: r.code, name: r.name, city: questCity(r), new_code: r.new_code || "" }); }); }
  var stamp = new Date().toISOString();
  var rows = data.sites.map(function(s){ return Object.assign(questRow(s), { new_code: "", removed_on: null, list_date: data.listDate, updated_at: stamp }); });
  if (first) data.removedSheet.forEach(function(r){ if (!newMap.has(r.code)) rows.push(Object.assign(questRow(r), { temp_closed: false, removed_on: data.listDate, list_date: data.listDate, updated_at: stamp })); });
  for (var i = 0; i < rows.length; i += 500){
    say("Saving sites… " + Math.min(i + 500, rows.length).toLocaleString() + " of " + rows.length.toLocaleString());
    await API.upsertMany("quest_sites", rows.slice(i, i + 500), "code");
  }
  if (!first) for (var j = 0; j < removed.length; j++) await API.update("quest_sites", removed[j].code, { removed_on: data.listDate, new_code: removed[j].new_code }, "code");
  /* Quest's name wins on the team's remembered sites too (emails and cities the team added are kept) */
  say("Updating remembered site names…");
  var teamSites = S.sites; try { teamSites = await API.load("sites"); } catch(e){}   /* the latest, including sites teammates just added */
  for (var k = 0; k < teamSites.length; k++){
    var site = teamSites[k], q = site.code && newMap.get(questKey(site.code));
    if (!q) continue;
    var patch = {};
    if (q.name && site.name !== q.name) patch.name = q.name;
    if (!site.phone && q.phone) patch.phone = fmtPhone(q.phone);
    if (!site.city && q.city) patch.city = questCity(q);
    /* 1.66: fill a blank fax, and follow Quest when the saved one was Quest's old number. A fax the team typed is never replaced. */
    var qf = questFax(q), wasF = questFax(curMap.get(questKey(site.code))); if (qf && qf !== site.fax && (!site.fax || site.fax === wasF)) patch.fax = qf;
    if (Object.keys(patch).length){ patch.updated_at = new Date().toISOString(); try { await saveTolerant(function(r){ return API.update("sites", site.id, r); }, patch); } catch(e){} }
  }
  var rec;
  try { rec = await API.insert("quest_imports", { list_date: data.listDate, file_name: data.fileName, total: data.sites.length, added: first ? [] : added, removed: removed, renamed: renamed }); }
  catch(e){ if (/duplicate|unique/i.test(errMsg(e))) return { skipped: true, msg: "Someone else just uploaded this same list. Everything is already up to date." }; throw e; }
  QUEST.byCode.clear(); await questRefresh(); await questHistory();
  try { var srows = await API.load("sites"); applyTable("sites", srows); } catch(e){}
  return { skipped: false, first: first, listDate: data.listDate, total: data.sites.length, added: added, removed: removed, renamed: renamed, rec: rec };
}

/* ---------- the dialog ---------- */
function questListHTML(items, kind){
  if (!items.length) return "";
  var max = 40, more = items.length - max;
  return '<ul class="q-list">' + items.slice(0, max).map(function(x){
    if (kind === "renamed") return '<li><span class="q-code">' + esc(x.code) + '</span> ' + esc(x.from || "") + ' <span class="q-arrow">→</span> <b>' + esc(x.to) + '</b></li>';
    var onTracker = S.entries.some(function(e){ return questKey(e.site_code) === x.code; });
    return '<li><span class="q-code">' + esc(x.code) + '</span> <b>' + esc(x.name) + '</b>' + (x.city ? ' <span class="q-city">' + esc(x.city) + '</span>' : "") +
      (x.new_code ? ' <span class="q-new">New code ' + esc(x.new_code) + '</span>' : "") + (onTracker ? ' <span class="q-flag">On the tracker</span>' : "") + '</li>';
  }).join("") + (more > 0 ? '<li class="q-more">and ' + more + ' more</li>' : "") + '</ul>';
}
function questSummaryHTML(r){
  if (r.first) return '<div class="q-result"><h3>Site list imported</h3><p><b>' + r.total.toLocaleString() + '</b> Quest collection sites from the ' + fmtListDate(r.listDate) + ' list are now in the tracker. Site names, phones, faxes and cities will fill in from their codes.</p>' +
    (r.removed.length ? '<p class="q-sub">Quest also listed ' + r.removed.length + ' site' + (r.removed.length > 1 ? "s" : "") + ' as removed since their last report:</p>' + questListHTML(r.removed, "removed") : "") + '</div>';
  var n = r.added.length + r.removed.length + r.renamed.length;
  return '<div class="q-result"><h3>' + fmtListDate(r.listDate) + ' list uploaded</h3><p>' + r.total.toLocaleString() + ' sites. ' + (n ? "Here's what changed since the last list." : "Nothing changed since the last list.") + '</p>' +
    (r.added.length ? '<h4>Added (' + r.added.length + ')</h4>' + questListHTML(r.added, "added") : "") +
    (r.removed.length ? '<h4>Removed (' + r.removed.length + ')</h4>' + questListHTML(r.removed, "removed") : "") +
    (r.renamed.length ? '<h4>Renamed (' + r.renamed.length + ')</h4>' + questListHTML(r.renamed, "renamed") : "") + '</div>';
}
function questStatusHTML(){
  var L = QUEST.latest;
  if (!L) return '<div class="q-status none"><b>No site list uploaded yet.</b><span>Upload the zip from Quest’s weekly email to load every collection site code and name.</span></div>';
  var age = Math.floor((Date.now() - new Date(String(L.list_date).slice(0, 10) + "T12:00:00").getTime()) / 86400000);
  return '<div class="q-status' + (age > 8 ? " stale" : "") + '"><b>Latest list: ' + fmtListDate(L.list_date) + '</b><span>Uploaded by ' + esc(L.imported_by_name || "a teammate") + ', ' + fmtStamp(L.imported_at) + ' · ' + (L.total || 0).toLocaleString() + ' sites' +
    (age > 8 ? ". It’s " + age + " days old, so this week’s list probably hasn’t been uploaded yet." : ". If you got a newer email from Quest, upload it below; otherwise there’s nothing to do.") + '</span></div>';
}
async function openQuest(){
  openAuxHTML('<div class="sheet-head"><h2>Quest Site List</h2><button type="button" class="btn ghost" data-aux-close>Close</button></div><div id="qBody"><p class="hint">Checking the latest list…</p></div>');
  await questHistory();
  paintQuestDialog();
}
function paintQuestDialog(resultHTML){
  var b = $("#qBody"); if (!b) return;
  var hist = QUEST.history.slice(1, 6);
  b.innerHTML = questStatusHTML() +
    '<label class="q-drop" id="qDrop"><input type="file" id="qFile" accept=".zip,.xlsx" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4m0 0-4 4m4-4 4 4M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3"/></svg>' +
      '<span><b>Upload Quest’s Site List</b><small>Drop the zip from Quest’s weekly email here, or click to choose it (CollSite_Export_…_Complete.zip).</small></span></label>' +
    '<p class="q-progress" id="qProg" hidden></p>' + (resultHTML || "") +
    (hist.length ? '<details class="q-hist"><summary>Earlier uploads</summary><ul>' + hist.map(function(h){ return '<li>' + fmtListDate(h.list_date) + ' list · ' + esc(h.imported_by_name || "") + ', ' + fmtStamp(h.imported_at) + ' · ' + (h.added || []).length + ' added, ' + (h.removed || []).length + ' removed</li>'; }).join("") + '</ul></details>' : "") +
    '<p class="q-note">Quest’s list is confidential. It stays in the tracker for the team and isn’t shared anywhere else.</p>';
}
async function runQuestUpload(file){
  if (!file) return;
  var prog = $("#qProg"), drop = $("#qDrop");
  var say = function(t){ if (prog){ prog.hidden = false; prog.textContent = t; } };
  if (drop) drop.classList.add("busy");
  try {
    var r = await importQuest(file, say);
    if (r.skipped){ paintQuestDialog('<div class="q-result skipped"><h3>Already up to date</h3><p>' + esc(r.msg) + '</p></div>'); return; }
    paintQuestDialog(questSummaryHTML(r));
    toast(r.first ? "Site list imported: " + r.total.toLocaleString() + " sites" : "Site list updated: " + r.added.length + " added, " + r.removed.length + " removed");
    renderAll();
  } catch(e){
    paintQuestDialog('<div class="q-result err"><h3>Couldn’t upload that file</h3><p>' + esc(errMsg(e)) + '</p></div>');
  }
}
/* Patch 1.31 (Josh): moved from under the toolbar to below the list, so Add Entry stands out.
   Patch 1.30 (Josh): the upload box stays on the main page all the time (it used to be a note that hid once a recent
   list was in). It shows the current list, who uploaded it and when, and has its own Upload New List button and drop
   target. The safeguards are the same as in the dialog: the same or an older list is refused, naming who uploaded the
   current one. */
function paintQuestStale(){
  var el = $("#questBar"), L = QUEST.latest; if (!el) return;
  var age = L ? Math.floor((Date.now() - new Date(String(L.list_date).slice(0, 10) + "T12:00:00").getTime()) / 86400000) : null;
  el.hidden = !QUEST.loadedHist;
  el.classList.toggle("stale", !L || age > 8);
  el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z"/><circle cx="12" cy="10" r="2.3"/></svg>' +
    '<p><b>Quest site list:</b> ' + (!L ? "Not uploaded yet. Upload the zip from Quest’s weekly email to load every site code and name."
      : fmtListDate(L.list_date) + ' list, uploaded by ' + esc(L.imported_by_name || "a teammate") + ' on ' + esc(fmtStamp(L.imported_at)) + '. ' +
        (age > 8 ? "It’s " + age + " days old, so this week’s list may not be in yet." : "Up to date. Only upload when Quest sends a newer one.")) + '</p>' +
    '<span class="q-bar-btns"><label class="btn small' + (!L || age > 8 ? ' primary' : '') + '"><input type="file" id="qBarFile" accept=".zip,.xlsx" hidden>Upload New List</label>' +
    '<button type="button" class="btn small ghost" data-quest-open>Details</button></span>';
  var top = $("#questTop");
  if (top){
    var stale = !L || age > 8;
    top.hidden = !QUEST.loadedHist;
    top.classList.toggle("stale", stale);
    top.title = L ? fmtListDate(L.list_date) + " list, uploaded by " + (L.imported_by_name || "a teammate") + " on " + fmtStamp(L.imported_at) + ". Drop a new zip here to upload it." : "Upload the zip from Quest’s weekly email.";
    top.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z"/><circle cx="12" cy="10" r="2.3"/></svg>' +
      '<div class="q-top-t"><div class="l1"><b>Quest Site List</b>' + (L ? '<span class="q-date">' + fmtListDate(L.list_date) + '</span>' : '') +
        '<span class="q-tag">' + (!L ? "Not Uploaded" : age > 8 ? age + " Days Old" : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>Up to Date') + '</span></div>' +
        (L ? '<div class="l2">Uploaded by ' + esc(L.imported_by_name || "a teammate") + ', ' + esc(fmtStamp(L.imported_at)) + '</div>' : '') + '</div>' +
      '<span class="q-top-btns"><label class="q-top-btn' + (stale ? ' solid' : '') + '"><input type="file" id="qTopFile" accept=".zip,.xlsx" hidden>Upload<span class="q-up-w">&nbsp;New List</span></label>' +
      '<button type="button" class="q-top-btn plain" data-quest-open>Details</button></span>';
  }
  var mi = $("#questMenuSub"); if (mi) mi.textContent = L ? "Latest: " + fmtListDate(L.list_date) : "Not uploaded yet";
}
async function uploadFromBar(file){
  if (!file) return;
  await openQuest();
  runQuestUpload(file);
}
document.addEventListener("click", function(ev){ if (ev.target.closest("[data-quest-open]")){ var m = $("#meMenu"); if (m) m.hidden = true; openQuest(); } });
document.addEventListener("change", function(ev){ if (ev.target.id === "qFile") runQuestUpload(ev.target.files[0]); if (ev.target.id === "qBarFile" || ev.target.id === "qTopFile"){ var f = ev.target.files[0]; ev.target.value = ""; uploadFromBar(f); } });
document.addEventListener("dragover", function(ev){ var d = ev.target.closest && ev.target.closest("#qDrop, #questBar, #questTop"); if (d){ ev.preventDefault(); d.classList.add("over"); } });
document.addEventListener("dragleave", function(ev){ var d = ev.target.closest && ev.target.closest("#qDrop, #questBar, #questTop"); if (d) d.classList.remove("over"); });
document.addEventListener("drop", function(ev){ var d = ev.target.closest && ev.target.closest("#qDrop, #questBar, #questTop"); if (d){ ev.preventDefault(); d.classList.remove("over"); var f = ev.dataTransfer.files[0]; if (d.id === "questBar" || d.id === "questTop") uploadFromBar(f); else runQuestUpload(f); } });
