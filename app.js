/* BAT Tracker: the tracker itself. The suggestion box lives in sugg.js. */
var APP_BUILD = "1.74";
var $ = function(s, r){ return (r || document).querySelector(s); };
var $$ = function(s, r){ return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
function esc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return { "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]; }); }
function uid(p){ return (p || "x") + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function lsGet(k, d){ try { var v = localStorage.getItem(k); return v == null ? d : v; } catch(e){ return d; } }
function lsSet(k, v){ try { localStorage.setItem(k, v); } catch(e){} }
function pad(n){ return (n < 10 ? "0" : "") + n; }
var MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function isTouch(){ return window.matchMedia && matchMedia("(pointer:coarse)").matches; }

/* Patch 1.33 (Josh): Requested removed; Escalate renamed (same key); emailed, faxed and two incoming statuses added.
   The database allows exactly these keys (sql/10). */
var STATUSES = [
  { k:"new", label:"New" },
  { k:"voicemail", label:"Left Voicemail" },
  { k:"follow_up", label:"Follow Up" },          /* Patch 1.35 (Josh) */
  { k:"emailed", label:"Emailed Request" },
  { k:"faxed", label:"Faxed Request" },
  { k:"escalate", label:"Escalated to Quest" },
  { k:"incoming_fax", label:"Results Incoming (Fax)" },
  { k:"incoming_email", label:"Results Incoming (Email)" }
];
var DOC_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>';
var CHEV_SVG = '<svg class="sf-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
function statusLabel(k){ var s = STATUSES.find(function(x){ return x.k === k; }); return s ? s.label : k; }

var S = {
  me: null, session: null, profiles: [], clients: [], sites: [], settings: {}, entries: [], events: [], sugg: new Map(),
  pendingDel: new Set(), openHist: new Set(), openNote: new Set(), noteDraft: {}, editEv: null, editDraft: "", loaded: false, live: true,
  f: { q: "", client: "", site: "", status: "", tier: "", sort: lsGet("bat.sort", "next"), dir: "asc" }
};
function isAdmin(){ return !!(S.me && S.me.is_admin); }
/* Patch 1.49 (Josh, Dec 9): after a note, an entry waits a number of business days that depends on its status, then it's
   due again. Josh's numbers: Left Voicemail 2, Results Incoming 1, Escalated to Quest 2, Emailed or Faxed 2, Follow Up 2
   (1.56). New has no wait after a note (1.56, Josh): a New entry waits until Needs Follow-Up After (3 business days since
   collection) whether or not it has a note. Admin Settings, Follow-Up Timing changes them (stored in settings "aging".waits).
   nudge: after this many notes with no result, the row suggests escalating to Quest (0 is off). Josh has no set rule
   ("only when we are not making any progress with the clinic"), so it's a suggestion, never automatic. The old single
   "snooze" setting (1.36) is no longer used. */
var WAIT_DEFAULT = { voicemail: 2, follow_up: 2, emailed: 2, faxed: 2, escalate: 2, incoming_fax: 1, incoming_email: 1 };
function aging(){
  var a = (S.settings.aging || {}), w = {};
  Object.keys(WAIT_DEFAULT).forEach(function(k){ var v = a.waits && a.waits[k]; w[k] = v == null || v === "" || isNaN(+v) ? WAIT_DEFAULT[k] : +v; });
  return { amber: +a.amber || 3, red: +a.red || 5, waits: w, nudge: a.nudge == null || isNaN(+a.nudge) ? 3 : +a.nudge };
}

/* ---------- toast (Task Hub Patch 1.20: moves into the top open dialog so it's never hidden behind one) ---------- */
var toastTimer = null, DLG_STACK = [];
function topDialog(){ for (var i = DLG_STACK.length - 1; i >= 0; i--) if (DLG_STACK[i].open) return DLG_STACK[i]; return null; }
function placeToast(){ var t = $("#toast"), host = topDialog() || document.body; if (t.parentNode === host) return false; host.appendChild(t); return true; }
$$("dialog").forEach(function(d){
  if (typeof d.showModal !== "function") return;
  var sm = d.showModal;
  d.showModal = function(){ var r = sm.apply(d, arguments); DLG_STACK = DLG_STACK.filter(function(x){ return x !== d; }); DLG_STACK.push(d); if ($("#toast").classList.contains("show")) placeToast(); return r; };
  d.addEventListener("close", function(){ DLG_STACK = DLG_STACK.filter(function(x){ return x !== d; }); if ($("#toast").parentNode === d) placeToast(); });
});
function toast(msg, actLabel, actFn, ms){
  var t = $("#toast"), b = $("#toastAct");
  $("#toastMsg").textContent = msg;
  if (actLabel){ b.hidden = false; b.textContent = actLabel; b.onclick = function(){ actFn(); hideToast(); }; } else { b.hidden = true; b.onclick = null; }
  if (placeToast() && !t.classList.contains("show")) void t.offsetWidth;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, ms || (actLabel ? 6500 : 3500));
}
function hideToast(){ $("#toast").classList.remove("show"); }
function errMsg(e){ var m = (e && (e.message || e.error_description)) || String(e || ""); return m.length > 160 ? m.slice(0, 157) + "…" : m; }

/* ---------- text helpers ---------- */
function titleCase(s){
  s = String(s || "").trim().replace(/\s+/g, " ");
  if (!s || /[a-z]/.test(s)) return s; /* only fix names typed in ALL CAPS */
  return s.toLowerCase().replace(/(^|[\s\-'’])([a-z])/g, function(m, a, b){ return a + b.toUpperCase(); })
    .replace(/\bMc([a-z])/g, function(m, c){ return "Mc" + c.toUpperCase(); })
    .replace(/\b(Ii|Iii|Iv)\b/g, function(m){ return m.toUpperCase(); });
}
/* "Last, First" becomes "First Last". No comma means it's already "First Last". */
function fixName(s){
  s = String(s || "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  if (s.indexOf(",") !== -1){
    var i = s.indexOf(","), last = s.slice(0, i).trim(), first = s.slice(i + 1).trim();
    s = (first + " " + last).trim();
  }
  return titleCase(s);
}
/* Patch 1.11: a name with no comma is taken as "First Last", but some come in last name first ("Garza Sofia").
   reversedName() returns the flipped name when the order looks backwards, else null. It never changes anything
   itself; the entry form asks.
   Patch 1.61 (Josh: a re-uploaded PDF's transposed name got no question): it now weighs how common each word is as a
   first name and as a surname (NAME_FREQ in names.js, from the Census lists) instead of checking two short lists. It
   asks when the other order is at least NAME_ODDS times likelier. Names that work both ways ("Thomas James", "Jordan
   Ramos") stay below that and are left alone. FIRST_NAMES and SURNAMES below are extras the Census lists miss
   (nicknames, newer and Hispanic names): a word in them counts as fairly common (NAME_EXTRA). A word on no list is
   treated as a rare surname more than a rare first name, since the Census has 88,000 surnames but only 5,500 first
   names. On made-up samples: about 93 in 100 backwards names asked, under 1 in 1,000 normal names asked wrongly (the
   old lists: 61 and 8). If it misses a name or asks wrongly, add the word to the right extra list. */
var FIRST_NAMES = new Set(("aaron abel abigail abraham adam adan adela adolfo adrian adriana agustin aida aidan aiden alan albert alberto alejandra alejandro alex alexa alexander alexandra alexis alfonso alfredo alice alicia alison allison alma alondra alyssa amanda amber amelia amy ana andre andrea andres andrew andy angel angela angelica angelina angie anita ann anna anne annette anthony antonio april araceli ariana ariel armando arturo ashley audrey austin ava barbara beatriz becky ben benjamin bernardo beth betty beverly bianca bill billy blanca bobby brad bradley brandon brandy brenda brendan brett brian briana brianna bridget brittany brooke bryan caitlin caleb cameron camila candace carina carla carlos carmen carol carolina caroline carrie casey cassandra catherine cecilia cesar chad charlene charles charlotte chelsea cheryl chloe chris christian christina christine christopher cindy claire clara claudia cody colin connor courtney cristian cristina crystal cynthia daisy dakota dale dalia dana daniel daniela danielle danny darlene darren david dawn debbie deborah debra denise dennis derek diana diane diego dolores dominic donald donna dora doris dorothy dustin dylan eddie edgar eduardo edward edwin efrain eileen elaine elena eli elijah elisa elizabeth ella ellen emily emma emmanuel enrique eric erica erik erika erin ernesto esmeralda esperanza esteban estela esther ethan eva evan evelyn fabian fatima felipe felix fernanda fernando frances francisco frank gabriel gabriela gabriella gary genesis george gerardo gilbert gina gisela gladys gloria grace graciela greg gregory guadalupe guillermo gustavo haley hannah heather hector heidi helen hilda hugo humberto ian irene iris isaac isabel isabella isaiah ismael israel itzel ivan jack jackie jacob jacqueline jaime jake jamie jared jasmin jasmine jason javier jeffrey jenna jennifer jenny jeremiah jeremy jerry jesse jessica jesus jill jimmy joan joann joanna joaquin jocelyn joe joel johanna john johnny jon jonathan jorge jose josefina joseph josephine joshua josue juan juana julia julian juliana julie julio justin karen karina karla katherine kathleen kathy katie kayla keith kelsey kenneth kevin kim kimberly kristen kristin kyle laura lauren leah leonardo leslie leticia liliana lillian linda lindsay lindsey lisa liz lizbeth lorena lorenzo lori lourdes lucas lucia luis luisa luz lydia madison maggie manuel marcela marcia marco marcos margaret margarita maria mariah mariana maribel marie marilyn mario marisol marissa mark marlene martha mary matthew maya mayra megan melanie melissa mercedes miguel michael michelle miranda miriam moises monica monique nancy naomi natalia natalie nathan nathaniel nayeli nestor nicholas nick nicole noah noemi nora norma octavio olga olivia omar orlando oscar pablo pamela patricia patrick paul paula pedro peggy peter priscilla rachel rafael ramiro randy raquel raul rebecca regina ricardo richard rita robert roberto rocio rodolfo rodrigo rogelio ronald rosa rosalba rosario rose rosemary ruben ruth sabrina salvador samantha samuel sandra sara sarah sergio shannon sharon shawn sheila shirley silvia sofia sonia sophia stacy stephanie stephen steven susan susana sylvia tamara tammy tanya teresa terri tiffany timothy tina tony tracy travis valeria valerie vanessa veronica vicente victor victoria virginia wendy william xavier yesenia yolanda yvette yvonne zachary " +
  "abby al alfie ally beto bob bobbie cathy charlie chuck dan dave don ed fred freddie freddy greg jen jess jim jose luis kate katy ken larry lupe mandy matt meg mike mikey mindy nacho nate pancho paco pat patty pete phil rich rick ricky rob ron sam sandy steve sue ted terry tom tommy toni val vicky " +
  "jayden brayden kayden jaden jaylen jalen jaylin ayden caden kaden nevaeh makenzie harper peyton payton yaritza ximena aaliyah skylar skyler makayla mikayla addison braden liam brooklyn jaylene jayla anahi abril dayana yareli jazlyn arely yamileth devante dashawn jaylon keanu " +
  "allen bailey bruce carter cole cooper craig dean douglas glenn gordon grant henry howard hunter james jordan kelly lee lewis marshall martin mason mitchell morgan murray nelson parker ray ross russell scott spencer taylor thomas tyler wade warren wayne").split(" "));
var SURNAMES = new Set(("acosta aguilar aguirre alvarado alvarez anderson avila ayala baker barajas barrera bautista bell benitez brooks brown bustamante cabrera calderon campbell campos cardenas carrillo castaneda castillo castro cervantes chavez chen clark collins contreras cortez cruz davis delacruz delgado diaz dominguez duran edwards espinoza estrada evans fernandez figueroa flores fuentes gallegos garcia garza gomez gonzales gonzalez gray green guerrero gutierrez guzman hall harris hernandez herrera hill huerta ibarra jackson jimenez johnson jones juarez kim king lara le lopez lozano luna macias maldonado marquez martinez medina mejia mendez mendoza meza miller miranda molina montes montoya mora morales moreno munoz murphy navarro nguyen nunez ochoa ortega ortiz pacheco padilla patel perez pham phillips ramirez ramos rangel reyes rios rivera robinson rodriguez rojas romero rosales ruiz salas salazar salinas sanchez sandoval santiago santos serrano silva smith solis soto suarez tran trujillo valdez valencia valenzuela vargas vasquez vazquez vega velasquez velazquez villa villanueva walker white williams wilson wright young zamora " +
  "allen bailey bruce carter cole cooper craig dean douglas glenn gordon grant henry howard hunter james jordan kelly lee lewis marshall martin mason mitchell morgan murray nelson parker ray ross russell scott spencer taylor thomas tyler wade warren wayne").split(" "));
function nameKey(w){ return String(w || "").toLowerCase().normalize("NFD").replace(/[^a-z]/g, ""); }
var NAME_ODDS = 20, NAME_EXTRA = 0.01, NAME_RARE_FIRST = 0.0001, NAME_RARE_LAST = 0.0005, NAME_MAPS = null;
function nameMaps(){
  if (NAME_MAPS) return NAME_MAPS;
  var read = function(packed, extra){
    var m = new Map();
    String(packed || "").split("|").forEach(function(g){ var i = g.indexOf(":"); if (i < 1) return; var pct = Math.pow(10, -(+g.slice(0, i)) / 4); g.slice(i + 1).split(" ").forEach(function(n){ if (n) m.set(n, pct); }); });
    extra.forEach(function(n){ if (!m.has(n)) m.set(n, NAME_EXTRA); });
    return m;
  };
  var nf = window.NAME_FREQ || {};
  return (NAME_MAPS = { first: read(nf.first, FIRST_NAMES), last: read(nf.last, SURNAMES) });
}
/* how many times likelier "b a" is than "a b" */
function nameOdds(a, b){
  var m = nameMaps(), f = function(x){ return m.first.get(nameKey(x)) || NAME_RARE_FIRST; }, l = function(x){ return m.last.get(nameKey(x)) || NAME_RARE_LAST; };
  return (f(b) * l(a)) / (f(a) * l(b));
}
function reversedName(name){
  var w = String(name || "").replace(/\s+/g, " ").trim().split(" "), suf = "";
  if (!w[0] || /,/.test(name)) return null;
  if (w.length > 2 && /^(jr|sr|ii|iii|iv)\.?$/i.test(w[w.length - 1])) suf = " " + w.pop();
  if (w.length < 2 || w.length > 4) return null;
  var a = w[0], b = w[1], z = w[w.length - 1];
  if (nameOdds(a, b) >= NAME_ODDS) return w.slice(1).join(" ") + " " + a + suf;                       /* "Garza Sofia Maria" */
  if (w.length > 2 && nameOdds(a, z) >= NAME_ODDS) return z + " " + w.slice(0, -1).join(" ") + suf;   /* "Garza Lopez Sofia" */
  return null;
}
function fmtPhone(s){
  var d = String(s == null ? "" : s).replace(/\D/g, "");
  if (d.length === 11 && d[0] === "1") d = d.slice(1);
  return d.length === 10 ? d.slice(0, 3) + "-" + d.slice(3, 6) + "-" + d.slice(6) : String(s == null ? "" : s).trim();
}
function cleanText(s){ return String(s == null ? "" : s).replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").trim(); }
/* Patch 1.43 (Audit 1, A6): a date has to exist on the calendar (no 02/31). The database refuses impossible dates with
   a technical message, so the form catches them first. */
function realDate(y, mo, d){ var t = new Date(y, mo - 1, d); return mo >= 1 && mo <= 12 && t.getFullYear() === y && t.getMonth() === mo - 1 && t.getDate() === d; }
/* "11/30/2026 9:01 AM PT" -> "2026-11-30"; null when there's no date or it isn't a real one */
function collectedOn(s){
  var m = String(s || "").match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); if (!m) return null;
  var y = +m[3]; if (y < 100) y += 2000;
  var mo = +m[1], d = +m[2]; if (!realDate(y, mo, d)) return null;
  return y + "-" + pad(mo) + "-" + pad(d);
}
/* DOB typed as 8/25/1987, 08-25-87, 1987-08-25, 08251987 or 082587 -> "1987-08-25". undefined when it isn't a real
   date or is in the future (Patch 1.43, A6). A two-digit year is 2000s only if that makes the donor at least 14. */
function parseDob(s){
  s = String(s || "").trim(); if (!s) return null;
  var dg = s.match(/^(\d{2})(\d{2})(\d{4}|\d{2})$/); if (dg) s = dg[1] + "/" + dg[2] + "/" + dg[3];
  var y, mo, d, m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m){ y = +m[1]; mo = +m[2]; d = +m[3]; }
  else {
    m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2}|\d{4})$/); if (!m) return undefined;
    y = +m[3]; mo = +m[1]; d = +m[2];
    if (m[3].length === 2) y += (2000 + y > new Date().getFullYear() - 14 ? 1900 : 2000);
  }
  if (y < 1900 || !realDate(y, mo, d)) return undefined;
  var iso = y + "-" + pad(mo) + "-" + pad(d);
  return iso > ymd(new Date()) ? undefined : iso;
}
function showDob(iso){ if (!iso) return ""; var p = String(iso).split("-"); return p.length === 3 ? p[1] + "/" + p[2] + "/" + p[0] : iso; }
function dayStart(d){ var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
/* US federal holidays as observed (Saturday moves to Friday, Sunday to Monday). Patch 1.7: business days skip these. */
var HOLI = {};
function ymd(d){ return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
function nthWeekday(y, m, wd, n){ var d = new Date(y, m, 1); d.setDate(1 + ((wd - d.getDay() + 7) % 7) + (n - 1) * 7); return d; }
function lastWeekday(y, m, wd){ var d = new Date(y, m + 1, 0); d.setDate(d.getDate() - ((d.getDay() - wd + 7) % 7)); return d; }
function observed(d){ var w = d.getDay(); if (w === 6) d.setDate(d.getDate() - 1); else if (w === 0) d.setDate(d.getDate() + 1); return d; }
function holidaysFor(y){
  if (HOLI[y]) return HOLI[y];
  var set = new Set();
  [new Date(y, 0, 1), new Date(y, 5, 19), new Date(y, 6, 4), new Date(y, 10, 11), new Date(y, 11, 25), new Date(y + 1, 0, 1)]
    .forEach(function(d){ set.add(ymd(observed(d))); });
  [nthWeekday(y, 0, 1, 3), nthWeekday(y, 1, 1, 3), lastWeekday(y, 4, 1), nthWeekday(y, 8, 1, 1), nthWeekday(y, 9, 1, 2), nthWeekday(y, 10, 4, 4)]
    .forEach(function(d){ set.add(ymd(d)); });
  return (HOLI[y] = set);
}
function isHoliday(d){ return holidaysFor(d.getFullYear()).has(ymd(d)); }
function businessDaysSince(iso){ return businessDaysBetween(iso, new Date()); }
function businessDaysBetween(iso, toDate){
  if (!iso) return 0;
  var from = dayStart(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso + "T00:00:00" : iso), to = dayStart(toDate), n = 0;
  if (from >= to) return 0;
  var d = new Date(from); d.setDate(d.getDate() + 1);
  while (d <= to){ var w = d.getDay(); if (w !== 0 && w !== 6 && !isHoliday(d)) n++; d.setDate(d.getDate() + 1); }
  return n;
}
function daysSince(isoDate){
  if (!isoDate) return null;
  var p = isoDate.split("-"), d = new Date(+p[0], +p[1] - 1, +p[2]);
  return Math.round((dayStart(new Date()) - d) / 86400000);
}
function fmtStamp(iso){
  if (!iso) return "";
  var d = new Date(iso), h = d.getHours(), now = new Date();
  var date = MONTHS[d.getMonth()] + " " + d.getDate() + (d.getFullYear() !== now.getFullYear() ? ", " + d.getFullYear() : "");
  return date + ", " + ((h % 12) || 12) + ":" + pad(d.getMinutes()) + (h < 12 ? " AM" : " PM");
}
function fmtDay(iso){ if (!iso) return ""; var d = new Date(iso); return MONTHS[d.getMonth()] + " " + d.getDate(); }
function norm(s){ return String(s || "").toLowerCase().replace(/[^a-z0-9]/g, ""); }
function copyText(t, label){
  var done = function(){ toast((label || "Copied") + ": " + t); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, function(){ toast("Couldn't copy. Select it and copy by hand."); });
  else toast("Couldn't copy. Select it and copy by hand.");
}

/* ---------- clients and sites ---------- */
function clientByAccount(a){ a = String(a || "").replace(/\D/g, ""); return S.clients.find(function(c){ return c.account === a; }) || null; }
function clientsByName(n){ var k = norm(n); if (!k) return []; return S.clients.filter(function(c){ return norm(c.name) === k; }); }
function clientsLike(n){ var k = norm(n); if (k.length < 3) return []; return S.clients.filter(function(c){ return norm(c.name).indexOf(k) !== -1; }); }
/* resolves whatever was typed in the Client box: an account number, a name, or "NAME (account)" */
function resolveClient(raw){
  var t = String(raw || "").trim(); if (!t) return { state:"empty" };
  var m = t.match(/\((\d{6,})\)\s*$/) || t.match(/^(\d{6,})$/) || t.match(/^(\d{6,})\s*[·\-]/);
  if (m){ var c = clientByAccount(m[1]); return c ? { state:"ok", c:c } : { state:"unknown-acct", account:m[1] }; }
  var ex = clientsByName(t); if (ex.length === 1) return { state:"ok", c:ex[0] };
  if (ex.length > 1) return { state:"pick", list:ex };
  var lk = clientsLike(t); if (lk.length === 1) return { state:"ok", c:lk[0] };
  if (lk.length > 1 && lk.length <= 6) return { state:"pick", list:lk };
  return { state:"none" };
}
/* Audit 4 (D3): by name only when exactly one saved site has that name, and never one whose code is different. Quest
   has hundreds of sites sharing a name ("Concentra"), and the first match used to win: a second clinic with the same name
   showed the first one's city, email and notes, and saving it overwrote the first one's city and email. */
function sitesNamed(name){ var n = norm(name); return n ? S.sites.filter(function(s){ return norm(s.name) === n; }) : []; }
function paintSiteSame(){
  var el = $("#siteSame"), nm = $("#fSiteName"), cd = $("#fSiteCode"); if (!el || !nm) return;
  var n = sitesNamed(nm.value).length, show = n > 1 && !(cd && cd.value.trim());
  el.hidden = !show;
  el.textContent = show ? n + " saved sites have this name. Type the Site Code to fill in the rest." : "";
}
/* Audit 5 (E1): the code, if it really names one clinic, else "". Some results print "ZZ" or a ZIP where the site code goes
   (clinics outside Quest's network), and those were trusted: a second ZZ clinic got the first one's name, city, email and
   fax, and saving it overwrote the first one's record. Quest has no all-number codes and none of these placeholders. */
function siteCode(code){
  var c = String(code || "").trim().toUpperCase(); if (!c) return "";
  if (typeof questOf === "function" && questOf(c)) return c;
  return /^\d+(-\d+)?$/.test(c) || /^(Z{2,}|X{2,}|N\/?A|NONE|UNK|UNKNOWN|TBD)$/.test(c) ? "" : c;
}
function siteFor(code, phone, name){
  var c = siteCode(code), p = fmtPhone(phone);
  var hit = c && S.sites.find(function(s){ return siteCode(s.code) === c; });
  /* Patch 1.66: the same phone means the same site (Josh), except when both have a code and the codes differ. Quest lists
     94 phones shared by two or more sites (Dec 18), and a shared phone used to put one clinic's email on another. */
  if (!hit && p && p.length === 12){
    var ph = S.sites.filter(function(s){ return s.phone === p && !(c && siteCode(s.code) && siteCode(s.code) !== c); });
    if (ph.length > 1){ var n = norm(name); ph = ph.filter(function(s){ return n && norm(s.name) === n; }); if (ph.length !== 1) return null; }
    hit = ph[0];
  }
  if (hit) return hit;
  var same = sitesNamed(name);
  if (same.length !== 1 || (c && siteCode(same[0].code) && siteCode(same[0].code) !== c)) return null;
  return same[0];
}
/* Audit 5 (E2): which clinic an entry belongs to, for the Site filter, N at This Site, the shading and the Clinic Report.
   They used the name alone, so two clinics sharing a name (49 names in Quest's network) were counted as one. */
function siteKey(e){
  var s = siteOf(e), c = siteCode(e.site_code) || (s ? siteCode(s.code) : ""), n = norm(siteName(e));
  return c ? "c:" + c : s ? "s:" + s.id : n ? "n:" + n : "";
}
/* Audit 5 (E8): the account decides the client, so a client renamed in Admin Settings shows its new name on every entry */
function clientName(e){ var c = e.client_account ? clientByAccount(e.client_account) : null; return (c && c.name) || e.client_name || ""; }
/* Patch 1.17: "elk grove village il" or "ELK GROVE VILLAGE, IL" -> "Elk Grove Village, IL" */
function fmtCity(s){
  s = String(s || "").replace(/\s+/g, " ").trim(); if (!s) return "";
  var m = s.match(/^(.*?)[,\s]+([A-Za-z]{2})\.?$/), city = m ? m[1].replace(/,\s*$/, "") : s, st = m ? m[2].toUpperCase() : "";
  if (!/[A-Z]/.test(city) || !/[a-z]/.test(city)) city = city.toLowerCase().replace(/(^|[\s\-'’.])([a-z])/g, function(x, a, b){ return a + b.toUpperCase(); });
  return st ? city + ", " + st : city;
}
/* Saves a row, and if the database doesn't have one of its columns yet (a migration not run), drops that column
   and tries again. Returns { saved, dropped: [column names] }. */
async function saveTolerant(fn, row){
  var dropped = [];
  for (var tries = 0; tries < 4; tries++){
    try { return { saved: await fn(row), dropped: dropped }; }
    catch(e){
      var m = errMsg(e).match(/'([a-z_]+)' column|column "?([a-z_]+)"? (?:of relation \S+ )?does not exist/i), col = m && (m[1] || m[2]);
      if (!col || !(col in row)) throw e;
      delete row[col]; dropped.push(col);
    }
  }
  throw new Error("Couldn't save");
}
/* Patch 1.17: an entry shows its own city, or the remembered site's, so typing it once covers every entry for that site */
function cityOf(e){ if (e.site_city) return e.site_city; var s = (e.site_code || e.site_phone || e.site_name) ? siteFor(e.site_code, e.site_phone, e.site_name) : null; if (s && s.city) return s.city; var q = typeof questOf === "function" ? questOf(e.site_code) : null; return q ? questCity(q) : ""; }
/* Patch 1.56 (Josh: "BUILD IT"): the site's local time, to help pick call times. Worked out from the state in Site City,
   State, never from the zone in ESP's collected time (Josh, Dec 3: "ESP always defaults to central time regardless").
   States split between two zones use their main zone, with the best-known cities on the other side listed in
   TZ_CITY; anything else in those states gets "(most of ST)" in the tooltip so nobody trusts it blindly. */
var TZ_INFO = { "America/Los_Angeles": ["PT", "Pacific"], "America/Denver": ["MT", "Mountain"], "America/Boise": ["MT", "Mountain"],
  "America/Phoenix": ["MT", "Arizona, no daylight saving"], "America/Chicago": ["CT", "Central"], "America/New_York": ["ET", "Eastern"],
  "America/Anchorage": ["AKT", "Alaska"], "Pacific/Honolulu": ["HT", "Hawaii"], "America/Puerto_Rico": ["AT", "Atlantic"] };
var TZ_STATE = (function(){
  var z = {}, put = function(tz, list){ list.split(" ").forEach(function(st){ z[st] = tz; }); };
  put("America/Los_Angeles", "CA WA NV OR"); put("America/Boise", "ID"); put("America/Phoenix", "AZ"); put("America/Denver", "CO MT NM UT WY");
  put("America/Chicago", "AL AR IL IA LA MN MS MO OK WI KS NE ND SD TX TN");
  put("America/New_York", "CT DE DC GA ME MD MA NH NJ NY NC OH PA RI SC VT VA WV MI IN KY FL");
  put("America/Anchorage", "AK"); put("Pacific/Honolulu", "HI"); put("America/Puerto_Rico", "PR");
  return z;
})();
var TZ_SPLIT = "OR ID KS NE ND SD TX TN MI IN KY FL".split(" ");
var TZ_CITY = (function(){
  var z = {}, put = function(st, tz, list){ list.split(",").forEach(function(c){ z[st + ":" + c.trim()] = tz; }); };
  put("OR", "America/Boise", "ontario, nyssa, vale");
  /* Audit 3: the Navajo Nation in Arizona changes its clocks like Mountain time; the rest of Arizona doesn't */
  put("AZ", "America/Denver", "window rock, tuba city, chinle, kayenta, ganado, fort defiance, shiprock");
  put("ID", "America/Los_Angeles", "coeur d'alene, post falls, hayden, sandpoint, moscow, lewiston, grangeville, bonners ferry, kellogg, rathdrum, orofino");
  put("KS", "America/Denver", "goodland, sharon springs, tribune, syracuse");
  put("NE", "America/Denver", "scottsbluff, gering, alliance, sidney, chadron, kimball, ogallala, mitchell, bridgeport");
  put("ND", "America/Denver", "dickinson, bowman, beach, hettinger, mott, new england");
  put("SD", "America/Denver", "rapid city, spearfish, sturgis, belle fourche, hot springs, custer, lead, deadwood, box elder");
  put("TX", "America/Denver", "el paso, horizon city, socorro, anthony, canutillo, van horn");
  put("TN", "America/New_York", "knoxville, chattanooga, johnson city, kingsport, bristol, cleveland, oak ridge, morristown, maryville, alcoa, sevierville, gatlinburg, pigeon forge, greeneville, elizabethton, athens, lenoir city, dayton, newport, jefferson city");
  put("MI", "America/Chicago", "iron mountain, kingsford, menominee, ironwood, bessemer, wakefield, iron river");
  put("IN", "America/Chicago", "gary, hammond, east chicago, merrillville, crown point, hobart, portage, valparaiso, michigan city, la porte, laporte, schererville, munster, highland, griffith, dyer, st. john, cedar lake, lowell, chesterton, evansville, newburgh, mount vernon, princeton, boonville, tell city, jasper, rockport");
  put("KY", "America/Chicago", "bowling green, paducah, owensboro, hopkinsville, henderson, madisonville, murray, mayfield, glasgow, russellville, franklin, princeton, benton, central city, greenville, fort campbell, oak grove, scottsville");
  put("FL", "America/Chicago", "pensacola, panama city, panama city beach, lynn haven, callaway, fort walton beach, destin, niceville, crestview, navarre, milton, gulf breeze, defuniak springs, marianna, chipley, bonifay, valparaiso");
  return z;
})();
function siteZone(e){
  var c = fmtCity(cityOf(e)), m = c.match(/^(.*), ([A-Z]{2})$/); if (!m) return null;
  var st = m[2], city = m[1].toLowerCase().replace(/^saint /, "st. ").replace(/^st /, "st. ").replace(/[’]/g, "'"), tz = TZ_CITY[st + ":" + city] || TZ_STATE[st];
  if (!tz) return null;
  return { tz: tz, st: st, sure: TZ_SPLIT.indexOf(st) === -1 || !!TZ_CITY[st + ":" + city] };
}
function siteTimeHTML(e){
  var z = siteZone(e); if (!z) return "";
  var t; try { t = new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: z.tz }); } catch(x){ return ""; }
  var info = TZ_INFO[z.tz] || ["", ""];
  var tip = "Local time at the site now (" + info[1] + (z.sure ? "" : ", most of " + z.st + "; parts of " + z.st + " are on another zone") + "). Based on the state in Site City, State.";
  return '<span class="lt' + (z.sure ? "" : " guess") + '" title="' + esc(tip) + '">' + CLOCK_SVG + esc(t) + " " + info[0] + (z.sure ? "" : "?") + '</span>';
}
/* Patch 1.27 (Josh): email address(es) for each collection site, kept on the remembered site (sites.email, sql/08) so
   they outlive entries, like site names and codes. Typed once in the entry form, filled in for that site afterward,
   shown under the phone. Several can be kept, separated by commas. */
/* Patch 1.28: Quest's name for the site code wins wherever a site name is shown (Josh, Dec 4) */
function siteName(e){ var q = typeof questOf === "function" ? questOf(e.site_code) : null; return (q && q.name) || e.site_name || ""; }
function phoneOf(e){ var q = !e.site_phone && typeof questOf === "function" ? questOf(e.site_code) : null; return e.site_phone || (q && q.phone ? fmtPhone(q.phone) : ""); }
function emailOf(e){ var s = (e.site_code || e.site_phone || e.site_name) ? siteFor(e.site_code, e.site_phone, e.site_name) : null; return (s && s.email) || ""; }
/* Audit 6 (F7): "Results Desk <results@clinic.com>", the way Outlook copies an address, was refused. With <...> around an address,
   only the addresses are kept, each once. */
function fmtEmails(s){
  s = String(s || "");
  if (/<\s*(mailto:)?[^<>\s]+@[^<>\s]+\s*>/i.test(s)) s = Array.from(new Set((s.match(/[^\s,;<>"'()]+@[^\s,;<>"'()]+/g) || []).map(function(x){ return x.toLowerCase().replace(/^mailto:/, ""); }))).join(", ");
  return s.split(/[\s,;]+/).map(function(x){ return x.trim().toLowerCase().replace(/^mailto:/, ""); }).filter(Boolean).join(", ");
}
function badEmails(s){ return fmtEmails(s).split(", ").filter(function(x){ return x && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(x); }); }
/* Patch 1.66 (Josh): "need a place to log collection site fax numbers as well. this information should be saved and retained like
   all other clinic details". Kept on the remembered site (sites.fax, sql/21), like emails. Until the team saves one, Quest's
   site list supplies it (questFax: about 9 in 10 of Quest's sites have one; its blanks and "0" are ignored). */
function questFax(q){ var x = q ? fmtPhone(q.fax) : ""; return goodFax(x) ? x : ""; }
function goodFax(x){ return /^\d{3}-\d{3}-\d{4}$/.test(x) && !/^(\d)\1\1-\1{3}-\1{4}$/.test(x); }
function faxOf(e){ var s = siteOf(e); return (s && s.fax) || (typeof questOf === "function" ? questFax(questOf(e.site_code)) : ""); }
var FAX_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9V3.5h10V9M7 17.5H4.5A1.5 1.5 0 0 1 3 16v-5.5A1.5 1.5 0 0 1 4.5 9h15a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 1-1.5 1.5H17"/><path d="M7 14h10v6.5H7z"/></svg>';
var MAIL_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></svg>';
var CLOCK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';
var PIN_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z"/><circle cx="12" cy="10" r="2.3"/></svg>';
function siteOf(e){ return (e.site_code || e.site_phone || e.site_name) ? siteFor(e.site_code, e.site_phone, e.site_name) : null; }
/* The Clinic Notes hover card lives on the page body (one shared element), because the list clips anything that sticks
   out of it. It opens below the button, or above when there isn't room. Until 1.68 it also showed Site Instructions. */
function siTipEl(){ var d = $("#siTip"); if (!d){ d = document.createElement("div"); d.id = "siTip"; d.className = "si-tip"; d.setAttribute("role", "tooltip"); d.hidden = true; document.body.appendChild(d); } return d; }
function showSiTip(btn){
  var d = siTipEl();
  d.dataset.cn = btn.dataset.cn; d.innerHTML = cnTipHTML(btn.dataset.cn);
  d.hidden = false;
  var r = btn.getBoundingClientRect(), w = d.offsetWidth, h = d.offsetHeight;
  var left = Math.max(8, Math.min(r.left + r.width / 2 - 22, innerWidth - w - 8));
  var top = r.bottom + 8 + h <= innerHeight - 8 ? r.bottom + 8 : Math.max(8, r.top - 8 - h);
  d.style.left = left + "px"; d.style.top = top + "px"; d.classList.toggle("up", top < r.top);
}
function hideSiTip(){ var d = $("#siTip"); if (d) d.hidden = true; }
document.addEventListener("mouseover", function(ev){ var b = ev.target.closest && ev.target.closest(".cn-btn.has"); if (b) showSiTip(b); else if (!document.querySelector(".cn-btn.has:focus-visible")) hideSiTip(); });
/* Audit 5 (E7): a redraw can take the button away without the mouse ever leaving it, which left the card on screen */
function tipFollow(){ var d = $("#siTip"); if (!d || d.hidden) return; var b = $('.cn-btn.has[data-cn="' + d.dataset.cn + '"]'); if (b) showSiTip(b); else hideSiTip(); }
document.addEventListener("mouseout", function(ev){ var b = ev.target.closest && ev.target.closest(".cn-btn.has"); if (b && !b.contains(ev.relatedTarget)) hideSiTip(); });
document.addEventListener("focusin", function(ev){ var b = ev.target.closest && ev.target.closest(".cn-btn.has"); if (b && b.matches(":focus-visible")) showSiTip(b); else hideSiTip(); });
window.addEventListener("scroll", hideSiTip, { passive: true });
document.addEventListener("click", function(ev){ if (ev.target.closest && ev.target.closest("[data-cn]")) hideSiTip(); }, true);
async function rememberSite(code, name, phone, city, email, clearEmail, fax, clearFax){
  name = String(name || "").trim(); phone = fmtPhone(phone); code = siteCode(code); city = fmtCity(city); email = fmtEmails(email); fax = fmtPhone(fax);
  if (!name) return null;
  var ex = siteFor(code, phone, name);
  try {
    if (ex){
      var patch = {};
      if (code && !siteCode(ex.code)) patch.code = code;
      if (phone && !ex.phone) patch.phone = phone;
      if (ex.name !== name && (code && ex.code === code)) patch.name = name;
      if (city && ex.city !== city) patch.city = city;
      if ((email && ex.email !== email) || (!email && clearEmail && ex.email)) patch.email = email;
      if ((fax && ex.fax !== fax) || (!fax && clearFax && ex.fax)) patch.fax = fax;
      if (Object.keys(patch).length){ patch.updated_at = new Date().toISOString(); await saveTolerant(function(r){ return API.update("sites", ex.id, r); }, patch); }
      return ex;
    } else { var ns = { code: code, name: name, phone: phone }; if (city) ns.city = city; if (email) ns.email = email; if (fax) ns.fax = fax; return (await saveTolerant(function(r){ return API.insert("sites", r); }, ns)).saved; }
  } catch(e){ return ex || null; /* the site directory is a convenience; never block a save on it */ }
}

/* ---------- loading and live updates ---------- */
/* Patch 1.46 (Audit 2, B11): a slower, older load can't replace what a newer one brought in */
var LOAD_N = 0, LOADED_N = {};
function applyLoaded(t, rows, n){ if ((LOADED_N[t] || 0) > n) return; LOADED_N[t] = n; applyTable(t, rows); }
async function loadEverything(){
  var n = ++LOAD_N, d = await API.loadAll();
  ["profiles", "clients", "sites", "settings", "entries", "entry_events", "suggestions", "site_notes"].forEach(function(t){ applyLoaded(t, d[t], n); });
  if (typeof questRefresh === "function"){ await questRefresh(); questHistory(); }
  S.loaded = true; S.synced = new Date(); S.syncErr = false;
}
function applyTable(t, rows){
  rows = rows || [];
  if (t === "profiles"){ S.profiles = rows; var me = S.session && S.session.user; S.me = rows.find(function(p){ return me && p.id === me.id; }) || S.me; }
  else if (t === "clients") S.clients = rows.slice().sort(function(a, b){ return a.name.localeCompare(b.name) || a.account.localeCompare(b.account); });
  else if (t === "sites") S.sites = rows;
  else if (t === "settings"){ var o = {}; rows.forEach(function(r){ o[r.key] = r.value; }); S.settings = o; }
  else if (t === "entries") S.entries = rows;
  else if (t === "entry_events") S.events = rows;
  else if (t === "site_notes") setSiteNotes(rows);   /* 1.67, sites.js */
  else if (t === "suggestions"){ var m = new Map(); rows.forEach(function(r){ m.set(r.id, suggFromRow(r)); }); S.sugg = m; }
}
var reloadT = {}, reloadQ = {};
var RETRY_MS = 15000;
/* Patch 1.46 (B2): the line says "Trying again", so every failed refresh really does */
function syncFailed(){ S.syncErr = true; paintSync(); clearTimeout(reloadT.full); reloadT.full = setTimeout(refreshAll, RETRY_MS); }
function onLive(t, status){
  if (t === "__status"){ S.live = status === "SUBSCRIBED"; if (S.live) S.downAt = 0; else if (!S.downAt) S.downAt = Date.now(); $("#offline").hidden = S.live || !S.loaded; paintSync(); if (S.live && S.loaded) refreshAll(); return; }
  reloadQ[t] = true;
  clearTimeout(reloadT.all);
  reloadT.all = setTimeout(async function(){
    var ts = Object.keys(reloadQ), n = ++LOAD_N; reloadQ = {};
    try {
      var rows = await Promise.all(ts.map(function(x){ return API.load(x); }));
      ts.forEach(function(x, i){ applyLoaded(x, rows[i], n); });
      if (ts.indexOf("entries") !== -1 && typeof questRefresh === "function") await questRefresh();
      S.synced = new Date(); S.syncErr = false; renderAll(ts);
    } catch(e){
      /* Patch 1.43 (A14): say so and try again, instead of quietly showing old data */
      ts.forEach(function(x){ reloadQ[x] = true; }); S.syncErr = true; paintSync();
      clearTimeout(reloadT.retry); reloadT.retry = setTimeout(function(){ onLive(ts[0]); }, RETRY_MS);
    }
  }, 250);
}
async function refreshAll(){ clearTimeout(reloadT.full); try { await loadEverything(); renderAll(); paintSync(); } catch(e){ syncFailed(); } }
/* Patch 1.46 (B1): if the live connection has been down for 20 seconds, start a new one, and refresh the list meanwhile,
   so a tab left open overnight (or a network that blocks live connections) still shows the team's changes. */
function liveWatch(){
  if (S.live || !S.loaded || !S.downAt || document.hidden || Date.now() - S.downAt < 20000) return;
  S.downAt = Date.now(); API.subscribe(onLive); refreshAll();
}
setInterval(liveWatch, 5000);
window.addEventListener("online", function(){ if (S.loaded && !S.live && S.downAt){ S.downAt = 1; liveWatch(); } });
/* Patch 1.43 (A7): automatic redraws (live changes, the once-a-minute tick) wait while a status menu has the focus,
   since redrawing closes an open menu. They run as soon as it loses focus. */
/* 1.46 (B8): only while someone is there. A menu left with the focus used to freeze the list until it was clicked away. */
function listBusy(){ var a = document.activeElement; return !!(a && a.classList && a.classList.contains("status-sel")) && Date.now() - UPD.last < 60000; }
function renderSoon(){ if (listBusy()){ S.renderLater = true; return; } S.renderLater = false; render(); }
function renderAll(ts){
  if (!ts || ts.some(function(t){ return t !== "suggestions"; })) renderSoon();
  if (!ts || ts.indexOf("suggestions") !== -1 || ts.indexOf("profiles") !== -1){ if (window.suggChanged) suggChanged(); }
  if (!ts || ts.indexOf("profiles") !== -1) paintMe();
  csLive(ts);
  if ($("#setDialog").open && ts && ts.some(function(t){ return t === "clients" || t === "profiles" || t === "settings"; })) renderSettings(true);
}

/* Patch 1.8: a line saying when the list last got the team's changes. Patch 1.20 (Josh): the Refresh button is gone;
   a hard refresh (Ctrl+F5) is the one sure way to get both the newest data and the newest version, so the page says
   so plainly (#hardRefresh). Automatic updates (1.13) still run. */
var HARD_KEYS = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "") ? ["⌘", "Shift", "R"] : ["Ctrl", "F5"];
function hardKeysHTML(){ return HARD_KEYS.map(function(k){ return '<kbd>' + k + '</kbd>'; }).join('<span class="kplus">+</span>'); }
function hardKeysText(){ return HARD_KEYS.join(" + "); }
function clock(d){ var h = d.getHours(); return ((h % 12) || 12) + ":" + pad(d.getMinutes()) + (h < 12 ? " AM" : " PM"); }
function paintSync(){
  var el = $("#syncLine"); if (!el) return;
  el.classList.toggle("off", !S.live || !!S.syncErr);
  $("#syncTxt").textContent = (S.syncErr ? "Couldn’t get the team’s latest changes. Trying again." : S.live ? "Live. The team’s changes show up on their own." : "Live updates are reconnecting.") + (S.synced ? " Updated " + clock(S.synced) + "." : "");
}
(function(){
  var hr = $("#hardKeys"); if (hr) hr.innerHTML = hardKeysHTML();
  $$("[data-hard-text]").forEach(function(el){ el.textContent = hardKeysText(); });
})();
setInterval(paintSync, 30000);

/* Patch 1.13 (Josh): nobody should need Ctrl+F5. The tracker stays open all day (live data), so an open tab kept
   running old code after a push. Every 5 minutes, and whenever the tab comes back into view, it reads version.json
   (never from the browser's cache). When the build there differs from APP_BUILD it shows a line under the toolbar
   and updates itself as soon as it's safe: the tab is in the background, or nobody has touched it for a minute, and
   no pop-up is open, no box has the cursor and no note or suggestion is half typed. "Update Now" does it at once.
   The reload goes to index.html?u=<build> so the browser can't hand back its saved copy; the ?u= is tidied off the
   address on load. If a reload for that build already happened this session and the old code still loaded (the
   host can lag a few minutes), it waits for Update Now instead of reloading again. */
var UPD = { pending: null, last: Date.now() };
async function checkForUpdate(){
  if (UPD.pending) return UPD.pending;
  try {
    var r = await fetch("version.json?t=" + Date.now(), { cache: "no-store" });
    if (!r.ok) return null;
    var b = String(((await r.json()) || {}).build || "");
    if (b && b !== APP_BUILD){ UPD.pending = b; paintUpdate(); tryUpdate(); }
  } catch(e){ /* offline or not published yet: try again later */ }
  return UPD.pending;
}
function updateBusy(){
  if (document.querySelector("dialog[open]") || S.docUp.size) return true;   /* 1.48: a PDF is still being saved */
  /* 1.46 (B8): the cursor sitting in the search box or a filter counts for 10 minutes, not forever */
  var a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && Date.now() - UPD.last < 10 * 60000) return true;
  if (S.entries.some(function(e){ return S.openNote.has(e.id) && (S.noteDraft[e.id] || "").trim(); })) return true;   /* a note whose row is filtered out */
  if (S.editEv && S.events.some(function(v){ return v.id === S.editEv; })) return true;
  return Array.prototype.some.call(document.querySelectorAll("textarea"), function(t){ return t.value.trim() && t.offsetParent; });
}
function tryUpdate(){
  if (!UPD.pending || updateBusy()) return;
  var tried = null; try { tried = sessionStorage.getItem("bat.updTried"); } catch(e){}
  if (tried === UPD.pending) return;
  if (document.hidden || Date.now() - UPD.last > 60000) doReload();
}
function doReload(){
  try { sessionStorage.setItem("bat.updTried", UPD.pending || ""); } catch(e){}
  location.replace(location.pathname + "?u=" + encodeURIComponent(UPD.pending || Date.now()) + location.hash);
}
function paintUpdate(){
  var el = $("#updLine"); if (!el) return;
  el.hidden = !UPD.pending;
}
$("#updNow").addEventListener("click", function(){ doReload(); });
["pointerdown", "keydown", "wheel", "touchstart"].forEach(function(t){ document.addEventListener(t, function(){ UPD.last = Date.now(); }, { passive: true, capture: true }); });
document.addEventListener("visibilitychange", function(){ if (document.hidden) tryUpdate(); else checkForUpdate(); });
setInterval(checkForUpdate, 5 * 60000);
setInterval(tryUpdate, 15000);
if (/[?&]u=/.test(location.search)){ try { history.replaceState(null, "", location.pathname + location.hash); } catch(e){} }

/* ---------- derived ---------- */
function eventsFor(id){ return S.events.filter(function(e){ return e.entry_id === id; }).sort(function(a, b){ return a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : b.id - a.id; }); }
function liveEntries(){ return S.entries.filter(function(e){ return !S.pendingDel.has(e.id); }); }
/* Patch 1.5: follow-up aging never starts before the collection date. A collection date typed wrong and then fixed
   (or imported with a typo) used to leave the age counting from the wrong date. */
function followUpFrom(e){
  var t = e.touched_at;
  if (e.collected_on){ var c = e.collected_on + "T00:00:00"; if (!t || new Date(c) > new Date(t)) return c; }
  return t;
}
/* Patch 1.7 (Josh): the colored age counts business days since the collection date, not since the last follow-up.
   Entries with no collection date count from when they were added. */
function collectionAge(e){ return businessDaysSince(e.collected_on || e.created_at); }
/* Patch 1.12 (Josh): the pill is green until it reaches the red mark (5 by default), then red. No amber. The other
   setting (stored as "amber" so no database change was needed) now only decides when an entry counts as Needs Follow-Up. */
function ageLevel(e){ return collectionAge(e) >= aging().red ? "red" : "green"; }
/* Patch 1.36 (Josh): a note means someone reached out, so the entry leaves Needs Follow-Up for 2 business days (Admin
   Settings, "Hide after a note for"; 0 turns this off), then comes back if the result still isn't in. Only notes count,
   not status changes. Before 1.36 it was business days since collection alone. */
function lastNoteAt(e){ var n = S.events.filter(function(v){ return v.entry_id === e.id && v.kind === "note"; }).map(function(v){ return v.created_at; }).sort().pop(); return n || null; }
function noteCount(e){ return S.events.filter(function(v){ return v.entry_id === e.id && v.kind === "note"; }).length; }
function addBusinessDays(from, n){ var d = dayStart(from), k = 0; while (k < n){ d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6 && !isHoliday(d)) k++; } return d; }
/* Patch 1.49 (Josh): priority clients jump the line in Next Up. Starred in Admin Settings, Client List; stored by account
   number in settings "priority" ({accounts:[...]}), so the list of names stays out of the repo. Josh named Global Elite. */
function priorityAccounts(){ var p = S.settings.priority; return (p && Array.isArray(p.accounts)) ? p.accounts.map(String) : []; }
function isPriority(e){ return !!e.client_account && priorityAccounts().indexOf(String(e.client_account)) !== -1; }
/* Patch 1.49: where an entry stands. tier is one of
     never  past "Needs Follow-Up after" and nobody has added a note yet
     due    has notes, and the wait for its status since the last note is over
     wait   a note was added and the wait for its status isn't over (back = the day it's due again)
     young  too soon after collection to chase (back = the day it's due)
   Only notes start a wait (1.36, Josh); the status picks how long. New never waits on a note (1.56, Josh: "if it is new,
   it should fall under the waiting category until we reach 3 business days since the collection"), so a New entry is
   young until then, and after that due (never contacted, or due if someone left a note). */
var FS_CACHE = null;
function followState(e){
  if (FS_CACHE && FS_CACHE.has(e.id)) return FS_CACHE.get(e.id);
  var a = aging(), age = collectionAge(e), last = lastNoteAt(e), st = { attempts: noteCount(e), priority: isPriority(e), age: age, since: null, back: null, tier: "" };
  if (age < a.amber){ st.tier = "young"; st.back = addBusinessDays(e.collected_on ? e.collected_on + "T00:00:00" : e.created_at, a.amber); }
  if (last) st.since = businessDaysSince(last);
  if (last && e.status !== "new"){
    var w = e.status in a.waits ? a.waits[e.status] : 2;
    if (w && st.since < w){ var b = addBusinessDays(last, w); st.tier = "wait"; if (!st.back || b > st.back) st.back = b; }
  }
  if (!st.tier) st.tier = last ? "due" : "never";
  st.nudge = a.nudge > 0 && st.attempts >= a.nudge && ["escalate", "incoming_fax", "incoming_email"].indexOf(e.status) === -1;
  if (FS_CACHE) FS_CACHE.set(e.id, st);
  return st;
}
/* the header's three groups: never, due, and wait (which includes young) */
function tierGroup(e){ var t = followState(e).tier; return t === "young" ? "wait" : t; }
function needsFollowUp(e){ var t = followState(e).tier; return t === "never" || t === "due"; }
/* Patch 1.47: Quest's Primary ID is usually the state and driver's license number. Social Security numbers don't belong on
   the tracker (Josh, Dec 3: no SSNs), so an ID shaped like one (9 digits, with or without dashes) keeps only its last four. */
var SSN_RE = /^\d{3}-?\d{2}-?\d{4}$/;
function tidyPid(v){ v = String(v || "").replace(/\s+/g, "").toUpperCase(); return SSN_RE.test(v) ? v.slice(-4) : v; }
function searchHit(e, q){
  if (!q) return true;
  /* Patch 1.42 (Josh picked these): donor name, file number, specimen ID, site name, client name and account only.
     Patch 1.47 (Josh): and the Primary ID.
     Dropped: DOB, "No DOB on CCF", collected date, site city, phone and email, notes (and the collector in 1.41).
     Each searched field is marked .sq in rowHTML so highlightSearch marks only these. */
  var pid = e.primary_id || "", hay = [e.donor_name, e.file_number, e.specimen_id, pid, pid.replace(/-/g, ""), siteName(e), clientName(e), e.client_account].join(" ").toLowerCase();
  return q.toLowerCase().split(/\s+/).every(function(w){ return hay.indexOf(w) !== -1 || (SSN_RE.test(w) && pid === w.slice(-4)); });
}
/* Patch 1.53 (Josh): with a filter on, adding a note moved the row out of Due Now or Never Contacted before he could change
   its status. A row someone works on (opens the note box, saves a note, changes the status, saves the form) stays in that
   filtered list for KEEP_MS after the last action, with a line saying it no longer matches. Changing any filter or the
   search drops the kept rows. Only for the person doing the work; teammates' lists aren't affected. */
var KEEP_MS = 3 * 60000, KEEP = new Map(), KEEP_SIG = "", KEEP_ORDER = [];
function filterSig(){ var f = S.f; return [f.q.trim(), f.client, f.site, f.status, f.tier].join("|"); }
function keepInView(id){
  var sig = filterSig(); if (sig === "||||") return;
  if (sig !== KEEP_SIG){ KEEP.clear(); KEEP_SIG = sig; }
  KEEP.set(id, Date.now() + KEEP_MS);
  /* 1.54 (Josh): the row also keeps its place. Remember the order on screen right before the change. */
  KEEP_ORDER = Array.from(document.querySelectorAll("#list .row[data-id]")).map(function(r){ return r.dataset.id; });
}
/* 1.54: rows being worked on (kept) go back to where they were on screen, right after the row that was above them,
   instead of moving with the sort (a note moves a Next Up row from due to waiting, for example). */
function holdPlaces(list){
  var now = Date.now(), held = KEEP_ORDER.filter(function(id){ var t = KEEP.get(id); return t && t > now && list.some(function(e){ return e.id === id; }); });
  if (!held.length) return list;
  var hs = new Set(held), rest = list.filter(function(e){ return !hs.has(e.id); });
  held.forEach(function(id){
    var e = list.find(function(x){ return x.id === id; }), i = KEEP_ORDER.indexOf(id), at = 0;
    for (var j = i - 1; j >= 0; j--){ var k = rest.findIndex(function(x){ return x.id === KEEP_ORDER[j]; }); if (k !== -1){ at = k + 1; break; } }
    rest.splice(at, 0, e);
  });
  return rest;
}
function matchesFilters(e, skipTier){
  var f = S.f;
  if (f.client && e.client_account + "|" + clientName(e) !== f.client) return false;
  if (f.site && siteKey(e) !== f.site) return false;
  if (f.status && e.status !== f.status) return false;
  if (f.tier && !skipTier && tierGroup(e) !== f.tier) return false;
  return searchHit(e, f.q.trim());
}
function filtered(){
  var sig = filterSig(), now = Date.now();
  if (sig !== KEEP_SIG){ KEEP.clear(); KEEP_SIG = sig; KEEP_ORDER = []; }
  S.kept = new Set();
  return liveEntries().filter(function(e){
    if (matchesFilters(e)) return true;
    var t = KEEP.get(e.id); if (t && t > now){ S.kept.add(e.id); return true; }
    return false;
  });
}
function cmp(a, b){ return a < b ? -1 : a > b ? 1 : 0; }
/* Patch 1.8: every column header sorts. One click A to Z (oldest first for dates), a second click Z to A.
   Ties keep a sensible order (by site, then collection date) whichever way the main column runs. */
var SORTS = {
  donor:     { label: "Donor", v: function(e){ return (e.donor_name || "").toLowerCase() || "~"; } },
  collected: { label: "Collected", v: function(e){ return e.collected_on || "9999"; } },
  site:      { label: "Collection Site", v: function(e){ return (norm(siteName(e)) || "~") + "|" + siteKey(e); } },
  client:    { label: "Client", v: function(e){ return clientName(e).toLowerCase() || "~"; } },
  status:    { label: "Status", v: function(e){ return statusLabel(e.status).toLowerCase(); } },
  touched:   { label: "Notes", v: function(e){ return new Date(followUpFrom(e)).getTime() || 0; } },
  /* Patch 1.49 (Josh): what to work on first. Due entries come first: priority clients, then never contacted, then the
     rest, oldest collection first. Then everything waiting, by the day it's due again. */
  next:      { label: "Next Up", v: function(e){
    var s = followState(e), now = s.tier === "never" || s.tier === "due";
    return now ? "0|" + (s.priority ? 0 : 1) + (s.tier === "never" ? 0 : 1) + "|" + (e.collected_on || "9999")
               : "1|" + (s.back ? ymd(s.back) : "9999") + "|" + (s.priority ? 0 : 1) + "|" + (e.collected_on || "9999");
  } }
};
function sortEntries(list){
  var k = SORTS[S.f.sort] ? S.f.sort : "next", sg = S.f.dir === "desc" ? -1 : 1, coll = function(e){ return e.collected_on || "9999"; };
  return list.slice().sort(function(a, b){
    return sg * cmp(SORTS[k].v(a), SORTS[k].v(b)) ||
      (k === "client" ? cmp(norm(siteName(a)), norm(siteName(b))) : 0) ||
      cmp(coll(a), coll(b)) || cmp((a.donor_name || "").toLowerCase(), (b.donor_name || "").toLowerCase());
  });
}
var ARROW_UP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
var ARROW_DN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>';
function headHTML(){
  var cols = ["donor", "collected", "site", "client", "status", "touched"];
  return '<div class="cols lh">' + cols.map(function(k){
    var on = S.f.sort === k, desc = on && S.f.dir === "desc", word = k === "collected" || k === "touched" ? (desc ? "newest first" : "oldest first") : (desc ? "Z to A" : "A to Z");
    return '<div' + (on ? ' aria-sort="' + (desc ? "descending" : "ascending") + '"' : "") + '><button type="button" class="lh-sort' + (on ? " on" : "") + '" data-sort="' + k + '" title="' + (on ? "Sorted " + word + ". Click to reverse." : "Click to sort") + '">' +
      SORTS[k].label + '<span class="lh-ar">' + (desc ? ARROW_DN : ARROW_UP) + '</span></button></div>';
  }).join("") + '<div></div></div>';
}
function groupKey(e){ var k = S.f.sort; return k === "client" ? e.client_account + clientName(e) : k === "site" ? siteKey(e) : null; }

/* ---------- render ---------- */
var COPY_I = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';
var CHECK_I = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
var STACK_I = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l8 4-8 4-8-4 8-4zM4 12l8 4 8-4M4 16l8 4 8-4"/></svg>';
/* Patch 1.5: when the list isn't sorted (or filtered) by site, flag sites with more than one pending result */
function siteMoreHTML(e){
  var k = siteKey(e), n = (S.siteN && S.siteN.get(k)) || 0;
  if (!k || n < 2 || S.f.sort === "site" || S.f.site) return "";
  return '<button type="button" class="site-more" data-site="' + esc(k) + '" title="Show every pending result at this site">' + STACK_I + n + ' at This Site</button>';
}
/* Patch 1.57 (Josh, "I think we've over-complicated the filtering system"): "N at This Site" just picks that site in the
   Site filter and leaves the search and other filters alone. All Sites (or Clear All Filters) is the way back. 1.55's
   Back to Previous View (`SITE_BACK`, `siteBack`, `#fBack`) was removed with it; see Patch 1.55 in CHANGELOG.md. */
function showSite(k){
  var e = liveEntries().find(function(x){ return siteKey(x) === k; });
  S.f.site = k; render(); window.scrollTo({ top: 0, behavior: window.__nofx ? "auto" : "smooth" });
  var shown = filtered().length, n = (S.siteN && S.siteN.get(k)) || 0;
  toast("Showing " + (e ? siteName(e) : "this site") + (shown < n ? " (" + shown + " of its " + n + " match your other filters)" : "") + ". Pick All Sites to go back.");
}
var EDIT_I = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4"/></svg>';
function render(){
  paintClearSearch();
  if (!S.loaded) return;
  var keep = keepNoteDrafts();
  paintFilters(); paintSync();
  FS_CACHE = new Map(); Promise.resolve().then(function(){ FS_CACHE = null; tipFollow(); });   /* one render's worth of caching */
  /* 1.59 (Josh, from Audit 3's list): the header counts follow the search and the Client, Site and Status filters. The pills
     don't narrow each other, so they still add up to the pending number shown. The site flag still counts everything. */
  var all = liveEntries(), nT = { never: 0, due: 0, wait: 0 }, nf = !!(S.f.q.trim() || S.f.client || S.f.site || S.f.status);
  var base = nf ? all.filter(function(e){ return matchesFilters(e, true); }) : all;
  base.forEach(function(e){ nT[tierGroup(e)]++; });
  /* Patch 1.37 (Josh): the header counts are buttons. 1.49 (Josh): Never Contacted, Due Now and Waiting (they add up to
     pending); clicking one filters to it, the one in use is filled in with a check, clicking it again turns it off.
     1.57 (Josh): pending is a plain count, the pills no longer change the sort, and the header's own Clear Filters pill is
     gone (Clear All Filters in the toolbar is the one way to clear). */
  var fOn = !!(S.f.q || S.f.client || S.f.site || S.f.status || S.f.tier), CHK = '<svg class="chip-chk" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
  /* Audit 3 (C5): the pill in use stays, showing 0, until it's turned off; it used to vanish and leave a hidden filter on */
  var pill = function(k, cls, word, tip){ var on = S.f.tier === k; return nT[k] || on ? '<button type="button" class="chip ' + cls + (on ? " on" : "") + '" data-chip="' + k + '" aria-pressed="' + on + '" title="' + tip + '">' + (on ? CHK : "") + '<b>' + nT[k] + '</b> ' + word + '</button>' : ""; };
  $("#counts").innerHTML = (nf ? '<span class="chip total" title="Entries matching your search and filters, out of every entry still waiting on a result"><b>' + base.length + '</b> of ' + all.length + ' pending</span>'
                              : '<span class="chip total" title="Every entry still waiting on a result"><b>' + all.length + '</b> pending</span>') +
    pill("never", "hot", "never contacted", "Old enough to chase and nobody has added a note yet") +
    pill("due", "due", "due now", "Contacted before, and the wait after the last note is over") +
    pill("wait", "wait", "waiting", "Waiting after a note, or too soon after collection");
  S.siteN = new Map(); all.forEach(function(e){ var k = siteKey(e); if (k) S.siteN.set(k, (S.siteN.get(k) || 0) + 1); });
  var list = holdPlaces(sortEntries(filtered())), box = $("#list");
  var anyF = S.f.q || S.f.client || S.f.site || S.f.status || S.f.tier;
  $("#fClear").hidden = !anyF;  /* 1.50: shown for any filter or search (1.47 hid it for a search alone when the toolbar was fuller) */
  $("#resultN").textContent = anyF ? "Showing " + list.length + " of " + all.length : "";
  if (!all.length){ box.innerHTML = '<div class="empty"><h2>Nothing pending</h2><p>Every BAT result is in. Add an entry when a new one goes missing.</p></div>'; return; }
  if (!list.length){ box.innerHTML = '<div class="empty"><h2>No matches</h2><p>Nothing matches these filters. <button type="button" class="linkish" data-clear>Clear all filters</button></p></div>'; return; }
  var act = document.activeElement;
  var evFocus = act && act.matches && act.matches("[data-ev-input]") ? { id: act.dataset.evInput, s: act.selectionStart, e: act.selectionEnd } : null;
  var band = 0, last = null, html = headHTML();
  list.forEach(function(e, i){
    var g = groupKey(e), start = false;
    if (g !== null){ if (i > 0 && g !== last){ band = 1 - band; start = true; } last = g; }
    html += rowHTML(e, g === null ? "" : (band ? " b1" : "") + (start ? " gstart" : ""));
  });
  box.innerHTML = html;
  highlightSearch(box);
  restoreNoteDrafts(keep);
  if (evFocus){ var ta = $('[data-ev-input="' + evFocus.id + '"]'); if (ta){ ta.focus({ preventScroll: true }); try { ta.setSelectionRange(evFocus.s, evFocus.e); } catch(x){} } }
  /* Headings sit under the header, plus the sticky search bar on wide screens (Patch 1.39; --topH and --barH are measured below). */
  $$(".lh").forEach(function(x){ x.style.top = "calc(var(--topH," + $(".top").offsetHeight + "px) + var(--barH,0px))"; });
}
/* Patch 1.26 (Josh): highlight exactly what the search matched in each result ("mat" lit up the collector's
   surname and he had to hunt for it). Wraps each match in <mark class="hit">, skipping buttons, menus and
   boxes. (Until 1.42 a match only in an older note added an "is in an older note" line.)
   Patch 1.41 (Josh): collectors aren't searched. Patch 1.42: only the fields `searchHit` reads are searched, each
   marked .sq in rowHTML, and only text inside .sq is highlighted. Notes aren't searched, so the "is in an older
   note" line is gone. */
function highlightSearch(box){
  var q = String(S.f.q || "").trim().toLowerCase(); if (!q) return;
  var terms = q.split(/\s+/).filter(Boolean).sort(function(a, b){ return b.length - a.length; });
  var re = new RegExp("(" + terms.map(function(t){ return t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("|") + ")", "gi");
  var skip = "select,option,textarea,input,script,style,.btn,.linkish,.missing,.c-acts";
  box.querySelectorAll(".row").forEach(function(row){
    var nodes = [], n;
    row.querySelectorAll(".sq").forEach(function(sq){
      var w = document.createTreeWalker(sq, NodeFilter.SHOW_TEXT, null);
      while ((n = w.nextNode())){ if (n.nodeValue && n.parentNode && !n.parentNode.closest(skip)){ re.lastIndex = 0; if (re.test(n.nodeValue)) nodes.push(n); } }
    });
    nodes.forEach(function(t){
      var frag = document.createDocumentFragment(), parts = t.nodeValue.split(re);
      parts.forEach(function(p, i){ if (!p) return; if (i % 2){ var m = document.createElement("mark"); m.className = "hit"; m.textContent = p; frag.appendChild(m); } else frag.appendChild(document.createTextNode(p)); });
      t.parentNode.replaceChild(frag, t);
    });
  });
}
/* Patch 1.49 (Josh): one line under the status saying why the entry is or isn't due */
var STAR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>';
var FS_SAY = { voicemail: ["Voicemail left", ", no callback"], emailed: ["Emailed", ", no reply"], faxed: ["Faxed", ", no reply"], escalate: ["Escalated to Quest", ", check with Quest"],
  incoming_fax: ["Clinic said it’s coming", ", not here yet"], incoming_email: ["Clinic said it’s coming", ", not here yet"] };
function bdAgo(n){ return n === 0 ? "today" : n === 1 ? "1 business day ago" : n + " business days ago"; }
function shortDay(d){ return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }); }
function nextText(e, st){
  var say = FS_SAY[e.status];
  if (st.tier === "never") return "Never contacted";
  if (st.tier === "due") return say ? say[0] + " " + bdAgo(st.since) + say[1] : "Last note " + bdAgo(st.since);
  return "Next follow-up " + shortDay(st.back);
}
function nextHTML(e, st){
  var tip = { never: "Old enough to chase and nobody has added a note yet", due: "The wait after the last note is over", wait: "Waiting after a note. How long depends on the status (Admin Settings, Follow-Up Timing)", young: "Waiting until " + aging().amber + " business days after collection (Admin Settings, Follow-Up Timing, Needs Follow-Up After)" }[st.tier];
  return '<div class="next ' + st.tier + '" title="' + tip + '">' + esc(nextText(e, st)) + '</div>' +
    (st.nudge ? '<div class="nudge" title="A suggestion only. Escalate when the clinic isn’t making progress or won’t send results to Plexus.">' + st.attempts + ' notes so far. Escalate to Quest?</div>' : "");
}
function rowHTML(e, cls){
  var ev = eventsFor(e.id), notes = ev.filter(function(v){ return v.kind === "note"; }), latest = notes[0];
  var lvl = ageLevel(e), bd = collectionAge(e), fs = followState(e);
  /* Patch 1.9 (Josh): "Added by" until someone adds a note or changes the status, then "Touched by" */
  var lastEv = ev.filter(function(v){ return v.kind === "note" || v.kind === "status"; })[0];
  var touched = lastEv ? "Touched by " + esc(e.touched_by_name || lastEv.author_name || "Someone") + " · " + esc(fmtDay(e.touched_by_name ? e.touched_at : lastEv.created_at))
              : e.touched_by_name ? "Added by " + esc(e.touched_by_name) + (e.created_by ? " · " + esc(fmtDay(e.created_at)) : "")
              : "Not followed up yet";
  var ageTxt = bd === 0 ? (e.collected_on ? "Collected today" : "Added today") : bd + " business day" + (bd === 1 ? "" : "s");
  var histOpen = S.openHist.has(e.id), noteOpen = S.openNote.has(e.id);
  var qOf = typeof questOf === "function" ? questOf(e.site_code) : null, sitePhone = phoneOf(e);
  /* Patch 1.20 (Josh): History is for notes and status changes only; who added the entry already shows under Status */
  var hist = ev.filter(function(v){ return v.kind === "note"; });  /* 1.33 (Josh): History shows notes only, no status changes */
  var opts = STATUSES.map(function(s){ return '<option value="' + s.k + '"' + (s.k === e.status ? " selected" : "") + '>' + s.label + '</option>'; }).join("");
  return '<div class="cols row' + cls + '" data-id="' + e.id + '">' +
    '<div class="c" data-l="Donor"><div class="main sq"><span class="name-edit" role="button" tabindex="0" data-edit="' + e.id + '" title="Click to open this entry">' + (esc(e.donor_name) || '<span class="note-empty">No name</span>') + '</span></div>' +
      '<div class="sub">' + (e.dob ? 'DOB <b class="copyable mono" data-copy="' + esc(showDob(e.dob)) + '" title="Click to copy">' + esc(showDob(e.dob)) + '</b>' : e.dob_missing ? '<button type="button" class="missing quiet" data-edit="' + e.id + '" data-focus="fDob" title="The CCF in the results PDF had no date of birth. Click to add one.">No DOB on CCF</button>' : '<button type="button" class="missing" data-edit="' + e.id + '" data-focus="fDob">Add DOB</button>') + '</div>' +
      '<div class="sub">' + (e.file_number ? 'File # <b class="copyable mono sq" data-copy="' + esc(e.file_number) + '" title="Click to copy">' + esc(e.file_number) + '</b>' : '<button type="button" class="missing" data-edit="' + e.id + '" data-focus="fFile">Add File #</button>') + '</div>' +
      (e.primary_id ? '<div class="sub">Primary&nbsp;ID <b class="copyable mono sq" data-copy="' + esc(e.primary_id) + '" title="Primary ID from the results. Click to copy">' + esc(e.primary_id) + '</b></div>' : "") + '</div>' +
    '<div class="c" data-l="Collected"><div class="main mono when" style="font-weight:500;font-size:14.5px">' + (esc(e.collected) || "—") + '</div>' +
      (e.specimen_id ? '<div class="sub">Specimen&nbsp;ID <b class="copyable mono sq" data-copy="' + esc(e.specimen_id) + '" title="Click to copy">' + esc(e.specimen_id) + '</b></div>' : '<div class="sub warnline">No specimen ID</div>') +
      (e.test_reason ? '<div class="sub">Test&nbsp;Reason <b>' + esc(e.test_reason) + '</b></div>' : "") +
      '<span class="age ' + lvl + '" title="Business days since ' + (e.collected_on ? "collection" : "it was added") + ' (weekends and federal holidays don’t count)">' + ageTxt + '</span>' +
      '</div>' +
    '<div class="c" data-l="Collection Site"><div class="main sq" style="font-weight:500"' + (qOf && qOf.hours ? ' title="Hours: ' + esc(String(qOf.hours).split("|").join(" · ")) + '"' : "") + '>' + (esc(siteName(e)) || '<span class="note-empty">No site yet</span>') + (sitePhone ? "" : cnIconHTML(e)) + '</div>' + cnLineHTML(e) +
      (qOf && qOf.removed_on ? '<div class="sub site-flag">Dropped from Quest’s site list ' + esc(fmtListDate(qOf.removed_on)) + (qOf.new_code ? " (new code " + esc(qOf.new_code) + ")" : "") + '</div>' : qOf && qOf.temp_closed ? '<div class="sub site-flag">Temporarily closed: ' + esc(questClosedNote(qOf)) + '</div>' : "") +
      (cityOf(e) ? '<div class="sub city"><span class="ct">' + PIN_SVG + esc(cityOf(e)) + '</span>' + siteTimeHTML(e) + '</div>' : siteName(e) ? '<div class="sub"><button type="button" class="missing" data-edit="' + e.id + '" data-focus="fSiteCity">Add City</button></div>' : "") +
      (sitePhone ? '<div class="sub phone-l"><b class="copyable mono" data-copy="' + esc(sitePhone) + '" title="Click to copy">' + esc(sitePhone) + '</b>' + cnIconHTML(e) + '</div>' : "") +
      (faxOf(e) ? '<div class="sub site-fax">' + FAX_SVG + '<span>Fax <b class="copyable mono" data-copy="' + esc(faxOf(e)) + '" title="Fax number' + (siteOf(e) && siteOf(e).fax ? "" : " from Quest’s site list") + '. Click to copy">' + esc(faxOf(e)) + '</b></span></div>' : "") +
      (emailOf(e) ? '<div class="sub site-email">' + MAIL_SVG + '<span class="emails">' + emailOf(e).split(", ").map(function(m){ return '<b class="copyable" data-copy="' + esc(m) + '" title="Click to copy">' + esc(m).replace("@", "@<wbr>") + '</b>'; }).join("") + '</span></div>' : "") +
      (e.collector ? '<div class="sub coll">Collector: ' + esc(e.collector) + '</div>' : "") + siteMoreHTML(e) + '</div>' +
    '<div class="c" data-l="Client"><div class="main sq" style="font-weight:500;font-size:14.5px">' + (esc(clientName(e)) || '<span class="note-empty">No client</span>') + '</div>' +
      (e.client_account ? '<div class="sub mono sq">' + esc(e.client_account) + '</div>' : "") + (fs.priority ? '<span class="prio" title="Priority client: these come first in Next Up">' + STAR_SVG + 'Priority</span>' : "") + '</div>' +
    /* Patch 1.34 (Josh): long statuses wrap instead of being cut off. A native dropdown can't wrap, so a pill shows the
       label and the real dropdown sits invisibly on top of it (clicks and keyboard still open the normal list). */
    '<div class="c" data-l="Status"><label class="sr" for="st-' + e.id + '">Status</label><div class="status-wrap"><span class="status-face s-' + e.status + '" aria-hidden="true"><span class="sf-l">' + esc(statusLabel(e.status)) + '</span>' + CHEV_SVG + '</span><select class="status-sel s-' + e.status + '" id="st-' + e.id + '" data-status="' + e.id + '">' + opts + '</select></div>' +
      '<div class="sub">' + touched + '</div>' + nextHTML(e, fs) +
      (S.kept && S.kept.has(e.id) ? '<div class="kept-l" title="It stays a few minutes after your last change so you can finish, then leaves this filtered list.">' + (KEEP_ORDER.indexOf(e.id) === -1 && !eventsFor(e.id).some(function(v){ return v.kind !== "created"; }) ? "Doesn’t match this filter" : "No longer in this filter") + '. Leaves in a few minutes.</div>' : "") + '</div>' +
    '<div class="c c-notes" data-l="Notes">' +
      (latest ? '<p class="note">' + esc(latest.body) + '</p><p class="note-meta">' + esc(latest.author_name || "Someone") + ' · ' + esc(fmtStamp(latest.created_at)) + (latest.edited_at ? ' · edited' : "") +
        (latest.kind === "note" && latest.author && S.session && S.session.user && latest.author === S.session.user.id && canEditNotes() ? '<button type="button" class="ev-x" data-ev-edit="' + latest.id + '" data-ev-entry="' + e.id + '">Edit</button>' : "") + '</p>' : '<p class="note-empty">No notes yet</p>') +
      '<div class="note-acts"><button type="button" class="linkish" data-note="' + e.id + '"' + (noteOpen ? " hidden" : "") + '>+ Add Note</button>' +
        (hist.length ? '<button type="button" class="linkish" data-hist="' + e.id + '" aria-expanded="' + histOpen + '">' + (histOpen ? "Hide History" : "History · " + hist.length) + '</button>' : "") + '</div>' +
      (noteOpen ? noteFormHTML(e) : "") +
      (histOpen && hist.length ? histHTML(hist) : "") + '</div>' +
    '<div class="c c-acts"><div class="acts"><button type="button" class="btn got" data-got="' + e.id + '" title="Marks the result as in and removes this entry for everyone. You\'ll be asked to confirm.">' + CHECK_I + '<span class="got-l"><span>Result In</span><small>Removes Entry</small></span></button>' + rqBtnHTML(e) + '<button type="button" class="btn ghost" data-edit="' + e.id + '">' + EDIT_I + 'Edit</button>' +
      (S.docUp && S.docUp.has(e.id) ? '<span class="doc-up" role="status">Saving PDF…</span>' : e.doc_path ? '<button type="button" class="btn ghost" data-doc="' + e.id + '" title="Opens the results PDF in a new tab">' + DOC_SVG + 'View PDF</button>' : "") + '</div></div>' +
  '</div>';
}
/* Patch 1.40 (Josh): "we don't need this keep status option". The note box no longer has its own status menu;
   the status pill in the Status column is the one place to change it. */
function noteFormHTML(e){
  return '<div class="add-note" data-noteform="' + e.id + '"><label class="sr" for="nt-' + e.id + '">New note</label>' +
    '<textarea id="nt-' + e.id + '" placeholder="Called and left a voicemail for the front desk">' + esc(S.noteDraft[e.id] || "") + '</textarea>' +
    '<div class="an-row">' +
    '<button type="button" class="btn primary small" data-note-save="' + e.id + '">Save Note</button><button type="button" class="btn ghost small" data-note-cancel="' + e.id + '">Cancel</button></div>' +
    '<span class="kbd-hint">' + (/Mac|iPhone|iPad/.test(navigator.platform || "") ? "⌘" : "Ctrl") + '+Enter saves. Your name and the time are added for you.</span></div>';
}
function histHTML(ev){
  var me = S.session && S.session.user && S.session.user.id;
  return '<div class="hist">' + ev.map(function(v){
    var who = esc(v.author_name || "Someone"), when = esc(fmtStamp(v.created_at));
    if (v.kind === "status") return '<div class="ev st">' + who + ' changed status to <b>' + esc(statusLabel(v.body)) + '</b><div class="note-meta">' + when + '</div></div>';
    if (v.kind === "created") return '<div class="ev st">' + who + ' added the entry<div class="note-meta">' + when + '</div></div>';
    /* Patch 1.34 (Josh): edit your own notes; remove your own (the admin can still remove any). "edited" marks changed ones. */
    var own = v.author && v.author === me && canEditNotes(), canDel = v.author && ((v.author === me) || isAdmin());
    if (own && S.editEv === v.id) return '<div class="ev editing"><label class="sr" for="ev-ed-' + v.id + '">Edit note</label><textarea id="ev-ed-' + v.id + '" data-ev-input="' + v.id + '">' + esc(S.editDraft) + '</textarea>' +
      '<div class="row-btns"><button type="button" class="btn small primary" data-ev-save="' + v.id + '">Save Note</button><button type="button" class="btn small ghost" data-ev-cancel>Cancel</button></div></div>';
    return '<div class="ev"><span class="note">' + esc(v.body) + '</span><div class="note-meta">' + who + ' · ' + when + (v.edited_at ? ' · edited' : "") +
      (own ? '<button type="button" class="ev-x" data-ev-edit="' + v.id + '">Edit</button>' : "") + (canDel ? '<button type="button" class="ev-x" data-ev-del="' + v.id + '">Remove</button>' : "") + '</div></div>';
  }).join("") + '</div>';
}
/* Patch 1.46 (B3): drafts also go in S.noteDraft, so a half-typed note comes back after its row leaves the list for a
   while (a search, a filter, or a teammate's note moving it out of Needs Follow-Up). Cancel and Save clear it. */
function keepNoteDrafts(){
  var k = {}, a = document.activeElement;
  $$("[data-noteform]").forEach(function(f){ var id = f.dataset.noteform, t = $("#nt-" + id); if (S.openNote.has(id)) S.noteDraft[id] = t.value; k[id] = { t: t.value, focus: a === t, s: t.selectionStart, e: t.selectionEnd }; });
  return k;
}
function closeNote(id){ S.openNote.delete(id); delete S.noteDraft[id]; }
function restoreNoteDrafts(k){
  Object.keys(k).forEach(function(id){ var t = $("#nt-" + id); if (t){ t.value = k[id].t; if (k[id].focus){ t.focus({ preventScroll: true }); t.setSelectionRange(k[id].s, k[id].e); } } });
}
/* Audit 5 (E12): the list redraws at least once a minute; rebuilding a menu someone has open closes it or loses their place */
function setMenu(sel, html, cur){ if (sel._html !== html){ sel.innerHTML = html; sel._html = html; } if (sel.value !== cur) sel.value = cur; }
function paintFilters(){
  var all = liveEntries();
  var cmap = new Map(); all.forEach(function(e){ if (clientName(e) || e.client_account) cmap.set(e.client_account + "|" + clientName(e), clientName(e) || e.client_account); });
  var smap = new Map(), same = new Map();
  all.forEach(function(e){ var k = siteName(e) && siteKey(e), n = norm(siteName(e)); if (!k || smap.has(k)) return; smap.set(k, { name: siteName(e), n: n, tell: cityOf(e) || siteCode(e.site_code) || phoneOf(e) }); same.set(n, (same.get(n) || 0) + 1); });
  smap.forEach(function(x, k){ smap.set(k, x.name + (same.get(x.n) > 1 && x.tell ? " (" + x.tell + ")" : "")); });
  var opt = function(sel, first, map, cur){
    var items = Array.from(map.entries()).sort(function(a, b){ return a[1].localeCompare(b[1]); });
    if (cur && !map.has(cur)) items.unshift([cur, "(none left)"]);
    setMenu(sel, '<option value="">' + first + '</option>' + items.map(function(x){ return '<option value="' + esc(x[0]) + '">' + esc(x[1]) + '</option>'; }).join(""), cur);
  };
  opt($("#fClient"), "All Clients", cmap, S.f.client);
  opt($("#fSite"), "All Sites", smap, S.f.site);
  setMenu($("#fStatus"), '<option value="">All Statuses</option>' + STATUSES.map(function(s){ return '<option value="' + s.k + '">' + s.label + '</option>'; }).join(""), S.f.status);
  $("#fSort").value = S.f.sort;
  /* Patch 1.50: a filter that's in use is tinted green so it's clear what Clear All Filters will undo */
  [["#fClient", S.f.client], ["#fSite", S.f.site], ["#fStatus", S.f.status]].forEach(function(x){ $(x[0]).classList.toggle("on", !!x[1]); });
}

/* ---------- row actions ---------- */
async function setStatus(id, st){
  var e = S.entries.find(function(x){ return x.id === id; }); if (!e || e.status === st) return;
  keepInView(id);
  var old = e.status; e.status = st; render();
  try { var r = await API.update("entries", id, { status: st }); if (!r) throw new Error("GONE"); toast("Status changed to " + statusLabel(st)); }
  catch(err){ e.status = old; if (isGone(err)){ toast(GONE_MSG + " The status wasn't changed."); goneReload(); return; } render(); toast("Couldn't change the status. " + errMsg(err)); }
}
/* Patch 1.43 (A8): when a teammate already clicked Result In, a change to that entry matches nothing. Say so plainly. */
var GONE_MSG = "That entry was already removed from the tracker (someone clicked Result In).";
function isGone(err){ var m = errMsg(err); return m === "GONE" || m === "not found" || /foreign key/i.test(m); }
function goneReload(){ reloadFor(["entries", "entry_events"]).catch(function(){}); }
var NOTE_SAVING = new Set();  /* Patch 1.43 (A4): Ctrl+Enter twice saved the note twice */
async function saveNote(id){
  var t = $("#nt-" + id), body = t.value.trim();
  if (!body){ t.focus(); return; }
  if (NOTE_SAVING.has(id)) return; NOTE_SAVING.add(id);
  keepInView(id);
  var btn = $('[data-note-save="' + id + '"]'); if (btn){ btn.disabled = true; btn.textContent = "Saving…"; }
  try {
    await API.insert("entry_events", { entry_id: id, kind: "note", body: body.slice(0, 4000) });
    closeNote(id);
    await reloadFor(["entries", "entry_events"]);
    toast("Note saved");
  } catch(err){
    if (btn){ btn.disabled = false; btn.textContent = "Save Note"; }
    if (isGone(err)){ closeNote(id); toast(GONE_MSG + " The note wasn't saved."); goneReload(); }
    else toast("Couldn't save the note. " + errMsg(err));
  } finally { NOTE_SAVING.delete(id); }
}
/* Patch 1.46 (B4): runs after a save that worked, so a failed refresh here retries on its own instead of making the save
   look like it failed (people would save the same note twice). */
async function reloadFor(ts){
  var n = ++LOAD_N;
  try { var rows = await Promise.all(ts.map(function(x){ return API.load(x); })); ts.forEach(function(x, i){ applyLoaded(x, rows[i], n); }); }
  catch(e){ syncFailed(); }
  render();
}
/* Patch 1.3 (Josh): Result In asks first, says plainly that the row goes away for everyone and can't be undone.
   Cancel has the focus, so a stray Enter doesn't delete anything. No Undo afterward, to match what the box says. */
function resultIn(id){
  var e = S.entries.find(function(x){ return x.id === id; }); if (!e) return;
  var bits = [e.specimen_id ? "specimen " + e.specimen_id : "", siteName(e), clientName(e)].filter(Boolean).join(" · ");
  openAuxHTML('<div class="sheet-head"><h2>Remove This Entry?</h2></div>' +
    '<div class="confirm-who"><b>' + esc(e.donor_name || "This entry") + '</b>' + (bits ? '<span>' + esc(bits) + '</span>' : "") + '</div>' +
    '<p>Marking the result as in removes this row from the tracker for everyone, along with its notes' + (e.doc_path ? ", history and results PDF" : " and history") + '.</p>' +
    '<p class="confirm-warn">This can\'t be undone.</p>' +
    ("skip_log" in e ? '<label class="ri-skip"><input type="checkbox" id="riSkip"><span>Added by Mistake, Don\'t Count<small>Leaves it out of the Clinic Report</small></span></label>' : "") +
    '<div class="row-btns"><button type="button" class="btn danger-fill" id="riYes" data-id="' + esc(id) + '">' + CHECK_I + 'Yes, Remove It</button><button type="button" class="btn ghost" data-aux-close id="riNo" autofocus>Cancel</button></div>');
  setTimeout(function(){ var n = $("#riNo"); if (n) n.focus(); }, 30);
}
async function confirmResultIn(id){
  var btn = $("#riYes"); if (btn){ btn.disabled = true; btn.textContent = "Removing…"; }
  var e = S.entries.find(function(x){ return x.id === id; }), name = (e && e.donor_name) || "the entry";
  var skip = !!($("#riSkip") && $("#riSkip").checked);
  try {
    /* 1.60: the database's log trigger leaves it out. Audit 4 (D2): sent either way, because a ticked try whose delete
       failed left skip_log on, and the next removal (box unticked) was then quietly left out of the Clinic Report */
    if (skip || (e && "skip_log" in e)) await API.update("entries", id, { skip_log: skip });
    await API.remove("entries", id);
    $("#auxDialog").close();
    var row = $('.row[data-id="' + id + '"]'); if (row) row.style.opacity = ".15";
    setTimeout(function(){ S.entries = S.entries.filter(function(x){ return x.id !== id; }); S.events = S.events.filter(function(v){ return v.entry_id !== id; }); render(); }, 180);
    toast("Result in. " + name + " removed from the tracker.");
    if (API.docs && e && "doc_path" in e) dropDocs(id).catch(function(){ toast(name + " is removed, but the results PDF couldn't be deleted yet. The tracker will keep trying.", null, null, 9000); setTimeout(sweepDocs, RETRY_MS); });
  } catch(err){ if (btn){ btn.disabled = false; btn.textContent = "Yes, Remove It"; } toast("Couldn't remove that entry. " + errMsg(err)); }
}
document.addEventListener("click", function(e){ var y = e.target.closest("#riYes"); if (y) confirmResultIn(y.dataset.id); });
/* Edit shows only once the database supports it (sql/11 adds entry_events.edited_at and the edit policy) */
function canEditNotes(){ return S.events.some(function(v){ return "edited_at" in v; }); }
async function saveEventEdit(evId){
  var body = String(S.editDraft || "").trim();
  if (!body){ toast("A note can't be empty. Use Remove to delete it."); return; }
  if (S.evSaving) return; S.evSaving = true;
  try {
    var r = await API.update("entry_events", evId, { body: body });
    S.editEv = null; S.editDraft = ""; await reloadFor(["entry_events"]);
    toast(r ? "Note updated" : "That note was already removed, so the edit wasn't saved.");
  }
  catch(err){ toast("Couldn't update the note. " + errMsg(err)); }
  finally { S.evSaving = false; }
}
async function delEvent(evId){
  try { await API.remove("entry_events", evId); await reloadFor(["entry_events"]); toast("Note removed"); }
  catch(err){ toast("Couldn't remove the note. " + errMsg(err)); }
}

/* ---------- the results PDF kept with each entry (Patch 1.48, Josh; sql/15) ----------
   Private files named "<entry id>.<random>.pdf", linked from entries.doc_path. Result In deletes the entry, then its file.
   If that second step fails, or a tab closes partway, sweepDocs clears leftovers. The database refuses to delete a file that
   an entry still links to, so a sweep can't remove one that's in use. */
var DOC_MAX = 25 * 1024 * 1024;
S.docUp = new Set();
/* off until sql/15 has run (entries get doc_path); with an empty tracker there is nothing to tell by, so assume on */
function docsOn(){ return !!API.docs && (!S.entries.length || S.entries.some(function(x){ return "doc_path" in x; })); }
async function keepDoc(id, file, who){
  if (!API.docs) return;
  if (file.size > DOC_MAX){ toast("That PDF is over 25 MB, so it wasn't kept with the entry. The details are saved.", null, null, 9000); S.docUp.delete(id); renderSoon(); return; }
  var name = id + "." + Math.random().toString(36).slice(2, 10) + Date.now().toString(36) + ".pdf";
  S.docUp.add(id); renderSoon();
  try {
    await API.docs.upload(name, file);
    var row = await API.update("entries", id, { doc_path: name });
    if (!row){ await API.docs.remove([name]); return; }   /* removed by a teammate meanwhile */
    await dropDocs(id, name).catch(function(){});         /* an earlier PDF this one replaces */
    await reloadFor(["entries"]);
  } catch(err){
    /* Audit 5 (E10): if the entry was removed meanwhile, there's nothing to redo. Asked of the database, since the list here may be behind. */
    var left = null; try { left = await API.query("entries", { cols: "id", inCol: "id", inVals: [id] }); } catch(x){}
    if (left && !left.length) return;
    toast("The results PDF wasn't kept for " + (who || "this entry") + ". The details are saved. Open Edit and drop the PDF again. " + errMsg(err), null, null, 12000); }
  finally { S.docUp.delete(id); renderSoon(); }
}
/* deletes an entry's files, except the one to keep */
async function dropDocs(id, keep){
  var names = (await API.docs.list(id)).map(function(f){ return f.name; }).filter(function(n){ return n.indexOf(id + ".") === 0 && n !== keep; });
  if (names.length) await API.docs.remove(names);
}
async function sweepDocs(){
  if (!S.loaded || !docsOn()) return;
  try {
    var files = await API.docs.list(""); if (!files.length) return;
    var idOf = function(f){ return f.name.split(".")[0]; }, rows = await API.query("entries", { cols: "id,doc_path", order: "id" });
    var by = new Map(rows.map(function(r){ return [r.id, r.doc_path]; })), hourAgo = Date.now() - 3600000;
    /* an unlinked file for a live entry may be a teammate's upload still in progress, so those wait an hour */
    var gone = files.filter(function(f){ return !by.has(idOf(f)) || (by.get(idOf(f)) !== f.name && new Date(f.created_at).getTime() < hourAgo); }).map(function(f){ return f.name; });
    if (gone.length) await API.docs.remove(gone);
  } catch(err){}
}
setTimeout(sweepDocs, 15000); setInterval(sweepDocs, 30 * 60000);
/* Opens in its own tab. The file is fetched with the person's sign-in, so there's no link that works for anyone else. */
async function openDoc(id){
  var e = S.entries.find(function(x){ return x.id === id; }); if (!e || !e.doc_path) return;
  var w = window.open("", "_blank");
  if (!w){ toast("The browser blocked the new tab. Allow pop-ups for the tracker and try again."); return; }
  try { w.document.title = "Results PDF"; w.document.body.style.cssText = "font:16px system-ui,sans-serif;color:#2B2F2D;padding:24px"; w.document.body.textContent = "Opening the results PDF…"; } catch(x){}
  try {
    var blob = await API.docs.download(e.doc_path), url = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
    w.location.replace(url); setTimeout(function(){ URL.revokeObjectURL(url); }, 10 * 60000);
  } catch(err){ try { w.close(); } catch(x){} toast("Couldn't open the PDF. " + errMsg(err)); }
}
window.addEventListener("beforeunload", function(ev){ if (S.docUp.size && !window.__nofx){ ev.preventDefault(); ev.returnValue = ""; } });

/* ---------- list events ---------- */
$("#list").addEventListener("keydown", function(ev){ if ((ev.key === "Enter" || ev.key === " ") && ev.target.classList.contains("name-edit")){ ev.preventDefault(); openEntry(ev.target.dataset.edit); } });
$("#list").addEventListener("click", function(ev){
  var b;
  if ((b = ev.target.closest("[data-cn]"))){ csOpen({ entry: b.dataset.cn, focus: b.classList.contains("has") ? "" : "csNote" }); return; }
  if ((b = ev.target.closest("[data-copy]"))){ copyText(b.dataset.copy); return; }
  if ((b = ev.target.closest("[data-doc]"))){ openDoc(b.dataset.doc); return; }
  if ((b = ev.target.closest("[data-edit]"))){
    if (b.classList.contains("name-edit") && String(window.getSelection() || "").trim()) return;  /* dragging over a name to copy it isn't a click */
    openEntry(b.dataset.edit, b.dataset.focus); return;
  }
  if ((b = ev.target.closest("[data-sort]"))){
    var k = b.dataset.sort; S.f.dir = S.f.sort === k && S.f.dir === "asc" ? "desc" : "asc"; S.f.sort = k; KEEP_ORDER = []; saveMySort(); render();
    var nb = $('.lh [data-sort="' + k + '"]'); if (nb) nb.focus({ preventScroll: true });
    return;
  }
  if ((b = ev.target.closest("[data-site]"))){ showSite(b.dataset.site); return; }
  if ((b = ev.target.closest("[data-got]"))){ resultIn(b.dataset.got); return; }
  if ((b = ev.target.closest("[data-note]"))){ var id = b.dataset.note; keepInView(id); S.openNote.add(id); render(); var t = $("#nt-" + id); if (t) t.focus(); return; }
  if ((b = ev.target.closest("[data-note-cancel]"))){ closeNote(b.dataset.noteCancel); render(); return; }
  if ((b = ev.target.closest("[data-note-save]"))){ saveNote(b.dataset.noteSave); return; }
  if ((b = ev.target.closest("[data-hist]"))){ var h = b.dataset.hist; if (S.openHist.has(h)) S.openHist.delete(h); else S.openHist.add(h); render(); return; }
  if ((b = ev.target.closest("[data-ev-edit]"))){
    var eid = +b.dataset.evEdit, evr = S.events.find(function(x){ return x.id === eid; });
    if (evr){ S.editEv = eid; S.editDraft = evr.body || ""; S.openHist.add(evr.entry_id); render(); var ta = $("#ev-ed-" + eid); if (ta){ ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } }
    return;
  }
  if (ev.target.closest("[data-ev-cancel]")){ S.editEv = null; S.editDraft = ""; render(); return; }
  if ((b = ev.target.closest("[data-ev-save]"))){ saveEventEdit(+b.dataset.evSave); return; }
  if ((b = ev.target.closest("[data-ev-del]"))){
    if (!b.classList.contains("armed")){ b.classList.add("armed"); b.textContent = "Remove this note?"; setTimeout(function(){ if (b.isConnected){ b.classList.remove("armed"); b.textContent = "Remove"; } }, 3000); return; }
    delEvent(+b.dataset.evDel); return;
  }
  if (ev.target.closest("[data-clear]")){ clearFilters(); return; }
});
$("#list").addEventListener("change", function(ev){
  var s = ev.target.closest("[data-status]"); if (!s) return;
  var face = s.parentNode.querySelector(".status-face"); if (face){ face.className = "status-face s-" + s.value; face.querySelector(".sf-l").textContent = statusLabel(s.value); }
  setStatus(s.dataset.status, s.value);
});
$("#list").addEventListener("focusout", function(ev){ if (S.renderLater && ev.target.classList && ev.target.classList.contains("status-sel")) setTimeout(function(){ if (S.renderLater && !listBusy()){ S.renderLater = false; render(); } }, 0); });
$("#list").addEventListener("input", function(ev){ if (ev.target.matches("[data-ev-input]")) S.editDraft = ev.target.value; });  /* keeps the edit through live re-renders */
$("#list").addEventListener("keydown", function(ev){
  if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)){ var f = ev.target.closest("[data-noteform]"); if (f){ ev.preventDefault(); saveNote(f.dataset.noteform); } if (ev.target.matches("[data-ev-input]")){ ev.preventDefault(); saveEventEdit(+ev.target.dataset.evInput); } }
  if (ev.key === "Escape" && ev.target.matches("[data-ev-input]")){ S.editEv = null; S.editDraft = ""; render(); }
  if (ev.key === "Escape"){ var g = ev.target.closest("[data-noteform]"); if (g){ closeNote(g.dataset.noteform); render(); } }
});
var qT = null;
/* Patch 1.47 (Josh): a way to clear just the search, shown while it has text; other filters stay. 1.57: a small x inside the
   box instead of a Clear Search button under it (Chrome's own x is hidden so there's only one). */
function paintClearSearch(){ $("#qClear").hidden = !$("#fSearch").value; }
$("#qClear").addEventListener("click", function(){ clearTimeout(qT); $("#fSearch").value = ""; S.f.q = ""; render(); $("#fSearch").focus(); });
$("#fSearch").addEventListener("input", function(){ paintClearSearch(); clearTimeout(qT); var v = this.value; qT = setTimeout(function(){ S.f.q = v; render(); }, 120); });
$("#fClient").addEventListener("change", function(){ S.f.client = this.value; render(); });
$("#fSite").addEventListener("change", function(){ S.f.site = this.value; render(); });
$("#fStatus").addEventListener("change", function(){ S.f.status = this.value; render(); });
/* Audit 3 (C4): a new sort lets rows being worked on take their place in it (they stay in the list, but stop holding the
   spot they had under the old sort) */
$("#fSort").addEventListener("change", function(){ S.f.sort = this.value; S.f.dir = "asc"; KEEP_ORDER = []; saveMySort(); render(); });
/* Patch 1.50 (Josh): the toolbar's Needs Follow-Up toggle is gone; the Never Contacted and Due Now pills cover it. */
/* Patch 1.39: measure the sticky header and toolbar so the column headings stick right under them */
(function(){
  var top = $(".top"), bar = $(".bar"); if (!top || !bar) return;
  var set = function(){ document.documentElement.style.setProperty("--topH", top.offsetHeight + "px"); document.documentElement.style.setProperty("--barH", (getComputedStyle(bar).position === "sticky" ? bar.offsetHeight : 0) + "px"); };
  set(); if (window.ResizeObserver){ var ro = new ResizeObserver(set); ro.observe(top); ro.observe(bar); } window.addEventListener("resize", set);
  window.addEventListener("scroll", function(){ bar.classList.toggle("stuck", bar.getBoundingClientRect().top <= top.offsetHeight + 1 && window.scrollY > 0); }, { passive: true });
})();
$("#counts").addEventListener("click", function(ev){
  var c = ev.target.closest("[data-chip]"); if (!c) return;
  if (location.hash && location.hash !== "#") location.hash = "";   /* from the Suggestion Box page, come back to the tracker */
  /* Patch 1.52 (Josh): the never/due/wait pills work on top of the search and other filters, both turning on and off.
     Clicking the one that's on turns just it off; clicking another swaps to it. 1.57 (Josh): they leave the sort alone
     (the column headings and Sort still decide the order), and nothing in the header clears filters any more. */
  var k = c.dataset.chip; if (!/^(never|due|wait)$/.test(k)) return;
  S.f.tier = S.f.tier === k ? "" : k; render();
  var tb = $(".bar") || $("#list"); if (tb) tb.scrollIntoView({ behavior: window.__nofx ? "auto" : "smooth", block: "start" });
});
function clearFilters(){ S.f.q = ""; S.f.client = ""; S.f.site = ""; S.f.status = ""; S.f.tier = ""; $("#fSearch").value = ""; render(); }
$("#fClear").addEventListener("click", clearFilters);
$("#addBtn").addEventListener("click", function(){ openEntry(null); });

/* drop a results PDF anywhere on the tracker to start a new entry with it */
(function(){
  var view = $("#trackerView");
  view.addEventListener("dragover", function(e){ if (Array.prototype.some.call(e.dataTransfer.types || [], function(t){ return t === "Files"; })) e.preventDefault(); });
  view.addEventListener("drop", function(e){
    if (e.target.closest && e.target.closest("#questBar, #questTop")) return;  /* 1.43 (A10): Quest's own drop target handles it */
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!f) return; e.preventDefault();
    if (!/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)){ toast("Drop a results PDF to start an entry from it"); return; }
    openEntry(null); readPdfInto(f);
  });
})();

/* Patch 1.46 (B12): a file dropped anywhere that doesn't take files used to open in place of the tracker. Listens on
   window so the places that do take files answer first. */
["dragover", "drop"].forEach(function(t){ window.addEventListener(t, function(e){
  if (e.defaultPrevented || !e.dataTransfer || !Array.prototype.some.call(e.dataTransfer.types || [], function(x){ return x === "Files"; })) return;
  e.preventDefault(); e.dataTransfer.dropEffect = "none";
}); });

/* ---------- entry dialog ---------- */
var ED = null; /* {id, pdf, page, pages, full, filled:{}} */
var FIELDS = [
  ["fDonor", "donor_name"], ["fDob", "dob"], ["fFile", "file_number"], ["fPid", "primary_id"], ["fSpec", "specimen_id"], ["fColl", "collected"],
  ["fSiteName", "site_name"], ["fSitePhone", "site_phone"], ["fSiteCode", "site_code"], ["fCollector", "collector"]
];
function openEntry(id, focus){
  var e = id ? S.entries.find(function(x){ return x.id === id; }) : null;
  if (id && !e) return;
  ED = { clientOrig: e ? { account: e.client_account || "", name: e.client_name || "" } : null, emailWas: e ? emailOf(e) : "", faxWas: e ? faxOf(e) : "", auto: e ? siteAutoStart(e) : {}, seen: e ? { fSiteCode: e.site_code || "", fSitePhone: fmtPhone(e.site_phone), fSiteName: e.site_name || "" } : {}, view: "dob", siteMissing: false, id: id, pdf: null, page: 4, pages: 0, full: false, filled: {}, dobPage: 0, dobHow: "", nameOk: e ? e.donor_name : null, nameKept: null, nameAsk: null, client: e ? { account: e.client_account, name: e.client_name } : null };
  var siteOpts = S.sites.slice().sort(function(a, b){ return a.name.localeCompare(b.name); }).map(function(s){ return '<option value="' + esc(s.name) + '">'; }).join("");
  var clOpts = S.clients.map(function(c){ return '<option value="' + esc(c.name + " (" + c.account + ")") + '">'; }).join("");
  var stOpts = STATUSES.map(function(s){ return '<option value="' + s.k + '"' + ((e ? e.status : "new") === s.k ? " selected" : "") + '>' + s.label + '</option>'; }).join("");
  $("#edBody").innerHTML =
    '<div class="sheet-head ed-head"><h2 id="edTitle">' + (e ? "Edit Entry" : "Add an Entry") + '</h2>' +
      /* Patch 1.48 (Josh): Save and Cancel/Close sit here and stay on screen while the form scrolls. Errors show here too, next to
         Save. Cancel/Close starts with the focus, so a stray Enter doesn't save. */
      '<span class="kbd-hint">' + (/Mac|iPhone|iPad/.test(navigator.platform || "") ? "⌘" : "Ctrl") + '+Enter saves</span>' +
      '<button type="button" class="btn primary" id="edSave">' + (e ? "Save Changes" : "Add to the Tracker") + '</button><button type="button" class="btn ghost" data-ed-close autofocus>Cancel/Close</button>' +
      '<p class="f-err" id="edErr" role="alert" hidden></p></div>' +
    '<div class="ed no-prev" id="edGrid"><div class="ed-form">' +
      '<label class="drop" id="edDrop"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M12 18v-6M9 15l3 3 3-3"/></svg>' +
        '<span class="dt"><b id="edDropT">Drop the results PDF here</b><span id="edDropS">' + (e && e.doc_path ? "Dropping another one replaces the PDF saved with this entry." : !docsOn() ? "It fills in the details for you. The file is read on this computer and never uploaded." : "It fills in the details and stays with the entry so the team can open it again. It’s deleted when the entry is removed.") + '</span></span>' +
        '<span class="btn small">Choose File</span><input type="file" accept="application/pdf,.pdf" class="sr" id="edFile"></label>' +
      (e && e.doc_path ? '<div class="doc-line"><span>Results PDF saved with this entry</span><button type="button" class="btn small" data-doc="' + e.id + '">' + DOC_SVG + 'View PDF</button></div>' : "") +
      '<details class="pz"' + (e ? "" : "") + '><summary>Or paste the details</summary><div class="paste-box">' +
        '<label class="sr" for="edPaste">Paste details</label><textarea id="edPaste" placeholder="Donor Name: Last, First&#10;Account Number: 11140231&#10;Collected: 09/18/2026 11:42 AM PT&#10;Specimen ID: 7956539377&#10;site: Med Plus Central Coast&#10;collector: Eddie Navarro&#10;phone: 805-614-9000"></textarea>' +
        '<div class="row-btns"><button type="button" class="btn small" id="edPasteGo">Fill In From This</button><span class="hint" style="font-size:13px">"Last, First" names are flipped for you.</span></div></div></details>' +
      '<div class="fg">' +
        '<div class="fld full"><label class="lbl" for="fDonor">Donor Name</label><input id="fDonor" autocomplete="off" value="' + esc(e ? e.donor_name : "") + '" placeholder="First Last"></div>' +
        '<div class="fld full" id="nameAsk" hidden></div>' +
        '<div class="fld"><label class="lbl" for="fDob">Date of Birth</label><input id="fDob" autocomplete="off" value="' + esc(e ? showDob(e.dob) : "") + '" placeholder="' + (e && e.dob_missing && !e.dob ? "Not on the CCF" : "MM/DD/YYYY") + '">' +
          '<label class="chk"><input type="checkbox" id="fNoDob"' + (e && e.dob_missing && !e.dob ? " checked" : "") + '> No DOB on the CCF</label></div>' +
        '<div class="fld"><label class="lbl" for="fPid">Primary ID <span class="opt">Optional</span></label><input id="fPid" autocomplete="off" value="' + esc(e ? e.primary_id : "") + '" placeholder="CAD1234567"><span class="s" id="pidHint" aria-live="polite"></span></div>' +
        fld("fFile", "File Number", e && e.file_number, "From GDM", "Optional") +
        '<div class="fld"><label class="lbl" for="fSpec">Drug Specimen ID</label><input id="fSpec" autocomplete="off" value="' + esc(e ? e.specimen_id : "") + '" placeholder="CF12345678"><div id="specWarn" aria-live="polite"></div></div>' +
        fld("fColl", "Collected", e && e.collected, "11/30/2026 9:01 AM PT") +
        '<div class="fld"><label class="lbl" for="fReason">Test Reason <span class="opt">Optional</span></label><input id="fReason" list="reasonList" autocomplete="off" value="' + esc(e ? e.test_reason || "" : "") + '" placeholder="Random"><datalist id="reasonList">' + TEST_REASONS.map(function(r){ return '<option value="' + r + '">'; }).join("") + '</datalist></div>' +
        '<div class="fld"><label class="lbl" for="fStatusEd">Status</label><select id="fStatusEd">' + stOpts + '</select></div>' +
        '<div class="fld full"><label class="lbl" for="fClientEd">Client</label><input id="fClientEd" list="clList" autocomplete="off" placeholder="Account number or client name" value="' + esc(e ? (e.client_name ? e.client_name + (e.client_account ? " (" + e.client_account + ")" : "") : e.client_account) : "") + '"><datalist id="clList">' + clOpts + '</datalist><div id="clRes" class="cl-res"></div></div>' +
        '<div class="fld"><label class="lbl" for="fSiteName">Collection Site</label><input id="fSiteName" list="siteList" autocomplete="off" value="' + esc(e ? e.site_name : "") + '"><datalist id="siteList">' + siteOpts + '</datalist><div id="siteSame" class="cl-res" hidden></div></div>' +
        fld("fSiteCity", "Site City, State", e && cityOf(e), "Elk Grove Village, IL") +
        fld("fSitePhone", "Site Phone", e && e.site_phone, "") +
        fld("fSiteFax", "Site Fax", e && faxOf(e), "805-555-0142") +
        '<div class="fld full"><label class="lbl" for="fSiteEmail">Site Email</label><input id="fSiteEmail" autocomplete="off" value="' + esc(e ? emailOf(e) : "") + '" placeholder="results@clinicname.com"></div>' +
        fld("fCollector", "Collector's Name", e && e.collector, "") +
        fld("fSiteCode", "Site Code", e && e.site_code, "", "From the PDF, e.g. CA682") +
        /* Patch 1.69 (Josh): "clinic notes should also be able to be added from the edit entry screen" */
        '<div class="fld full"><label class="lbl" for="fClinicNote">Clinic Note <span class="opt">Optional</span></label><textarea id="fClinicNote" rows="2" maxlength="1000" placeholder="Select option 4, then ask to be transferred to the lab."></textarea><span class="s">About the clinic, not this donor. It stays after the entry is removed, so leave donor details out.</span><div id="edNotes" class="ed-notes" hidden></div></div>' +
        (e ? "" : '<div class="fld full"><label class="lbl" for="fFirstNote">First Note <span class="opt">Optional</span></label><textarea id="fFirstNote" rows="2"></textarea></div>') +
      '</div>' +
      '<div id="edWarn"></div>' +
    '</div>' +
    '<div class="prev" id="edPrev" hidden><div class="prev-h"><b id="pvT">Page 4: find the date of birth</b><div class="prev-nav"><button type="button" class="btn small ghost" id="pvPrev" aria-label="Previous page">‹</button><span id="pvOf"></span><button type="button" class="btn small ghost" id="pvNext" aria-label="Next page">›</button><button type="button" class="btn small" id="pvSite" hidden>Site Box</button><button type="button" class="btn small" id="pvFull">Show Full Page</button></div></div>' +
      '<div class="prev-box" id="pvBox"><canvas id="pvCanvas"></canvas></div><p class="hint" style="font-size:13px" id="pvHint">Zoomed to the date of birth (Step 5). Type it into Date of Birth.</p></div>' +
    '</div>';
  var d = $("#entryDialog"); if (!d.open) d.showModal();
  if (!id) setTimeout(function(){ ocrWorker().catch(function(){}); }, 800); /* 1.23: get the scan reader ready before a PDF arrives */
  paintClientRes(); paintEntryNotes();
  /* Patch 1.43 (A2): remember what the form started with, so Save sends only what was changed here and a teammate's
     change to another field (most often the status) isn't undone. The client starts as saved on the entry. */
  if (e){ ED.start = formRow(); ED.start.client_account = e.client_account || ""; ED.start.client_name = e.client_name || ""; }
  setTimeout(function(){ var f = focus ? document.getElementById(focus) : (e ? null : null); if (f){ f.focus(); f.select && f.select(); } }, 60);
}
function fld(id, label, val, ph, note){
  return '<div class="fld"><label class="lbl" for="' + id + '">' + label + (note && /Optional/.test(note) ? ' <span class="opt">Optional</span>' : "") + '</label><input id="' + id + '" autocomplete="off" value="' + esc(val || "") + '" placeholder="' + esc(ph || "") + '">' + (note && !/Optional/.test(note) ? '<span class="s">' + esc(note) + '</span>' : "") + '</div>';
}
function setField(id, v, mark){
  var el = document.getElementById(id); if (!el || v == null || v === "") return;
  el.value = v; if (mark !== false){ var f = el.closest(".fld"); if (f) f.classList.add("filled"); }
}
/* Patch 1.11: ask before saving a name that looks last name first. Nothing changes until someone picks. */
function askName(){
  var box = $("#nameAsk"), inp = $("#fDonor"); if (!box || !inp || !ED) return;
  var v = inp.value.replace(/\s+/g, " ").trim(), to = v && v !== ED.nameOk ? reversedName(v) : null;
  ED.nameAsk = to ? { from: v, to: to } : null;
  box.hidden = !to;
  box.innerHTML = to ? '<div class="f-warn name-ask"><span>Is this name backwards? <b>' + esc(v) + '</b> may be last name first.</span>' +
    '<span class="name-btns"><button type="button" class="btn small primary" data-name-flip>Change to ' + esc(to) + '</button><button type="button" class="btn small ghost" data-name-keep>Keep ' + esc(v) + '</button></span></div>' : "";
}
function paintClientRes(){
  var inp = $("#fClientEd"), out = $("#clRes"); if (!inp || !out) return;
  var r = resolveClient(inp.value);
  if (r.state === "ok"){ ED.client = { account: r.c.account, name: r.c.name }; out.className = "cl-res ok"; out.innerHTML = "✓ " + esc(r.c.name) + " · " + esc(r.c.account); }
  else if (r.state === "pick"){ ED.client = null; out.className = "cl-res bad"; out.innerHTML = "That name has more than one account. Pick one:<div class=\"cl-pick\">" + r.list.map(function(c){ return '<button type="button" class="btn small" data-pick="' + esc(c.account) + '">' + esc(c.name) + " · " + esc(c.account) + '</button>'; }).join("") + "</div>"; }
  /* Patch 1.43 (A1): an entry whose account isn't on the client list (removed, or never added) keeps its saved client
     name. Before, saving any edit blanked it. */
  else if (r.state === "unknown-acct" && ED.clientOrig && ED.clientOrig.account === r.account && ED.clientOrig.name){ ED.client = { account: r.account, name: ED.clientOrig.name }; out.className = "cl-res"; out.textContent = "Account " + r.account + " isn't on the client list now. The entry keeps " + ED.clientOrig.name + "."; }
  else if (r.state === "none" && ED.clientOrig && !ED.clientOrig.account && ED.clientOrig.name && norm(inp.value) === norm(ED.clientOrig.name)){ ED.client = { account: "", name: ED.clientOrig.name }; out.className = "cl-res"; out.textContent = "Not on the client list. The entry keeps this name; add the account number if you have it."; }
  else if (r.state === "unknown-acct"){ ED.client = { account: r.account, name: "" }; out.className = "cl-res bad"; out.textContent = "Account " + r.account + " isn't on the client list. It'll save with no client name" + (isAdmin() ? ". Add it under Admin Settings." : ". Ask Josh to add it."); }
  else if (r.state === "none"){ ED.client = null; out.className = "cl-res bad"; out.textContent = "Not on the client list. Try the account number."; }
  else { ED.client = null; out.className = "cl-res"; out.textContent = ""; }
}
function setClientInput(account, name){
  var c = clientByAccount(account), inp = $("#fClientEd"); if (!inp) return;
  inp.value = c ? c.name + " (" + c.account + ")" : (account || name || "");
  var f = inp.closest(".fld"); if (f) f.classList.add("filled");
  paintClientRes();
}
/* Tidies the Primary ID box, and says so when only the last four of a Social Security number are kept */
function trimPid(){
  var el = $("#fPid"), h = $("#pidHint"); if (!el) return;
  var raw = el.value.replace(/\s+/g, ""), v = tidyPid(raw), cut = SSN_RE.test(raw);
  el.value = v; if (h) h.textContent = cut ? "That looked like a Social Security number, so only the last four are kept." : "";
}
/* Patch 1.66: what the form filled in from a site follows the site. Changing the code (or picking another saved name) used to
   leave the first clinic's email, phone and city in the boxes, and saving put that email on the second clinic. ED.auto holds
   what the form filled in itself; anything typed, pasted, read from a PDF or saved only on the entry is never replaced.
   ED.seen holds the site boxes as last looked up, so tabbing through them does nothing. */
function siteAutoStart(e){
  var s = siteOf(e), q = typeof questOf === "function" ? questOf(e.site_code) : null, a = { fSiteFax: faxOf(e), fSiteEmail: emailOf(e) };
  if (e.site_phone && ((s && s.phone === e.site_phone) || (q && fmtPhone(q.phone) === e.site_phone))) a.fSitePhone = e.site_phone;
  var c = cityOf(e); if (c && ((s && s.city === c) || (q && questCity(q) === c))) a.fSiteCity = c;
  return a;
}
function siteVal(id){ var el = document.getElementById(id); return el ? el.value.trim() : ""; }
function siteTyped(id){ var v = siteVal(id); return v && v !== (ED.auto[id] || "") ? v : ""; }
function siteFill(id, v){
  var el = document.getElementById(id), f = el && el.closest(".fld"); if (!el || siteTyped(id)) return;
  v = v || ""; ED.auto[id] = v; if (el.value === v) return;
  el.value = v; if (f) f.classList.toggle("filled", !!v);
}
/* s: the remembered site, q: Quest's row for the code. Either can be missing. clear: the site changed, so empty what's unknown. */
function siteApply(s, q, clear){
  var v = { fSitePhone: (s && s.phone) || (q && q.phone ? fmtPhone(q.phone) : ""), fSiteCity: (s && s.city) || (q && q.city ? questCity(q) : ""),
    fSiteFax: (s && s.fax) || questFax(q), fSiteEmail: (s && s.email) || "" };
  Object.keys(v).forEach(function(id){ if (v[id] || clear) siteFill(id, v[id]); });
}
/* Patch 1.69: the notes already on this clinic, under the Clinic Note box. Follows the site as it's typed. */
function paintEntryNotes(){
  var el = $("#edNotes"); if (!el || !ED) return;
  var s = siteFor(siteVal("fSiteCode"), siteVal("fSitePhone"), siteVal("fSiteName")), list = s ? notesForSite(s.id) : [], max = 3;
  el.hidden = !list.length;
  el.innerHTML = list.length ? '<b class="ed-notes-h">' + (list.length === 1 ? "1 note" : list.length + " notes") + " on " + esc(s.name) + '</b><div class="hist">' + list.slice(0, max).map(function(n){
    return '<div class="ev"><span class="note">' + esc(n.body) + '</span><div class="note-meta">' + esc(n.author_name || "Someone") + " · " + esc(fmtStamp(n.created_at)) + '</div></div>'; }).join("") + '</div>' +
    (list.length > max ? '<span class="s">' + (list.length - max) + " more in Site Details (the Clinic Notes button on the row).</span>" : "") : "";
}
function siteSeen(){ ["fSiteCode", "fSitePhone", "fSiteName"].forEach(function(id){ ED.seen[id] = siteVal(id); }); }
function siteFollow(from){
  if (!ED || siteVal(from) === (ED.seen[from] || "")) return;
  var was = ED.seen[from] || "", code = siteVal("fSiteCode"), s;
  siteSeen();
  if (from === "fSiteName"){
    /* 1.63 (Josh: when the PDF can't read the site and he types a saved one, fill "the collection site code, all that information") */
    s = siteFor(siteTyped("fSiteCode"), siteTyped("fSitePhone"), siteVal("fSiteName")); if (!s) return;   /* not a saved name: maybe just a spelling fix */
    siteFill("fSiteCode", String(s.code || "").toUpperCase()); siteApply(s, null, true);
    code = siteVal("fSiteCode"); siteSeen();
    if (code && typeof questFillForm === "function") questFillForm(code);
  } else if (from === "fSiteCode"){
    if (!code) return;
    s = siteFor(code, siteVal("fSitePhone"), siteVal("fSiteName"));
    siteApply(s, null, !!s || !!was);
    if (typeof questFillForm === "function") questFillForm(code);
  } else if ((s = siteFor(code, siteVal("fSitePhone"), siteVal("fSiteName")))) siteApply(s, code && typeof questOf === "function" ? questOf(code) : null, true);
}
function fillFields(o){
  /* Patch 1.61: a name from a PDF or pasted details is checked even when it matches the saved one (Josh re-uploaded a
     PDF to an entry saved last name first and got no question). Only a Keep picked in this form stops the question.
     If the form already has the same words in another order (someone fixed it before), that order stays. */
  if (o.donor){
    var nn = fixName(o.donor), cur = $("#fDonor").value.replace(/\s+/g, " ").trim(), words = function(x){ return x.toLowerCase().split(" ").sort().join(" "); };
    if (!(cur && cur !== nn && words(cur) === words(nn))) setField("fDonor", nn);
    ED.nameOk = ED.nameKept || null; askName();
  }
  if (o.dob){ var dd = parseDob(o.dob); setField("fDob", dd ? showDob(dd) : o.dob); }
  if (o.file) setField("fFile", o.file);
  if (o.pid){ setField("fPid", o.pid); trimPid(); }
  if (o.reason) setField("fReason", fmtReason(o.reason));
  if (o.specimen) setField("fSpec", o.specimen.replace(/\s+/g, ""));
  if (o.collected) setField("fColl", o.collected);
  if (o.collector) setField("fCollector", titleCase(o.collector));
  if (o.code) o.code = siteCode(o.code);
  var codeWas = siteVal("fSiteCode").toUpperCase();
  if (o.code) setField("fSiteCode", o.code.toUpperCase());
  if (o.phone) setField("fSitePhone", fmtPhone(o.phone));
  var known = siteFor(o.code, o.phone, o.site);
  if (o.site) setField("fSiteName", o.site);
  else if (known) setField("fSiteName", known.name);
  if (o.fax) setField("fSiteFax", fmtPhone(o.fax));
  if (o.city) setField("fSiteCity", fmtCity(o.city));
  if (o.email) setField("fSiteEmail", fmtEmails(o.email));
  if (known || (o.code && codeWas && codeWas !== o.code.toUpperCase())) siteApply(known, null, true);   /* 1.66 */
  siteSeen();
  if (o.account) setClientInput(o.account, o.client);
  else if (o.client){ var inp = $("#fClientEd"); if (inp){ inp.value = o.client; paintClientRes(); } }
  checkDup(); paintEntryNotes();
}
/* Patch 1.53 (Josh): the test reason from page 1 of the results ("RANDOM", "PRE-EMPLOYMENT"), shown in title case */
var REASON_RE = /^(random|pre[\s\-]?employment|post[\s\-]?accident|reasonable\s+(suspicion|cause)(\s*\/\s*(suspicion|cause))?|return[\s\-]+to[\s\-]+duty|follow[\s\-]?up|periodic|promotion|pre[\s\-]?placement|post[\s\-]?treatment|job\s+transfer|contractual|court\s+ordered|other)$/i;
var TEST_REASONS = ["Random", "Pre-Employment", "Post-Accident", "Reasonable Suspicion", "Return to Duty", "Follow-Up", "Other"];
function fmtReason(s){
  s = String(s || "").trim().replace(/\s+/g, " ").slice(0, 60);
  if (!s || /[a-z]/.test(s)) return s;   /* only ALL CAPS gets reworked; typing is kept as typed */
  s = s.toLowerCase().replace(/(^|[\s\-\/])([a-z])/g, function(m, a, b){ return a + b.toUpperCase(); });
  return s.replace(/ (To|Of|And|The|For|In|A) /g, function(w){ return w.toLowerCase(); });
}
/* the copy/paste template: "Donor Name: Last, First", "Account Number ...", "Collected ...", "site: ...", etc. */
function parseTemplate(txt){
  var o = {}, map = [
    [/^donor\s*name/i, "donor"], [/^((client\s*)?account\s*(number|#)?|acct)/i, "account"], [/^client(\s*name)?/i, "client"], [/^(collected|collection\s*date)/i, "collected"],
    [/^(drug\s*)?specimen\s*id/i, "specimen"], [/^((coll(ection)?\s*)?site\s*fax|fax)(\s*(number|#))?/i, "fax"], [/^(coll(ection)?\s*site\s*ph#?|site\s*phone|phone)/i, "phone"], [/^(collection\s*site\s*code|site\s*code)/i, "code"],
    /* Audit 5 (E6): these two used to fall through to "site" and become the clinic's name */
    [/^((coll(ection)?\s*)?site\s*)?e-?mail(\s*address)?/i, "email"], [/^(coll(ection)?\s*)?site\s*city(\s*(,|\/|&|and)?\s*state)?/i, "city"],
    [/^(collection\s*site(\s*name)?|site)/i, "site"], [/^collector'?s?\s*name|^collector/i, "collector"], [/^(dob|date\s*of\s*birth)/i, "dob"], [/^file\s*(number|#)/i, "file"], [/^primary\s*id/i, "pid"], [/^(test\s*reason|reason(\s*for\s*test)?)/i, "reason"], [/^passport/i, "skip"]
  ];
  String(txt || "").split(/\r?\n/).forEach(function(line){
    line = cleanText(line); if (!line) return;
    for (var i = 0; i < map.length; i++){
      var m = line.match(map[i][0]);
      if (m){ var v = line.slice(m[0].length).replace(/^\s*[:#\-]?\s*/, "").trim(); if (v && map[i][1] !== "skip" && !o[map[i][1]]) o[map[i][1]] = v; return; }
    }
  });
  if (o.account) o.account = o.account.replace(/\D/g, "");
  return o;
}
/* Patch 1.16 (Josh): a specimen ID is always unique, so a match means the entry is already on the tracker. The
   warning sits right under Drug Specimen ID and the entry can't be saved with it (no "add it anyway"). IDs match
   ignoring case, spaces, dashes and leading zeros, since Excel dropped leading zeros from some IDs. */
function specKey(s){ return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^0+(?=.)/, ""); }
function checkDup(){
  var box = $("#specWarn"); if (!box) return;
  var key = specKey($("#fSpec").value);
  var dup = key && S.entries.find(function(x){ return x.id !== (ED && ED.id) && specKey(x.specimen_id) === key && !S.pendingDel.has(x.id); });
  box.innerHTML = dup ? '<div class="f-warn dup-warn"><span>Already on the tracker for <b>' + esc(dup.donor_name || "another entry") + '</b>' + (dup.collected ? ", collected " + esc(String(dup.collected).split(" ")[0]) : "") + '.</span>' + (ED.id ? "" : '<button type="button" class="btn small" data-ed-goto="' + dup.id + '">Open That One</button>') + '</div>' : "";
  var f = $("#fSpec").closest(".fld"); if (f) f.classList.toggle("is-dup", !!dup);
  return dup;
}

/* ---------- reading the results PDF (all on this computer) ---------- */
if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = "vendor/pdf.worker.min.js";
async function pdfLines(pdf, pageNo){
  var page = await pdf.getPage(pageNo), tc = await page.getTextContent(), rows = [];
  tc.items.forEach(function(it){
    var s = (it.str || "").trim(); if (!s) return;
    var y = it.transform[5], x = it.transform[4];
    var r = rows.find(function(r){ return Math.abs(r.y - y) < 3; });
    if (!r){ r = { y: y, items: [] }; rows.push(r); }
    r.items.push({ x: x, s: s });
  });
  rows.sort(function(a, b){ return b.y - a.y; });
  return rows.map(function(r){ return r.items.sort(function(a, b){ return a.x - b.x; }).map(function(i){ return i.s; }); });
}
function grab(lines, label){
  var re = new RegExp("^" + label + "\\s*:?\\s*", "i");
  for (var i = 0; i < lines.length; i++){
    var L = lines[i];
    for (var j = 0; j < L.length; j++){
      if (re.test(L[j])){
        var rest = L[j].replace(re, "").trim();
        if (rest) return rest;
        if (j + 1 < L.length) return L[j + 1].replace(/^[-:]\s*/, "").trim();
      }
    }
  }
  return "";
}
function parseResultPdf(p1, p2){
  var both = p2.concat(p1), o = {};
  o.donor = grab(p2, "Name") || "";
  o.collected = grab(p2, "Collected");
  o.specimen = grab(p2, "Specimen ID") || grab(p1, "Specimen ID");
  o.code = grab(p2, "Collection Site") || grab(p1, "Collection Site");
  /* Patch 1.39: some results put a ZIP in the "Collection Site" spot (Josh's download_5, 7 and 8). Quest site codes
     have letters (like CA186), so a bare 5-digit number is dropped unless it's on Quest's site list. */
  if (o.code) o.code = siteCode(o.code);   /* Audit 5 (E1): and "ZZ" */
  o.phone = grab(p2, "COLL SITE PH#") || grab(p1, "CSO\\(s\\):\\s*COLL SITE PH#\\s*-") || grab(p1, "COLL SITE PH#\\s*-");
  o.collector = grab(p2, "COLLECTOR'S NAME") || grab(p2, "COLLECTOR’S NAME");
  /* account: on page 2 it sits right after the donor's name; otherwise any 8-digit number that's on the client list */
  var acct = "";
  p2.some(function(L){ var i = L.findIndex(function(s){ return /^Name:?$/i.test(s); }); if (i !== -1){ var a = L.slice(i + 1).find(function(s){ return /^\d{8}$/.test(s); }); if (a){ acct = a; return true; } } return false; });
  if (!acct){
    var nums = []; both.forEach(function(L){ L.forEach(function(s){ var m = s.match(/^\d{8}$/); if (m) nums.push(m[0]); }); });
    acct = nums.find(function(n){ return clientByAccount(n); }) || nums[0] || "";
  }
  o.account = acct;
  /* Patch 1.31: pending results (Josh's 2-page PDF) have no page-2 MRO report, so the donor and collection date come
     from page 1's table row under "Primary ID / Donor Name / ... / Collected" ("Last, First" ... "MM/DD/YYYY PT"). */
  var hi = p1.findIndex(function(L){ return L.some(function(s){ return /^Donor Name$/i.test(s); }) && L.some(function(s){ return /^Collected$/i.test(s); }); });
  var row1 = hi !== -1 ? (p1.slice(hi + 1).find(function(L){ return L.length >= 3; }) || []) : [];
  /* Patch 1.47: the Primary ID is the first column of that table, on finished and pending results alike */
  var id1 = hi !== -1 && /^Primary ID$/i.test(p1[hi][0]) ? String(row1[0] || "").replace(/\s+/g, "") : "";
  o.pid = /^[A-Za-z0-9*\-]{3,30}$/.test(id1) && /\d/.test(id1) ? id1 : "";
  /* Patch 1.53: Test Reason is a column of the same table. Taken by position when every column has a value; when one is
     blank (pending results often have no Reported date) the row is shorter, so look for a known reason instead. */
  var ri = hi !== -1 ? p1[hi].findIndex(function(s){ return /^Test Reason$/i.test(s); }) : -1;
  var r1 = ri !== -1 && row1.length === p1[hi].length ? String(row1[ri] || "").trim() : "";
  if (!/^[A-Za-z][A-Za-z \-\/]{1,40}$/.test(r1) || /^(collected|pending|final|negative|positive|cancel|dilute|invalid|reported)/i.test(r1)) r1 = "";
  if (!r1 && ri !== -1) r1 = String(row1.find(function(s){ return REASON_RE.test(String(s).trim()); }) || "").trim();
  o.reason = fmtReason(r1);
  if (!o.donor){
    o.donor = row1.find(function(s){ return /^[A-Za-z'\- .]+,\s*[A-Za-z'\- .]+$/.test(s); }) || "";
    if (!o.donor) p1.some(function(L){ var n = L.find(function(s){ return /^[A-Z'\- ]+,\s*[A-Z'\- ]+$/.test(s); }); if (n){ o.donor = n; return true; } return false; });
  }
  if (!o.collected){ var cd = row1.filter(function(s){ return /^\d{1,2}\/\d{1,2}\/\d{4}\b/.test(s); }).pop(); if (cd) o.collected = cd; }
  if (o.phone) o.phone = o.phone.replace(/[^\d]/g, "");
  return o;
}
/* Patch 1.46 (Audit 2, B5): dropping a second PDF for a different donor puts the form back to how it was before the first
   one, so the first donor's birth date, site, city, phone or collector can't end up on the second entry. */
var PDF_FIELDS = ["fDonor", "fDob", "fPid", "fFile", "fSpec", "fColl", "fReason", "fClientEd", "fSiteName", "fSiteCity", "fSitePhone", "fSiteFax", "fSiteEmail", "fCollector", "fSiteCode", "fClinicNote"];
function pdfSnap(){ var o = { nameOk: ED.nameOk, auto: Object.assign({}, ED.auto), seen: Object.assign({}, ED.seen), noDob: $("#fNoDob").checked }; PDF_FIELDS.forEach(function(id){ o[id] = document.getElementById(id).value; }); return o; }
function pdfUndo(o){
  PDF_FIELDS.forEach(function(id){ var el = document.getElementById(id), f = el.closest(".fld"); el.value = o[id]; if (f) f.classList.remove("filled"); });
  $("#pidHint").textContent = ""; $("#fNoDob").checked = o.noDob; $("#fDob").placeholder = o.noDob ? "Not on the CCF" : "MM/DD/YYYY";
  $("#fCollector").placeholder = ""; $("#fSiteName").placeholder = ""; $("#fSiteCity").placeholder = "Elk Grove Village, IL";
  ED.nameOk = o.nameOk; ED.auto = Object.assign({}, o.auto); ED.seen = Object.assign({}, o.seen); $("#edErr").hidden = true; askName(); paintClientRes(); checkDup(); paintEntryNotes();
}
async function readPdfInto(file){
  if (!window.pdfjsLib){ toast("The PDF reader didn't load. Refresh and try again."); return; }
  /* 1.46 (B6): stop if the form closed or another PDF was dropped while this one was being read, and put the old picture
     away at once so the first donor's birth date never sits next to the second donor's name */
  var ed = ED, n = ed.readN = (ed.readN || 0) + 1, stale = function(){ return ED !== ed || ed.readN !== n; }, was = ed.pdf, wasFile = ed.file;
  ed.pdf = null; ed.file = null; ed.reading = n; $("#edPrev").hidden = true; $("#edGrid").classList.add("no-prev");
  $("#edDropT").textContent = "Reading " + file.name + "…";
  try {
    var pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    var p1 = await pdfLines(pdf, 1), p2 = pdf.numPages > 1 ? await pdfLines(pdf, 2) : [];
    if (stale()) return;
    var o = parseResultPdf(p1, p2), key = specKey(o.specimen) || norm(o.donor);
    if (!ed.snap) ed.snap = pdfSnap(); else if (!key || key !== ed.pdfKey) pdfUndo(ed.snap);
    ed.pdfKey = key; ed.view = "dob"; ed.siteMissing = false; was = null; wasFile = null;
    var got = ["donor", "collected", "specimen", "account", "phone", "collector"].filter(function(k){ return o[k]; }).length;
    ed.file = file; ed.reading = 0; if (/^Still reading/.test($("#edErr").textContent)) $("#edErr").hidden = true;   /* from here a save keeps the PDF (E4) */
    fillFields(o);
    var qs = o.code && typeof questFillForm === "function" ? await questFillForm(o.code) : null;
    if (stale()) return;
    var dp = await findDobPage(pdf);
    if (stale()) return;
    if (dp.how === "scan" || dp.how === "form") ocrWorker().catch(function(){});
    ED.pdf = pdf; ED.file = file; ED.pages = pdf.numPages; ED.dobPage = dp.page; ED.dobHow = dp.how; ED.full = false;
    ED.page = dp.page || pdf.numPages;
    var nd = $("#fNoDob"), dobIn = $("#fDob");
    if (nd && !dp.page && dobIn && !dobIn.value){ nd.checked = true; dobIn.placeholder = "Not on the CCF"; }
    $("#edDropT").textContent = got ? "Filled in from " + file.name : "Couldn't find the details in " + file.name;
    var noCcf = dp.page ? "" : " This PDF has no CCF page with a date of birth, so No DOB on the CCF is ticked.";
    $("#edDropS").textContent = got ? (dp.page ? "Check the green fields, then add the date of birth from the page on the right." : "Check the green fields." + noCcf) + (qs ? " Site " + o.code + " filled in from Quest’s site list." : o.code && !siteFor(o.code, o.phone) ? " New site code " + o.code + ": type the site's name once and it'll be remembered." : "") : "Fill in the fields by hand or paste the details instead." + noCcf;
    $("#edGrid").classList.remove("no-prev"); $("#edPrev").hidden = false;
    paintPreview(); /* reading a scan can take a few seconds; don't hold up the form for it */
    var collIn = $("#fCollector"), ccfPage0 = dp.page;
    if (collIn && !collIn.value && !o.collector && ccfPage0){
      collIn.placeholder = "Reading the CCF…";
      collectorFromCcf(pdf, ccfPage0).then(function(nm){
        var f = $("#fCollector"); if (!f || !ED || ED.pdf !== pdf) return;
        f.placeholder = "";
        if (nm && !f.value) setField("fCollector", nm);
      });
    }
    var cityIn = $("#fSiteCity"), nameIn = $("#fSiteName"), ccfPage = dp.page || (pdf.numPages >= 3 ? pdf.numPages : 0);
    if (ccfPage && ((cityIn && !cityIn.value) || (nameIn && !nameIn.value))){
      if (cityIn && !cityIn.value) cityIn.placeholder = "Reading the CCF…";
      if (nameIn && !nameIn.value) nameIn.placeholder = "Reading the CCF…";
      siteFromCcf(pdf, ccfPage).then(function(st){
        var f = $("#fSiteCity"), n = $("#fSiteName"); if (!f || !ED || ED.pdf !== pdf) return;
        f.placeholder = "Elk Grove Village, IL"; if (n) n.placeholder = "";
        if (st.city && !f.value) setField("fSiteCity", st.city);
        if (st.name && n && !n.value) setField("fSiteName", st.name);
        ED.siteMissing = !!dp.page && (!f.value || (n && !n.value));
        if (ED.siteMissing){ var ds = $("#edDropS"); if (ds) ds.textContent += " The collection site's " + (n && !n.value ? (f.value ? "name" : "name and city") : "city") + " couldn't be read (often handwritten): click Site Box in the preview to see it."; paintPreview(); }
      });
    }
    var dob = $("#fDob"); if (dob && !dob.value && dp.page) dob.focus();
    else if ($("#fSiteName") && !$("#fSiteName").value) $("#fSiteName").focus();
  } catch(err){
    if (stale()) return;
    ed.reading = 0;
    /* Audit 3 (C2): the PDF read before this one is still the one kept with the entry (its file used to be dropped) */
    if (was){ ed.pdf = was; ed.file = wasFile; $("#edGrid").classList.remove("no-prev"); $("#edPrev").hidden = false; paintPreview(); }
    $("#edDropT").textContent = "Couldn't read " + file.name; $("#edDropS").textContent = errMsg(err) + (was && wasFile ? " Still using " + wasFile.name + "." : "");
  }
}
/* Patch 1.11: the CCF isn't always page 4. It can be page 5, or missing. Pages 3 on are checked, best match first:
   the words "Date of Birth" (or DOB) plus custody form wording, then "Date of Birth" alone, then custody form
   wording alone, then a scanned page with no text (page 4 first, then 5). Pages 1 and 2 are the lab results.
   No match means the PDF has no CCF page with a date of birth: { page: 0, how: "none" }. */
var CCF_WORDS = /custody\s*(and|&)\s*control|alcohol\s*testing\s*form|chain\s*of\s*custody|donor\s*certification|step\s*5/i;
async function findDobPage(pdf){
  var n = pdf.numPages, dobOnly = 0, form = 0, scans = [];
  /* Patch 1.31: page 2 counts too when it's a scan (pending results PDFs are 2 pages: results, then the CCF) */
  for (var i = 2; i <= n; i++){
    var txt = "";
    try { var tc = await (await pdf.getPage(i)).getTextContent(); txt = tc.items.map(function(it){ return it.str || ""; }).join(" "); } catch(e){ txt = ""; }
    if (i === 2 && txt.replace(/\s+/g, "").length >= 20) continue;  /* page 2 with text is the MRO report, never the CCF */
    var dob = /date\s*of\s*birth|\bD\.?O\.?B\b/i.test(txt), ccf = CCF_WORDS.test(txt);
    if (dob && ccf) return { page: i, how: "text" };
    if (dob && !dobOnly) dobOnly = i;
    if (ccf && !form) form = i;
    if (txt.replace(/\s+/g, "").length < 20) scans.push(i);
  }
  if (dobOnly) return { page: dobOnly, how: "text" };
  if (form) return { page: form, how: "form" };
  if (scans.length){
    /* Patch 1.15: results PDFs often hold two scanned CCF copies. The lab's copy has Step 5 (the donor's part)
       blacked out in gray; the MRO copy has it filled in. Prefer page 4, then 5, then the rest, skipping any
       whose date of birth spot is mostly gray. */
    var order = scans.slice().sort(function(a, b){ var r = function(x){ return x === 4 ? 0 : x === 5 ? 1 : 2; }; return r(a) - r(b) || a - b; });
    for (var k = 0; k < order.length; k++){
      try { var si = await scanInfo(await pdf.getPage(order[k])); if (si.gray < 0.5) return { page: order[k], how: "scan" }; } catch(e){}
    }
    return { page: order[0], how: "scan" };
  }
  return { page: 0, how: "none" };
}
/* Patch 1.6: page 4 zooms to just the Date of Birth line of Step 5. If the page has real text, find the words
   "Date of Birth" and crop around them; otherwise use a fixed box measured from a real custody form. Only the
   cropped strip is rendered, at high resolution, so it stays sharp when enlarged. */
var DOB_BOX = { x0: 0.75, x1: 0.995, y0: 0.502, y1: 0.536 };  /* fractions of the page, top-left origin (last resort) */
/* Patch 1.15: scans aren't placed the same way on every page (Josh's test PDF had the form smaller and lower), so a
   fixed spot on the page missed the date of birth completely. scanInfo() renders the page small, finds the form's
   outline (the outermost rows and columns with dark ink) and places the date of birth inside it. DOB_IN_FORM was
   measured on a real MRO copy (Dec 3, 2026): label, date, and the "(Mo/Day/Yr)" line under it. It also reports how
   much of that spot is solid gray, which marks the lab's copy where Step 5 is blacked out. */
var DOB_IN_FORM = { x0: 0.774, x1: 0.996, y0: 0.632, y1: 0.699 };
async function scanInfo(page){
  if (page._scan) return page._scan;
  var vp = page.getViewport({ scale: 1 }), w = Math.ceil(vp.width), h = Math.ceil(vp.height);
  var c = document.createElement("canvas"); c.width = w; c.height = h;
  var ctx = c.getContext("2d", { willReadFrequently: true }); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  var px = ctx.getImageData(0, 0, w, h).data, cols = new Uint32Array(w), rows = new Uint32Array(h), lum = new Uint8Array(w * h);
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++){
    var i = (y * w + x) * 4, L = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000; lum[y * w + x] = L;
    if (L < 160){ cols[x]++; rows[y]++; }
  }
  var minC = Math.max(2, h * 0.01), minR = Math.max(2, w * 0.01), x0 = 0, x1 = w - 1, y0 = 0, y1 = h - 1;
  while (x0 < w - 1 && cols[x0] < minC) x0++;
  while (x1 > x0 && cols[x1] < minC) x1--;
  while (y0 < h - 1 && rows[y0] < minR) y0++;
  while (y1 > y0 && rows[y1] < minR) y1--;
  if (x1 - x0 < w * 0.3 || y1 - y0 < h * 0.3){ x0 = 0; x1 = w - 1; y0 = 0; y1 = h - 1; } /* no clear outline: use the page */
  var fw = x1 + 1 - x0, fh = y1 + 1 - y0;
  var box = { x0: x0 + DOB_IN_FORM.x0 * fw, x1: x0 + DOB_IN_FORM.x1 * fw, y0: y0 + DOB_IN_FORM.y0 * fh, y1: y0 + DOB_IN_FORM.y1 * fh };
  var g = 0, n = 0;
  for (var yy = Math.floor(box.y0); yy < Math.min(h, box.y1); yy++) for (var xx = Math.floor(box.x0); xx < Math.min(w, box.x1); xx++){ var v = lum[yy * w + xx]; n++; if (v > 60 && v < 200) g++; }
  page._scan = { form: { x0: x0 / w, x1: (x1 + 1) / w, y0: y0 / h, y1: (y1 + 1) / h }, box: { x0: box.x0 / w, x1: box.x1 / w, y0: box.y0 / h, y1: box.y1 / h }, gray: n ? g / n : 0 };
  return page._scan;
}
/* Patch 1.18: the paper CCF and the electronic one (eScreen eCCF) put the date of birth in different places, so a
   position inside the form's outline (scanInfo) was right on one and blank lines on the other. On a scanned page the
   app now reads the scan itself (OCR, Tesseract.js in vendor/ocr, loaded only when needed, nothing leaves the
   computer) and finds the words "Date of Birth". If reading fails or doesn't find them, scanInfo's box is the
   fallback and the hint says it's a best guess. */
var OCR = null, OCR_STATE = "idle"; /* idle, loading, ready */
/* Patch 1.23: the reader handles one page at a time. Dropping a PDF starts the DOB read and the city read together,
   and when they overlapped on the one reader, one came back scrambled (Josh's download_7/8: city right, DOB "couldn't
   read"). Every read now waits its turn in this queue. */
var OCR_QUEUE = Promise.resolve();
function ocrQueued(fn){ var run = OCR_QUEUE.then(fn, fn); OCR_QUEUE = run.catch(function(){}); return run; }
function loadScript(src){ return new Promise(function(res, rej){ var s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = function(){ rej(new Error("Couldn't load " + src)); }; document.head.appendChild(s); }); }
function withTimeout(p, ms){ return Promise.race([p, new Promise(function(_, rej){ setTimeout(function(){ rej(new Error("timed out")); }, ms); })]); }
/* Patch 1.23: Josh's browser fell back to the guess on a PDF that reads fine here. Most likely the reader (about 11 MB
   the first time) didn't finish loading within the old 30-second limit on the office network. Now: it starts loading
   when Add an Entry opens, gets 2 minutes, the preview says when it's still loading, a failure says why, and Try
   Reading Again retries without reloading the page. */
async function ocrWorker(){
  if (!OCR){
    OCR_STATE = "loading";
    OCR = withTimeout((async function(){
      if (!window.Tesseract) await loadScript("vendor/ocr/tesseract.min.js?v=" + APP_BUILD);
      var base = new URL("vendor/ocr/", location.href).href;
      return Tesseract.createWorker("eng", 1, { workerPath: base + "worker.min.js", corePath: base, langPath: base.replace(/\/$/, ""), workerBlobURL: false, gzip: true });
    })(), 120000);
  }
  try { var w = await OCR; OCR_STATE = "ready"; return w; }
  catch(e){ OCR = null; OCR_STATE = "idle"; throw new Error(/timed out/.test(errMsg(e)) ? "the scan reader didn’t finish loading in 2 minutes" : "the scan reader couldn’t load (" + errMsg(e) + ")"); }
}
var OCR_AREA = { x0: 0.38, x1: 1, y0: 0.32, y1: 0.82 };
/* Reads part of a page (fractions of the page) and returns Tesseract's words and lines, with boxes in page units. */
async function ocrRead(page, A, scale){
  var sc = scale || 3;
  page._ocrRead = page._ocrRead || {}; var key = [A.x0, A.x1, A.y0, A.y1, sc].join(",");
  if (page._ocrRead[key]) return page._ocrRead[key];
  return (page._ocrRead[key] = (async function(){
    var v1 = page.getViewport({ scale: 1 });
    var w = Math.ceil(v1.width * (A.x1 - A.x0) * sc), h = Math.ceil(v1.height * (A.y1 - A.y0) * sc);
    var c = document.createElement("canvas"); c.width = w; c.height = h;
    var ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
    await page.render({ canvasContext: ctx, viewport: page.getViewport({ scale: sc, offsetX: -v1.width * A.x0 * sc, offsetY: -v1.height * A.y0 * sc }) }).promise;
    var wk = await ocrWorker(), out;
    try { out = await ocrQueued(function(){ return withTimeout(wk.recognize(c), 60000); }); } catch(e){ throw new Error(/timed out/.test(errMsg(e)) ? "reading the page took too long" : "reading failed (" + errMsg(e) + ")"); }
    var d = (out && out.data) || {};
    var map = function(it){ var b = it.bbox || {}; return { text: it.text || "", x0: b.x0 / sc + v1.width * A.x0, x1: b.x1 / sc + v1.width * A.x0, y0: b.y0 / sc + v1.height * A.y0, y1: b.y1 / sc + v1.height * A.y0 }; };
    return { words: (d.words || []).map(map), lines: (d.lines || []).map(map), width: v1.width, height: v1.height };
  })().catch(function(e){ delete page._ocrRead[key]; throw e; }));
}
/* Patch 1.19 (Josh): the site's city and state come from the CCF's "G. Collection Site Address" block, whose last
   line reads "City, ST 12345". The label must be found first, so the employer's address just above it is never
   picked. Works from the page's text when it has some, otherwise by reading the scan. */
var SITE_AREA = { x0: 0.04, x1: 0.64, y0: 0.14, y1: 0.42 };
var US_STATES = "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR".split(" ");
function siteCityFromLines(lines){
  var start = -1;
  for (var i = 0; i < lines.length; i++){ if (/collection\s*site\s*addr/i.test(lines[i]) || /site\s*address/i.test(lines[i])){ start = i; break; } }
  if (start < 0) return "";
  for (var j = start; j < Math.min(lines.length, start + 7); j++){
    var L = lines[j].replace(/[|_]/g, " ");
    if (j > start && /step\s*2/i.test(L)) break;
    var re = /([A-Za-z][A-Za-z .'\-]*?)\s*[,.]?\s+([A-Z]{2})[.,]?\s+(\d{5})(?:\s*-\s*\d{4})?(?!\d)/g, m, best = "";
    while ((m = re.exec(L))){
      if (US_STATES.indexOf(m[2]) === -1) continue;
      var city = m[1].replace(/.*(collection\s*site\s*address|address)\s*:?/i, "").trim().split(/\s+/);
      if (city.length > 4) city = city.slice(-3);
      city = city.join(" ").replace(/^[^A-Za-z]+/, "");
      if (city.length >= 2) best = fmtCity(city + ", " + m[2]);
    }
    if (best) return best;
  }
  return "";
}
/* Patch 1.32 (Josh): pending results (no MRO report yet) don't list the collector in their text, but the CCF does:
   Step 4's printed name sits just above "(PRINT) Collector's Name (First, MI, Last)". Find that label in the scan and
   take the words right above it, between the label's left edge and the date boxes to the right. */
var COLLECTOR_AREA = { x0: 0.03, x1: 0.62, y0: 0.28, y1: 0.72 };
function collectorFromWords(words){
  var norm = function(w){ return String(w.text || "").toLowerCase().replace(/[^a-z]/g, ""); };
  for (var i = 0; i < words.length; i++){
    var t = norm(words[i]);
    if (!(editDistIn("collectors", t) <= 2 && t.length >= 8 && t.length <= 12)) continue;
    var nx = words[i + 1]; if (!nx || editDistIn("name", norm(nx)) > 1) continue;
    var cap = words[i], pr = words[i - 1] && /print/i.test(words[i - 1].text) ? words[i - 1] : cap;
    var h = Math.max(4, cap.y1 - cap.y0), left = pr.x0 - h * 6, right = nx.x1 + h * 9;
    var above = words.filter(function(w){ var cy = (w.y0 + w.y1) / 2; return cy < cap.y0 - h * 0.2 && cy > cap.y0 - h * 3.2 && w.x0 >= left && w.x1 <= right; });
    var parts = above.sort(function(a, b){ return a.x0 - b.x0; }).map(function(w){ return String(w.text || "").replace(/[^A-Za-z'\-.]/g, ""); }).filter(function(s){ return s.length >= 2 && /[aeiouy]/i.test(s); });
    parts = parts.filter(function(s, k){ var l = s.toLowerCase(); return !parts.some(function(o, j){ return j !== k && o.length > s.length && o.toLowerCase().indexOf(l) !== -1; }) && parts.findIndex(function(o){ return o.toLowerCase() === l; }) === k; });
    if (parts.length >= 2 && parts.length <= 4) return titleCase(parts.join(" "));
    return "";
  }
  return "";
}
/* Reads at four sizes and settles the first and last name separately: the reading most sizes agree on, counting a
   shorter reading inside a longer one (a dropped first letter, a cut-off end) toward the longer. On Josh's CCFs single
   reads misspelled one first name and dropped a letter plus repeated a word in another; the vote got both right. */
function voteWord(list){
  var groups = [];
  list.filter(Boolean).forEach(function(w){
    var l = w.toLowerCase(), g = groups.find(function(x){ var r = x.rep.toLowerCase(); return r.indexOf(l) !== -1 || l.indexOf(r) !== -1; });
    if (g){ g.n++; if (w.length > g.rep.length) g.rep = w; } else groups.push({ rep: w, n: 1 });
  });
  groups.sort(function(a, b){ return b.n - a.n || b.rep.length - a.rep.length; });
  return groups[0] ? groups[0].rep : "";
}
async function collectorFromCcf(pdf, pageNo){
  try {
    var page = await pdf.getPage(pageNo), sizes = [3, 2.5, 4, 3.5], reads = [];
    for (var i = 0; i < sizes.length; i++){ var got = collectorFromWords((await ocrRead(page, COLLECTOR_AREA, sizes[i])).words); if (got) reads.push(got.split(" ")); }
    if (!reads.length) return "";
    var first = voteWord(reads.map(function(r){ return r[0]; })), last = voteWord(reads.map(function(r){ return r[r.length - 1]; }));
    return first && last && first.toLowerCase() !== last.toLowerCase() ? titleCase(first + " " + last) : titleCase(reads[0].join(" "));
  } catch(e){}
  return "";
}
/* Patch 1.39 (Josh): the site's name too, from the line holding or following the "Collection Site Address/Name"
   label (paper CCF: on the label's line; eScreen: the next line, "Name - 3022 3022-CA186"). Only trusted when the
   same read also found a clean "City, ST 12345": handwritten site boxes (older paper CCFs) read as gibberish, and
   then nothing is filled in; the preview's Site Box button zooms there instead. */
function siteNameFromLines(lines){
  var i = lines.findIndex(function(l){ return /collection\s*site\s*(addr|name)/i.test(l); }); if (i < 0) return "";
  var clean = function(t){
    t = String(t || "").replace(/^.*collection\s*site\s*(address|name)\s*:?/i, "").replace(/(collection\s*site\s*code|collector|clinic\s*i\.?d).*$/i, "");
    t = t.replace(/\s[-–]\s*\d.*$/, "").replace(/\s+\d[\w-]*.*$/, "").trim();
    var w = t.split(/\s+/).filter(Boolean);
    if (w.length < 2 || w.length > 8 || !w.every(function(x){ return /^[A-Za-z&'.,()]+$/.test(x); }) || w.filter(function(x){ return /[aeiouy]/i.test(x) && x.length >= 2; }).length < Math.ceil(w.length * 0.75)) return "";
    return /[a-z]/.test(t) ? t : titleCase(t);
  };
  return clean(lines[i]) || clean(lines[i + 1]);
}
async function siteFromCcf(pdf, pageNo){
  var out = { name: "", city: "" };
  try {
    var page = await pdf.getPage(pageNo), tc = await page.getTextContent(), L;
    if (tc.items.map(function(it){ return it.str || ""; }).join("").replace(/\s+/g, "").length > 40){
      L = (await pdfLines(pdf, pageNo)).map(function(x){ return x.join(" "); });
      out.city = siteCityFromLines(L); if (out.city) out.name = siteNameFromLines(L);
      if (out.city) return out;
    }
    L = (await ocrRead(page, SITE_AREA)).lines.map(function(l){ return l.text.replace(/\n/g, " "); });
    out.city = siteCityFromLines(L); if (out.city) out.name = siteNameFromLines(L);
  } catch(e){}
  return out;
}
async function siteCityFromCcf(pdf, pageNo){ return (await siteFromCcf(pdf, pageNo)).city; }
/* Where the collection site box is on a scanned CCF, for the preview's Site Box zoom */
async function siteBox(page){
  if (page._siteBox) return page._siteBox;
  var v1 = page.getViewport({ scale: 1 }), box = null;
  try {
    var r = await ocrRead(page, SITE_AREA), lab = r.lines.find(function(l){ return /collection\s*si/i.test(l.text) && !/code/i.test(l.text.slice(0, 22)); });
    if (lab){ var h = Math.max(6, (lab.y1 - lab.y0)); box = { x0: v1.width * 0.04, x1: v1.width * 0.68, y0: Math.max(0, lab.y0 - h * 1.2), y1: Math.min(v1.height, lab.y0 + h * 6.5) }; }
  } catch(e){}
  if (!box) box = { x0: v1.width * 0.04, x1: v1.width * 0.68, y0: v1.height * 0.21, y1: v1.height * 0.40 };
  return (page._siteBox = box);
}  /* part of the page read: the right side, middle (Step 5 lives here on both forms) */
/* Finds the words "Date of Birth" in what the reader saw; returns [first word, last word] or null.
   Patch 1.23: misreads vary from computer to computer (the page is drawn slightly differently), so instead of listing
   misreads ("ofBith" in 1.22, then "Dateof Birth"), it accepts anything within 2 letters of "of birth", however the
   reader split or glued the words, in up to 3 words on one line ending in the "birth" word. */
function editDistIn(pat, text){ /* fewest edits to make pat appear somewhere in text */
  var m = pat.length, prev = [], cur, i, j, best;
  for (i = 0; i <= m; i++) prev[i] = i;
  best = prev[m];
  for (j = 1; j <= text.length; j++){
    cur = [0];
    for (i = 1; i <= m; i++) cur[i] = Math.min(prev[i] + 1, cur[i - 1] + 1, prev[i - 1] + (pat[i - 1] === text[j - 1] ? 0 : 1));
    if (cur[m] < best) best = cur[m];
    prev = cur;
  }
  return best;
}
function findDobLabel(words){
  var norm = function(w){ return w ? String(w.text || "").toLowerCase().replace(/[^a-z0-9|]/g, "").replace(/[0]/g, "o").replace(/[1|]/g, "i") : ""; };
  var sameLine = function(a, b){ return a.y0 === undefined || b.y0 === undefined || Math.abs(((a.y0 + a.y1) / 2) - ((b.y0 + b.y1) / 2)) < Math.max(4, (b.y1 - b.y0) * 0.8); };
  for (var i = 0; i < words.length; i++){
    var last = norm(words[i]);
    if (last.length < 3 || editDistIn("birth", last) > 2 || editDistIn("birth", last) >= last.length - 1) continue;
    var win = [words[i]];
    for (var k = i - 1; k >= 0 && k >= i - 2 && sameLine(words[k], words[i]); k--) win.unshift(words[k]);
    var text = win.map(norm).join("");
    if (editDistIn("ofbirth", text) > 2) continue;
    while (win.length > 1 && editDistIn("date", norm(win[0])) > 1 && editDistIn("of", norm(win[0])) > 0 && editDistIn("ofbirth", win.slice(1).map(norm).join("")) <= 2) win.shift();
    return [win[0], words[i]];
  }
  return null;
}
/* Patch 1.24 (Josh: "I know the area that this is supposed to be"): backups when the words "Date of Birth" can't be
   read. On every CCF layout seen (paper federal, eScreen federal, non-DOT Forensic) the date of birth is at the right
   end of the Step 5 row that holds "Daytime Phone" and "Evening Phone", directly under the donor's date (the
   collection date). 1) Find "Evening"/"Daytime" and zoom to the right end of that row. 2) Otherwise find the
   collection date on the right side of the form and zoom just below it. Returns a box in page units or null. */
var DOB_COLS = { x0: 0.64, x1: 0.95 };  /* where the label and date sit across the page on all layouts seen */
function anchorDobBox(rd, collected){
  var W = rd.width, Hh = rd.height, words = rd.words || [];
  var norm = function(w){ return String(w.text || "").toLowerCase().replace(/[^a-z]/g, ""); };
  var row = null;
  words.forEach(function(w){
    var t = norm(w); if (t.length < 5) return;
    if ((editDistIn("evening", t) <= 2 || editDistIn("daytime", t) <= 2) && Math.abs(t.length - 7) <= 2 && w.x0 < W * 0.66){ if (!row || w.y0 > row.y0) row = w; }
  });
  if (row){
    var h = Math.max(4, row.y1 - row.y0), cy = (row.y0 + row.y1) / 2;
    return { box: { x0: W * DOB_COLS.x0, x1: W * DOB_COLS.x1, y0: Math.max(0, cy - h * 3.1), y1: Math.min(Hh, cy + h * 2.4) }, by: "row" };
  }
  var m = String(collected || "").match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m){
    var yr = m[3], mo = String(+m[1]), dy = String(+m[2]), best = null;
    words.forEach(function(w){
      var t = String(w.text || "").replace(/[^0-9\/]/g, "");
      if (t.indexOf(yr) === -1 || w.x0 < W * 0.6) return;
      var full = t.split("/").length === 3 && t.split("/").map(function(x){ return String(+x); }).join("/") === mo + "/" + dy + "/" + yr;
      var near = words.some(function(v){ var s = String(+String(v.text || "").replace(/\D/g, "")); return v !== w && Math.abs(v.y0 - w.y0) < (w.y1 - w.y0) && v.x0 < w.x0 && w.x0 - v.x1 < W * 0.15 && (s === mo || s === dy); });
      if ((full || near) && (!best || w.y0 > best.y0)) best = w;
    });
    if (best){
      var hb = Math.max(4, best.y1 - best.y0);
      return { box: { x0: W * DOB_COLS.x0, x1: W * DOB_COLS.x1, y0: best.y1 + hb * 0.2, y1: Math.min(Hh, best.y1 + hb * 4.8) }, by: "date" };
    }
  }
  return null;
}
async function ocrDobBox(page){
  if (page._ocr !== undefined) return page._ocr;
  page._ocr = null;
  try {
    /* 1.23: if the first read misses, read again at two other sizes; a different size usually reads differently */
    var rd, hit = null, anc = null, sizes = [3, 2, 4], coll = ($("#fColl") && $("#fColl").value) || "";
    for (var si = 0; si < sizes.length && !hit && !anc; si++){
      rd = await ocrRead(page, OCR_AREA, sizes[si]); hit = findDobLabel(rd.words);
      if (!hit) anc = anchorDobBox(rd, coll);
    }
    var v1 = { width: rd.width, height: rd.height };
    if (!hit && anc){ page._ocr = anc.box; page._ocrBy = anc.by; return page._ocr; }
    if (!hit) page._ocrErr = "it couldn’t find the words Date of Birth, the phone line or the collection date";
    if (hit){
      var b = hit[1], f = hit[0];
      var lx0 = f.x0, lx1 = b.x1, ly0 = Math.min(f.y0, b.y0), ly1 = Math.max(f.y1, b.y1);
      var lh = Math.max(4, ly1 - ly0), lw = lx1 - lx0;
      page._ocr = { x0: Math.max(0, lx0 - lh * 0.8), x1: Math.min(v1.width, lx1 + Math.max(lw * 3.2, v1.width * 0.18)), y0: Math.max(0, ly0 - lh * 2.6), y1: Math.min(v1.height, ly1 + lh * 1.9) };
    }
  } catch(e){ page._ocr = null; page._ocrErr = errMsg(e); }
  return page._ocr;
}
async function dobBox(page){
  if (page._dobBox !== undefined) return page._dobBox;
  var vp = page.getViewport({ scale: 1 }), box = null;
  try {
    var tc = await page.getTextContent(), hits = [];
    tc.items.forEach(function(it){
      if (!/date\s*of\s*birth/i.test(it.str || "")) return;
      var pt = vp.convertToViewportPoint(it.transform[4], it.transform[5]), h = Math.hypot(it.transform[2], it.transform[3]) || 8;
      if (pt[1] > vp.height * 0.3) hits.push({ x: pt[0], y: pt[1], h: h, w: it.width || h * 6 });
    });
    if (hits.length){
      var t = hits[hits.length - 1];
      box = { x0: Math.max(0, t.x - t.h * 0.8), x1: Math.min(vp.width, Math.max(t.x + vp.width * 0.24, t.x + t.w * 3.6)),
              y0: Math.max(0, t.y - t.h * 2.4), y1: Math.min(vp.height, t.y + t.h * 1.55) };
    }
  } catch(e){ /* no text layer: use the fixed box */ }
  if (box) page._dobHow = "text";
  if (!box){ box = await ocrDobBox(page); if (box) page._dobHow = page._ocrBy ? "anchor" : "read"; }
  if (!box){ var fr = DOB_BOX; try { fr = (await scanInfo(page)).box; } catch(e){} box = { x0: vp.width * fr.x0, x1: vp.width * fr.x1, y0: vp.height * fr.y0, y1: vp.height * fr.y1 }; page._dobHow = "guess"; }
  page._dobBox = box; return box;
}
async function paintPreview(){
  if (!ED || !ED.pdf) return;
  var ed = ED, pdf = ed.pdf, pn = ed.paintN = (ed.paintN || 0) + 1, stale = function(){ return ED !== ed || ed.pdf !== pdf || ed.paintN !== pn; };   /* 1.46 (B6) */
  var page = await pdf.getPage(ed.page), vp0 = page.getViewport({ scale: 1 });
  if (stale()) return;
  var c = $("#pvCanvas"); if (!c) return;
  var onDob = !!ED.dobPage && ED.page === ED.dobPage, zoom = !ED.full && onDob, vp, w, h, siteV = zoom && ED.view === "site";
  if (siteV){
    var sb = await siteBox(page); if (stale()) return;
    var sw = sb.x1 - sb.x0, sh = sb.y1 - sb.y0, ss = Math.min(6, 1600 / sw);
    vp = page.getViewport({ scale: ss, offsetX: -sb.x0 * ss, offsetY: -sb.y0 * ss });
    w = Math.ceil(sw * ss); h = Math.ceil(sh * ss);
  } else if (zoom){
    if (page._dobBox === undefined && $("#pvHint")) $("#pvHint").textContent = OCR_STATE === "ready" ? "Reading the CCF to find the date of birth…" : "Loading the scan reader to find the date of birth. The first time on a computer this can take up to a minute…";
    var bx = await dobBox(page); if (stale()) return;
    var bw = bx.x1 - bx.x0, bh = bx.y1 - bx.y0, sc = Math.min(8, 1600 / bw);
    vp = page.getViewport({ scale: sc, offsetX: -bx.x0 * sc, offsetY: -bx.y0 * sc });
    w = Math.ceil(bw * sc); h = Math.ceil(bh * sc);
  } else {
    var scale = Math.min(3, 1800 / vp0.width); vp = page.getViewport({ scale: scale });
    w = Math.floor(vp.width); h = Math.floor(vp.height);
  }
  var off = document.createElement("canvas"); off.width = w; off.height = h;
  var ctx = off.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  c = $("#pvCanvas"); if (!c || stale()) return;
  c.width = w; c.height = h; c.getContext("2d").drawImage(off, 0, 0);
  $("#pvBox").classList.toggle("dob", zoom);
  $("#pvOf").textContent = ED.page + " of " + ED.pages;
  $("#pvFull").textContent = ED.full ? (ED.view === "site" ? "Zoom to Site Box" : "Zoom to Date of Birth") : "Show Full Page";
  $("#pvFull").hidden = !onDob;
  var pvs = $("#pvSite"); if (pvs){ pvs.hidden = !onDob; pvs.textContent = ED.view === "site" ? "Date of Birth" : "Site Box"; pvs.classList.toggle("primary", !!ED.siteMissing && ED.view !== "site"); }
  var where = ED.dobPage && ED.dobPage !== 4 ? "The CCF is on page " + ED.dobPage + " of this PDF. " : "";
  $("#pvT").textContent = ED.dobPage ? "Page " + ED.page + (ED.view === "site" && onDob ? ": the collection site" : ": find the date of birth") : "No DOB on the CCF";
  if (siteV){ $("#pvHint").textContent = "Zoomed to the collection site box." + (ED.siteMissing ? " The site’s name or city couldn’t be read (it’s often handwritten), so type them from here." : "") + " Click Date of Birth to go back."; $("#pvPrev").disabled = ED.page <= 1; $("#pvNext").disabled = ED.page >= ED.pages; return; }
  var guessed = zoom && page._dobHow === "guess";
  $("#pvHint").textContent = !ED.dobPage ? "This PDF has no CCF page with a date of birth, so No DOB on the CCF is ticked. Use ‹ › to double-check."
    : zoom && page._dobHow === "anchor" ? where + "Zoomed to the date of birth line, found from the " + (page._ocrBy === "row" ? "phone numbers on the same line" : "collection date just above it") + ". Type it into Date of Birth."
    : zoom ? where + (guessed ? "Couldn’t read this scan: " + (page._ocrErr || "unknown reason") + ". This is a best guess at where the date of birth sits. If it isn’t here, click Show Full Page or Try Reading Again." : "Zoomed to the date of birth (Step 5). Type it into Date of Birth.")
    : onDob ? where + "Full page. The date of birth is in Step 5, on the right." : "";
  if (guessed){ var rb = document.createElement("button"); rb.type = "button"; rb.className = "btn small"; rb.id = "pvRetry"; rb.textContent = "Try Reading Again"; $("#pvHint").appendChild(document.createTextNode(" ")); $("#pvHint").appendChild(rb); }
  $("#pvPrev").disabled = ED.page <= 1; $("#pvNext").disabled = ED.page >= ED.pages;
}
/* The entry as the form shows it now (no checks). Used to save, and to tell what changed (Patch 1.43, A2). */
function formRow(){
  var g = function(id){ var el = document.getElementById(id); return el ? el.value.trim() : ""; };
  var coll = g("fColl"), dob = parseDob(g("fDob")), cl = (ED && ED.client) || { account: "", name: "" };
  var row = {
    donor_name: fixName(g("fDonor")), dob: dob || null, file_number: g("fFile"), specimen_id: g("fSpec").replace(/\s+/g, ""), collected: coll, collected_on: collectedOn(coll),
    site_name: g("fSiteName"), site_phone: fmtPhone(g("fSitePhone")), site_code: g("fSiteCode").toUpperCase(), collector: titleCase(g("fCollector")),
    client_account: cl.account || "", client_name: cl.name || "", status: g("fStatusEd") || "new"
  };
  /* Patch 1.11: "No DOB on the CCF". Sent only once the column exists (sql/06) or when ticked; if the database
     doesn't have the column yet, the save is retried without it. */
  var noDob = !!($("#fNoDob") && $("#fNoDob").checked && !dob);
  if (noDob || S.entries.some(function(x){ return "dob_missing" in x; })) row.dob_missing = noDob;
  var city = fmtCity(g("fSiteCity"));
  if (city || S.entries.some(function(x){ return "site_city" in x; })) row.site_city = city;
  var pid = tidyPid(g("fPid"));
  if (pid || S.entries.some(function(x){ return "primary_id" in x; })) row.primary_id = pid;
  var reason = fmtReason(g("fReason"));
  if (reason || S.entries.some(function(x){ return "test_reason" in x; })) row.test_reason = reason;
  return row;
}
/* Patch 1.43 (A3): Escape asks for a second press when something was typed (a stray Escape lost a half-filled form) */
function edDirty(){
  if (!ED) return false;
  var g = function(id){ var el = document.getElementById(id); return el ? el.value.trim() : ""; };
  if (ED.id) return !!ED.file || !!g("fClinicNote") || !!ED.start && (JSON.stringify(formRow()) !== JSON.stringify(ED.start) || fmtEmails(g("fSiteEmail")) !== fmtEmails(ED.emailWas) || fmtPhone(g("fSiteFax")) !== ED.faxWas);
  return !!ED.pdf || $$("#edBody input:not([type=checkbox]):not([type=file]), #edBody textarea").some(function(x){ return x.value.trim(); });
}
async function saveEntry(){
  var ed = ED; if (!ed || ed.saving) return;   /* Patch 1.43 (A4): Ctrl+Enter twice added the entry twice */
  var err = $("#edErr"), btn = $("#edSave"); err.hidden = true;
  /* Audit 5 (E4): saving before the PDF had opened closed the form and lost the PDF without a word */
  if (ed.reading){ err.textContent = "Still reading the PDF. Save again in a moment."; err.hidden = false; return; }
  var g = function(id){ var el = document.getElementById(id); return el ? el.value.trim() : ""; };
  var donor = fixName(g("fDonor"));
  if (!donor){ err.textContent = "Add the donor's name first."; err.hidden = false; $("#fDonor").focus(); return; }
  askName();
  if (ed.nameAsk){ err.textContent = "Check the donor's name first. Pick Change or Keep above."; err.hidden = false; var nb = $("[data-name-flip]"); if (nb){ nb.scrollIntoView({ block: "nearest" }); nb.focus(); } return; }
  var dobRaw = g("fDob"), dob = parseDob(dobRaw);
  if (dobRaw && !dob){ err.textContent = "The date of birth doesn't look right. It needs to be a real date, not in the future, as MM/DD/YYYY."; err.hidden = false; $("#fDob").focus(); return; }
  var coll = g("fColl");
  if (/\d{1,2}\/\d{1,2}\/\d{2,4}/.test(coll) && !collectedOn(coll)){ err.textContent = "The collection date isn't a real date. Check the month and day."; err.hidden = false; $("#fColl").focus(); return; }
  /* Audit 5 (E3): a date typed a year ahead said "Collected today" and waited, unseen, until that day. One day's grace for time zones. */
  if (collectedOn(coll) > ymd(new Date(Date.now() + 86400000))){ err.textContent = "The collection date is in the future. Check the year."; err.hidden = false; $("#fColl").focus(); return; }
  paintClientRes();
  var r = resolveClient(g("fClientEd"));
  if (g("fClientEd") && r.state === "pick"){ err.textContent = "Pick which account this client is."; err.hidden = false; return; }
  if (g("fClientEd") && r.state === "none" && !(ed.client && ed.client.name)){ err.textContent = "That client isn't on the list. Use the account number."; err.hidden = false; $("#fClientEd").focus(); return; }
  var row = formRow(), city = row.site_city || "", noDob = !!row.dob_missing;
  var siteEmail = fmtEmails(g("fSiteEmail")), badE = badEmails(siteEmail);
  if (badE.length){ err.textContent = "That doesn’t look like an email address: " + badE.join(", ") + "."; err.hidden = false; $("#fSiteEmail").focus(); return; }
  var siteFax = fmtPhone(g("fSiteFax"));
  if (siteFax && !goodFax(siteFax)){ err.textContent = "That fax number doesn’t look complete. It needs the area code and 7 digits."; err.hidden = false; $("#fSiteFax").focus(); return; }
  if (siteFax && !g("fSiteName")){ err.textContent = "Add the collection site’s name so its fax number can be remembered."; err.hidden = false; $("#fSiteName").focus(); return; }
  if (siteEmail && !g("fSiteName")){ err.textContent = "Add the collection site’s name so its email can be remembered."; err.hidden = false; $("#fSiteName").focus(); return; }
  var cnote = g("fClinicNote").replace(/\r/g, "");
  if (cnote && !g("fSiteName")){ err.textContent = "Add the collection site’s name so its clinic note has somewhere to go."; err.hidden = false; $("#fSiteName").focus(); return; }
  if (cnote && !siteCode(row.site_code) && !siteFor("", row.site_phone, row.site_name) && sitesNamed(row.site_name).length){ err.textContent = "More than one saved site has this name. Add the Site Code so the clinic note goes to the right one."; err.hidden = false; $("#fSiteCode").focus(); return; }
  var dup = checkDup();
  if (dup){ err.textContent = "This specimen ID is already on the tracker for " + (dup.donor_name || "another entry") + ". " + (ed.id ? "Check the ID." : "Open that entry instead of adding it again."); err.hidden = false; $("#fSpec").focus(); return; }
  /* Patch 1.43 (A2): an edit sends only the fields changed in this form */
  var send = row;
  if (ed.id){ send = {}; Object.keys(row).forEach(function(k){ if (!ed.start || JSON.stringify(row[k]) !== JSON.stringify(ed.start[k])) send[k] = row[k]; }); }
  ed.saving = true; btn.disabled = true; btn.textContent = "Saving…";
  var saved = null, res = { dropped: [] };
  try {
    if (!ed.id || Object.keys(send).length){
      res = await saveTolerant(function(x){ return ed.id ? API.update("entries", ed.id, x) : API.insert("entries", x); }, send); saved = res.saved;
      if (ed.id && !saved) throw new Error("GONE");
    } else saved = S.entries.find(function(x){ return x.id === ed.id; }) || { id: ed.id };
  } catch(e2){
    ed.saving = false; btn.disabled = false; btn.textContent = ed.id ? "Save Changes" : "Add to the Tracker";
    /* 1.59: the database refuses a second entry with the same specimen ID (entries_specimen_key_uq), which catches two
       people adding it at the same moment, before either tracker knows about the other's */
    var dupSpec = /entries_specimen_key_uq/.test(errMsg(e2) + " " + ((e2 && e2.details) || ""));
    err.textContent = isGone(e2) ? GONE_MSG + " Your changes weren't saved." : dupSpec ? "Specimen ID " + (send.specimen_id || ed.specimen_id || "") + " is already in the tracker. Someone may have just added it. It will show up in a moment; nothing was saved." : "Couldn't save. " + errMsg(e2); err.hidden = false;
    if (dupSpec) refreshAll();
    return;
  }
  /* From here the entry is saved, so the form closes whatever else happens (A5: a failed first note used to leave the
     form open, and Save again added a second copy). */
  var lost = [], sid = saved && saved.id, wasEdit = !!ed.id, noteLeft = "";
  /* 1.53: an edited row stays in a filtered list for a few minutes. Audit 3 (C3): a new one too; it used to vanish at once
     when it didn't match the filter (a brand-new entry is Waiting), so "added" pointed at nothing */
  if (sid) keepInView(sid);
  if (noDob && res.dropped.indexOf("dob_missing") !== -1) lost.push("No DOB on the CCF (database update sql/06)");
  if (city && res.dropped.indexOf("site_city") !== -1) lost.push("the city and state (database update sql/07)");
  if (row.primary_id && res.dropped.indexOf("primary_id") !== -1) lost.push("the Primary ID (database update sql/14)");
  if (row.test_reason && res.dropped.indexOf("test_reason") !== -1) lost.push("the test reason (database update sql/16)");
  if (!wasEdit){
    var note = g("fFirstNote");
    if (note && sid){ try { await API.insert("entry_events", { entry_id: sid, kind: "note", body: note.slice(0, 4000) }); } catch(e3){ noteLeft = note; } }
  }
  /* Patch 1.46 (B7): an edit only teaches the remembered site what was changed here, so saving a file number can't put
     an older city or email back over a teammate's */
  var siteNew = !wasEdit || ["site_name", "site_code", "site_phone"].some(function(k){ return k in send; }), mailNew = siteEmail !== fmtEmails(ed.emailWas), faxNew = siteFax !== ed.faxWas;
  var noteSite = null, noteLost = false;
  if (siteNew || mailNew || faxNew || "site_city" in send) noteSite = await rememberSite(row.site_code, row.site_name, row.site_phone, siteNew || "site_city" in send ? city : "", siteNew || mailNew ? siteEmail : "", mailNew && ed.emailWas && !siteEmail, siteNew || faxNew ? siteFax : "", faxNew && ed.faxWas && !siteFax);
  /* 1.69: the clinic note goes on the saved site; a site that isn't saved yet is saved with it */
  if (cnote){
    try {
      noteSite = noteSite || siteFor(row.site_code, row.site_phone, row.site_name) || await rememberSite(row.site_code, row.site_name, row.site_phone, city, siteEmail, false, siteFax, false);
      if (!noteSite) throw new Error("no site");
      await API.insert("site_notes", { site_id: noteSite.id, body: cnote });
    } catch(e5){ noteLost = true; }
  }
  var doc = sid && API.docs && "doc_path" in saved && ed.file; if (doc) S.docUp.add(sid);   /* 1.48: uploads after the form closes; the row says Saving PDF */
  if ($("#entryDialog").open && ED === ed) $("#entryDialog").close();
  if (noteLeft && sid){ S.openNote.add(sid); S.noteDraft[sid] = noteLeft; }
  try { await reloadFor(["entries", "entry_events", "sites"].concat(cnote ? ["site_notes"] : [])); } catch(e4){}
  if (noteLeft){ var nt = $("#nt-" + sid); if (nt) nt.value = noteLeft; }
  var r2 = sid && $('.row[data-id="' + sid + '"]'); if (r2){ r2.classList.add("flash"); r2.scrollIntoView({ block: "nearest", behavior: window.__nofx ? "auto" : "smooth" }); }
  if (noteLeft) toast(donor + " added, but the first note didn't save. It's waiting in the note box on the row; click Save Note.", null, null, 9000);
  else if (noteLost && !lost.length){
    toast((wasEdit ? "Changes saved" : donor + " added") + ", but the clinic note didn’t save. It’s waiting here; click Add Note.", null, null, 9000);
  }
  else toast((wasEdit ? (cnote && !Object.keys(send).length && !mailNew && !faxNew ? "Clinic note added" : cnote ? "Changes and clinic note saved" : "Changes saved") : donor + " added to the tracker") + (lost.length ? ". Not saved yet: " + lost.join(" and ") + "." : ""));
  if (noteLost && sid){ await csOpen({ entry: sid, focus: "csNote" }); var cb = $("#csNote"); if (cb && !cb.value) cb.value = cnote; }
  if (doc) keepDoc(sid, doc, donor);   /* last, so a failed PDF's message isn't covered by "Changes saved" */
}
$("#entryDialog").addEventListener("click", function(ev){
  var b, d = $("#entryDialog");
  if (ev.target === d){ return; } /* don't lose a half-filled form to a stray click on the backdrop */
  if (ev.target.closest("[data-ed-close]")){ d.close(); return; }
  if ((b = ev.target.closest("[data-doc]"))){ openDoc(b.dataset.doc); return; }
  if (ev.target.closest("#edSave")){ saveEntry(); return; }
  if (ev.target.closest("[data-name-flip]") && ED.nameAsk){ var nf = $("#fDonor"); nf.value = ED.nameAsk.to; ED.nameOk = nf.value; askName(); $("#edErr").hidden = true; nf.closest(".fld").classList.add("filled"); return; }
  if (ev.target.closest("[data-name-keep]") && ED.nameAsk){ ED.nameOk = ED.nameKept = ED.nameAsk.from; askName(); $("#edErr").hidden = true; return; }
  if (ev.target.closest("#edPasteGo")){ var o = parseTemplate($("#edPaste").value); if (!Object.keys(o).length){ toast("Couldn't find any details in that text"); return; } fillFields(o); toast("Filled in from the pasted details"); return; }
  if ((b = ev.target.closest("[data-pick]"))){ setClientInput(b.dataset.pick); return; }
  if ((b = ev.target.closest("[data-ed-goto]"))){ d.close(); ED = null; var r = $('.row[data-id="' + b.dataset.edGoto + '"]'); if (!r) openEntry(b.dataset.edGoto);   /* Audit 5 (E5): hidden by a filter */
    else { r.scrollIntoView({ block: "center", behavior: "smooth" }); r.classList.add("flash"); } return; }
  if (ev.target.closest("#pvFull")){ ED.full = !ED.full; paintPreview(); return; }
  if (ev.target.closest("#pvSite")){ ED.view = ED.view === "site" ? "dob" : "site"; ED.full = false; if (ED.dobPage) ED.page = ED.dobPage; paintPreview(); return; }
  if (ev.target.closest("#pvRetry") && ED && ED.pdf){ ED.pdf.getPage(ED.page).then(function(pg){ delete pg._dobBox; delete pg._ocr; delete pg._ocrErr; delete pg._ocrBy; pg._ocrRead = {}; ED.full = false; paintPreview(); }); return; }
  if (ev.target.closest("#pvPrev")){ if (ED.page > 1){ ED.page--; paintPreview(); } return; }
  if (ev.target.closest("#pvNext")){ if (ED.page < ED.pages){ ED.page++; paintPreview(); } return; }
});
$("#entryDialog").addEventListener("change", function(ev){ if (ev.target.id === "fPid") trimPid(); if (ev.target.id === "fNoDob"){ var di = $("#fDob"); if (di){ if (ev.target.checked) di.value = ""; di.placeholder = ev.target.checked ? "Not on the CCF" : "MM/DD/YYYY"; } } if (ev.target.id === "edFile" && ev.target.files[0]){ readPdfInto(ev.target.files[0]); ev.target.value = ""; } });
/* Patch 1.6: slashes go in as you type a date of birth (04271983 -> 04/27/1983). Backspace is left alone. */
function dobAutoSlash(el, ev){
  if (ev.inputType && ev.inputType.indexOf("delete") === 0) return;
  var v = el.value.replace(/\/{2,}/g, "/");
  if (/^\d{8}$/.test(v)) v = v.slice(0, 2) + "/" + v.slice(2, 4) + "/" + v.slice(4);
  else if (/^\d{2}$/.test(v) || /^\d{1,2}\/\d{2}$/.test(v)) v += "/";
  else if (/^\d{3}$/.test(v)) v = v.slice(0, 2) + "/" + v.slice(2);
  else if (/^\d{1,2}\/\d{3}$/.test(v)) v = v.slice(0, -1) + "/" + v.slice(-1);
  if (v !== el.value){ el.value = v; el.setSelectionRange(v.length, v.length); }
}
$("#entryDialog").addEventListener("input", function(ev){
  if (ev.target.id === "fDob"){ dobAutoSlash(ev.target, ev); var nd = $("#fNoDob"); if (nd && ev.target.value && nd.checked){ nd.checked = false; ev.target.placeholder = "MM/DD/YYYY"; } }
  if (ev.target.id === "fDonor" && ED.nameAsk && ev.target.value.replace(/\s+/g, " ").trim() !== ED.nameAsk.from){ ED.nameAsk = null; $("#nameAsk").hidden = true; }
  if (ev.target.id === "fClientEd") paintClientRes();
  if (ev.target.id === "fSpec") checkDup();
  var f = ev.target.closest(".fld.filled"); if (f && ev.target.tagName === "INPUT") f.classList.remove("filled");
});
$("#entryDialog").addEventListener("focusout", function(ev){
  if (ev.target.id === "fDonor" && ev.target.value){ ev.target.value = fixName(ev.target.value); askName(); }
  if (ev.target.id === "fSitePhone" && ev.target.value) ev.target.value = fmtPhone(ev.target.value);
  if (ev.target.id === "fDob" && ev.target.value){ var d = parseDob(ev.target.value); if (d) ev.target.value = showDob(d); }
  if (ev.target.id === "fSiteFax" && ev.target.value) ev.target.value = fmtPhone(ev.target.value);
  if (ev.target.id === "fSiteEmail" && ev.target.value) ev.target.value = fmtEmails(ev.target.value);
  if (ev.target.id === "fSiteName" || ev.target.id === "fSitePhone" || ev.target.id === "fSiteCode"){ siteFollow(ev.target.id); paintSiteSame(); paintEntryNotes(); }   /* 1.66 */
  if (ev.target.id === "fSiteCity" && ev.target.value) ev.target.value = fmtCity(ev.target.value);
});
$("#entryDialog").addEventListener("paste", function(ev){
  /* pasting the whole template anywhere outside a text box fills the form */
  var t = ev.target; if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
  var txt = ev.clipboardData && ev.clipboardData.getData("text"); if (!txt) return;
  var o = parseTemplate(txt); if (Object.keys(o).length < 2) return;
  ev.preventDefault(); fillFields(o); toast("Filled in from the pasted details");
});
$("#entryDialog").addEventListener("keydown", function(ev){ if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)){ ev.preventDefault(); saveEntry(); } });
(function(){
  var d = $("#entryDialog");
  d.addEventListener("dragover", function(e){ var z = $("#edDrop"); if (z){ e.preventDefault(); z.classList.add("over"); } });
  d.addEventListener("dragleave", function(e){ var z = $("#edDrop"); if (z && !d.contains(e.relatedTarget)) z.classList.remove("over"); });
  d.addEventListener("drop", function(e){
    var z = $("#edDrop"); if (z) z.classList.remove("over");
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (!f) return;
    e.preventDefault();
    if (/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)) readPdfInto(f); else toast("That isn't a PDF");
  });
  d.addEventListener("close", function(){ if (!d.open) ED = null; }); /* 1.16: a quick reopen can beat this event */
  d.addEventListener("cancel", function(e){
    if (!edDirty()) return;
    if (ED.escAt && Date.now() - ED.escAt < 4000) return;
    e.preventDefault(); ED.escAt = Date.now(); toast("Press Escape again to close without saving");
  });
})();

/* ---------- header, menu, password, export ---------- */
function paintMe(){
  var p = S.me || {}, u = S.session && S.session.user, name = p.display_name || (u && u.email) || "";
  $("#meName").textContent = name; $("#meMenuName").textContent = name; $("#meMenuEmail").textContent = u ? u.email : "";
  $("#meAv").textContent = (name || "?").trim().charAt(0).toUpperCase();
  $("#setBtn").hidden = !isAdmin();
  var ver = $("#meVer"); if (ver) ver.textContent = "Version " + APP_BUILD;
}
$("#meBtn").addEventListener("click", function(e){ e.stopPropagation(); var m = $("#meMenu"); m.hidden = !m.hidden; if (!m.hidden && S.session) $("#meUntil").textContent = "Signed in until " + clockText(sessionEndsAt()); this.setAttribute("aria-expanded", String(!m.hidden)); });
document.addEventListener("click", function(e){ var m = $("#meMenu"); if (!m.hidden && !e.target.closest(".me")){ m.hidden = true; $("#meBtn").setAttribute("aria-expanded", "false"); } });
$("#meMenu").addEventListener("click", function(e){
  var b = e.target.closest("[data-menu]"); if (!b) return;
  $("#meMenu").hidden = true;
  if (b.dataset.menu === "out"){ API.auth.signOut().then(function(){ location.reload(); }); }
  if (b.dataset.menu === "pw") openPw();
  if (b.dataset.menu === "export") exportCsv();
  if (b.dataset.menu === "report") openReport();
  if (b.dataset.menu === "sites") openSites();
});
function openAuxHTML(html){ var d = $("#auxDialog"); d.classList.remove("wide"); $("#auxBody").innerHTML = html; if (!d.open) d.showModal(); var af = $("#auxBody [autofocus]"); if (af) af.focus(); return d; }
/* Logins start with a temporary password Josh creates in Supabase. Until someone picks their own (which sets pw_set
   on their login), this opens on sign-in and can't be closed. */
var PW_FORCED = false;
function needsOwnPassword(){ var u = S.session && S.session.user; return !!u && !(u.user_metadata && u.user_metadata.pw_set); }
function openPw(forced){
  PW_FORCED = !!forced;
  openAuxHTML('<div class="sheet-head"><h2>' + (forced ? "Choose Your Own Password" : "Change Password") + '</h2>' + (forced ? "" : '<button type="button" class="btn ghost" data-aux-close>Close</button>') + '</div>' +
    (forced ? '<p class="hint">You signed in with a temporary password. Pick your own to start using the tracker.</p>' : "") +
    '<div class="fld"><label class="lbl" for="pw1">New Password</label><input id="pw1" type="password" autocomplete="new-password"></div>' +
    '<div class="fld"><label class="lbl" for="pw2">Type It Again</label><input id="pw2" type="password" autocomplete="new-password"></div>' +
    '<p class="hint" style="font-size:13.5px">At least 8 characters.</p><p class="f-err" id="pwErr" hidden></p>' +
    '<div class="row-btns"><button type="button" class="btn primary" id="pwSave">Save Password</button></div>');
  setTimeout(function(){ $("#pw1").focus(); }, 50);
}
document.addEventListener("click", async function(e){
  if (!e.target.closest("#pwSave")) return;
  var a = $("#pw1").value, b = $("#pw2").value, er = $("#pwErr");
  if (a.length < 8){ er.textContent = "Use at least 8 characters."; er.hidden = false; return; }
  if (a !== b){ er.textContent = "The two passwords don't match."; er.hidden = false; return; }
  var was = PW_FORCED;
  try {
    await API.auth.setPassword(a);
    var u = S.session && S.session.user; if (u){ u.user_metadata = Object.assign({}, u.user_metadata, { pw_set: true }); }
    PW_FORCED = false; $("#auxDialog").close(); toast(was ? "Password saved. You're all set." : "Password changed");
  }
  catch(err){ er.textContent = errMsg(err); er.hidden = false; }
});
/* Patch 1.43 (A11): ID numbers with leading zeros (or longer than Excel keeps) go out as ="00123" so Excel shows them
   as typed, and a cell that would start a formula (=, @, or + or - before a letter) gets a leading apostrophe. */
function csvCell(v, isId){
  v = String(v == null ? "" : v);
  if (isId && /^\d+$/.test(v) && (v.charAt(0) === "0" || v.length > 15)) return '"=""' + v + '"""';
  if (/^[=@]/.test(v) || /^[+\-][^\d\s.]/.test(v)) v = "'" + v;
  return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
}
var CSV_ID_COLS = [0, 3, 5, 14];  /* File Number, Primary ID, Drug Specimen ID, Client Account # (1.53: Test Reason added after the specimen ID) */
function exportCsv(){
  var head = ["File Number","Donor Name","DOB","Primary ID","Collection Date","Drug Specimen ID","Test Reason","Collection Site Name","Collection Site City/State","Collection Site Phone","Collection Site Fax","Collection Site Email","Collector's Name","Client Name","Client Account #","Status","Last Touched","Notes"];
  var rows = sortEntries(liveEntries()).map(function(e){
    var notes = eventsFor(e.id).filter(function(v){ return v.kind === "note"; }).map(function(v){ return fmtDay(v.created_at) + " (" + (v.author_name || "") + "): " + v.body; }).join("\n");
    return [e.file_number, e.donor_name, e.dob ? showDob(e.dob) : e.dob_missing ? "No DOB on CCF" : "", e.primary_id || "", e.collected, e.specimen_id, e.test_reason || "", siteName(e), cityOf(e), phoneOf(e), faxOf(e), emailOf(e), e.collector, clientName(e), e.client_account, statusLabel(e.status), fmtStamp(e.touched_at), notes];
  });
  var csv = [head].concat(rows).map(function(r, ri){ return r.map(function(v, ci){ return csvCell(v, ri > 0 && CSV_ID_COLS.indexOf(ci) !== -1); }).join(","); }).join("\r\n");
  var a = document.createElement("a"), d = new Date();
  a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" }));
  a.download = "BAT Tracker " + d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + ".csv";
  document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast("Downloaded a copy of the tracker");
}

/* ---------- Clinic Report (Patch 1.60) ----------
   Josh (Dec 10, 2026): "figure out which clinics are consistently giving us the most issues", kept after entries are
   deleted but without donor details. The database writes one clinic_log line per entry removed (sql/19): site, client,
   dates, note count, escalated, last status. Nothing about the donor. "Added by Mistake, Don't Count" in the Remove
   dialog leaves an entry out. Entries counts removed entries in the range; Pending Now counts today's open entries. */
var CR = { rows: null, err: "", range: 90, view: "site", sort: "n", desc: true };
var CR_RANGES = [[30, "Last 30 Days"], [90, "Last 90 Days"], [0, "All Time"]];
var CR_COLS = [["label", ""], ["n", "Entries"], ["days", "Avg Days"], ["notes", "Avg Follow-Ups"], ["esc", "Escalated"], ["pend", "Pending Now"]];
var CR_TIPS = { n: "Entries removed with Result In in this period", days: "Average business days from collection to the result coming in", notes: "Average notes per entry, a stand-in for how many times we reached out", esc: "Entries that were escalated to Quest", pend: "Entries on the tracker right now" };
async function openReport(){
  openAuxHTML('<div class="sheet-head"><h2>Clinic Report</h2><button type="button" class="btn ghost" data-aux-close>Close</button></div><div id="crBody"><p class="hint">Loading the report…</p></div>');
  $("#auxDialog").classList.add("wide");
  try { CR.rows = await API.query("clinic_log", { order: "removed_at", desc: true, tie: "id" }); CR.err = ""; }
  catch(err){ CR.rows = null; CR.err = crLoadError(errMsg(err)); }
  paintReport();
}
/* Patch 1.62: 1.60 called any error naming clinic_log "not set up", so a missing table permission (sql/19 forgot the
   grant; sql/20 adds it) looked like a missing table. Permission errors now say so. */
function crLoadError(m){
  if (/permission denied|42501|not allowed|row-level security/i.test(m)) return "Your sign-in isn't allowed to read the Clinic Report. The database is missing a permission, so let Josh know.";
  if (/schema cache|does not exist|42P01|PGRST205/i.test(m)) return "The Clinic Report isn't set up in the database yet.";
  return "Couldn't load the report. " + m;
}
function crGroupOf(r){
  if (CR.view === "client"){
    var acct = String(r.client_account || "").replace(/\D/g, ""), c = acct ? clientByAccount(acct) : null;
    return { key: acct ? "a:" + acct : "n:" + norm(r.client_name), label: (c && c.name) || r.client_name || "No Client", sub: acct ? "Account " + acct : "" };
  }
  var code = siteCode(r.site_code), q = code ? questOf(code) : null;
  if (!code){ var ks = siteFor("", "", r.site_name); code = ks ? siteCode(ks.code) : ""; q = code ? questOf(code) : null; }   /* logged before the team saved its code */
  return { key: code ? "c:" + code : "n:" + norm(r.site_name), label: (q && q.name) || r.site_name || "No Site Name", sub: cityOf(r) };
}
function crGroups(){
  var cut = CR.range ? dayStart(new Date()).getTime() - CR.range * 86400000 : 0, map = new Map();
  function g(r){ var o = crGroupOf(r), x = map.get(o.key); if (!x){ x = { label: o.label, sub: o.sub, n: 0, dsum: 0, dn: 0, nsum: 0, esc: 0, pend: 0 }; map.set(o.key, x); } else if (!x.sub && o.sub) x.sub = o.sub; return x; }
  (CR.rows || []).forEach(function(r){
    if (cut && new Date(r.removed_at).getTime() < cut) return;
    var x = g(r), from = r.collected_on || r.added_at;
    x.n++; x.nsum += +r.notes || 0; if (r.escalated) x.esc++;
    if (from){ x.dsum += businessDaysBetween(from, new Date(r.removed_at)); x.dn++; }
  });
  liveEntries().forEach(function(e){ g(e).pend++; });
  var out = Array.from(map.values()).map(function(x){ x.days = x.dn ? x.dsum / x.dn : null; x.notes = x.n ? x.nsum / x.n : null; return x; });
  var k = CR.sort, dir = CR.desc ? -1 : 1;
  out.sort(function(a, b){
    if (k === "label") return a.label.localeCompare(b.label) * dir;
    var av = a[k] == null ? -1 : a[k], bv = b[k] == null ? -1 : b[k];
    return (av - bv) * dir || (b.n - a.n) || ((b.days || 0) - (a.days || 0)) || (b.pend - a.pend) || a.label.localeCompare(b.label);
  });
  return out;
}
function crFmt(v){ return v == null ? '<span class="cr-na">n/a</span>' : (Math.round(v * 10) / 10).toFixed(1); }
function paintReport(){
  var b = $("#crBody"); if (!b) return;
  if (CR.err){ b.innerHTML = '<p class="hint">' + esc(CR.err) + '</p>'; return; }
  var rows = crGroups(), logged = (CR.rows || []).length, first = logged ? CR.rows[logged - 1].removed_at : "";
  var tabs = function(list, cur, attr){ return '<div class="tabs" role="tablist">' + list.map(function(t){ return '<button type="button" role="tab" ' + attr + '="' + t[0] + '" aria-selected="' + (String(cur) === String(t[0])) + '">' + t[1] + '</button>'; }).join("") + '</div>'; };
  var head = '<div class="cr-row cr-head">' + CR_COLS.map(function(c){
    var label = c[0] === "label" ? (CR.view === "client" ? "Client" : "Collection Site") : c[1], on = CR.sort === c[0];
    return '<button type="button" class="cr-sort' + (on ? " on" : "") + '" data-cr-sort="' + c[0] + '"' + (CR_TIPS[c[0]] ? ' title="' + esc(CR_TIPS[c[0]]) + '"' : "") + ' aria-label="Sort by ' + esc(label) + '">' + esc(label) + (on ? '<i aria-hidden="true">' + (CR.desc ? "▼" : "▲") + '</i>' : "") + '</button>';
  }).join("") + '</div>';
  var body = rows.length ? rows.map(function(x){
    return '<div class="cr-row"><span class="cr-name"><b>' + esc(x.label) + '</b>' + (x.sub ? '<small>' + esc(x.sub) + '</small>' : "") + '</span>' +
      '<span class="cr-v cr-n" data-l="Entries">' + x.n + '</span><span class="cr-v" data-l="Avg Days">' + crFmt(x.days) + '</span><span class="cr-v" data-l="Follow-Ups">' + crFmt(x.notes) + '</span>' +
      '<span class="cr-v" data-l="Escalated">' + x.esc + '</span><span class="cr-v" data-l="Pending">' + x.pend + '</span></div>';
  }).join("") : '<p class="hint cr-empty">Nothing in this period yet. Each entry removed with Result In from now on is counted here.</p>';
  b.innerHTML = '<div class="cr-tabs">' + tabs(CR_RANGES, CR.range, "data-cr-range") + tabs([["site", "By Site"], ["client", "By Client"]], CR.view, "data-cr-view") + '</div>' +
    '<div class="cr-list">' + head + body + '</div>' +
    '<p class="cr-note">' + (first ? "Counting since " + fmtDay(first) + ", " + new Date(first).getFullYear() + ". " : "Counting starts with the next entry removed. ") +
      'Avg Days is business days from collection to the result coming in. Entries added by mistake aren\'t counted.</p>' +
    '<div class="row-btns"><button type="button" class="btn ghost" id="crCsv"' + (rows.length ? "" : " disabled") + '>Download the Report (CSV)</button></div>';
}
function reportCsv(){
  var rows = crGroups(), range = CR_RANGES.find(function(r){ return r[0] === CR.range; })[1];
  var head = [CR.view === "client" ? "Client" : "Collection Site", CR.view === "client" ? "Account" : "City", "Entries", "Avg Business Days to Result", "Avg Follow-Ups (Notes)", "Escalated to Quest", "Pending Now"];
  var num = function(v){ return v == null ? "" : (Math.round(v * 10) / 10).toFixed(1); };
  var csv = [head].concat(rows.map(function(x){ return [x.label, x.sub, x.n, num(x.days), num(x.notes), x.esc, x.pend]; }))
    .map(function(r){ return r.map(function(v){ return csvCell(v); }).join(","); }).join("\r\n");
  var a = document.createElement("a"), d = new Date();
  a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" }));
  a.download = "BAT Clinic Report " + d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + range + ".csv";
  document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast("Downloaded the Clinic Report");
}
document.addEventListener("click", function(ev){
  var t = ev.target.closest("[data-cr-range],[data-cr-view],[data-cr-sort],#crCsv"); if (!t || !$("#crBody")) return;
  if (t.id === "crCsv") return reportCsv();
  if (t.dataset.crRange != null) CR.range = +t.dataset.crRange;
  if (t.dataset.crView) CR.view = t.dataset.crView;
  if (t.dataset.crSort){ var k = t.dataset.crSort; if (CR.sort === k) CR.desc = !CR.desc; else { CR.sort = k; CR.desc = k !== "label"; } }
  paintReport();
});

/* ---------- admin settings ---------- */
var SET_TAB = "clients";
$("#setBtn").addEventListener("click", function(){ renderSettings(); var d = $("#setDialog"); if (!d.open) d.showModal(); });
function renderSettings(keep){
  if (!isAdmin()){ $("#setDialog").open && $("#setDialog").close(); return; }
  if (keep && document.activeElement && $("#setDialog").contains(document.activeElement) && document.activeElement.tagName === "INPUT") return;
  var a = aging(), q = ($("#clSearch") && $("#clSearch").value) || "";
  var body = '<div class="sheet-head"><h2 id="setTitle">Admin Settings</h2><button type="button" class="btn ghost" data-set-close>Close</button></div>' +
    '<div class="tabs" role="tablist">' + [["clients", "Client List"], ["timing", "Follow-Up Timing"], ["requests", "Requests"], ["team", "Team"]].map(function(t){ return '<button type="button" role="tab" data-tab="' + t[0] + '" aria-selected="' + (SET_TAB === t[0]) + '">' + t[1] + '</button>'; }).join("") + '</div>';
  if (SET_TAB === "clients"){
    var list = S.clients.filter(function(c){ return !q || (c.name + " " + c.account).toLowerCase().indexOf(q.toLowerCase()) !== -1; });
    body += '<p class="hint">The account number decides the client on every entry. Changes save when you leave a box. Star a client to put its entries first in Next Up.</p>' +
      '<input type="search" id="clSearch" placeholder="Search ' + S.clients.length + ' clients" value="' + esc(q) + '">' +
      '<div class="cl-list">' + list.map(function(c){ return '<div class="cl-row" data-acct="' + esc(c.account) + '"><span class="mono">' + esc(c.account) + '</span><label class="sr" for="cn-' + esc(c.account) + '">Name</label><input id="cn-' + esc(c.account) + '" data-cl-name value="' + esc(c.name) + '">' + (function(){ var on = priorityAccounts().indexOf(String(c.account)) !== -1; return '<button type="button" class="cl-prio' + (on ? " on" : "") + '" data-cl-prio="' + esc(c.account) + '" aria-pressed="' + on + '" aria-label="Priority client: ' + esc(c.name) + '" title="' + (on ? "Priority client. Click to remove." : "Make this a priority client (first in Next Up)") + '">' + STAR_SVG + '</button>'; })() + '<button type="button" class="sg-x" data-cl-del="' + esc(c.account) + '" aria-label="Remove ' + esc(c.name) + '">×</button></div>'; }).join("") + (list.length ? "" : '<p class="hint" style="padding:10px">No matches.</p>') + '</div>' +
      '<div class="cl-row" style="border:1px dashed var(--line);border-radius:10px"><input id="clNewA" placeholder="Account #" inputmode="numeric"><input id="clNewN" placeholder="CLIENT NAME"><button type="button" class="btn small primary" id="clAdd">Add</button></div>';
  } else if (SET_TAB === "timing"){
    body += '<p class="hint">Business days, not counting weekends or US federal holidays. The age pill stays green until Red After, then turns red. An entry with no notes, and any entry still marked New, waits until it’s Needs Follow-Up After days past collection.</p>' +
      '<div class="num-row"><label class="lbl" for="agA">Needs Follow-Up after</label><input type="number" id="agA" min="1" max="30" value="' + a.amber + '"><span>business days</span></div>' +
      '<div class="num-row"><label class="lbl" for="agR">Red after</label><input type="number" id="agR" min="1" max="60" value="' + a.red + '"><span>business days</span></div>' +
      '<h3 class="set-h">Wait After a Note</h3><p class="hint">After someone adds a note, the entry waits this long, depending on its status, then it’s due again. 0 means due right away. New isn’t listed: a New entry waits for Needs Follow-Up After instead.</p>' +
      '<div class="wait-grid">' + STATUSES.filter(function(s){ return s.k in WAIT_DEFAULT; }).map(function(s){ return '<label class="lbl" for="agW-' + s.k + '">' + esc(s.label) + '</label><input type="number" id="agW-' + s.k + '" data-wait="' + s.k + '" min="0" max="30" value="' + a.waits[s.k] + '"><span>business days</span>'; }).join("") + '</div>' +
      '<h3 class="set-h">Escalation Reminder</h3><div class="num-row"><label class="lbl" for="agN">Suggest escalating to Quest after</label><input type="number" id="agN" min="0" max="20" value="' + a.nudge + '"><span>notes (0 turns it off)</span></div>' +
      '<div class="row-btns"><button type="button" class="btn primary" id="agSave">Save Timing</button></div>';
  } else if (SET_TAB === "requests"){ body += rqSettingsHTML();
  } else {
    if (!S.team && !S.teamLoading) loadTeam();
    body += '<p class="hint">Names here are what shows on notes and status changes. To add someone, create their login in Supabase (Authentication, then Users, then Add User), and they show up here. Then send them a welcome email from here.</p><div>' +
      S.profiles.map(teamRowHTML).join("") + '</div>';
  }
  $("#setBody").innerHTML = body;
  if (SET_TAB === "clients" && q){ var s = $("#clSearch"); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
}
/* ---------- Team: welcome emails and password resets (Patch 1.5) ----------
   The admin_team and admin_temp_password database functions are admin only (sql/03-welcome-email.sql).
   The email goes out from the admin's own Outlook through a mailto link, so nothing is paid for and it
   won't land in spam. The temporary password is shown once and never stored in the app. */
async function loadTeam(){
  S.teamLoading = true;
  try { var rows = await API.rpc("admin_team"); S.team = new Map(); (rows || []).forEach(function(r){ S.team.set(r.id, r); }); S.teamErr = ""; }
  catch(e){ S.teamErr = errMsg(e); }
  S.teamLoading = false;
  if ($("#setDialog").open && SET_TAB === "team") renderSettings(true);
}
function teamRowHTML(p){
  var t = S.team && S.team.get(p.id), me = S.session && S.session.user && p.id === S.session.user.id;
  var state = !t ? (S.teamErr ? "Couldn't load login details" : S.team ? "" : "Loading…") : !t.signed_in ? "Hasn't signed in yet" : !t.pw_set ? "Has a temporary password" : "Signed in";
  var btn = me || !t ? "" : '<button type="button" class="btn small' + (t.signed_in && t.pw_set ? " ghost" : "") + '" data-welcome="' + p.id + '">' + (t.signed_in && t.pw_set ? "Reset Password" : "Send Welcome Email") + '</button>';
  return '<div class="team-row"><div class="team-who"><b>' + esc(p.display_name || "(no name)") + '</b> ' + (p.is_admin ? '<span class="tag-admin">Admin</span>' : "") +
    (state && !me ? '<span class="team-state">' + esc(state) + '</span>' : "") + '</div>' +
    '<label class="sr" for="tn-' + p.id + '">Display name</label><input id="tn-' + p.id + '" data-team="' + p.id + '" value="' + esc(p.display_name) + '">' +
    '<span class="team-act">' + btn + '</span></div>';
}
function tempPassword(){
  var A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", r = new Uint32Array(8), out = "";
  crypto.getRandomValues(r); for (var i = 0; i < 8; i++) out += A[r[i] % A.length];
  return "Plex-" + out.slice(0, 4) + "-" + out.slice(4);
}
function firstName(n){ return String(n || "").trim().split(/\s+/)[0] || ""; }
function welcomeEmail(p, email, pw, reset){
  var who = firstName(p.display_name) || "there", me = firstName(S.me && S.me.display_name), link = location.origin + location.pathname;
  var lines = reset
    ? ["Hi " + who + ",", "", "I reset your BAT Tracker password. Here's a temporary one.", "", "Link: " + link, "Email: " + email, "Temporary password: " + pw, "", "When you sign in, it'll ask you to choose a new password.", ""]
    : ["Hi " + who + ",", "", "You have a login for the BAT Tracker, the team's new place to track missing BAT results.", "", "Link: " + link, "Email: " + email, "Temporary password: " + pw, "",
       "The first time you sign in, it'll ask you to choose your own password. Bookmark the link so it's easy to find.", "",
       "If you spot a problem or have an idea, click the lightbulb at the top of the page and jot it down.", ""];
  lines.push("Thanks,"); if (me) lines.push(me);
  return { to: email, subject: reset ? "Your BAT Tracker Password Reset" : "Your BAT Tracker Login", body: lines.join("\n") };
}
var WELCOME = null;
function openWelcome(id){
  var p = S.profiles.find(function(x){ return x.id === id; }), t = S.team && S.team.get(id); if (!p || !t) return;
  var who = firstName(p.display_name) || "this person", reset = t.signed_in && t.pw_set;
  WELCOME = { id: id, reset: reset };
  openAuxHTML('<div class="sheet-head"><h2>' + (reset ? "Reset " + esc(who) + "’s Password" : "Welcome Email for " + esc(who)) + '</h2><button type="button" class="btn ghost" data-aux-close>Close</button></div>' +
    '<p class="hint">' + (reset
      ? esc(who) + "’s current password stops working. This makes a temporary one and opens an email in Outlook with it. When " + esc(who) + " signs in, the app asks for a new password."
      : "This makes a temporary password for " + esc(who) + " and opens an email in Outlook with the link, the login email and the password. When " + esc(who) + " signs in, the app asks for a new password. Sending it again later makes a new password, and the old one stops working.") + '</p>' +
    '<div class="row-btns"><button type="button" class="btn primary" id="wlGo">' + (reset ? "Reset and Create Email" : "Create Email") + '</button><button type="button" class="btn ghost" data-aux-close autofocus>Cancel</button></div>');
}
async function createWelcome(){
  var w = WELCOME; if (!w) return;
  var p = S.profiles.find(function(x){ return x.id === w.id; }), t = S.team && S.team.get(w.id), go = $("#wlGo"); if (!p || !t) return;
  var pw = tempPassword();
  if (go){ go.disabled = true; go.textContent = "Setting the password…"; }
  try { await API.rpc("admin_temp_password", { target: w.id, pw: pw }); }
  catch(e){ if (go){ go.disabled = false; go.textContent = w.reset ? "Reset and Create Email" : "Create Email"; } toast("Couldn't set the password. " + errMsg(e)); return; }
  var m = welcomeEmail(p, t.email, pw, w.reset), who = firstName(p.display_name) || "They";
  var href = "mailto:" + encodeURIComponent(m.to) + "?subject=" + encodeURIComponent(m.subject) + "&body=" + encodeURIComponent(m.body.replace(/\n/g, "\r\n"));
  WELCOME.mail = m;
  openAuxHTML('<div class="sheet-head"><h2>Email Ready</h2><button type="button" class="btn ghost" data-aux-close>Close</button></div>' +
    '<p class="hint">The temporary password is set. Open the email in Outlook, check it, and click Send. If Outlook doesn’t open, copy the email and paste it into a new message. The password isn’t saved anywhere, so send it before you close this.</p>' +
    '<div class="wl-meta"><div><span>To</span><b class="copyable" data-copy="' + esc(m.to) + '" title="Click to copy">' + esc(m.to) + '</b></div><div><span>Subject</span><b class="copyable" data-copy="' + esc(m.subject) + '" title="Click to copy">' + esc(m.subject) + '</b></div></div>' +
    '<label class="sr" for="wlBody">Email</label><textarea id="wlBody" class="copy-ta wl-body" readonly>' + esc(m.body) + '</textarea>' +
    '<div class="row-btns"><a class="btn primary" id="wlOpen" href="' + esc(href) + '">Open in Outlook</a><button type="button" class="btn ghost" id="wlCopy">Copy Email</button></div>');
  S.team = null; loadTeam();
}
$("#auxDialog").addEventListener("click", function(ev){
  var b;
  if (ev.target.closest("#wlGo")){ createWelcome(); return; }
  if (ev.target.closest("#wlCopy")){
    var ta = $("#wlBody"), txt = ta ? ta.value : "";
    var ok = function(){ toast("Email copied. Paste it into a new message to " + ((WELCOME && WELCOME.mail && WELCOME.mail.to) || "them") + "."); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, function(){ ta.select(); toast("Couldn't copy. It's selected, so press Ctrl+C."); });
    else { ta.select(); toast("It's selected, so press Ctrl+C."); }
    return;
  }
  if ((b = ev.target.closest(".wl-meta [data-copy]"))){ copyText(b.dataset.copy); return; }
});
$("#setDialog").addEventListener("click", async function(ev){
  var b;
  if (ev.target === $("#setDialog") || ev.target.closest("[data-set-close]")){ $("#setDialog").close(); return; }
  if ((b = ev.target.closest("[data-welcome]"))){ openWelcome(b.dataset.welcome); return; }
  if ((b = ev.target.closest("[data-tab]"))){ SET_TAB = b.dataset.tab; renderSettings(); return; }
  if (ev.target.closest("#clAdd")){
    var acct = $("#clNewA").value.replace(/\D/g, ""), name = $("#clNewN").value.trim().toUpperCase();
    if (!acct || !name){ toast("Add both the account number and the name"); return; }
    if (clientByAccount(acct)){ toast("Account " + acct + " is already on the list"); return; }
    try { await API.insert("clients", { account: acct, name: name }); await reloadFor(["clients"]); renderSettings(); toast(name + " added"); } catch(e){ toast("Couldn't add it. " + errMsg(e)); }
    return;
  }
  if ((b = ev.target.closest("[data-cl-prio]"))){
    /* Patch 1.49: star a client to put its entries first in Next Up */
    var pa = b.dataset.clPrio, list = priorityAccounts().filter(function(x){ return x !== pa; }), was = list.length !== priorityAccounts().length;
    if (!was) list.push(pa);
    try { await API.upsert("settings", { key: "priority", value: { accounts: list } }, "key"); await reloadFor(["settings"]); renderSettings(); render(); toast(was ? "No longer a priority client" : "Priority client. Its entries come first in Next Up."); } catch(e){ toast("Couldn't save. " + errMsg(e)); }
    return;
  }
  if ((b = ev.target.closest("[data-cl-del]"))){
    if (!b.classList.contains("armed")){ b.classList.add("armed"); b.textContent = "Remove?"; setTimeout(function(){ if (b.isConnected){ b.classList.remove("armed"); b.textContent = "×"; } }, 3000); return; }
    try { await API.remove("clients", b.dataset.clDel, "account"); await reloadFor(["clients"]); renderSettings(); toast("Client removed. Entries already logged keep their client name."); } catch(e){ toast("Couldn't remove it. " + errMsg(e)); }
    return;
  }
  if (ev.target.closest("#agSave")){
    /* Patch 1.43 (A9): an empty box keeps its current number, and numbers stay in range: Needs Follow-Up 1 to 30, Red 1 to 60
       and not before Needs Follow-Up. 1.49: each status's wait 0 to 30, the escalation reminder 0 to 20. */
    var cur = aging(), num = function(id, d){ var v = String($(id).value).trim(), n = Math.round(+v); return v === "" || isNaN(n) ? d : n; };
    var am0 = num("#agA", cur.amber), rd0 = num("#agR", cur.red), nd0 = num("#agN", cur.nudge), waits = {}, moved = false;
    var am = Math.min(30, Math.max(1, am0)), rd = Math.min(60, Math.max(am, rd0)), nd = Math.min(20, Math.max(0, nd0));
    STATUSES.filter(function(s){ return s.k in WAIT_DEFAULT; }).forEach(function(s){ var w0 = num("#agW-" + s.k, cur.waits[s.k]), w = Math.min(30, Math.max(0, w0)); if (w !== w0) moved = true; waits[s.k] = w; });
    moved = moved || am !== am0 || rd !== rd0 || nd !== nd0;
    try { await API.upsert("settings", { key: "aging", value: { amber: am, red: rd, waits: waits, nudge: nd } }, "key"); await reloadFor(["settings"]); renderSettings(); toast("Follow-up timing saved" + (moved ? ". Numbers out of range were brought into range." : "")); } catch(e){ toast("Couldn't save. " + errMsg(e)); }
  }
});
$("#setDialog").addEventListener("input", function(ev){ if (ev.target.id === "clSearch") renderSettings(); });
$("#setDialog").addEventListener("change", async function(ev){
  var t = ev.target;
  if (t.hasAttribute("data-cl-name")){
    var acct = t.closest("[data-acct]").dataset.acct, v = t.value.trim().toUpperCase(); if (!v) return;
    try { await API.update("clients", acct, { name: v }, "account"); t.value = v; await reloadFor(["clients"]); toast("Saved"); } catch(e){ toast("Couldn't save. " + errMsg(e)); }
  }
  if (t.dataset.team){
    var v2 = t.value.trim(); if (!v2) return;
    try { await API.update("profiles", t.dataset.team, { display_name: v2 }); await reloadFor(["profiles"]); paintMe(); toast("Saved"); } catch(e){ toast("Couldn't save. " + errMsg(e)); }
  }
});

/* ---------- aux dialog (shared with the suggestion box) ---------- */
function auxHold(){ return csHold() || rqHold(); }   /* unsaved Site Details or an unsent request: ask once */
document.addEventListener("click", function(e){ if (e.target.closest("[data-aux-close]")){ var d = $("#auxDialog"); if (d.open && !auxHold()) d.close(); } });
$("#auxDialog").addEventListener("click", function(e){ if (e.target === $("#auxDialog") && !PW_FORCED && !auxHold()) $("#auxDialog").close(); });
$("#auxDialog").addEventListener("cancel", function(e){ if (PW_FORCED || auxHold()) e.preventDefault(); });   /* 1.67: csHold asks once before closing Site Details with unsaved changes */
/* Patch 1.45: blocking "cancel" isn't enough, Chrome lets repeated Escapes close a dialog anyway. While someone still has
   to choose their own password, stop the key itself, and if the browser closes the screen some other way, put it back. */
document.addEventListener("keydown", function(e){ if (e.key === "Escape" && PW_FORCED && $("#auxDialog").open) e.preventDefault(); });
$("#auxDialog").addEventListener("close", function(){ if (PW_FORCED && !this.open){ this.showModal(); var f = $("#pw1"); if (f) f.focus(); } });

/* ---------- sign-in time limit ---------- */
/* Patch 1.64 (Josh, Dec 14: it "seems to just keep us logged in indefinitely, even if days or weeks have passed").
   A sign-in ends SESSION_HOURS after the password was typed, on that computer only. Supabase's own session limit is a
   paid feature, so the app does it. Someone mid-entry who is still typing gets up to SESSION_GRACE to finish. */
var SESSION_HOURS = 10;
var SESSION_MS = SESSION_HOURS * 3600000, SESSION_WARN = 10 * 60000, SESSION_GRACE = 30 * 60000, SESSION_ACTIVE = 5 * 60000;
var SESS_ENDING = false;
var SESSION_TYPING = 90000, TAB_ID = Math.random().toString(36).slice(2);   /* Audit 4 (D1): another tab's "typing here" lasts 90 s (a hidden tab checks only once a minute) */
function tokenClaims(s){
  try { return JSON.parse(atob(s.access_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) || {}; } catch(e){ return {}; }
}
/* Saved on this computer at Sign In. For a sign-in from before this patch it comes from the sign-in itself (amr holds
   when the password was checked, and the hourly token refresh doesn't move it). fresh: they just typed the password. */
function signedInAt(session, fresh){
  var c = tokenClaims(session), id = c.session_id || (session.user && session.user.id) || "", rec = null;
  try { rec = JSON.parse(lsGet("bat.signedIn", "null")); } catch(e){}
  if (!fresh && rec && rec.id === id && rec.at) return rec.at;
  var at = Date.now();
  if (!fresh){ var t = (c.amr || []).map(function(m){ return m.timestamp * 1000; }).filter(Boolean); if (t.length) at = Math.min.apply(null, t); }
  lsSet("bat.signedIn", JSON.stringify({ id: id, at: at }));
  return at;
}
function sessionEndsAt(){ return signedInAt(S.session) + SESSION_MS; }
function clockText(ms){ return new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); }
function sessionCheck(){
  if (!S.session || SESS_ENDING) return;
  var end = sessionEndsAt(), left = end - Date.now(), line = $("#outLine");
  line.hidden = left > SESSION_WARN;
  if (!line.hidden) $("#outTxt").textContent = left > 0
    ? "You’ll be asked to sign in again at " + clockText(end) + ". Sign-ins last " + SESSION_HOURS + " hours."
    : "Your " + SESSION_HOURS + " hours are up. Save what you’re working on, then you’ll be asked to sign in again.";
  /* Audit 4 (D1): the grace for someone still typing used to count only this tab, so an idle second tab ended the sign-in
     for the whole computer and the library signed the busy tab out with it, losing the half-typed entry. Each tab now
     posts "typing here" (bat.typing) while it's busy, and every tab waits while a recent one is there. */
  var here = updateBusy() && Date.now() - UPD.last < SESSION_ACTIVE, typing = null;
  try { typing = JSON.parse(lsGet("bat.typing", "null")); } catch(e){}
  if (here) lsSet("bat.typing", JSON.stringify({ tab: TAB_ID, at: Date.now() }));
  else if (typing && typing.tab === TAB_ID){ try { localStorage.removeItem("bat.typing"); } catch(e){} typing = null; }
  if (left > 0) return;
  var elsewhere = typing && typing.tab !== TAB_ID && Date.now() - typing.at < SESSION_TYPING;
  if ((here || elsewhere) && left > -SESSION_GRACE) return;
  timeOut();
}
async function endThisSignIn(){
  lsSet("bat.timedOut", "1");
  try { await (API.auth.endSession || API.auth.signOut)(); } catch(e){}
}
async function timeOut(){
  SESS_ENDING = true;
  document.body.style.visibility = "hidden";   /* donor details and open pop-ups come off the screen at once */
  await endThisSignIn();
  location.reload();
}
function showLogin(){
  var out = lsGet("bat.timedOut", "") === "1", note = $("#liNote");
  note.hidden = !out;
  note.textContent = out ? "Sign-ins end after " + SESSION_HOURS + " hours to protect donor details. Please sign in again." : "";
  $("#loginView").hidden = false;
  setTimeout(function(){ $("#liEmail").focus(); }, 50);
}

/* ---------- sign in and start ---------- */
$("#loginForm").addEventListener("submit", async function(e){
  e.preventDefault();
  var btn = $("#liBtn"), er = $("#liErr"); er.hidden = true; btn.disabled = true; btn.textContent = "Signing In…";
  try { var s = await API.auth.signIn($("#liEmail").value.trim(), $("#liPw").value); signedInAt(s, true); lsSet("bat.timedOut", ""); await start(s); }
  catch(err){ er.textContent = /invalid/i.test(errMsg(err)) ? "That email and password don't match. Check them and try again." : errMsg(err); er.hidden = false; btn.disabled = false; btn.textContent = "Sign In"; }
});
var started = false;
/* Patch 1.8: each person's sort is remembered on their own computer under their own login, so one person's sort
   never changes anyone else's. Only the entries themselves are shared. */
function sortKeyFor(){ var u = S.session && S.session.user && S.session.user.id; return u ? "bat.sort." + u : "bat.sort"; }
function loadMySort(){
  var v = lsGet(sortKeyFor(), lsGet("bat.sort", "next")), m = /^([a-z]+)(?::(asc|desc))?$/.exec(v || "");
  S.f.sort = m && SORTS[m[1]] ? m[1] : "next"; S.f.dir = (m && m[2]) || "asc";
}
function saveMySort(){ lsSet(sortKeyFor(), S.f.sort + ":" + S.f.dir); }
async function start(session){
  S.session = session; loadMySort();
  $("#loginView").hidden = true; $("#appView").hidden = false;
  if (started) return; started = true;
  try { await loadEverything(); }
  catch(err){ $("#list").innerHTML = '<div class="empty"><h2>Couldn\'t load the tracker</h2><p>' + esc(errMsg(err)) + '</p><p><button type="button" class="btn" onclick="location.reload()">Try Again</button></p></div>'; return; }
  paintMe(); render();
  if (needsOwnPassword()) openPw(true);
  setInterval(sessionCheck, 15000);
  ["focus", "pageshow", "online"].forEach(function(t){ window.addEventListener(t, sessionCheck); });
  document.addEventListener("visibilitychange", sessionCheck);
  sessionCheck();
  if (window.suggInit) suggInit();
  API.subscribe(onLive);
  setInterval(function(){ if (!document.hidden) renderSoon(); }, 60000); /* ages tick over without a reload */
  /* Patch 1.43 (A13): a teammate's Quest upload shows up here within 5 minutes (new site names, the list's date) */
  setInterval(function(){ if (document.hidden || typeof questRefresh !== "function") return; Promise.all([questRefresh(), questHistory()]).then(function(){ renderSoon(); }); }, 5 * 60000);
  document.addEventListener("visibilitychange", function(){ if (!document.hidden) refreshAll(); });
  route();
  checkForUpdate();
}
function route(){
  var sug = location.hash === "#suggest";
  $("#trackerView").hidden = sug; $("#suggestView").hidden = !sug;
  if (sug && window.renderSuggestPage) renderSuggestPage();
  if (!sug) render();
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", function(){ if (started) route(); });
/* waits for sugg.js, which loads after this file */
document.addEventListener("DOMContentLoaded", async function boot(){
  try {
    var s = await API.auth.session();
    /* 1.64: an over-age sign-in is ended before anything from the tracker is loaded */
    if (s && Date.now() - signedInAt(s) >= SESSION_MS){ await endThisSignIn(); s = null; }
    if (s) await start(s); else showLogin();
  } catch(e){ showLogin(); }
  API.auth.onChange(function(ev, session){ if (ev === "SIGNED_OUT" && started){ location.reload(); } if (session) S.session = session; });
});
