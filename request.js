/* Patch 1.70: Request Results. Josh (Dec 24 and 29, 2026) wanted a button that writes the clinic a request for a missing BAT
   result by email or fax, and logs it. "I want to push them to reply via email rather than fax."
   - openRequest(id): the preview, in #auxDialog. No fax or email saved? It says to call, shows the phone and the clinic
     notes, and saves what's typed for that clinic.
   - Email makes a draft file (.eml with X-Unsent: 1, rqEml) that opens in the person's own Outlook, addressed, formatted and
     ready to send (1.72). A mailto link can only carry plain text. Fax makes a one-page PDF for the online fax
     service. The app can't send either, so it asks "Did you send it?" and only a yes logs a note and changes the status.
   - Where clinics reply: settings "request" (Admin Settings, Requests), never in this public repo.
   State is RQ. */
var RQ = null;
var SEND_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 3 10.5 13.5M21 3l-6.5 18-4-7.5L3 9.5z"/></svg>';
function rqBtnHTML(e){ return '<button type="button" class="btn ghost" data-rq="' + e.id + '" title="Write the clinic an email or fax asking for this result">' + SEND_SVG + 'Request</button>'; }
function rqSettings(){ var r = S.settings.request || {}, u = S.session && S.session.user; return { email: r.email || (u && u.email) || "", own: !r.email, fax: r.fax || "", phone: r.phone || "", cc: r.cc || "" }; }
/* The clinic looks a test up by its own clock. Josh (Dec 29): "the time zone listed should always match the location of the clinic
   where the test was completed". ESP can show Central time for a clinic anywhere (Josh, Dec 3), so a time in another zone is
   converted to the clinic's (siteZone, from the city), and the preview says what it was. No city: just the date. */
var RQ_ZONES = { P: "America/Los_Angeles", M: "America/Denver", C: "America/Chicago", E: "America/New_York", AK: "America/Anchorage", H: "Pacific/Honolulu", A: "America/Puerto_Rico" };
function rqZoneMs(tz, ms){ /* how far the zone is from UTC at that moment */
  var o = {}; new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(new Date(ms)).forEach(function(p){ o[p.type] = +p.value; });
  return Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute) - ms;
}
var RQ_WHEN = /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4}|\d{2})(?:,?\s+(?:at\s+)?(\d{1,2}):(\d{2})(?::\d{2})?\s*(?:([AP])\.?M\.?)?)?(?:\s*\(?\b([A-Z]{2,4})\)?)?$/i;
function rqCollected(e){
  var raw = String(e.collected || "").trim(), m = RQ_WHEN.exec(raw);
  /* Audit 6 (F2): a time typed another way ("12/1/26, 9:15 a.m. (CT)") was sent as typed, in the wrong zone and with no warning */
  if (!m){ var d0 = /\d{1,2}[\/-]\d{1,2}[\/-](?:\d{4}|\d{2})\b/.exec(raw); return d0 && d0[0] !== raw ? { text: d0[0], note: "Only the date is included, because the tracker can’t read the time on the entry (" + raw + ")." } : { text: raw, note: "" }; }
  if (m[3].length === 2) m[3] = "20" + m[3];
  var date = m[1] + "/" + m[2] + "/" + m[3]; if (!m[4]) return { text: date, note: "" };
  if (!m[6]){   /* no AM or PM: only a 24-hour time is certain */
    if (+m[4] > 0 && +m[4] < 13) return { text: date, note: "Only the date is included, because the time on the entry (" + raw + ") doesn’t say AM or PM." };
    m[6] = +m[4] > 12 ? "P" : "A"; m[4] = String(+m[4] % 12 || 12);
  }
  var time = m[4] + ":" + m[5] + " " + m[6].toUpperCase() + "M", from = RQ_ZONES[(m[7] || "").toUpperCase().replace(/[SD]?T$/, "")], z = siteZone(e), ab = z && TZ_INFO[z.tz] ? TZ_INFO[z.tz][0] : "";
  if (!m[7]) return { text: date + ", " + time, note: "" };
  if (!ab) return { text: date, note: "Only the date is included. Add the clinic’s city and state to the entry to show the time in the clinic’s time zone." };
  var guess = z.sure ? "" : " Parts of " + z.st + " are in another time zone, so check it.";
  if (!from) return { text: date, note: "Only the date is included, because the time zone on the entry (" + m[7] + ") isn’t one the tracker knows." };
  if (ab === m[7].toUpperCase().replace(/[SD]T$/, "T")) return { text: date + ", " + time + " " + ab, note: guess.trim() };
  var wall = Date.UTC(+m[3], m[1] - 1, +m[2], m[4] % 12 + (m[6].toUpperCase() === "P" ? 12 : 0), +m[5]), utc = wall - rqZoneMs(from, wall); utc = wall - rqZoneMs(from, utc);
  var d = new Date(utc + rqZoneMs(z.tz, utc)), h = d.getUTCHours(), two = function(n){ return ("0" + n).slice(-2); };
  var day = (m[1].length > 1 ? two(d.getUTCMonth() + 1) : d.getUTCMonth() + 1) + "/" + two(d.getUTCDate()) + "/" + d.getUTCFullYear(); if (+m[2] === d.getUTCDate()) day = date;
  return { text: day + ", " + (h % 12 || 12) + ":" + two(d.getUTCMinutes()) + (h < 12 ? " AM " : " PM ") + ab, note: "The entry says " + time + " " + m[7].toUpperCase() + ". It’s shown here in the clinic’s time zone, so check it against the CCF." + guess };
}
function rqBody(e, way){
  var s = rqSettings(), rows = [["Donor", e.donor_name], ["DOB", e.dob ? showDob(e.dob) : ""], ["Collected", rqCollected(e).text], ["Specimen ID", e.specimen_id], ["Test Reason", e.test_reason], ["Collector", e.collector]];
  var out = ["Hello,", "", "Plexus Global is missing the breath alcohol test (BAT) result for this collection:", ""];
  rows.forEach(function(r){ if (r[1]) out.push(r[0] + ": " + r[1]); });
  out.push("");
  if (way === "email") out.push("Please reply to this email with a copy of the result or the completed alcohol testing form." + (s.own || s.cc.split(", ").indexOf(s.email) >= 0 ? "" : " You can also send it to " + s.email + "."));
  else out.push("Please email a copy of the result or the completed alcohol testing form to " + (s.email || "the address above") + ".");
  if (s.fax) out.push("", "Email is the best way to reach us. If you can’t email it, fax it to " + s.fax + ".");
  out.push("", "If no BAT was done, please let us know" + (way === "email" ? "" : " by email") + " so we can close this out.", "", "Thank you,", "Plexus Global Inc.");
  return out.join("\n");
}
/* the donor's name is in the subject so the team can find it in their inboxes (Josh, 1.71) */
function rqSubject(e){ return "BAT Result Needed" + (e.donor_name ? ": " + e.donor_name : "") + (e.specimen_id ? ", Specimen ID " + e.specimen_id : e.collected ? ", Collected " + rqCollected(e).text : ""); }
/* The message as a formatted email: runs of "Donor: ..." lines become a table, the rest paragraphs. Works from the text, so an
   edited message is formatted too. Styles are inline and the layout is a table because Outlook ignores most other CSS. */
var RQ_LINE = /^(Donor|DOB|Collected|Specimen ID|Test Reason|Collector):\s*(.+)$/;
function rqHtml(text, fax){
  var C = fax ? { edge: "#000000", bar: "#ffffff", barInk: "#000000", tint: "#ffffff", line: "#000000", lab: "#000000", ink: "#000000" } : { edge: "#487f68", bar: "#487f68", barInk: "#ffffff", tint: "#EAF2EE", line: "#cfdfd7", lab: "#3f5a4e", ink: "#1d211f" };
  var say = function(t){ return esc(t).replace(/\b\d{3}-\d{3}-\d{4}\b/g, '<span style="white-space:nowrap">$&</span>'); };
  var F = "font-family:'Segoe UI',Arial,sans-serif;", out = [], rows = [], para = [];
  function flush(){
    if (para.length){ out.push('<p style="margin:0 0 14px;' + F + 'font-size:15px;line-height:1.5;color:#2B2F2D">' + para.map(say).join("<br>") + '</p>'); para = []; }
    if (rows.length){
      out.push('<table cellpadding="0" cellspacing="0" border="0" width="480" style="border-collapse:collapse;width:480px;max-width:100%;margin:0 0 16px;border:' + (fax ? 2 : 1) + 'px solid ' + C.edge + '">' +
        '<tr><td colspan="2" bgcolor="' + C.bar + '" style="background:' + C.bar + ';color:' + C.barInk + ';padding:8px 14px;' + (fax ? "border-bottom:2px solid #000000;" : "") + F + 'font-size:14px;font-weight:bold">Collection Details</td></tr>' +
        rows.map(function(m, i){
          var line = i < rows.length - 1 ? "border-bottom:1px solid " + C.line + ";" : "";
          return '<tr><td width="125" bgcolor="' + C.tint + '" style="background:' + C.tint + ';width:125px;padding:8px 14px;' + line + (fax ? "border-right:1px solid #000000;" : "") + F + 'font-size:14px;color:' + C.lab + ';vertical-align:top">' + m[1] + '</td>' +
            '<td bgcolor="#ffffff" style="background:#ffffff;padding:8px 14px;' + line + F + 'font-size:15px;font-weight:bold;color:' + C.ink + ';vertical-align:top">' + esc(m[2]) + '</td></tr>';
        }).join("") + '</table>'); rows = [];
    }
  }
  String(text).split(/\r?\n/).forEach(function(l){
    var m = RQ_LINE.exec(l.trim());
    if (m){ if (para.length) flush(); rows.push(m); }
    else if (!l.trim()) flush();
    else { if (rows.length) flush(); para.push(l.trim()); }
  });
  flush(); return out.join("");
}
/* copies the formatted email, with plain text beside it for programs that can't take formatting */
function rqClip(){
  if (!(navigator.clipboard && navigator.clipboard.write && window.ClipboardItem)) return Promise.reject(new Error("no clipboard"));
  try { return navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([rqHtml(RQ.text)], { type: "text/html" }), "text/plain": new Blob([RQ.text], { type: "text/plain" }) })]); }
  catch(err){ return Promise.reject(err); }
}
function rqEntry(){ return RQ && S.entries.find(function(x){ return x.id === RQ.id; }); }

function openRequest(id){
  var e = S.entries.find(function(x){ return x.id === id; }); if (!e) return;
  var em = emailOf(e), fx = faxOf(e), way = em || !fx ? "email" : "fax";
  RQ = { id: id, way: way, email: em, fax: fx, savedEmail: em, savedFax: fx, cc: rqSettings().cc, cc0: rqSettings().cc, subject: rqSubject(e), subject0: rqSubject(e), armed: 0, body: {}, step: 1, busy: false };
  rqPaint();
  var f = $(!RQ[way] ? "#rqTo" : "#rqGo"); if (f) f.focus();
}
/* keep what's been typed when switching between Email and Fax */
function rqKeep(){
  if (!RQ || RQ.step !== 1 || !$("#rqTo")) return;
  RQ[RQ.way] = $("#rqTo").value.trim();
  if ($("#rqSubj")) RQ.subject = $("#rqSubj").value.trim();
  if ($("#rqCc")) RQ.cc = $("#rqCc").value.trim();
  var t = $("#rqBody").value; if (t !== $("#rqBody").defaultValue || RQ.body[RQ.way]) RQ.body[RQ.way] = t;
}
/* Audit 6 (F1): Escape, Close or a click outside threw away a rewritten message or a typed address. Asks once, like Site Details. */
function rqHold(){
  var e = rqEntry(); if (!e || RQ.step !== 1 || !$("#auxDialog").open || !$("#rqBody")) return false;
  rqKeep();
  var changed = fmtEmails(RQ.email) !== fmtEmails(RQ.savedEmail) || fmtPhone(RQ.fax) !== fmtPhone(RQ.savedFax) || fmtEmails(RQ.cc) !== fmtEmails(RQ.cc0) || RQ.subject !== RQ.subject0 || ["email", "fax"].some(function(w){ return RQ.body[w] && RQ.body[w] !== rqBody(e, w); });
  if (!changed || (RQ.armed && Date.now() - RQ.armed < 5000)) return false;
  RQ.armed = Date.now(); toast("Your changes to this request aren’t sent yet. Do that again to close without them.", null, null, 5000); return true;
}
function rqPaint(){
  var e = rqEntry(); if (!e) return;
  var w = RQ.way, mail = w === "email", ph = phoneOf(e), site = siteName(e), none = !RQ.savedEmail && !RQ.savedFax, notes = clinicNotesOf(e).slice(0, 3), when = rqCollected(e), text = RQ.body[w] || rqBody(e, w);
  var tabs = [["email", "Email", MAIL_SVG], ["fax", "Fax", FAX_SVG]].map(function(t){ return '<button type="button" role="tab" data-rq-way="' + t[0] + '" aria-selected="' + (w === t[0]) + '">' + t[2] + '<span>' + t[1] + '</span></button>'; }).join("");
  openAuxHTML('<div class="rq" id="rqRoot"><div class="sheet-head"><h2>Request Results</h2><button type="button" class="btn ghost" data-aux-close>Close</button></div>' +
    '<div class="confirm-who"><b>' + (esc(site) || "No collection site yet") + '</b><span>' + [cityOf(e) ? esc(cityOf(e)) : "", ph ? '<b class="copyable mono" data-copy="' + esc(ph) + '" title="Click to copy">' + esc(ph) + '</b>' : ""].filter(Boolean).join(" · ") + '</span><span>For ' + esc(e.donor_name || "this entry") + '</span></div>' +
    (none ? '<p class="rq-call"><b>No fax or email saved for this clinic.</b> ' + (ph ? "Call " + esc(ph) + " and ask" : "Ask them") + ' where to send a written request, email first. What you enter below is saved for next time.</p>' : "") +
    (notes.length ? '<div class="rq-notes"><b>Clinic Notes</b>' + notes.map(function(n){ return '<p>' + esc(n.body) + '</p>'; }).join("") + '</div>' : "") +
    '<div class="sgmode" role="tablist" aria-label="Send by">' + tabs + '</div>' +
    '<div class="fg"><div class="fld' + (mail ? "" : " full") + '"><label class="lbl" for="rqTo">' + (mail ? "Clinic’s Email" : "Clinic’s Fax") + '</label><input id="rqTo" autocomplete="off" value="' + esc(RQ[w]) + '" placeholder="' + (mail ? "results@clinicname.com" : "805-555-0142") + '"></div>' +
      (mail ? '<div class="fld"><label class="lbl" for="rqCc">CC</label><input id="rqCc" autocomplete="off" value="' + esc(RQ.cc) + '" placeholder="team@example.com"></div>' : "") +
      (mail ? '<div class="fld full"><label class="lbl" for="rqSubj">Subject</label><input id="rqSubj" autocomplete="off" maxlength="150" value="' + esc(RQ.subject) + '"></div>' : "") +
      '<div class="fld full"><div class="rq-mh"><label class="lbl" for="rqBody">Message</label>' + '<button type="button" class="linkish" id="rqEdit" aria-pressed="false">Edit the Wording</button>' + '</div>' +
        '<div class="rq-prev" id="rqPrev">' + rqHtml(text, !mail) + '</div><textarea id="rqBody" rows="13" hidden>' + esc(text) + '</textarea></div></div>' +
    (e.dob ? "" : '<p class="rq-warn">There’s no DOB on this entry, and clinics usually ask for it. <button type="button" class="linkish" data-rq-dob>Add DOB</button></p>') +
    (when.note ? '<p class="rq-warn">' + esc(when.note) + '</p>' : "") +
    '<p class="f-err" id="rqErr" hidden></p>' +
    '<div class="row-btns"><button type="button" class="btn primary" id="rqGo">' + (mail ? "Open in Outlook" : "Download Fax PDF") + '</button>' + (mail ? '<button type="button" class="btn ghost" id="rqCopy">Copy Email</button>' : "") + '</div></div>');
}
/* the message shows as the clinic will see it (the fax page adds its own heading, rqPdf); Edit the Wording swaps in the plain text */
function rqEditing(on){
  var t = $("#rqBody"), v = $("#rqPrev"), b = $("#rqEdit"); if (!v) return;
  if (!on) v.innerHTML = rqHtml(t.value, RQ.way === "fax");
  t.hidden = !on; v.hidden = on; b.textContent = on ? (RQ.way === "fax" ? "Show the Fax" : "Show the Email") : "Edit the Wording"; b.setAttribute("aria-pressed", on); if (on) t.focus();
}
function rqFail(msg, el){ var er = $("#rqErr"); er.textContent = msg; er.hidden = false; if (el) el.focus(); return false; }
function rqCheck(){
  rqKeep(); $("#rqErr").hidden = true;
  if (RQ.way === "email"){
    RQ.email = fmtEmails(RQ.email);
    if (!RQ.email || badEmails(RQ.email).length) return rqFail(RQ.email ? "That email address doesn’t look right." : "Enter the clinic’s email, or switch to Fax.", $("#rqTo"));
    RQ.cc = fmtEmails(RQ.cc); if (badEmails(RQ.cc).length) return rqFail("The CC address doesn’t look right.", $("#rqCc"));
  } else {
    RQ.fax = fmtPhone(RQ.fax);
    if (!goodFax(RQ.fax)) return rqFail(RQ.fax ? "A fax number needs 10 digits." : "Enter the clinic’s fax number, or switch to Email.", $("#rqTo"));
  }
  RQ.text = $("#rqBody").value.trim(); if (!RQ.text){ rqEditing(true); return rqFail("The message is empty.", $("#rqBody")); }
  if (RQ.way === "email" && !RQ.subject) return rqFail("Add a subject.", $("#rqSubj"));
  return true;
}
/* The email as a draft file. X-Unsent tells Outlook to open it as a new message, not a received one. The body is base64 so accents
   and long lines survive. */
function b64(t){ var b = ""; new TextEncoder().encode(t).forEach(function(n){ b += String.fromCharCode(n); }); return btoa(b); }
function emlText(t){   /* a header line: one line only, with anything past plain ASCII encoded in short pieces */
  t = String(t).replace(/\s+/g, " ").trim(); if (!/[^ -~]/.test(t)) return t;
  return (Array.from(t).join("\u0000").match(/(?:[^\u0000]+\u0000?){1,10}/g) || []).map(function(x){ return "=?UTF-8?B?" + b64(x.replace(/\u0000/g, "")) + "?="; }).join("\r\n ");
}
function rqEml(){
  var html = '<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>' + rqHtml(RQ.text) + '</body></html>';
  return ["X-Unsent: 1", "To: " + RQ.email].concat(RQ.cc ? ["Cc: " + RQ.cc] : [], ["Subject: " + emlText(RQ.subject), "MIME-Version: 1.0", "Content-Type: text/html; charset=UTF-8", "Content-Transfer-Encoding: base64", "", b64(html).replace(/.{76}/g, "$&\r\n"), ""]).join("\r\n");
}
function rqSaveFile(blob, name){
  var url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(url); }, 60000);
}
function rqGo(copy){
  var e = rqEntry(); if (!e){ $("#auxDialog").close(); toast(GONE_MSG); return; }
  if (!rqCheck()) return;
  var tag = String(e.specimen_id || "").replace(/[^A-Za-z0-9_-]/g, "") || "BAT";
  if (copy){
    var q = RQ;
    rqClip().then(function(){ if (RQ === q && $("#rqGo")){ rqAsk(true); toast("Email copied"); } }, function(){ if (RQ === q && $("#rqGo")){ rqEditing(true); rqFail("This browser won’t copy. Select the message and copy it.", $("#rqBody")); } });
    return;
  }
  if (RQ.way === "email") rqSaveFile(new Blob([rqEml()], { type: "message/rfc822" }), "BAT Request " + tag + ".eml");
  else rqSaveFile(rqPdf(e), "Fax Request " + tag + ".pdf");
  rqAsk(false);
}
function rqKeepsStatus(e){ return e.status === "escalate"; }   /* an escalation is still going; a request doesn't end it */
function rqAsk(copied){
  var e = rqEntry(), mail = RQ.way === "email", to = mail ? RQ.email : RQ.fax; if (!e) return; RQ.step = 2;
  var c = function(v){ return '<b class="copyable" data-copy="' + esc(v) + '" title="Click to copy">' + esc(v) + '</b>'; };
  openAuxHTML('<div class="rq" id="rqRoot"><div class="sheet-head"><h2>Did You Send It?</h2><button type="button" class="btn ghost" data-aux-close>Close</button></div>' +
    '<p class="hint">' + (mail ? (copied ? "Paste it into a new Outlook message and send it. " : "The email is in your browser’s downloads. Click it there and it opens in Outlook, filled in and ready to send. ") : "The PDF is in your Downloads. Upload it to your fax service and send it. ") + 'The tracker can’t see what you send, so tell it here.</p>' +
    '<div class="wl-meta"><div><span>' + (mail ? "To" : "Fax") + '</span>' + c(to) + '</div>' + (mail && RQ.cc ? '<div><span>CC</span>' + c(RQ.cc) + '</div>' : "") + (mail ? '<div><span>Subject</span>' + c(RQ.subject) + '</div>' : "") + '</div>' +
    '<p class="hint">Yes adds a note with your name and ' + (rqKeepsStatus(e) ? "leaves the status on Escalated to Quest." : "sets the status to " + statusLabel(mail ? "emailed" : "faxed") + ".") + ' Closing this logs nothing.</p>' +
    '<p class="f-err" id="rqErr" hidden></p>' +
    '<div class="row-btns"><button type="button" class="btn primary" id="rqYes">Yes, I Sent It</button><button type="button" class="btn ghost" id="rqBack">Go Back</button></div></div>');
  $("#rqYes").focus();
  rqSaveContact(e);
}
/* a new or corrected address is saved for the clinic, like in Edit Entry */
async function rqSaveContact(e){
  var q = RQ, mail = q.way === "email", v = mail ? q.email : q.fax, k = mail ? "savedEmail" : "savedFax"; if (v === q[k]) return;
  if (!siteName(e)){ toast("Add the collection site’s name to keep this " + (mail ? "email" : "fax number")); return; }
  if (!siteOf(e) && !siteCode(e.site_code) && sitesNamed(siteName(e)).length){ toast("Not saved for next time: more than one saved site has this name. Add its Site Code."); return; }
  var r = await rememberSite(e.site_code, siteName(e), phoneOf(e), cityOf(e), mail ? v : "", false, mail ? "" : v, false);
  await reloadFor(["sites"]);
  var s = r && S.sites.find(function(x){ return x.id === r.id; });
  if (s && (mail ? s.email : s.fax) === v) q[k] = v; else toast("Couldn’t save the clinic’s " + (mail ? "email" : "fax number") + " for next time.");
}
async function rqYes(){
  var e = rqEntry(), q = RQ; if (!q || q.busy) return; if (!e){ $("#auxDialog").close(); toast(GONE_MSG); return; }
  var mail = q.way === "email", b = $("#rqYes"); q.busy = true; b.disabled = true; b.textContent = "Saving…";
  keepInView(q.id);
  try {
    var sent = q.way + ":" + (mail ? q.email : q.fax);   /* Audit 6 (F4): a retry doesn't log twice, but a different send does */
    if (q.noted !== sent){ await API.insert("entry_events", { entry_id: q.id, kind: "note", body: (mail ? "Emailed a results request to " + q.email : "Faxed a results request to " + q.fax) + "." }); q.noted = sent; }
    var st = mail ? "emailed" : "faxed";
    if (e.status !== st && !rqKeepsStatus(e)){ var r = await API.update("entries", q.id, { status: st }); if (!r) throw new Error("GONE"); }
  } catch(err){
    q.busy = false;
    if (isGone(err)){ $("#auxDialog").close(); toast(GONE_MSG + " Nothing was logged."); goneReload(); return; }
    if ($("#rqYes")){ $("#rqYes").disabled = false; $("#rqYes").textContent = "Try Again"; rqFail((q.noted ? "The note saved, but the status didn’t change. " : "Couldn’t log it. ") + errMsg(err)); }
    return;
  }
  if ($("#rqRoot")) $("#auxDialog").close();
  await reloadFor(["entries", "entry_events"]);
  var now = S.entries.find(function(x){ return x.id === q.id; });
  toast("Logged." + (now ? " " + nextText(now, followState(now)) + "." : ""));
}

/* ---------- the fax page: a small hand-made PDF (US Letter, built-in Helvetica), so nothing extra has to load ----------
   Black on white with no fills, because shading turns to noise on a fax. */
var PDF_W = {
  n: [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584],
  b: [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584]
};
var PDF_CH = { "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "–": 150, "…": 133, "Š": 138, "š": 154, "Ž": 142, "ž": 158, "Œ": 140, "œ": 156, "Ÿ": 159, "€": 128, "™": 153 };
/* Audit 6 (F3): the PDF's built-in font covers Western European letters. Others printed as "?", so they lose their accent instead. */
var PDF_ALT = { "Ł": "L", "ł": "l", "Đ": "D", "đ": "d", "ı": "i", "Ħ": "H", "ħ": "h", "ʻ": "‘", "ʼ": "’", "‐": "-", "‑": "-", "−": "-", "—": "–", "\u00a0": " " };
function pdfText(s){ return Array.from(String(s).normalize("NFC")).map(function(c){ var n = c.charCodeAt(0); if (n < 127 || PDF_CH[c] || (n > 160 && n < 256)) return c; return PDF_ALT[c] || c.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[łŁđĐ]/g, function(x){ return PDF_ALT[x]; }); }).join(""); }
function pdfBytes(s){ return Array.prototype.map.call(pdfText(s).replace(/\t/g, "  "), function(c){ var n = c.charCodeAt(0); return PDF_CH[c] || (n >= 32 && n < 127) || (n > 160 && n < 256) ? PDF_CH[c] || n : 63; }); }
function pdfWidth(s, size, bold){ var w = PDF_W[bold ? "b" : "n"]; return pdfBytes(s).reduce(function(t, n){ return t + (n === 146 || n === 145 ? 222 : w[n - 32] || 600); }, 0) * size / 1000; }
function pdfWrap(s, size, bold, max){
  var out = [], cur = "";
  String(s).split(/\s+/).forEach(function(w){
    while (pdfWidth(w, size, bold) > max){ var k = w.length - 1; while (k > 1 && pdfWidth(w.slice(0, k), size, bold) > max) k--; if (cur){ out.push(cur); cur = ""; } out.push(w.slice(0, k)); w = w.slice(k); }
    var t = cur ? cur + " " + w : w; if (pdfWidth(t, size, bold) > max){ out.push(cur); cur = w; } else cur = t;
  });
  out.push(cur); return out;
}
function rqPdf(e){
  var L = 60, R = 552, pages = [], ops, y, s = rqSettings();
  function text(x, yy, t, size, bold){ ops.push("BT /F" + (bold ? 2 : 1) + " " + size + " Tf " + x.toFixed(1) + " " + yy.toFixed(1) + " Td <" + pdfBytes(t).map(function(n){ return ("0" + n.toString(16)).slice(-2); }).join("") + "> Tj ET"); }
  function rule(yy, w){ ops.push(w + " w " + L + " " + yy.toFixed(1) + " m " + R + " " + yy.toFixed(1) + " l S"); }
  function page(){ ops = []; pages.push(ops); y = 726; }
  page();
  text(L, y, "FAX", 34, true); text(R - pdfWidth("Plexus Global Inc.", 15, true), y + 9, "Plexus Global Inc.", 15, true);
  text(R - pdfWidth("Drug Screening", 11), y - 6, "Drug Screening", 11); y -= 20; rule(y, 2); y -= 24;
  var now = new Date(), head = [["To", siteName(e) || "Collection Site"], ["Fax", RQ.fax], ["From", "Drug Screening Team"], ["Reply by Email", s.email], ["Reply Fax", s.fax], ["Phone", s.phone], ["Date", (now.getMonth() + 1) + "/" + now.getDate() + "/" + now.getFullYear()], ["Pages", "@@"]].filter(function(r){ return r[1]; });
  var pagesAt = null;
  head.forEach(function(r){
    text(L, y, r[0], 11, true);
    if (r[1] === "@@"){ pagesAt = { ops: ops, y: y }; y -= 17; return; }
    pdfWrap(r[1], 12, r[0] === "Reply by Email", R - L - 110).forEach(function(t){ text(L + 110, y, t, 12, r[0] === "Reply by Email"); y -= 17; });
  });
  y -= 2; rule(y, 1); y -= 26;
  text(L, y, "BAT Result Needed", 16, true); y -= 26;
  function room(){ if (y < 108) page(); }
  /* the details as a boxed table: each row draws its own box, so it can carry on to a second page */
  var MID = L + 118, inTable = false;
  function box(top, h, w, split){ ops.push(w + " w " + L + " " + (top - h).toFixed(1) + " " + (R - L) + " " + h.toFixed(1) + " re S"); if (split) ops.push(w + " w " + MID + " " + (top - h).toFixed(1) + " m " + MID + " " + top.toFixed(1) + " l S"); }
  function row(label, value){
    var v = pdfWrap(value, 13, true, R - MID - 24), h = v.length * 17 + 11; if (y - h < 96) page();
    box(y, h, 1, true); text(L + 12, y - 18, label, 12); v.forEach(function(t, i){ text(MID + 12, y - 18 - i * 17, t, 13, true); }); y -= h;
  }
  RQ.text.split(/\r?\n/).forEach(function(line){
    var m = RQ_LINE.exec(line.trim());
    if (m){
      if (!inTable){ inTable = true; y += 6; if (y < 200) page(); box(y, 27, 2); text(L + 12, y - 18, "Collection Details", 13, true); y -= 27; }
      row(m[1], m[2]); return;
    }
    if (inTable){ inTable = false; y -= 17; }
    if (!line.trim()){ y -= 9; return; }
    pdfWrap(line, 12, false, R - L).forEach(function(t){ room(); text(L, y, t, 12); y -= 17; });
  });
  pages.forEach(function(p, i){
    ops = p; rule(78, .75);
    pdfWrap("Confidential: this fax is meant only for the clinic named above. If it reached you by mistake, please tell us" + (s.email ? " at " + s.email : "") + " and destroy it.", 9, false, R - L - 70).forEach(function(t, k){ text(L, 64 - k * 11, t, 9); });
    var pn = (i + 1) + " of " + pages.length; text(R - pdfWidth(pn, 9), 64, pn, 9);
  });
  ops = pagesAt.ops; text(L + 110, pagesAt.y, String(pages.length), 12);
  var n = pages.length, objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Count " + n + " /Kids [" + pages.map(function(p, i){ return (5 + i * 2) + " 0 R"; }).join(" ") + "] >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"];
  pages.forEach(function(p, i){ var st = p.join("\n"); objs.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents " + (6 + i * 2) + " 0 R >>", "<< /Length " + st.length + " >>\nstream\n" + st + "\nendstream"); });
  var out = "%PDF-1.4\n", at = []; objs.forEach(function(o, i){ at.push(out.length); out += (i + 1) + " 0 obj\n" + o + "\nendobj\n"; });
  var x = out.length; out += "xref\n0 " + (objs.length + 1) + "\n0000000000 65535 f \n" + at.map(function(a){ return ("0000000000" + a).slice(-10) + " 00000 n \n"; }).join("") + "trailer\n<< /Size " + (objs.length + 1) + " /Root 1 0 R >>\nstartxref\n" + x + "\n%%EOF";
  return new Blob([out], { type: "application/pdf" });
}

/* ---------- Admin Settings, Requests ---------- */
function rqSettingsHTML(){
  var r = S.settings.request || {};
  return '<p class="hint">Where clinics are asked to reply. These go in every email and fax made with the Request button.</p><div class="fg">' +
    '<div class="fld full"><label class="lbl" for="rsEmail">Reply Email <span class="opt">Optional</span></label><input id="rsEmail" autocomplete="off" value="' + esc(r.email || "") + '" placeholder="results@plexusglobalinc.com"><span class="s">Leave it empty and replies go to whoever sends the request.</span></div>' +
    '<div class="fld full"><label class="lbl" for="rsCc">CC on Every Email <span class="opt">Optional</span></label><input id="rsCc" autocomplete="off" value="' + esc(r.cc || "") + '" placeholder="team@example.com"></div>' +
    '<div class="fld"><label class="lbl" for="rsFax">Reply Fax</label><input id="rsFax" autocomplete="off" value="' + esc(r.fax || "") + '" placeholder="805-555-0142"></div>' +
    '<div class="fld"><label class="lbl" for="rsPhone">Phone <span class="opt">Optional</span></label><input id="rsPhone" autocomplete="off" value="' + esc(r.phone || "") + '" placeholder="805-555-0100"><span class="s">Shown on faxes only.</span></div></div>' +
    '<p class="f-err" id="rsErr" hidden></p><div class="row-btns"><button type="button" class="btn primary" id="rsSave">Save</button></div>';
}
async function rqSaveSettings(){
  var er = $("#rsErr"), em = fmtEmails($("#rsEmail").value), cc = fmtEmails($("#rsCc").value), fx = fmtPhone($("#rsFax").value), ph = $("#rsPhone").value.trim(); er.hidden = true;
  if (badEmails(em).length || badEmails(cc).length || (fx && !goodFax(fx))){ er.textContent = badEmails(em).length || badEmails(cc).length ? "That email address doesn’t look right." : "A fax number needs 10 digits."; er.hidden = false; return; }
  try { await API.upsert("settings", { key: "request", value: { email: em, cc: cc, fax: fx, phone: ph ? fmtPhone(ph) || ph : "" } }, "key"); await reloadFor(["settings"]); if (document.activeElement) document.activeElement.blur(); renderSettings(); toast("Saved"); }
  catch(e){ toast("Couldn't save. " + errMsg(e)); }
}

document.addEventListener("click", function(ev){
  var b = ev.target.closest && ev.target.closest("[data-rq],[data-rq-way],[data-rq-dob],#rqGo,#rqCopy,#rqYes,#rqBack,#rqEdit,#rsSave"); if (!b) return;
  if (b.dataset.rq) openRequest(b.dataset.rq);
  else if (b.dataset.rqWay){ if (b.dataset.rqWay !== RQ.way){ rqKeep(); RQ.way = b.dataset.rqWay; rqPaint(); $("#rqTo").focus(); } }
  else if (b.hasAttribute("data-rq-dob")){ if (rqHold()) return; var id = RQ.id; $("#auxDialog").close(); openEntry(id, "fDob"); }
  else if (b.id === "rqGo") rqGo(false);
  else if (b.id === "rqCopy") rqGo(true);
  else if (b.id === "rqYes") rqYes();
  else if (b.id === "rqBack"){ RQ.step = 1; rqPaint(); }
  else if (b.id === "rqEdit") rqEditing($("#rqBody").hidden);
  else if (b.id === "rsSave") rqSaveSettings();
});
