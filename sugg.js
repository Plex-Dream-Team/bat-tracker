/* ---------- Suggestion Box (spec v1.2, suggestion-box skill) ----------
   Ported from Task Hub Patch 1.21, which matches Steady word for word. Differences for the BAT Tracker are listed in
   HANDOFF.md: storage is Supabase (table "suggestions", private bucket "suggestion-shots"), only the admin sees
   Ask Claude to Review and Mark Done, and people can edit or remove only their own items (the admin can do any). */
var REPO_URL = (window.BAT_CONFIG && window.BAT_CONFIG.repo) || "";
var BUILD = APP_BUILD;
var PAGE_NAME = { tracker:"Tracker", suggest:"Suggestion Box" };
var BULB_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/></svg>';
var BUG_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 9V7a4 4 0 0 1 8 0v2M6 9h12v5a6 6 0 0 1-12 0zM12 9v11M6 13H2M22 13h-4M4 7l2 2M20 7l-2 2M4 19l2.5-2M20 19l-2.5-2"/></svg>';
var COPY_SVG = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';
var EYE_SVG = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
var PENCIL_SVG = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4"/></svg>';
var BLANK_IMG = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
var suggKind = lsGet("bat.sk", "idea") === "bug" ? "bug" : "idea", suggFilter = "all";
var suggAtt = { sq:[], sp:[], se:[] }, ATT_MAX = 10, sheetFrom = "tracker", sheetList = false;
var SUGG_LS = "bat.sugg";
var suggLocal = (function(){ try { var v = JSON.parse(localStorage.getItem(SUGG_LS) || "[]"); return Array.isArray(v) ? v : []; } catch(e){ return []; } })();
var suggFlushing = false;
/* Audit 3 (C1): sending doesn't wait for live updates. On a network that blocks them (the list still refreshes), the
   box used to keep every suggestion on the computer for good. A failed send just tries again every 20 seconds. */
function suggSyncOk(){ return S.loaded; }
function myId(){ return S.session && S.session.user && S.session.user.id; }
function canChange(x){ return isAdmin() || (!!x.author && x.author === myId()); }

/* rows from Supabase use done_note; the box uses doneNote, as in Steady */
function suggFromRow(r){
  return { id:r.id, kind:r.kind, text:r.text, page:r.page, created:r.created, status:r.status, images:r.images || [], expect:r.expect || "",
           device:r.device || "", edited:r.edited, doneNote:r.done_note || "", author:r.author, authorName:r.author_name || "" };
}
function suggToRow(x){
  return { id:x.id, kind:x.kind, text:x.text, page:x.page || "", created:x.created, status:x.status || "open", images:x.images || [], expect:x.expect || "", device:x.device || "" };
}

/* screenshots: private storage, shown through short-lived signed links */
var SHOT_URL = {}, shotWanted = {}, shotT = null;
var ASSETS = {
  upload: function(file, opt){
    var ext = ((opt && opt.type) || file.type || "image/png").split("/")[1] || "png";
    var path = myId() + "/" + uid("s") + "." + ext.replace(/[^a-z0-9]/gi, "");
    return API.storage.upload(path, file).then(function(){ return { id: path, url: "" }; });
  },
  delete: function(id){ return API.storage.remove([id]); }
};
function shotSrc(id){ if (SHOT_URL[id]) return SHOT_URL[id]; shotWanted[id] = 1; clearTimeout(shotT); shotT = setTimeout(fetchShots, 30); return BLANK_IMG; }
function fetchShots(){
  var ids = Object.keys(shotWanted).filter(function(id){ return !SHOT_URL[id]; }); shotWanted = {};
  if (!ids.length) return;
  API.storage.signedUrls(ids, 3600).then(function(map){
    Object.keys(map).forEach(function(k){ SHOT_URL[k] = map[k]; });
    $$("img[data-shot]").forEach(function(im){ var u = SHOT_URL[im.dataset.shot]; if (u && im.src !== u) im.src = u; });
    $$("[data-sg-img]").forEach(function(b){ var u = SHOT_URL[b.dataset.shotId]; if (u) b.dataset.sgImg = u; });
  }).catch(function(){});
}
function attImg(a){ return a.local ? esc(a.local) + '"' : esc(shotSrc(a.id)) + '" data-shot="' + esc(a.id) + '"'; }

function saveSuggLocal(){ lsSet(SUGG_LS, JSON.stringify(suggLocal)); }
function isBug(x){ return x.kind === "bug"; }
function timeOf(x){ var t = x.created ? Date.parse(x.created) : NaN; return isNaN(t) ? 0 : t; }
function allSuggs(){
  var m = new Map(); S.sugg.forEach(function(v, k){ m.set(k, v); });
  suggLocal.forEach(function(x){ if (!m.has(x.id)) m.set(x.id, Object.assign({}, x, { _local:true })); });
  return Array.from(m.values()).sort(function(a, b){ return timeOf(b) - timeOf(a); });
}
function openSuggs(){ return allSuggs().filter(function(x){ return x.status !== "done"; }); }
function flushSuggs(){
  if (!suggSyncOk() || suggFlushing || !suggLocal.length) return;
  suggFlushing = true;
  var list = suggLocal.slice();
  (function next(i){
    if (i >= list.length){ suggFlushing = false; reloadSuggs(); return; }
    var x = list[i];
    API.upsert("suggestions", suggToRow(x), "id").then(function(){
      suggLocal = suggLocal.filter(function(y){ return y.id !== x.id; }); saveSuggLocal(); next(i + 1);
    }, function(){ suggFlushing = false; suggChanged(); });
  })(0);
}
function reloadSuggs(){ return API.load("suggestions").then(function(rows){ applyTable("suggestions", rows); suggChanged(); }).catch(function(){ suggChanged(); }); }
setInterval(function(){ if (suggLocal.length) flushSuggs(); }, 20000);
window.addEventListener("online", function(){ flushSuggs(); });
function addSugg(text, kind, page, extra){
  var sid = uid("s");
  suggLocal.push(Object.assign({ id: sid, kind: kind, text: text, page: page, created: new Date().toISOString(), status:"open", author: myId(), authorName: (S.me && S.me.display_name) || "" }, extra || {}));
  saveSuggLocal(); suggChanged(); flushSuggs();
}
function delSugg(id){
  var it = allSuggs().find(function(y){ return y.id === id; });
  if (it) (it.images || []).forEach(function(im){ if (im.id) ASSETS.delete(im.id).catch(function(){}); });
  suggLocal = suggLocal.filter(function(y){ return y.id !== id; }); saveSuggLocal();
  if (S.sugg.has(id)){ S.sugg.delete(id); API.remove("suggestions", id).catch(function(e){ toast("Couldn't remove it. " + errMsg(e)); reloadSuggs(); }); }
  suggChanged();
}
function devInfo(){
  var w = window.innerWidth, h = window.innerHeight, ua = navigator.userAgent || "", coarse = window.matchMedia && matchMedia("(pointer:coarse)").matches;
  var os = /iPhone|iPad|iPod/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "";
  var kind = w < 600 ? "Phone" : w < 1000 ? "Tablet" : "Computer";
  return kind + (os ? " · " + os : "") + (coarse ? " · touch" : "") + " · " + w + "×" + h + " · build " + BUILD;
}
function pageLabel(k){ return PAGE_NAME[k] || "the app"; }
function whereLabel(x){ return pageLabel(x.page) + (x.authorName ? " · " + x.authorName : ""); }
function suggForm(p, from){
  var bug = suggKind === "bug";
  return '<div class="sgmode" role="tablist" aria-label="What kind of feedback?">' +
      '<button type="button" role="tab" data-sm="idea" aria-selected="' + !bug + '">' + BULB_SVG + '<span>Suggestion</span></button>' +
      '<button type="button" role="tab" data-sm="bug" aria-selected="' + bug + '">' + BUG_SVG + '<span>Bug Report</span></button></div>' +
    '<div class="sg-pane" data-pane="idea"' + (bug ? " hidden" : "") + '>' +
      '<label class="lbl" for="' + p + '-text">What would make it better?</label>' +
      '<textarea id="' + p + '-text" rows="4" placeholder="Let me filter to just the entries I touched"></textarea></div>' +
    '<div class="sg-pane" data-pane="bug"' + (bug ? "" : " hidden") + '>' +
      '<label class="lbl" for="' + p + '-bug">What went wrong?</label>' +
      '<textarea id="' + p + '-bug" rows="3" placeholder="I added a note and it didn’t show my name"></textarea>' +
      '<label class="lbl" for="' + p + '-exp">What did you expect? <span class="opt">Optional</span></label>' +
      '<input type="text" id="' + p + '-exp" maxlength="300" placeholder="My name and the time on the note">' +
      '<p class="sg-dev">' + BUG_SVG + '<span>Sent along automatically: the ' + esc(pageLabel(from)) + ' page, ' + esc(devInfo()) + '</span></p></div>' +
    attBoxHTML(p);
}
function attBoxHTML(p){
  return '<div class="sg-att" data-att data-p="' + p + '">' +
      '<div class="sg-att-h"><span class="lbl">Screenshots <span class="opt">Optional</span></span><span class="sg-att-n">' + (suggAtt[p].length ? suggAtt[p].length + " of " + ATT_MAX : "") + '</span></div>' +
      '<div class="sg-thumbs">' + attThumbs(p) + '</div>' +
      '<button type="button" class="btn small" data-att-paste>' + COPY_SVG + 'Paste a Screenshot</button>' +
      '<div class="sg-pz" contenteditable="true" data-att-pz hidden data-ph="' + (isTouch() ? "Press and hold, then tap Paste" : "Press Ctrl+V (⌘V on a Mac) to paste here") + '" aria-label="Paste area. Press and hold, then tap Paste."></div>' +
      '<p class="sg-att-tip">Add screenshots with the button, or paste or drag them in.</p>' +
      '<div class="sg-drop" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg><span>Drop to attach</span></div>' +
    '</div>';
}
function attThumbs(p){
  var list = suggAtt[p];
  return list.map(function(a, i){
    return '<div class="sg-th ' + a.status + '"><img src="' + attImg(a) + ' alt="Screenshot ' + (i + 1) + '"><button type="button" class="sg-th-x" data-att-rm="' + i + '" aria-label="Remove screenshot ' + (i + 1) + '">×</button>' +
      (a.status === "up" ? '<span class="sg-spin" aria-label="Uploading"></span>' : "") + (a.status === "err" ? '<span class="sg-err">Didn’t upload</span>' : "") + '</div>';
  }).join("") + (list.length < ATT_MAX ? '<label class="sg-th sg-th-add"><input type="file" accept="image/*" multiple class="sr" data-att-input><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h3l2-3h6l2 3h3v13H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"/></svg><span>Add</span></label>' : "");
}
function paintAtt(p){
  $$('[data-att][data-p="' + p + '"]').forEach(function(box){ $(".sg-thumbs", box).innerHTML = attThumbs(p); $(".sg-att-n", box).textContent = suggAtt[p].length ? suggAtt[p].length + " of " + ATT_MAX : ""; });
}
function addAttFiles(p, files){
  var imgs = Array.prototype.filter.call(files, function(f){ return f && /^image\//.test(f.type); });
  if (!imgs.length){ toast("Only images can be attached here"); return; }
  var room = ATT_MAX - suggAtt[p].length;
  if (imgs.length > room) toast("Up to " + ATT_MAX + " screenshots per item");
  imgs.slice(0, Math.max(0, room)).forEach(function(f){
    if (f.size > 20 * 1048576){ toast("That image is over 20 MB"); return; }
    var type = /^image\/(png|jpeg|gif|webp)$/.test(f.type) ? f.type : "image/png";
    var a = { status:"up", local: URL.createObjectURL(f), id:null, url:null };
    a.p = ASSETS.upload(f, { type:type }).then(function(r){ a.id = r.id; a.url = r.url; a.status = "done"; }).catch(function(){ a.status = "err"; }).finally(function(){ paintAtt(p); if (p !== "se") saveDraft(p); });
    suggAtt[p].push(a);
  });
  paintAtt(p);
}
function attPaste(p, btn){
  if (suggAtt[p].length >= ATT_MAX){ toast("Up to " + ATT_MAX + " screenshots per item"); return; }
  var box = btn.closest("[data-att]"), pz = box && $("[data-att-pz]", box);
  function fallback(){ if (pz){ pz.hidden = false; pz.focus(); } }
  if (navigator.clipboard && navigator.clipboard.read){
    navigator.clipboard.read().then(function(items){
      var files = [], jobs = [];
      items.forEach(function(it){ var t = it.types.find(function(x){ return /^image\//.test(x); }); if (t) jobs.push(it.getType(t).then(function(b){ files.push(new File([b], "screenshot." + (t.split("/")[1] || "png"), { type:t })); })); });
      return Promise.all(jobs).then(function(){ if (files.length) addAttFiles(p, files); else toast("No screenshot on your clipboard. Copy one first, then paste."); });
    }).catch(fallback);
  } else fallback();
}
function activeAtt(){
  var pick = function(scope, p){ var b = scope && scope.querySelector('[data-att][data-p="' + p + '"]'); return b && !b.hidden ? { p:p, box:b } : null; };
  if ($("#sugDialog").open){ var d = $("#sugDialog"); return (SEDIT && SEDIT.where === "sheet" && pick(d, "se")) || pick(d, "sq"); }
  if (location.hash === "#suggest"){ var v = $("#suggestView"); return (SEDIT && SEDIT.where === "page" && pick(v, "se")) || pick(v, "sp"); }
  return null;
}
function saveLabel(){ return suggKind === "bug" ? "Send Bug Report" : "Add Suggestion"; }
function modeClick(root, p, b){
  suggKind = b.dataset.sm; lsSet("bat.sk", suggKind);
  $$("[data-sm]", root).forEach(function(x){ x.setAttribute("aria-selected", String(x === b)); });
  $$(".sg-pane", root).forEach(function(x){ x.hidden = x.dataset.pane !== suggKind; });
  var sv = $("[data-sg-save]", root); if (sv) sv.textContent = saveLabel();
  var fr = $(".sg-from", root); if (fr) fr.hidden = suggKind === "bug";
  saveDraft(p);
  if (!isTouch()){ var f = $(suggKind === "bug" ? "#" + p + "-bug" : "#" + p + "-text", root); if (f) f.focus(); }
}
function suggSubmit(root, p, page){
  var bug = suggKind === "bug", t = $(bug ? "#" + p + "-bug" : "#" + p + "-text", root), v = t.value.trim();
  if (!v){ t.focus(); return Promise.resolve(false); }
  var att = suggAtt[p], sv = $("[data-sg-save]", root);
  var wait = att.some(function(a){ return a.status === "up"; }) ? (sv && (sv.disabled = true, sv.textContent = "Uploading…"), Promise.all(att.map(function(a){ return a.p; }))) : Promise.resolve();
  return wait.then(function(){
    if (sv){ sv.disabled = false; sv.textContent = saveLabel(); }
    var images = att.filter(function(a){ return a.status === "done"; }).map(function(a){ return { id:a.id, url:"" }; });
    var failed = att.filter(function(a){ return a.status === "err"; }).length;
    var extra = images.length ? { images:images } : {};
    if (bug){ var ex = $("#" + p + "-exp", root); extra.expect = ex.value.trim().slice(0, 300); extra.device = devInfo(); ex.value = ""; }
    t.value = "";
    att.forEach(function(a){ if (a.local) URL.revokeObjectURL(a.local); }); suggAtt[p] = []; paintAtt(p);
    clearTimeout(draftT); dropDraft(curDraft[p], false); curDraft[p] = null;
    addSugg(v.slice(0, 20000), bug ? "bug" : "idea", page, extra);
    ["text", "bug", "exp"].forEach(function(k){ var el = document.getElementById(p + "-" + k); if (el) el.value = ""; });
    if (document.activeElement && document.activeElement.blur && document.activeElement.closest && document.activeElement.closest("[data-sroot]") && /TEXTAREA|INPUT/.test(document.activeElement.tagName)) document.activeElement.blur();
    renderDrafts();
    var msg = failed ? "Saved, but " + failed + " screenshot" + (failed > 1 ? "s" : "") + " didn’t upload." : bug ? "Bug reported. Thanks for catching it." : "Added to the suggestion box";
    if (p === "sq") showSqSent(msg, bug, failed); else toast(msg);
    return true;
  });
}
function fmtWhen(ms){ var d = new Date(ms || 0), h = d.getHours(); return MONTHS[d.getMonth()] + " " + d.getDate() + ", " + ((h % 12) || 12) + ":" + pad(d.getMinutes()) + (h < 12 ? " am" : " pm"); }
var SEDIT = null;
function suggEditRow(x){
  var e = SEDIT, bug = e.kind === "bug";
  return '<div class="sg editing"><span class="sgtag ' + (bug ? "bug" : "idea") + '">Editing</span><div class="meta sg-editor" data-sroot-edit>' +
    '<div class="sgmode" role="tablist" aria-label="Type"><button type="button" role="tab" data-edit-kind="idea" aria-selected="' + !bug + '">' + BULB_SVG + '<span>Suggestion</span></button><button type="button" role="tab" data-edit-kind="bug" aria-selected="' + bug + '">' + BUG_SVG + '<span>Bug Report</span></button></div>' +
    '<label class="lbl" for="sge-text">' + (bug ? "What went wrong?" : "What would make it better?") + '</label><textarea id="sge-text" rows="4">' + esc(e.text) + '</textarea>' +
    (bug ? '<label class="lbl" for="sge-exp">What did you expect? <span class="opt">Optional</span></label><input type="text" id="sge-exp" maxlength="300" value="' + esc(e.expect || "") + '">' : "") +
    attBoxHTML("se") +
    '<div class="row-btns"><button type="button" class="btn primary" data-edit-save>Save Changes</button><button type="button" class="btn ghost" data-edit-cancel>Cancel</button>' + kbdHint("save") + '</div>' +
  '</div><span></span></div>';
}
function rerenderBox(){ renderSuggestPage(); renderSheetOpen(); }
function startEdit(id, where){
  var x = allSuggs().find(function(y){ return y.id === id; }); if (!x || x.status === "done" || !canChange(x)) return;
  if (SEDIT) cancelEdit(true);
  SEDIT = { id:id, kind: isBug(x) ? "bug" : "idea", text: x.text || "", expect: x.expect || "", where: where, orig: (x.images || []).map(function(im){ return im.id; }) };
  suggAtt.se = (x.images || []).map(function(im){ return { status:"done", id:im.id, url:"", local:null, existing:true }; });
  rerenderBox();
  var ta = document.getElementById("sge-text");
  if (ta && !isTouch()){ ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
  else if (ta) ta.closest(".sg").scrollIntoView({ block:"nearest", behavior:"smooth" });
}
function cancelEdit(quiet){
  suggAtt.se.forEach(function(a){ if (!a.existing && a.id) ASSETS.delete(a.id).catch(function(){}); if (a.local) URL.revokeObjectURL(a.local); });
  suggAtt.se = []; SEDIT = null;
  if (!quiet) rerenderBox();
}
function saveEdit(){
  if (!SEDIT) return;
  var e = SEDIT, ta = document.getElementById("sge-text"), ex = document.getElementById("sge-exp");
  if (ta) e.text = ta.value; if (ex) e.expect = ex.value;
  var text = e.text.trim(); if (!text){ if (ta) ta.focus(); toast("The entry can't be empty. Use Remove to delete it."); return; }
  if (suggAtt.se.some(function(a){ return a.status === "up"; })){
    var sb = $("[data-edit-save]"); if (sb){ sb.disabled = true; sb.textContent = "Uploading…"; }
    Promise.all(suggAtt.se.map(function(a){ return a.p; })).then(function(){ if (SEDIT === e) saveEdit(); });
    return;
  }
  var images = suggAtt.se.filter(function(a){ return a.status === "done"; }).map(function(a){ return { id:a.id, url:"" }; });
  var failed = suggAtt.se.filter(function(a){ return a.status === "err"; }).length;
  var data = { text: text.slice(0, 20000), kind: e.kind, expect: e.kind === "bug" ? e.expect.trim().slice(0, 300) : "", images: images, edited: new Date().toISOString() };
  var gone = e.orig.filter(function(id){ return !images.some(function(im){ return im.id === id; }); });
  var li = suggLocal.findIndex(function(y){ return y.id === e.id; });
  if (li !== -1){ suggLocal[li] = Object.assign({}, suggLocal[li], data); saveSuggLocal(); flushSuggs(); }
  if (S.sugg.has(e.id)){ S.sugg.set(e.id, Object.assign({}, S.sugg.get(e.id), data)); API.update("suggestions", e.id, data).catch(function(err){ toast("Couldn't save. " + errMsg(err)); reloadSuggs(); }); }
  gone.forEach(function(id){ ASSETS.delete(id).catch(function(){}); });
  suggAtt.se.forEach(function(a){ if (a.local) URL.revokeObjectURL(a.local); });
  suggAtt.se = []; SEDIT = null; rerenderBox();
  toast(failed ? "Changes saved, but " + failed + " screenshot" + (failed > 1 ? "s" : "") + " didn’t upload." : "Changes saved");
}
function suggRow(x, where){
  where = where || "page";
  if (SEDIT && SEDIT.id === x.id && SEDIT.where === where) return suggEditRow(x);
  var bug = isBug(x), done = x.status === "done", note = x.doneNote, mine = canChange(x);
  return '<div class="sg' + (done ? " done" : "") + '"><span class="sgtag ' + (done ? "done" : bug ? "bug" : "idea") + '">' + (done ? "Done" : bug ? "Bug" : "Idea") + '</span>' +
    '<div class="meta"><p class="txt">' + esc(x.text) + '</p>' +
      (x.expect ? '<p class="sg-exp"><span>Expected:</span> ' + esc(x.expect) + '</p>' : "") +
      ((x.images || []).length ? '<div class="sg-imgs">' + x.images.map(function(im, i){ var src = shotSrc(im.id); return '<button type="button" class="sg-img" data-sg-img="' + esc(src) + '" data-shot-id="' + esc(im.id) + '" aria-label="View screenshot ' + (i + 1) + '"><img src="' + esc(src) + '" data-shot="' + esc(im.id) + '" alt="" loading="lazy"></button>'; }).join("") + '</div>' : "") +
      '<p class="s">' + esc(fmtWhen(timeOf(x))) + ' · from ' + esc(whereLabel(x)) + (x._local ? " · waiting to sync" : "") + '</p>' +
      (x.device ? '<p class="s">' + esc(x.device) + '</p>' : "") +
      (note ? '<p class="done-note">Claude: ' + esc(note) + '</p>' : "") +
    '</div><div class="sg-acts">' +
      (!done && isAdmin() && !x._local ? '<button type="button" class="sg-edit-btn" data-sg-done="' + esc(x.id) + '">Mark Done</button>' : "") +
      (!done && mine ? '<button type="button" class="sg-edit-btn" data-sg-edit="' + esc(x.id) + '" data-where="' + where + '">Edit</button>' : "") +
      (mine ? '<button type="button" class="sg-x" data-sg-del="' + esc(x.id) + '" aria-label="Remove">×</button>' : "") +
    '</div></div>';
}
function reviewText(){
  var open = openSuggs(), b = open.filter(isBug).length, i = open.length - b;
  return "Check the BAT Tracker suggestion box and work through the open items (" + [i ? i + " suggestion" + (i > 1 ? "s" : "") : "", b ? b + " bug" + (b > 1 ? "s" : "") : ""].filter(Boolean).join(", ") + "). Mark each one done when it's fixed. Start by reading HANDOFF.md in the repo.\n" + REPO_URL + "\n\n" +
    open.map(function(x, n){ return (n + 1) + ". [" + (isBug(x) ? "Bug" : "Idea") + ", " + whereLabel(x) + ", id " + x.id + "] " + x.text + (x.expect ? " (Expected: " + x.expect + ")" : "") + (x.device ? " (" + x.device + ")" : "") + ((x.images || []).length ? " (" + x.images.length + " screenshot" + (x.images.length > 1 ? "s" : "") + ", attached to this chat if they matter)" : ""); }).join("\n") +
    "\n\nClaude can't mark items done in this app directly. When you're finished, give me one line per item in this form so I can paste them into Paste Done Notes:\ndone <id>: <what changed, in plain words>";
}
function openAux(html){ var d = $("#auxDialog"); d.classList.remove("wide"); $("#auxBody").innerHTML = html; if (!d.open){ if (d.showModal) d.showModal(); else d.setAttribute("open", ""); } return d; }
function closeAux(){ var d = $("#auxDialog"); if (d.open) d.close ? d.close() : d.removeAttribute("open"); }
function suggReview(){
  if (!isAdmin()) return;
  var t = reviewText();
  var p = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t) : Promise.reject();
  p.then(function(){ toast("Copied. Paste it into your chat with Claude."); }, function(){
    openAux('<div class="sheet-head"><h2>Ask Claude to Review</h2><button type="button" class="btn ghost" data-aux-close>Close</button></div><p class="hint">Copy this and paste it into your chat with Claude.</p><label class="sr" for="rvText">Review request</label><textarea id="rvText" class="copy-ta" readonly>' + esc(t) + '</textarea><div class="row-btns"><button type="button" class="btn primary" id="rvCopy">Copy</button></div>');
    var ta = $("#rvText"); ta.focus(); ta.select();
  });
}
/* Admin only: Claude's "done <id>: note" lines mark items done with Claude's note */
function openDoneNotes(){
  openAux('<div class="sheet-head"><h2>Paste Done Notes</h2><button type="button" class="btn ghost" data-aux-close>Close</button></div><p class="hint">Paste the lines Claude gave you. Each "done id: note" line marks that item done.</p><label class="sr" for="dnText">Done notes</label><textarea id="dnText" class="copy-ta" placeholder="done s123abc: Notes now wrap in the table"></textarea><p class="f-err" id="dnErr" hidden></p><div class="row-btns"><button type="button" class="btn primary" id="dnApply">Mark Them Done</button></div>');
  setTimeout(function(){ $("#dnText").focus(); }, 50);
}
async function applyDoneNotes(){
  var txt = $("#dnText").value, re = /^\s*done\s+([A-Za-z0-9_\-]+)\s*:\s*(.+)$/gim, m, jobs = [], miss = [];
  while ((m = re.exec(txt))){ var id = m[1], note = m[2].trim(); if (S.sugg.has(id)) jobs.push([id, note]); else miss.push(id); }
  if (!jobs.length){ var er = $("#dnErr"); er.textContent = miss.length ? "None of those ids are in the box: " + miss.join(", ") : "No \"done id: note\" lines found."; er.hidden = false; return; }
  try {
    for (var i = 0; i < jobs.length; i++) await API.update("suggestions", jobs[i][0], { status: "done", done_note: jobs[i][1].slice(0, 2000) });
    closeAux(); await reloadSuggs();
    toast(jobs.length + " marked done" + (miss.length ? ". " + miss.length + " id" + (miss.length > 1 ? "s weren't" : " wasn't") + " found." : ""));
  } catch(e){ var er2 = $("#dnErr"); er2.textContent = errMsg(e); er2.hidden = false; }
}
function openMarkDone(id){
  var x = S.sugg.get(id); if (!x) return;
  openAux('<div class="sheet-head"><h2>Mark Done</h2><button type="button" class="btn ghost" data-aux-close>Close</button></div><p class="hint">' + esc(x.text.length > 160 ? x.text.slice(0, 157) + "…" : x.text) + '</p><label class="lbl" for="mdNote">What changed <span class="opt">Optional</span></label><textarea id="mdNote" rows="3"></textarea><div class="row-btns"><button type="button" class="btn primary" id="mdSave" data-id="' + esc(id) + '">Mark Done</button></div>');
  setTimeout(function(){ $("#mdNote").focus(); }, 50);
}
function reviewLabel(n, short){ return short ? '<span>Ask Claude<span class="sq-wide"> to Review</span></span>' : "Ask Claude to Review " + n + " Open"; }
function suggBar(){
  var n = openSuggs().length; if (!n){ sheetList = false; return ""; }
  return '<div class="rev-bar sg-rev-bar">' +
    '<button type="button" class="btn small ghost" data-sheet-list aria-expanded="' + sheetList + '" aria-controls="sqOpen">' + (isAdmin() ? PENCIL_SVG : EYE_SVG) + (sheetList ? "Hide Open" : isAdmin() ? "Edit Open" : "View Open") + '</button>' +
    (isAdmin() ? '<button type="button" class="btn small" data-sg-review>' + COPY_SVG + reviewLabel(n, true) + '</button>' : "") + '</div>';
}
function sheetOpenHTML(){
  var open = openSuggs(); if (!sheetList || !open.length) return "";
  return open.map(function(x){ return suggRow(x, "sheet"); }).join("");
}
function renderSheetOpen(){
  if (!$("#sugDialog").open) return;
  var bar = $("#sqBar"), box = $("#sqOpen"); if (!bar || !box) return;
  var a = document.activeElement, fid = a && (a.id === "sge-text" || a.id === "sge-exp") && box.contains(a) ? a.id : null, ss = fid ? a.selectionStart : 0, se = fid ? a.selectionEnd : 0;
  bar.innerHTML = suggBar();
  box.hidden = !sheetList; box.innerHTML = sheetOpenHTML();
  if (fid){ var el = document.getElementById(fid); if (el){ el.focus(); try { el.setSelectionRange(ss, se); } catch(e){} } }
}

/* drafts: anything typed (and its screenshots) autosaves as a draft on this device */
var DRAFTS_KEY = "bat.drafts", draftT = null, curDraft = { sq:null, sp:null };
var drafts = (function(){ try { var v = JSON.parse(localStorage.getItem(DRAFTS_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch(e){ return []; } })();
function saveDrafts(){ lsSet(DRAFTS_KEY, JSON.stringify(drafts)); }
function formVals(p){
  var g = function(k){ var el = document.getElementById(p + "-" + k); return el ? el.value : ""; };
  return { text: g("text"), bug: g("bug"), exp: g("exp"), images: suggAtt[p].filter(function(a){ return a.status === "done"; }).map(function(a){ return { id:a.id, url:"" }; }) };
}
function saveDraft(p){
  if (p !== "sq" && p !== "sp") return false;
  if (!document.getElementById(p + "-text")) return false;
  var v = formVals(p), i = drafts.findIndex(function(d){ return d.id === curDraft[p]; });
  if (!v.text.trim() && !v.bug.trim() && !v.exp.trim() && !v.images.length){
    if (i !== -1){ drafts.splice(i, 1); saveDrafts(); }
    curDraft[p] = null; renderDrafts(); return false;
  }
  var d = { id: curDraft[p] || uid("d"), kind: suggKind, text: v.text, bug: v.bug, exp: v.exp, images: v.images, page: p === "sq" ? sheetFrom : "suggest", updated: Date.now() };
  if (i !== -1) drafts[i] = d; else drafts.unshift(d);
  curDraft[p] = d.id; saveDrafts(); renderDrafts(); return true;
}
function dropDraft(id, deleteImages){
  var d = drafts.find(function(x){ return x.id === id; }); if (!d) return;
  if (deleteImages) (d.images || []).forEach(function(im){ if (im.id) ASSETS.delete(im.id).catch(function(){}); });
  drafts = drafts.filter(function(x){ return x.id !== id; }); saveDrafts();
}
function clearForm(p){
  ["text", "bug", "exp"].forEach(function(k){ var el = document.getElementById(p + "-" + k); if (el) el.value = ""; });
  suggAtt[p].forEach(function(a){ if (a.local) URL.revokeObjectURL(a.local); });
  suggAtt[p] = []; curDraft[p] = null; paintAtt(p);
}
function setKindUI(root){
  $$("[data-sm]", root).forEach(function(x){ x.setAttribute("aria-selected", String(x.dataset.sm === suggKind)); });
  $$(".sg-pane", root).forEach(function(x){ x.hidden = x.dataset.pane !== suggKind; });
  var sv = $("[data-sg-save]", root); if (sv) sv.textContent = saveLabel();
  var fr = $(".sg-from", root); if (fr) fr.hidden = suggKind === "bug";
}
function resumeDraft(p, id){
  var d = drafts.find(function(x){ return x.id === id; }); if (!d) return;
  clearTimeout(draftT); saveDraft(p);
  var other = p === "sq" ? "sp" : "sq"; if (curDraft[other] === id) clearForm(other);
  clearForm(p);
  suggKind = d.kind === "bug" ? "bug" : "idea"; lsSet("bat.sk", suggKind);
  var root = $('[data-sroot="' + p + '"]'); if (root) setKindUI(root);
  [["text", d.text], ["bug", d.bug], ["exp", d.exp]].forEach(function(f){ var el = document.getElementById(p + "-" + f[0]); if (el) el.value = f[1] || ""; });
  suggAtt[p] = (d.images || []).map(function(im){ return { status:"done", id:im.id, url:"", local:null }; });
  curDraft[p] = id; paintAtt(p); renderDrafts();
  toast("Draft back in the form");
}
function draftsHTML(p){
  var list = drafts.filter(function(d){ return d.id !== curDraft[p]; });
  if (!list.length) return "";
  return '<div class="drafts"><h3 class="drafts-h">Drafts <span>' + list.length + '</span></h3>' + list.map(function(d){
    var bug = d.kind === "bug", txt = (bug ? d.bug || d.exp : d.text) || d.text || d.bug || d.exp || "", n = (d.images || []).length;
    var snip = txt.replace(/\s+/g, " ").trim(); if (snip.length > 110) snip = snip.slice(0, 108).replace(/\s+\S*$/, "") + "…";
    return '<div class="dr"><span class="sgtag ' + (bug ? "bug" : "idea") + '">' + (bug ? "Bug" : "Idea") + '</span>' +
      '<div class="dr-m"><p class="dr-t">' + (snip ? esc(snip) : '<em>Screenshots only</em>') + '</p><p class="s">Saved ' + esc(fmtWhen(d.updated)) + (n ? " · " + n + " screenshot" + (n > 1 ? "s" : "") : "") + '</p></div>' +
      '<div class="dr-b"><button type="button" class="btn small" data-draft-resume="' + esc(d.id) + '">Resume</button><button type="button" class="sg-x" data-draft-del="' + esc(d.id) + '" aria-label="Delete draft">×</button></div></div>';
  }).join("") + '</div>';
}
function renderDrafts(){ $$("[data-drafts]").forEach(function(box){ box.innerHTML = draftsHTML(box.dataset.drafts); }); }
var IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
function kbdHint(verb){ return '<span class="kbd-hint">or press ' + (IS_MAC ? "⌘" : "Ctrl") + '+Enter to ' + verb + '</span>'; }
function openSuggSheet(){
  sheetFrom = location.hash === "#suggest" ? "suggest" : "tracker";
  var d = $("#sugDialog");
  $("#sugSheet").innerHTML = '<div class="sheet-in" data-sroot="sq">' +
    '<div class="sheet-head"><h2 id="sugTitle">Suggestion Box</h2><button type="button" class="btn ghost" data-sheet-close>Close</button></div>' +
    '<div id="sqBar">' + suggBar() + '</div>' +
    '<div id="sqOpen" class="sq-open"' + (sheetList ? "" : " hidden") + '>' + sheetOpenHTML() + '</div>' +
    '<div id="sqSent" class="sq-sent" hidden aria-live="polite"></div><div id="sqForm">' +
    '<div data-drafts="sq"></div>' +
    '<p class="hint">' + (isAdmin() ? "Jot it down now. Have Claude review the box whenever you’re ready." : "Jot it down now. The Admin will see it and will send it to Claude.") + '</p>' +
    suggForm("sq", sheetFrom) +
    '<p class="hint sg-from"' + (suggKind === "bug" ? " hidden" : "") + '>Noted from: ' + esc(pageLabel(sheetFrom)) + '</p>' +
    '<div class="row-btns"><button type="button" class="btn primary" data-sg-save>' + saveLabel() + '</button><a class="btn ghost" href="#suggest" data-sheet-close>See Everything in the Box</a>' + kbdHint("add") + '</div></div>' +
  '</div>';
  clearForm("sq"); renderDrafts();
  if (d.showModal) d.showModal(); else d.setAttribute("open", "");
  if (!isTouch()) setTimeout(function(){ var t = $(suggKind === "bug" ? "#sq-bug" : "#sq-text"); if (t) t.focus(); }, 50);
}
/* Patch 1.12 (Josh): after sending from the sheet, the form steps aside for a confirmation, instead of a toast over an
   empty form. Patch 1.44: same wording and look as Steady's (spec v1.3), with Submit Another and Close. */
function showSqSent(msg, bug, failed){
  var box = $("#sqSent"), form = $("#sqForm"); if (!box || !form){ toast(msg); return; }
  box.innerHTML = '<div class="sq-sent-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>' +
    '<p class="sq-sent-msg">' + (bug ? "Bug reported. Thanks for catching it." : "Added to the suggestion box") + '</p>' +
    (failed ? '<p class="sq-sent-warn">' + failed + ' screenshot' + (failed > 1 ? "s" : "") + ' didn’t upload.</p>' : '') +
    '<p class="hint sq-sent-sub">It’s in the box for Claude’s next review.</p>' +
    '<div class="row-btns sq-sent-btns"><button type="button" class="btn primary" data-sq-again>Submit Another</button><button type="button" class="btn ghost" data-sheet-close>Close</button></div>';
  form.hidden = true; box.hidden = false; $("#sugDialog").scrollTop = 0;
  if (!isTouch()) setTimeout(function(){ var a = $("[data-sq-again]"); if (a) a.focus(); }, 30);
}
function sqAgain(){
  var box = $("#sqSent"), form = $("#sqForm"); if (!box || !form) return;
  box.hidden = true; box.innerHTML = ""; form.hidden = false;
  var t = $(suggKind === "bug" ? "#sq-bug" : "#sq-text"); if (t) t.focus();
}
/* Patch 1.44 (Josh, from Steady): a click outside the sheet, or Escape, shakes the Close button instead of closing it. */
function sqNudge(){
  var d = $("#sugDialog"), c = $(".sheet-head [data-sheet-close]", d); if (!c) return;
  if (c.getBoundingClientRect().top < d.getBoundingClientRect().top) d.scrollTop = 0;
  c.classList.remove("sq-nudge"); void c.offsetWidth; c.classList.add("sq-nudge");
  clearTimeout(c._sqN); c._sqN = setTimeout(function(){ c.classList.remove("sq-nudge"); }, 700);
}
function closeSuggSheet(){ var d = $("#sugDialog"); if (d.open) d.close ? d.close() : d.removeAttribute("open"); }
function renderSuggestPage(){
  var root = $("#suggestView"); if (root.hidden) return;
  var all_ = allSuggs(), match = function(x){ return suggFilter === "all" || (suggFilter === "bug") === isBug(x); };
  var list = all_.filter(match), open = list.filter(function(x){ return x.status !== "done"; }), done = list.filter(function(x){ return x.status === "done"; });
  var nB = all_.filter(function(x){ return isBug(x) && x.status !== "done"; }).length, nI = all_.filter(function(x){ return !isBug(x) && x.status !== "done"; }).length;
  var FIDS = ["sp-text","sp-bug","sp-exp","sge-text","sge-exp"];
  var act = document.activeElement, fid = act && FIDS.indexOf(act.id) !== -1 ? act.id : null, keep = {}, firstRender = !document.getElementById("sp-text");
  ["sp-text","sp-bug","sp-exp"].forEach(function(id){ var el = document.getElementById(id); if (el) keep[id] = el.value; });
  var nOpen = nB + nI;
  root.innerHTML = '<div class="sv" data-sroot="sp">' +
    '<div class="sv-top"><a class="sv-back" href="#">← Back to Tracker</a><h2>Suggestion Box</h2><p class="hint" style="max-width:60ch">Ideas and bug reports, jotted down when you notice them. ' + (isAdmin() ? "When you’re ready, have Claude review the open ones." : "The Admin sends the open ones to Claude. You can edit or remove the ones you added.") + '</p>' +
      (isAdmin() ? '<div class="row-btns">' + (nOpen ? '<button type="button" class="btn" data-sg-review>' + COPY_SVG + reviewLabel(nOpen, false) + '</button>' : "") + (nOpen ? '<button type="button" class="btn ghost" data-sg-donenotes>Paste Done Notes</button>' : "") + '</div>' : "") + '</div>' +
    '<section class="card"><div class="card-in"><div data-drafts="sp"></div>' + suggForm("sp", "suggest") + '<div class="row-btns"><button type="button" class="btn primary" data-sg-save>' + saveLabel() + '</button>' + kbdHint("add") + '</div></div></section>' +
    '<nav class="sgfilter" aria-label="Show">' + [["all", "All · " + (nI + nB)], ["idea", "Ideas · " + nI], ["bug", "Bugs · " + nB]].map(function(f){ return '<button type="button" data-sg-filter="' + f[0] + '" aria-pressed="' + (suggFilter === f[0]) + '">' + f[1] + '</button>'; }).join("") + '</nav>' +
    '<section class="card"><div class="card-in"><h3 class="sec-h">Open · ' + open.length + '</h3><div>' + (open.length ? open.map(function(x){ return suggRow(x, "page"); }).join("") : '<p class="empty-s">' + (suggFilter === "bug" ? "No open bugs." : suggFilter === "idea" ? "No open ideas." : "Nothing open. Anything you add shows up here.") + '</p>') + '</div></div></section>' +
    (done.length ? '<section class="card"><div class="card-in"><h3 class="sec-h">Done · ' + done.length + '</h3><div>' + done.map(function(x){ return suggRow(x, "page"); }).join("") + '</div></div></section>' : "") +
    (!suggSyncOk() ? '<p class="sync-note">Sync isn’t connected right now, so new entries wait on this device until it is. Claude can only see ones that have synced.</p>' : "") +
  '</div>';
  Object.keys(keep).forEach(function(id){ var el = document.getElementById(id); if (el && keep[id]) el.value = keep[id]; });
  if (firstRender){ clearForm("sp"); } else paintAtt("sp");
  renderDrafts();
  if (fid){ var el = document.getElementById(fid); if (el){ el.focus(); try { el.setSelectionRange(el.value.length, el.value.length); } catch(e){} } }
}
function suggChanged(){
  var n = openSuggs().length;
  $$("[data-sug-badge]").forEach(function(b){ b.textContent = n > 99 ? "99+" : n ? n : ""; });
  var l = "Suggestion Box" + (n ? ", " + n + " open" : ""); $("#sugBtn").setAttribute("aria-label", l); $("#sugBtn").title = l;
  renderSheetOpen();
  if (location.hash === "#suggest") renderSuggestPage();
}
function suggInit(){ suggChanged(); flushSuggs(); }

/* sheet + page events (shared) */
document.addEventListener("click", function(ev){
  var root = ev.target.closest && ev.target.closest("[data-sroot]");
  if (ev.target.closest && ev.target.closest("#rvCopy")){ var ta = $("#rvText"); ta.select(); var ok = false; try { ok = document.execCommand("copy"); } catch(e){} toast(ok ? "Copied. Paste it into your chat with Claude." : "Select the text and copy it"); if (ok) closeAux(); return; }
  if (ev.target.closest && ev.target.closest("#dnApply")){ applyDoneNotes(); return; }
  var md = ev.target.closest && ev.target.closest("#mdSave");
  if (md){ var note = $("#mdNote").value.trim(); API.update("suggestions", md.dataset.id, { status:"done", done_note: note.slice(0, 2000) }).then(function(){ closeAux(); reloadSuggs(); toast("Marked done"); }, function(e){ toast("Couldn't mark it done. " + errMsg(e)); }); return; }
  var img = ev.target.closest && ev.target.closest("[data-sg-img]");
  if (img){ openAux('<div class="sheet-head"><h2>Screenshot</h2><button type="button" class="btn ghost" data-aux-close>Close</button></div><img class="img-full" src="' + esc(SHOT_URL[img.dataset.shotId] || img.dataset.sgImg) + '" alt="Screenshot">'); return; }
  if (!root) return;
  var p = root.dataset.sroot, page = p === "sq" ? sheetFrom : "suggest";
  var b;
  if ((b = ev.target.closest("[data-sheet-close]"))){ closeSuggSheet(); return; }
  if ((b = ev.target.closest("[data-sq-again]"))){ sqAgain(); return; }
  if ((b = ev.target.closest("[data-sm]"))){ modeClick(root, p, b); return; }
  if ((b = ev.target.closest("[data-att-paste]"))){ var pb = b.closest("[data-att]"); attPaste(pb ? pb.dataset.p : p, b); return; }
  if ((b = ev.target.closest("[data-att-rm]"))){
    var bx = b.closest("[data-att]"), ap = bx ? bx.dataset.p : p, i = +b.dataset.attRm, a = suggAtt[ap][i]; if (!a) return;
    if (a.id && !a.existing) ASSETS.delete(a.id).catch(function(){});
    if (a.local) URL.revokeObjectURL(a.local); suggAtt[ap].splice(i, 1); paintAtt(ap); if (ap !== "se") saveDraft(ap); return;
  }
  if ((b = ev.target.closest("[data-sg-review]"))){ suggReview(); return; }
  if ((b = ev.target.closest("[data-sg-donenotes]"))){ openDoneNotes(); return; }
  if ((b = ev.target.closest("[data-sg-done]"))){ openMarkDone(b.dataset.sgDone); return; }
  if ((b = ev.target.closest("[data-sg-filter]"))){ suggFilter = b.dataset.sgFilter; renderSuggestPage(); return; }
  if ((b = ev.target.closest("[data-draft-resume]"))){ resumeDraft(p, b.dataset.draftResume); return; }
  if ((b = ev.target.closest("[data-draft-del]"))){
    if (!b.classList.contains("armed")){ b.classList.add("armed"); b.textContent = "Delete?"; setTimeout(function(){ if (b.isConnected){ b.classList.remove("armed"); b.textContent = "×"; } }, 3000); return; }
    var did = b.dataset.draftDel; ["sq", "sp"].forEach(function(k){ if (curDraft[k] === did) clearForm(k); });
    dropDraft(did, true); renderDrafts(); toast("Draft deleted"); return;
  }
  if ((b = ev.target.closest("[data-sheet-list]"))){ sheetList = !sheetList; if (!sheetList && SEDIT && SEDIT.where === "sheet") cancelEdit(true); renderSheetOpen(); return; }
  if ((b = ev.target.closest("[data-sg-edit]"))){ startEdit(b.dataset.sgEdit, b.dataset.where || "page"); return; }
  if ((b = ev.target.closest("[data-edit-cancel]"))){ cancelEdit(); return; }
  if ((b = ev.target.closest("[data-edit-save]"))){ saveEdit(); return; }
  if ((b = ev.target.closest("[data-edit-kind]"))){ if (SEDIT){ var ta0 = document.getElementById("sge-text"), ex0 = document.getElementById("sge-exp"); if (ta0) SEDIT.text = ta0.value; if (ex0) SEDIT.expect = ex0.value; SEDIT.kind = b.dataset.editKind; rerenderBox(); } return; }
  if ((b = ev.target.closest("[data-sg-del]"))){
    if (!b.classList.contains("armed")){ b.classList.add("armed"); b.textContent = "Remove?"; setTimeout(function(){ if (b.isConnected){ b.classList.remove("armed"); b.textContent = "×"; } }, 3000); return; }
    delSugg(b.dataset.sgDel); return;
  }
  if ((b = ev.target.closest("[data-sg-save]"))){ suggSubmit(root, p, page); return; }
});
document.addEventListener("change", function(ev){
  var inp = ev.target.closest && ev.target.closest("[data-att-input]"); if (!inp) return;
  var box = inp.closest("[data-att]"); addAttFiles(box.dataset.p, inp.files); inp.value = "";
});
document.addEventListener("input", function(ev){
  var pz = ev.target.closest && ev.target.closest("[data-att-pz]"); if (!pz) return;
  var p = pz.closest("[data-att]").dataset.p, imgs = $$("img", pz);
  if (!imgs.length){ if (pz.textContent.trim()){ pz.textContent = ""; toast("That’s text, not an image. Copy a screenshot first."); } return; }
  imgs.forEach(function(im){ fetch(im.src).then(function(r){ return r.blob(); }).then(function(b){ addAttFiles(p, [new File([b], "screenshot.png", { type: /^image\//.test(b.type) ? b.type : "image/png" })]); }).catch(function(){ toast("Couldn’t read that image. Try saving it and using Add."); }); });
  pz.innerHTML = ""; pz.hidden = true; pz.blur();
});
document.addEventListener("input", function(ev){
  var root = ev.target.closest && ev.target.closest("[data-sroot]"); if (!root) return;
  if (ev.target.id === "sge-text" || ev.target.id === "sge-exp"){ if (SEDIT) SEDIT[ev.target.id === "sge-text" ? "text" : "expect"] = ev.target.value; return; }
  if (!/^(sq|sp)-(text|bug|exp)$/.test(ev.target.id || "")) return;
  var p = root.dataset.sroot; clearTimeout(draftT); draftT = setTimeout(function(){ saveDraft(p); }, 300);
});
document.addEventListener("keydown", function(ev){
  if (ev.key !== "Enter" || !(ev.ctrlKey || ev.metaKey)) return;
  var root = ev.target.closest && ev.target.closest("[data-sroot]"); if (!root) return;
  ev.preventDefault();
  if (ev.target.closest(".sg-editor")){ saveEdit(); return; }
  var sv = $("[data-sg-save]", root); if (sv && !sv.disabled && !sv.closest("[hidden]")) sv.click();
});
document.addEventListener("paste", function(ev){
  var t = activeAtt(); if (!t) return;
  var items = Array.prototype.filter.call((ev.clipboardData && ev.clipboardData.items) || [], function(i){ return i.kind === "file" && /^image\//.test(i.type); });
  if (!items.length) return;
  ev.preventDefault(); addAttFiles(t.p, items.map(function(i){ return i.getAsFile(); }).filter(Boolean));
  $$("[data-att-pz]").forEach(function(z){ z.innerHTML = ""; z.hidden = true; z.blur(); });
});
/* drag and drop screenshots onto the box */
document.addEventListener("dragover", function(ev){
  var t = activeAtt(); if (!t || !Array.prototype.some.call(ev.dataTransfer.types || [], function(x){ return x === "Files"; })) return;
  ev.preventDefault(); t.box.classList.add("dropping");
});
document.addEventListener("dragleave", function(ev){ if (!ev.relatedTarget) $$(".sg-att.dropping").forEach(function(b){ b.classList.remove("dropping"); }); });
document.addEventListener("drop", function(ev){
  var t = activeAtt(); $$(".sg-att.dropping").forEach(function(b){ b.classList.remove("dropping"); });
  if (!t || !ev.dataTransfer || !ev.dataTransfer.files.length) return;
  ev.preventDefault(); ev.stopPropagation(); addAttFiles(t.p, ev.dataTransfer.files);
}, true);
(function(){
  var d = $("#sugDialog");
  /* Patch 1.12 (Josh): only the Close button closes the sheet, so John and Mayra don't lose it by clicking beside it. */
  d.addEventListener("cancel", function(e){ e.preventDefault(); });
  d.addEventListener("click", function(e){
    if (e.target !== d) return;
    var r = d.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) sqNudge();
  });
  /* Blocking "cancel" isn't enough: Chrome lets a second Escape in a row close a dialog without asking. Stop the key itself. */
  document.addEventListener("keydown", function(e){
    if (e.key !== "Escape" || e.isComposing || !d.open || $$("dialog[open]").some(function(x){ return x !== d; })) return;
    e.preventDefault(); if (!e.repeat) sqNudge();
  });
  d.addEventListener("close", function(){
    clearTimeout(draftT);
    var kept = saveDraft("sq"); clearForm("sq");
    if (SEDIT && SEDIT.where === "sheet") cancelEdit(true);
    sheetList = false; renderDrafts();
    if (kept) toast("Saved to Drafts in the Suggestion Box.");
  });
  $("#sugBtn").addEventListener("click", openSuggSheet);
})();
