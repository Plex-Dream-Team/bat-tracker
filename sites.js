/* Patch 1.67: Collection Sites and Clinic Notes.
   Josh (Dec 18, 2026): "need a way to update details on collection sites even if there is not an active pending entry for that
   collection site". Mayra, the same day: "Need a way to log specific notes about clinics".
   - Name menu, Collection Sites: every site the team has saved, searchable, plus Quest's whole list once you search.
   - Site Details: one clinic's name, code, phone, city, fax, email, instructions and notes. Opens from that list or from the
     note button beside a site's name on the tracker.
   - Clinic notes live in site_notes (sql/22), tied to the saved site, so they stay after entries are removed. The database
     stamps who and when; people edit only their own.
   Everything here draws in #auxDialog. State is CS. */

var CS = { view: "", q: "", quest: [], questFor: "", asking: 0, id: "", start: null, auto: {}, entry: "", fromList: false, focus: "", editNote: null, editDraft: "", saving: false, armed: 0, top: 0, open: 0 };
var CS_FIELDS = ["code", "name", "phone", "city", "fax", "email", "instructions"];
var CS_BOX = { code: "csCode", name: "csName", phone: "csPhone", city: "csCity", fax: "csFax", email: "csEmail", instructions: "csInstr" };
var NOTE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.5h14v10.2L14.2 19.5H5z"/><path d="M14 19.3v-4.8h4.8M8.5 9h7M8.5 12.5h4"/></svg>';

function csActive(v){ var d = $("#auxDialog"); return !!(d && d.open && $("#csRoot") && (!v || CS.view === v)); }
function csSite(){ return CS.id ? S.sites.find(function(s){ return s.id === CS.id; }) || null : null; }

/* ---------- notes ---------- */
function setSiteNotes(rows){
  var m = new Map();
  rows.slice().sort(function(a, b){ return a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : b.id - a.id; }).forEach(function(n){ if (!m.has(n.site_id)) m.set(n.site_id, []); m.get(n.site_id).push(n); });
  S.siteNotes = m;
}
function notesForSite(id){ return (S.siteNotes && id && S.siteNotes.get(id)) || []; }
function clinicNotesOf(e){ var s = siteOf(e); return s ? notesForSite(s.id) : []; }
/* On the tracker: with no notes, a faint icon beside the phone's instructions icon (after the name when there's no phone);
   with notes, a labeled button under the site's name, so it's seen before anyone calls */
function cnIconHTML(e){
  if (!siteName(e) || clinicNotesOf(e).length) return "";
  return '<button type="button" class="cn-btn" data-cn="' + e.id + '" title="Add a clinic note or update this site’s details" aria-label="Add a clinic note for ' + esc(siteName(e)) + '">' + NOTE_SVG + '</button>';
}
function cnLineHTML(e){
  var n = clinicNotesOf(e).length; if (!n) return "";
  return '<div class="sub"><button type="button" class="cn-btn has" data-cn="' + e.id + '">' + NOTE_SVG + '<span>' + (n === 1 ? "Clinic Note" : n + " Clinic Notes") + '</span></button></div>';
}
function cnTipHTML(id){
  var e = S.entries.find(function(x){ return x.id === id; }), list = e ? clinicNotesOf(e) : [], max = 3;
  return '<span class="si-tip-h">Clinic Notes</span>' + list.slice(0, max).map(function(n){
    var t = n.body.length > 280 ? n.body.slice(0, 277).trim() + "…" : n.body;
    return '<span class="si-tip-t">' + esc(t) + '</span><span class="si-tip-m">' + esc(n.author_name || "Someone") + " · " + esc(fmtStamp(n.created_at)) + '</span>';
  }).join("") + '<span class="si-tip-f">' + (list.length > max ? list.length - max + " more. " : "") + 'Click to open</span>';
}

/* ---------- which pending entries belong to a site ---------- */
function csEntries(site, v){
  if (site) return S.entries.filter(function(e){ var s = siteOf(e); return !!s && s.id === site.id; });
  var code = questKey(v.code), n = norm(v.name);
  return S.entries.filter(function(e){
    if (siteOf(e)) return false;
    if (e.id === CS.entry) return true;
    return code ? questKey(e.site_code) === code : !e.site_code && !!n && norm(e.site_name) === n && (!e.site_phone || !v.phone || fmtPhone(e.site_phone) === v.phone);
  });
}

/* ---------- the list ---------- */
function csWords(q){ return String(q || "").replace(/(^|\D)(\d{3})(\d{3})(\d{4})(?!\d)/g, "$1$2 $3 $4").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).slice(0, 6); }
function csHit(words, parts){ var h = parts.join(" ").toLowerCase(); return words.every(function(w){ return h.indexOf(w) !== -1; }); }
function openSites(){
  CS.q = ""; CS.quest = []; CS.questFor = ""; CS.top = 0;
  csShowList();
}
function csShowList(){
  CS.view = "list"; CS.id = ""; CS.entry = ""; CS.open++; CS.editNote = null;
  openAuxHTML('<div class="cs" id="csRoot"><div class="sheet-head cs-head"><h2>Collection Sites</h2><div class="row-btns"><button type="button" class="btn primary" data-cs-new>Add a Site</button><button type="button" class="btn ghost" data-aux-close>Close</button></div></div>' +
    '<p class="hint">Every clinic the team has saved, with or without a pending entry. Click one to update its details or add a note.</p>' +
    '<div class="fld"><label class="lbl" for="csQ">Find a Site</label><input id="csQ" type="search" autocomplete="off" value="' + esc(CS.q) + '" placeholder="Sample Health, CA682 or 805-555-0142"><span class="s">Searching also looks through Quest’s whole site list, so you can set up a clinic before it comes up.</span></div>' +
    '<div class="cs-list" id="csList"></div></div>');
  $("#auxDialog").classList.add("wide");
  csPaintList();
  var l = $("#csList"); if (l) l.scrollTop = CS.top;
  setTimeout(function(){ var q = $("#csQ"); if (q && csActive("list")) q.focus(); }, 50);
}
function csRowHTML(o){
  var sub = [o.code, o.city].filter(Boolean).map(esc).join(" · ");
  return '<button type="button" class="cs-row" ' + (o.id ? 'data-cs-open="' + o.id + '"' : 'data-cs-quest="' + esc(o.code) + '"') + '>' +
    '<span class="cs-n"><b>' + esc(o.name) + '</b>' + (sub ? '<small>' + sub + '</small>' : "") + '</span>' +
    '<span class="cs-p">' + (o.phone ? esc(o.phone) : '<i>No phone</i>') + '</span>' +
    '<span class="cs-t">' + (o.pending ? '<span class="cs-pill">' + o.pending + ' Pending</span>' : "") + (o.notes ? '<span class="cs-pill note">' + (o.notes === 1 ? "1 Note" : o.notes + " Notes") + '</span>' : "") + (o.id ? "" : '<span class="cs-pill quiet">Not Saved Yet</span>') + '</span></button>';
}
function csPaintList(){
  var el = $("#csList"); if (!el || CS.view !== "list") return;
  var words = csWords(CS.q), pend = new Map();
  S.entries.forEach(function(e){ var s = siteOf(e); if (s) pend.set(s.id, (pend.get(s.id) || 0) + 1); });
  var saved = S.sites.filter(function(s){ return !words.length || csHit(words, [s.name, s.code, s.city, s.phone, s.fax, s.email]); })
    .sort(function(a, b){ return (a.name || "").localeCompare(b.name || "") || (a.code || "").localeCompare(b.code || ""); });
  var have = new Set(S.sites.map(function(s){ return questKey(s.code); }).filter(Boolean));
  var fromQuest = CS.questFor && CS.questFor === words.join(" ") ? CS.quest.filter(function(q){ return !have.has(questKey(q.code)) && csHit(words, [q.name, q.code, q.city, q.state, q.phone]); }) : [], max = 30;
  var html = '<h3 class="cs-h">Saved by the Team <span>' + saved.length + '</span></h3>' +
    (saved.length ? saved.map(function(s){ return csRowHTML({ id: s.id, code: s.code, name: s.name || "No name", city: s.city, phone: s.phone, pending: pend.get(s.id) || 0, notes: notesForSite(s.id).length }); }).join("")
      : '<p class="cs-none">' + (words.length ? "No saved site matches that." : "No sites saved yet. They’re added as entries come in, or with Add a Site.") + '</p>');
  if (words.join("").length >= 2){
    html += '<h3 class="cs-h">On Quest’s Site List' + (fromQuest.length ? ' <span>' + (fromQuest.length > max ? max + " of many" : fromQuest.length) + '</span>' : "") + '</h3>' +
      (CS.questFor !== words.join(" ") ? '<p class="cs-none">Looking…</p>'
        : fromQuest.length ? fromQuest.slice(0, max).map(function(q){ return csRowHTML({ code: q.code, name: q.name, city: questCity(q), phone: fmtPhone(q.phone) }); }).join("") + (fromQuest.length > max ? '<p class="cs-none">Add the city or code to narrow it down.</p>' : "")
        : '<p class="cs-none">' + (CS.questErr ? "Couldn’t search Quest’s list. Check the connection and try again." : "Nothing else on Quest’s list matches.") + '</p>');
  }
  el.innerHTML = html;
}
var csAskT = 0;
function csAskQuest(){
  clearTimeout(csAskT);
  var words = csWords(CS.q), key = words.join(" "), n = ++CS.asking;
  if (words.join("").length < 2) return;
  csAskT = setTimeout(async function(){
    var rows = [], bad = false;
    try { rows = await API.query("quest_sites", { cols: "code,name,city,state,phone,fax,hours,temp_closed,temp_message,removed_on,new_code", search: words, searchCols: ["name", "code", "city", "state", "phone"], order: "name", limit: 120 }); } catch(e){ bad = true; }
    if (n !== CS.asking) return;
    CS.quest = rows.filter(function(q){ return !q.removed_on; }); CS.questFor = key; CS.questErr = bad;
    if (csActive("list")) csPaintList();
  }, 250);
}

/* ---------- one site ---------- */
/* o: { id } a saved site, { code } one from Quest's list, { entry } the site on a tracker row, or {} for a new one */
async function csOpen(o){
  var tok = ++CS.open, site = null, v = { code: "", name: "", phone: "", city: "", fax: "", email: "", instructions: "" }, e = null;
  if (o.entry){ e = S.entries.find(function(x){ return x.id === o.entry; }); if (!e) return; site = siteOf(e); v.code = questKey(e.site_code); v.name = siteName(e); v.phone = fmtPhone(phoneOf(e)); v.city = cityOf(e); }
  else if (o.id){ site = S.sites.find(function(x){ return x.id === o.id; }); if (!site) return; }
  else if (o.code) v.code = questKey(o.code);
  if (site) CS_FIELDS.forEach(function(k){ if (site[k]) v[k] = k === "code" ? questKey(site[k]) : site[k]; });
  if (csActive("list")){ var l = $("#csList"); CS.top = l ? l.scrollTop : 0; }
  v.phone = fmtPhone(v.phone); v.fax = fmtPhone(v.fax); v.city = fmtCity(v.city); v.email = fmtEmails(v.email); v.instructions = v.instructions.trim();
  var q = v.code ? await questLookup(v.code) : null;
  if (tok !== CS.open) return;
  CS.auto = {}; CS.codeSeen = v.code;
  if (q){ var qv = csQuestVals(q); if (qv.name) v.name = qv.name; ["phone", "city", "fax"].forEach(function(k){ if (!v[k] && qv[k]){ v[k] = qv[k]; CS.auto[k] = qv[k]; } }); if (!site) CS.auto.name = qv.name; }
  CS.view = "site"; CS.id = site ? site.id : ""; CS.entry = e ? e.id : ""; CS.fromList = !o.entry; CS.editNote = null; CS.editDraft = ""; CS.armed = 0; CS.start = v;
  csPaintSite(v, q);
  var f = o.focus || (site || q || e ? "" : "csCode");
  setTimeout(function(){ var b = f && document.getElementById(f); if (b && csActive("site")){ b.focus(); if (f === "csNote") b.scrollIntoView({ block: "nearest" }); } }, 50);
}
function csQuestVals(q){ return q ? { name: q.name || "", phone: fmtPhone(q.phone), city: questCity(q), fax: questFax(q) } : { name: "", phone: "", city: "", fax: "" }; }
function csPaintSite(v, q){
  var isNew = !CS.id, n = csEntries(csSite(), v).length;
  openAuxHTML('<div class="cs" id="csRoot"><div class="sheet-head ed-head"><h2>' + (isNew && !v.name ? "Add a Site" : "Site Details") + '</h2>' +
      (CS.fromList ? '<button type="button" class="btn ghost" data-cs-back>‹ All Sites</button>' : "") +
      '<button type="button" class="btn primary" id="csSave">' + (isNew ? "Save Site" : "Save Changes") + '</button><button type="button" class="btn ghost" data-aux-close autofocus>Close</button>' +
      '<p class="f-err" id="csErr" role="alert" hidden></p></div>' +
    '<p class="hint">' + (n ? '<b>' + n + ' pending ' + (n === 1 ? "entry" : "entries") + '</b> for this site. Changes here show on ' + (n === 1 ? "it" : "all of them") + ', and on new ones.' : "No pending entries right now. These details fill in the next time this site comes up.") + '</p>' +
    '<p class="cs-flag" id="csFlag" hidden></p>' +
    '<div class="fg">' +
      fld("csName", "Collection Site", v.name, "Sample Health Clinic", " ") +
      fld("csCode", "Site Code", v.code, "CA682", "Fills in the rest when it’s on Quest’s list") +
      fld("csPhone", "Site Phone", v.phone, "805-555-0199") + fld("csFax", "Site Fax", v.fax, "805-555-0142") +
      fld("csCity", "Site City, State", v.city, "Elk Grove Village, IL") + fld("csEmail", "Site Email", v.email, "results@clinicname.com") +
      '<div class="fld full"><label class="lbl" for="csInstr">Site Instructions</label><textarea id="csInstr" rows="2" maxlength="1000" placeholder="Select option 4, then ask to be transferred to the lab.">' + esc(v.instructions) + '</textarea><span class="s">How to get through when calling. Shows when you hover the icon beside the phone number.</span></div>' +
    '</div>' +
    '<section class="cs-notes"><h3 class="cs-h2">Clinic Notes</h3>' +
      '<div class="fld"><label class="sr" for="csNote">New clinic note</label><textarea id="csNote" rows="2" maxlength="1000" placeholder="Slow to answer calls. Ask the client first if they already have the BAT."></textarea>' +
      '<span class="s">Your name and the time are added. Notes stay after entries are removed, so leave donor details out.</span></div>' +
      '<div class="row-btns"><button type="button" class="btn small" id="csNoteAdd">Add Note</button></div>' +
      '<div id="csNotes"></div></section></div>');
  $("#auxDialog").classList.add("wide");
  csPaintQuest(q); csPaintNotes();
}
/* Quest's name wins everywhere a site shows (Josh, Dec 4), so the box is locked while the code is on Quest's list */
function csPaintQuest(q){
  var nm = $("#csName"), fl = $("#csFlag"); if (!nm) return;
  nm.readOnly = !!(q && q.name); nm.closest(".fld").classList.toggle("locked", nm.readOnly);
  var s = nm.parentNode.querySelector(".s"); if (s) s.textContent = nm.readOnly ? "Quest’s name for this code" : "";
  var t = !q ? "" : q.removed_on ? "Dropped from Quest’s site list " + fmtListDate(q.removed_on) + (q.new_code ? " (new code " + q.new_code + ")" : "") : q.temp_closed ? "Temporarily closed: " + questClosedNote(q) : "";
  fl.textContent = t; fl.hidden = !t;
}
function csRead(){
  var o = {}; CS_FIELDS.forEach(function(k){ var b = document.getElementById(CS_BOX[k]); o[k] = b ? b.value.replace(/\r/g, "").trim() : ""; });
  o.code = o.code.toUpperCase(); o.phone = fmtPhone(o.phone); o.fax = fmtPhone(o.fax); o.city = fmtCity(o.city); o.email = fmtEmails(o.email);
  return o;
}
/* Fills from Quest when the code changes. What this box filled in itself is replaced along with the code; anything the
   team saved or typed stays (the same rule as the entry form, 1.66). */
async function csCodeChanged(){
  var b = $("#csCode"); if (!b || !csActive("site")) return;
  var code = questKey(b.value), tok = CS.open; b.value = code;
  if (code === CS.codeSeen) return; CS.codeSeen = code;
  var q = code ? await questLookup(code) : null;
  if (tok !== CS.open || !csActive("site") || questKey($("#csCode").value) !== code) return;
  var qv = csQuestVals(q);
  ["name", "phone", "city", "fax"].forEach(function(k){
    var x = document.getElementById(CS_BOX[k]), cur = x.value.trim(), mine = !cur || (CS.auto[k] && cur === CS.auto[k]);
    if (!(mine || (k === "name" && qv.name))) return;
    x.value = qv[k]; if (qv[k]) CS.auto[k] = qv[k]; else delete CS.auto[k];
    x.closest(".fld").classList.toggle("filled", !!qv[k]);
  });
  csPaintQuest(q);
}
function csChanged(v){ return CS_FIELDS.filter(function(k){ return v[k] !== (CS.start[k] || ""); }); }
function csDirty(){
  if (!csActive("site")) return false;
  var n = $("#csNote"); if (n && n.value.trim()) return true;
  if (CS.editNote !== null){ var o = notesForSite(CS.id).find(function(x){ return x.id === CS.editNote; }), t = $("#csNoteEd"); if (o && t && t.value.trim() !== o.body) return true; }
  return csChanged(csRead()).length > 0;
}
/* Closing with something unsaved asks once; doing it again within 5 seconds closes */
function csHold(){
  if (!csDirty() || (CS.armed && Date.now() - CS.armed < 5000)) return false;
  CS.armed = Date.now(); csErr("Nothing is saved yet. Save it, or do that again to close without saving."); return true;
}
function csErr(t, html){ var e = $("#csErr"); if (!e) return; if (html) e.innerHTML = html; else e.textContent = t || ""; e.hidden = !(t || html); }

/* Saves what was changed here. For a site with pending entries, a new name, code, phone or city goes onto those entries too
   (they carry their own copy), or the tracker would keep showing the old one. */
async function csSave(stay){
  if (CS.saving || !csActive("site")) return false;
  csErr(""); CS.armed = 0;
  var btn = $("#csSave"), label = btn.textContent, done = false, tok = CS.open;
  CS.saving = true; btn.disabled = true; btn.textContent = "Saving…"; var nb = $("#csNoteAdd"); if (nb) nb.disabled = true;
  try {
    await csCodeChanged();
    if (tok !== CS.open || !csActive("site")) return false;
    var v = csRead(), site = csSite(), ch = csChanged(v), note = $("#csNote").value.replace(/\r/g, "").trim();
    var bad = badEmails(v.email);
    if (CS.id && !site){ csErr("This site isn’t in the tracker anymore. Close this and look it up again."); return false; }
    if (!v.name){ csErr("Add the clinic’s name."); $("#csName").focus(); return false; }
    if (v.fax && v.fax !== CS.start.fax && !goodFax(v.fax)){ csErr("That fax number doesn’t look complete. It needs the area code and 7 digits."); $("#csFax").focus(); return false; }
    if (bad.length){ csErr("That email doesn’t look right: " + bad[0]); $("#csEmail").focus(); return false; }
    /* one saved record per clinic */
    var twin = site ? (ch.indexOf("code") !== -1 && v.code ? S.sites.find(function(s){ return s.id !== site.id && questKey(s.code) === v.code; }) : null) : siteFor(v.code, v.phone, v.name);
    if (twin){ csErr("", esc(twin.name) + (twin.code ? " (" + esc(twin.code) + ")" : "") + " is already saved" + (questKey(twin.code) === v.code && v.code ? " with that code" : "") + '. <button type="button" class="linkish" data-cs-open="' + twin.id + '">Open That One</button> (what’s typed here won’t carry over).'); return false; }
    if ((!site || ch.indexOf("name") !== -1) && !v.code && sitesNamed(v.name).some(function(s){ return !site || s.id !== site.id; })){ csErr("Another saved site has this name. Add the Site Code so the tracker can tell them apart."); $("#csCode").focus(); return false; }
    var mine = csEntries(site, CS.start), res, failed = 0;
    if (site && ch.length){
      var patch = { updated_at: new Date().toISOString() }; ch.forEach(function(k){ patch[k] = v[k]; });
      res = await saveTolerant(function(r){ return API.update("sites", site.id, r); }, patch);
      if (!res.saved) throw new Error("It isn’t in the tracker anymore.");
    } else if (!site){
      res = await saveTolerant(function(r){ return API.insert("sites", r); }, Object.assign({}, v));
      site = res.saved;
    }
    if (res && res.dropped.length) throw new Error("The database needs an update first (" + res.dropped.join(", ") + ").");
    CS.id = site.id;
    for (var i = 0; i < mine.length; i++){
      var ep = csEntryPatch(mine[i], v, ch);
      if (Object.keys(ep).length) try { await API.update("entries", mine[i].id, ep); } catch(x){ if (!isGone(x)) failed++; }
    }
    /* what was saved is now the starting point, so a note that fails below doesn't save the details twice */
    CS.start = v;
    if (note){ await API.insert("site_notes", { site_id: site.id, body: note }); var nt = $("#csNote"); if (nt) nt.value = ""; }
    await reloadFor(["sites", "entries", "site_notes"]);
    done = true;
    toast(failed ? "Site saved, but " + failed + (failed === 1 ? " entry still shows" : " entries still show") + " the old details. Try saving again." : ch.length || res ? (note ? "Site details and note saved" : "Site details saved") : note ? "Note added" : "Nothing to save");
    if (tok !== CS.open || !csActive("site")) return true;
    if (stay) csPaintSite(v, questOf(v.code) || await questLookup(v.code));
    else if (CS.fromList) csShowList();
    else $("#auxDialog").close();
    return true;
  } catch(x){ csErr("Couldn’t save. " + errMsg(x)); return false; }
  finally { CS.saving = false; if (!done || stay){ if (document.body.contains(btn)){ btn.disabled = false; btn.textContent = label; } if (nb && document.body.contains(nb)) nb.disabled = false; } }
}
function csEntryPatch(e, v, ch){
  var p = {}, was = CS.start;
  function put(col, k, same){
    if (ch.indexOf(k) === -1) return;
    var cur = e[col] || "";
    /* a cleared box only clears entries that had the old value */
    if (cur !== v[k] && (v[k] || same(cur) === same(was[k] || ""))) p[col] = v[k];
  }
  put("site_name", "name", norm); put("site_phone", "phone", fmtPhone); put("site_city", "city", fmtCity); put("site_code", "code", questKey);
  return p;
}

/* ---------- notes inside Site Details ---------- */
function csPaintNotes(){
  var el = $("#csNotes"); if (!el) return;
  var me = S.session && S.session.user && S.session.user.id, list = notesForSite(CS.id);
  el.innerHTML = list.length ? '<div class="hist">' + list.map(function(n){
    var own = n.author && n.author === me, meta = esc(n.author_name || "Someone") + " · " + esc(fmtStamp(n.created_at)) + (n.edited_at ? " · edited" : "");
    if (own && CS.editNote === n.id) return '<div class="ev editing"><label class="sr" for="csNoteEd">Edit note</label><textarea id="csNoteEd" maxlength="1000">' + esc(CS.editDraft) + '</textarea><div class="row-btns"><button type="button" class="btn small primary" data-cs-nsave="' + n.id + '">Save Note</button><button type="button" class="btn small ghost" data-cs-ncancel>Cancel</button></div></div>';
    return '<div class="ev"><span class="note">' + esc(n.body) + '</span><div class="note-meta">' + meta + (own ? '<button type="button" class="ev-x" data-cs-nedit="' + n.id + '">Edit</button>' : "") + (own || isAdmin() ? '<button type="button" class="ev-x" data-cs-ndel="' + n.id + '">Remove</button>' : "") + '</div></div>';
  }).join("") + '</div>' : '<p class="note-empty">No notes about this clinic yet.</p>';
}
async function csAddNote(){
  var ta = $("#csNote"), t = ta ? ta.value.replace(/\r/g, "").trim() : "", btn = $("#csNoteAdd"), id = CS.id;
  if (!t){ if (ta) ta.focus(); return; }
  if (!id){ await csSave(true); return; }   /* a note needs a saved site to belong to, so the site is saved with it */
  if (CS.saving) return; CS.saving = true; btn.disabled = true; csErr("");
  try { await API.insert("site_notes", { site_id: id, body: t }); if (ta.isConnected && CS.id === id) ta.value = ""; await reloadFor(["site_notes"]); if (CS.id === id) csPaintNotes(); toast("Note added"); }
  catch(x){ csErr("Couldn’t add the note. " + errMsg(x)); }
  finally { CS.saving = false; btn.disabled = false; }
}
async function csNoteAct(b){
  var id;
  if (b.hasAttribute("data-cs-ncancel")){ CS.editNote = null; csPaintNotes(); return; }
  if (b.dataset.csNedit){ id = +b.dataset.csNedit; var n = notesForSite(CS.id).find(function(x){ return x.id === id; }); if (!n) return; CS.editNote = id; CS.editDraft = n.body; csPaintNotes(); var ta = $("#csNoteEd"); if (ta){ ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } return; }
  if (b.dataset.csNsave){
    id = +b.dataset.csNsave; var t = $("#csNoteEd").value.trim(); if (!t){ toast("A note can’t be empty. Use Remove instead."); return; }
    b.disabled = true;
    try { if (!await API.update("site_notes", id, { body: t })) throw new Error("It was already removed."); CS.editNote = null; await reloadFor(["site_notes"]); csPaintNotes(); toast("Note saved"); }
    catch(x){ b.disabled = false; toast("Couldn’t save the note. " + errMsg(x)); }
    return;
  }
  if (b.dataset.csNdel){
    if (!b.classList.contains("armed")){ b.classList.add("armed"); b.textContent = "Remove it?"; setTimeout(function(){ if (b.isConnected){ b.classList.remove("armed"); b.textContent = "Remove"; } }, 3000); return; }
    try { await API.remove("site_notes", +b.dataset.csNdel); await reloadFor(["site_notes"]); csPaintNotes(); toast("Note removed"); } catch(x){ toast("Couldn’t remove it. " + errMsg(x)); }
  }
}

/* ---------- live changes and clicks ---------- */
function csLive(ts){
  if (csActive("list")) csPaintList();
  else if (csActive("site") && CS.editNote === null && (!ts || ts.indexOf("site_notes") !== -1)) csPaintNotes();
}
$("#auxDialog").addEventListener("click", function(ev){
  if (!csActive()) return;
  var b;
  if ((b = ev.target.closest("[data-cs-open]"))){ csOpen({ id: b.dataset.csOpen }); return; }
  if ((b = ev.target.closest("[data-cs-quest]"))){ csOpen({ code: b.dataset.csQuest }); return; }
  if (ev.target.closest("[data-cs-new]")){ csOpen({}); return; }
  if (ev.target.closest("[data-cs-back]")){ if (!CS.saving && !csHold()) csShowList(); return; }
  if (ev.target.closest("#csSave")){ csSave(); return; }
  if (ev.target.closest("#csNoteAdd")){ csAddNote(); return; }
  if ((b = ev.target.closest("[data-cs-nedit],[data-cs-nsave],[data-cs-ncancel],[data-cs-ndel]"))) csNoteAct(b);
});
$("#auxDialog").addEventListener("input", function(ev){
  if (ev.target.id === "csQ"){ CS.q = ev.target.value; csPaintList(); csAskQuest(); }
  if (ev.target.id === "csNoteEd") CS.editDraft = ev.target.value;
  var f = ev.target.closest && ev.target.closest(".fld.filled"); if (f && csActive("site")) f.classList.remove("filled");
});
$("#auxDialog").addEventListener("focusout", function(ev){
  if (!csActive("site")) return;
  var id = ev.target.id, t = ev.target;
  if (id === "csCode") csCodeChanged();
  if (id === "csPhone" || id === "csFax") t.value = fmtPhone(t.value);
  if (id === "csCity") t.value = fmtCity(t.value);
  if (id === "csEmail") t.value = fmtEmails(t.value);
});
$("#auxDialog").addEventListener("keydown", function(ev){
  if (!(ev.ctrlKey || ev.metaKey) || ev.key !== "Enter" || !csActive("site")) return;
  if (ev.target.id === "csNote"){ ev.preventDefault(); csAddNote(); }
  else if (ev.target.id === "csNoteEd"){ ev.preventDefault(); var b = $("[data-cs-nsave]"); if (b) b.click(); }
});
$("#auxDialog").addEventListener("close", function(){ if (!this.open){ CS.view = ""; CS.open++; } });
