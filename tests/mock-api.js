/* In-memory stand-in for api.js, used by tests/run-tests.py. It copies what the database triggers do (name and time
   stamps, status logging, admin-only Mark Done) so the app can be tested without a real Supabase project.
   All names here are made up. */
(function(){
  var ME = { id: "u-josh", email: "josh@example.com", user_metadata: { pw_set: !window.__MOCK_TEMP_PW__ } };
  var now = Date.now(), day = 86400000;
  function iso(ms){ return new Date(ms).toISOString(); }
  var T = {
    profiles: [ { id:"u-josh", display_name:"Josh", is_admin:true }, { id:"u-mayra", display_name:"Mayra", is_admin:false }, { id:"u-john", display_name:"John", is_admin:false } ],
    clients: [ { account:"11140231", name:"COUNTY OF SANTA BARBARA" }, { account:"11151279", name:"GLOBAL ELITE" }, { account:"11135419", name:"COUNTY OF KINGS" },
               { account:"11141116", name:"COUNTY OF KINGS - NON DOT" }, { account:"12142501", name:"CITY OF YUBA CITY" }, { account:"11140233", name:"SIERRA COUNTY" }, { account:"11141097", name:"SIERRA COUNTY" } ],
    sites: [ { id:"s1", code:"", name:"Sample Health Clinic", phone:"555-201-0000" } ],
    settings: [ { key:"aging", value:{ amber:2, red:5 } } ],
    entries: [],
    entry_events: [],
    suggestions: [],
    quest_sites: [],
    quest_imports: [],
    site_notes: [],   /* 1.67, sql/22 */
    clinic_log: []    /* 1.60: written only by the "trigger" in remove below */
  };
  var evId = 1;
  var LOGIN = { "u-josh": true, "u-mayra": true, "u-john": false };  /* has picked their own password */
  function addEntry(o, ageDays){
    var e = Object.assign({ id: "e" + (T.entries.length + 1), file_number:"", donor_name:"", dob:null, collected:"", collected_on:null, specimen_id:"", site_code:"", site_name:"", site_phone:"",
      collector:"", client_account:"", client_name:"", status:"new", dob_missing:false, site_city:"", primary_id:"", test_reason:"", doc_path:"", skip_log:false, created_at: iso(now - ageDays * day), created_by:null, touched_at: iso(now - ageDays * day), touched_by_name:"" }, o);
    T.entries.push(e); return e;
  }
  var a = addEntry({ donor_name:"Pat Example", dob:"1980-02-03", file_number:"600001", collected:"11/02/2026 9:00 AM PT", collected_on:"2026-11-02", specimen_id:"1000001", site_name:"Sample Health Clinic", site_phone:"555-201-0000", collector:"Alex Collector", client_account:"11140231", client_name:"COUNTY OF SANTA BARBARA", status:"voicemail" }, 9);
  addEntry({ donor_name:"Sam Placeholder", collected:"11/20/2026 1:15 PM ET", collected_on:"2026-11-20", specimen_id:"CF0000002", site_name:"Sample Health Clinic", site_phone:"555-201-0000", collector:"Alex Collector", client_account:"11151279", client_name:"GLOBAL ELITE" }, 3);
  addEntry({ donor_name:"Jordan Testcase", file_number:"600003", collected:"12/01/2026 8:30 AM PT", collected_on:"2026-12-01", specimen_id:"1000003", site_name:"Another Test Site", site_phone:"555-202-0000", collector:"Casey Collector", client_account:"11135419", client_name:"COUNTY OF KINGS" }, 0);
  T.entry_events.push({ id: evId++, entry_id: a.id, kind:"note", body:"Called and left a voicemail for the front desk. This is a longer note so we can see the wrapping work across two or three lines in the notes column without pushing the table sideways.", author:null, author_name:"Imported", edited_at:null, created_at: iso(now - 9 * day + 3600000) });
  T.entry_events.push({ id: evId++, entry_id: a.id, kind:"note", body:"First call, still nothing.", author:null, author_name:"Imported", edited_at:null, created_at: iso(now - 9 * day) });

  var listeners = [];
  function notify(t){ listeners.forEach(function(fn){ setTimeout(function(){ fn(t); }, 0); }); }
  function clone(x){ return JSON.parse(JSON.stringify(x)); }
  /* like the database's entries_specimen_key_uq (1.59): one entry per tidied specimen ID */
  function specKeyM(v){ return String(v || "").replace(/[^A-Za-z0-9]/g, "").replace(/^0+/, "").toUpperCase(); }
  function specTaken(v, exceptId){ var k = specKeyM(v); return !!k && T.entries.some(function(x){ return x.id !== exceptId && specKeyM(x.specimen_id) === k; }); }
  function myName(){ var p = T.profiles.find(function(p){ return p.id === ME.id; }); return p ? p.display_name : "Someone"; }
  function isAdmin(){ var p = T.profiles.find(function(p){ return p.id === ME.id; }); return !!(p && p.is_admin); }
  function keyOf(t){ return t === "clients" ? "account" : t === "settings" ? "key" : t === "quest_sites" ? "code" : "id"; }
  function addEvent(row){
    var e = Object.assign({ id: evId++, body:"", edited_at:null }, row, { author: ME.id, author_name: myName(), created_at: new Date().toISOString() });
    T.entry_events.push(e);
    if (e.kind === "note" || e.kind === "status"){ var en = T.entries.find(function(x){ return x.id === e.entry_id; }); if (en){ en.touched_at = e.created_at; en.touched_by_name = e.author_name; } }
    notify("entry_events"); notify("entries");
    return e;
  }
  window.__MOCK__ = { docs: {}, T: T, setMe: function(id){ ME.id = id; }, noDobCol: false };  /* noDobCol: act like sql/06 hasn't run */
  function colCheck(t, row){
    if (t === "entries" && window.__MOCK__.noDobCol && row && "dob_missing" in row) throw new Error("Could not find the 'dob_missing' column of 'entries' in the schema cache");
    (window.__MOCK__.missingCols || []).forEach(function(tc){ var p = tc.split("."); if (p[0] === t && row && p[1] in row) throw new Error("Could not find the '" + p[1] + "' column of '" + t + "' in the schema cache"); });
  }
  window.__BAT_API__ = {
    kind: "mock",
    auth: {
      session: async function(){ return window.__MOCK_SIGNED_OUT__ ? null : { user: ME }; },
      signIn: async function(email, pw){ if (pw !== "password1") throw new Error("Invalid login credentials"); window.__MOCK_SIGNED_OUT__ = false; return { user: ME }; },
      signOut: async function(){ window.__MOCK_SIGNED_OUT__ = true; },
      endSession: async function(){ window.__MOCK_SIGNED_OUT__ = true; try { sessionStorage.setItem("mock.ended", "1"); } catch(e){} },
      setPassword: async function(){ ME.user_metadata.pw_set = true; window.__MOCK_PW_SET__ = true; },
      onChange: function(){}
    },
    loadAll: async function(){ var o = {}; Object.keys(T).forEach(function(k){ o[k] = clone(T[k]); }); return o; },
    load: async function(t){ return clone(T[t]); },
    insert: async function(t, row){
      if (t === "entry_events") return clone(addEvent(row));
      if (t === "clients" && !isAdmin()) throw new Error("not allowed");
      colCheck(t, row);
      if (t === "site_notes"){
        if (!T.sites.some(function(s){ return s.id === row.site_id; })) throw new Error('insert or update on table "site_notes" violates foreign key constraint');
        if (!String(row.body || "").trim()) throw new Error('new row for relation "site_notes" violates check constraint');
        var sn = { id: T.site_notes.reduce(function(m, x){ return Math.max(m, x.id); }, 0) + 1, site_id: row.site_id, body: row.body, author: ME.id, author_name: myName(), created_at: new Date().toISOString(), edited_at: null };
        T.site_notes.push(sn); notify(t); return clone(sn);
      }
      var r = clone(row);
      if (t === "entries" && specTaken(r.specimen_id, null)) throw new Error('duplicate key value violates unique constraint "entries_specimen_key_uq"');
      if (t === "entries"){
        if (!T.entries.length || T.entries.some(function(x){ return "doc_path" in x; })) r = Object.assign({ doc_path: "" }, r);  /* like the real database, a new row comes back with every column */
        r = Object.assign({ id: "e" + Date.now() + Math.floor(Math.random() * 1000), created_at: new Date().toISOString(), touched_at: new Date().toISOString(), touched_by_name: myName(), created_by: ME.id, dob:null, dob_missing:false }, r);
        T.entries.push(r); addEvent({ entry_id: r.id, kind:"created", body:"Added the entry" });
      } else if (t === "sites"){ r.id = r.id || "s" + Date.now(); T.sites.push(r); }
      else if (t === "quest_imports"){
        if (T.quest_imports.some(function(x){ return x.list_date === r.list_date; })) throw new Error('duplicate key value violates unique constraint "quest_imports_list_date_key"');
        r.id = T.quest_imports.length + 1; r.imported_by = ME.id; r.imported_by_name = myName(); r.imported_at = new Date().toISOString(); T.quest_imports.push(r);
      }
      else T[t].push(r);
      notify(t); return clone(r);
    },
    insertMany: async function(t, rows){ var out = []; for (var i = 0; i < rows.length; i++) out.push(await this.insert(t, rows[i])); return out; },
    update: async function(t, id, patch, key){
      var k = key || keyOf(t), r = T[t].find(function(x){ return x[k] === id; }); if (!r) throw new Error("not found");
      colCheck(t, patch);
      if (t === "entry_events"){ if (r.kind !== "note" || r.author !== ME.id) throw new Error('new row violates row-level security policy for table "entry_events"'); patch = { body: patch.body, edited_at: new Date().toISOString() }; }
      if (t === "site_notes"){ if (r.author !== ME.id) return null; patch = { body: patch.body, edited_at: new Date().toISOString() }; }   /* someone else's: no row comes back */
      if (t === "suggestions" && (("status" in patch) || ("done_note" in patch)) && !isAdmin()) throw new Error("Only the admin can mark suggestions done");
      if ((t === "clients" || t === "settings" || t === "profiles") && !isAdmin()) throw new Error("not allowed");
      if (t === "entries" && "specimen_id" in patch && specTaken(patch.specimen_id, r.id)) throw new Error('duplicate key value violates unique constraint "entries_specimen_key_uq"');
      var old = r.status; Object.assign(r, clone(patch));
      if (t === "entries" && "status" in patch && patch.status !== old) addEvent({ entry_id: r.id, kind:"status", body: patch.status });
      notify(t); return clone(r);
    },
    upsert: async function(t, row, onConflict){
      var k = onConflict || keyOf(t), r = T[t].find(function(x){ return x[k] === row[k]; });
      if (r){ Object.assign(r, clone(row)); notify(t); return clone(r); }
      var n = clone(row);
      if (t === "suggestions"){ n.author = ME.id; n.author_name = myName(); n.done_note = n.done_note || ""; }
      T[t].push(n); notify(t); return clone(n);
    },
    query: async function(t, o){
      o = o || {}; var rows = T[t].slice();
      if (o.inCol) rows = rows.filter(function(r){ return (o.inVals || []).indexOf(r[o.inCol]) !== -1; });
      if (o.search) rows = rows.filter(function(r){ return o.search.every(function(w){ return o.searchCols.some(function(c){ return String(r[c] || "").toLowerCase().indexOf(w) !== -1; }); }); });
      if (o.order) rows.sort(function(a, b){ return (a[o.order] > b[o.order] ? 1 : a[o.order] < b[o.order] ? -1 : 0) * (o.desc ? -1 : 1); });
      if (o.limit) rows = rows.slice(0, o.limit);
      return clone(rows);
    },
    upsertMany: async function(t, rows, onConflict){
      var k = onConflict || keyOf(t);
      /* like PostgREST: a bulk save fills fields missing from some rows with null, and quest_sites columns are NOT NULL */
      if (t === "quest_sites"){
        var keys = {}; rows.forEach(function(r){ Object.keys(r).forEach(function(x){ keys[x] = 1; }); });
        var notNull = ["name", "address1", "address2", "city", "county", "state", "zip", "phone", "fax", "site_type", "hours", "temp_closed", "temp_message", "last_updated", "new_code"];
        rows.forEach(function(r){ Object.keys(keys).forEach(function(x){ if (notNull.indexOf(x) !== -1 && (r[x] === null || r[x] === undefined)) throw new Error('null value in column "' + x + '" of relation "quest_sites" violates not-null constraint'); }); });
      }
      rows.forEach(function(row){ var r = T[t].find(function(x){ return x[k] === row[k]; }); if (r) Object.assign(r, clone(row)); else T[t].push(clone(row)); });
      notify(t);
    },
    remove: async function(t, id, key){
      var k = key || keyOf(t), gone = t === "entries" ? T.entries.find(function(x){ return x.id === id; }) : null;
      T[t] = T[t].filter(function(x){ return x[k] !== id; });
      if (t === "entries"){
        /* like entries_log_removed (sql/19): one line per removed entry, no donor details, unless skip_log is set */
        if (gone && !gone.skip_log){
          var evs = T.entry_events.filter(function(v){ return v.entry_id === id; });
          T.clinic_log.push({ id: T.clinic_log.length + 1, site_code: gone.site_code || "", site_name: gone.site_name || "", site_city: gone.site_city || "", client_account: gone.client_account || "",
            client_name: gone.client_name || "", test_reason: gone.test_reason || "", collected_on: gone.collected_on, added_at: gone.created_at, removed_at: new Date().toISOString(), removed_by_name: myName(),
            notes: evs.filter(function(v){ return v.kind === "note"; }).length, escalated: gone.status === "escalate" || evs.some(function(v){ return v.kind === "status" && v.body === "escalate"; }),
            last_status: gone.status, imported: !gone.created_by });
        }
        T.entry_events = T.entry_events.filter(function(e){ return e.entry_id !== id; });
      }
      notify(t);
    },
    rpc: async function(fn, args){
      if (!isAdmin()) throw new Error("Only the admin can do that");
      if (fn === "admin_team") return T.profiles.map(function(p){ return { id: p.id, email: p.id.replace("u-", "") + "@example.com", pw_set: !!LOGIN[p.id], signed_in: !!LOGIN[p.id] }; });
      if (fn === "admin_temp_password"){
        if (args.target === ME.id) throw new Error("Use Change Password for your own login");
        if (!args.pw || args.pw.length < 8) throw new Error("Temporary passwords need at least 8 characters");
        LOGIN[args.target] = false; window.__MOCK_TEMP_SET__ = args; return null;
      }
      throw new Error("unknown function " + fn);
    },
    subscribe: function(fn){ listeners.push(fn); setTimeout(function(){ fn("__status", "SUBSCRIBED"); }, 0); return {}; },
    /* copies sql/15: adding needs a live entry, and a file an entry links to can't be deleted */
    docs: {
      upload: async function(name, file){ var M = window.__MOCK__; if (M.docDelay) await new Promise(function(r){ setTimeout(r, M.docDelay); }); if (M.docFail) throw new Error("Failed to fetch"); if (!T.entries.some(function(e){ return e.id === name.split(".")[0]; })) throw new Error("new row violates row-level security policy"); M.docs[name] = { file: file, created_at: new Date().toISOString() }; },
      download: async function(name){ var d = window.__MOCK__.docs[name]; if (!d) throw new Error("Object not found"); return d.file; },
      list: async function(q){ return Object.keys(window.__MOCK__.docs).filter(function(n){ return !q || n.indexOf(q) !== -1; }).map(function(n){ return { name: n, created_at: window.__MOCK__.docs[n].created_at }; }); },
      remove: async function(names){ var M = window.__MOCK__; if (M.docDelFail) throw new Error("Failed to fetch"); names.forEach(function(n){ if (T.entries.some(function(e){ return e.doc_path === n; })) throw new Error("The file wasn't deleted"); delete M.docs[n]; }); }
    },
    storage: {
      upload: async function(path){ return path; },
      remove: async function(){},
      signedUrls: async function(paths){ var o = {}; paths.forEach(function(p){ o[p] = "data:image/svg+xml," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='80' height='80'><rect width='80' height='80' fill='%234f8c72'/></svg>"); }); return o; }
    }
  };
})();
