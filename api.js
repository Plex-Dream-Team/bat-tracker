/* Data layer. Everything the app reads or writes goes through window.API, so the app never talks to Supabase
   directly. tests/mock-api.js provides the same shape for offline tests. */
(function(){
  if (window.__BAT_API__){ window.API = window.__BAT_API__; return; }
  var cfg = window.BAT_CONFIG || {};
  var sb = window.supabase.createClient(cfg.url, cfg.key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  var TABLES = ["profiles", "clients", "sites", "settings", "entries", "entry_events", "suggestions", "site_notes"];
  var ORDER = { entry_events: "created_at", site_notes: "created_at", suggestions: "created", entries: "created_at", clients: "name", sites: "name", profiles: "display_name", settings: "key" };
  var KEY = { clients: "account", settings: "key" };
  var liveCh = null, liveN = 0;
  function fail(r){ if (r.error) throw r.error; return r.data; }
  async function loadTable(t){
    var all = [], from = 0, size = 1000;
    for (;;){
      var r = await sb.from(t).select("*").order(ORDER[t] || "id", { ascending: true }).order(KEY[t] || "id", { ascending: true }).range(from, from + size - 1);
      var rows = fail(r) || []; all = all.concat(rows);
      if (rows.length < size) return all;
      from += size;
    }
  }
  window.API = {
    kind: "supabase",
    auth: {
      session: async function(){ var r = await sb.auth.getSession(); return r.data && r.data.session; },
      signIn: async function(email, password){ var r = await sb.auth.signInWithPassword({ email: email, password: password }); if (r.error) throw r.error; return r.data.session; },
      signOut: async function(){ await sb.auth.signOut(); },
      /* Patch 1.64: ends the sign-in on this computer only (a plain signOut ends it on every computer). With no network
         (a computer just waking up) the library keeps the saved sign-in, so it's removed by hand as well. */
      endSession: async function(){
        try { await Promise.race([sb.auth.signOut({ scope: "local" }), new Promise(function(r){ setTimeout(r, 5000); })]); } catch(e){}
        try { localStorage.removeItem(sb.auth.storageKey); } catch(e){}
      },
      setPassword: async function(pw){ var r = await sb.auth.updateUser({ password: pw, data: { pw_set: true } }); if (r.error) throw r.error; },
      onChange: function(fn){ sb.auth.onAuthStateChange(function(ev, session){ fn(ev, session); }); }
    },
    loadAll: async function(){
      var out = {}, rows = await Promise.all(TABLES.map(loadTable));
      TABLES.forEach(function(t, i){ out[t] = rows[i]; });
      return out;
    },
    load: loadTable,
    insert: async function(t, row){ return fail(await sb.from(t).insert(row).select().single()); },
    insertMany: async function(t, rows){ return fail(await sb.from(t).insert(rows).select()); },
    update: async function(t, id, patch, key){ return fail(await sb.from(t).update(patch).eq(key || "id", id).select().maybeSingle()); },
    upsert: async function(t, row, onConflict){ return fail(await sb.from(t).upsert(row, onConflict ? { onConflict: onConflict } : undefined).select().maybeSingle()); },
    remove: async function(t, id, key){ fail(await sb.from(t).delete().eq(key || "id", id)); },
    /* Patch 1.28: filtered reads and bulk upserts (Quest's site list) */
    query: async function(t, o){
      o = o || {}; var all = [], from = 0, size = 1000;
      for (;;){
        var q = sb.from(t).select(o.cols || "*");
        if (o.inCol) q = q.in(o.inCol, o.inVals || []);
        /* 1.67: each word has to be in at least one of the columns. Words are letters and digits only (csWords). */
        (o.search || []).forEach(function(w){ q = q.or(o.searchCols.map(function(c){ return c + ".ilike.*" + w + "*"; }).join(",")); });
        if (o.order) q = q.order(o.order, { ascending: !o.desc });
        if (o.tie) q = q.order(o.tie, { ascending: true });   /* past 1,000 rows, pages need a fixed order */
        if (o.limit) return fail(await q.limit(o.limit)) || [];
        var rows = fail(await q.range(from, from + size - 1)) || []; all = all.concat(rows);
        if (rows.length < size) return all;
        from += size;
      }
    },
    upsertMany: async function(t, rows, onConflict){ fail(await sb.from(t).upsert(rows, { onConflict: onConflict })); },
    rpc: async function(fn, args){ return fail(await sb.rpc(fn, args || {})); },
    /* Patch 1.46 (Audit 2, B1): safe to call again to restart a stuck connection. The library rejoins after an ordinary
       drop, but never after the server closes the channel or refuses one rejoin (an expired sign-in after a night asleep).
       The old channel is dropped, the current sign-in is handed over, and a new channel takes its place. */
    subscribe: async function(onTable){
      var n = ++liveN, old = liveCh; liveCh = null;
      if (old){ try { await sb.removeChannel(old); } catch(e){} }
      try { var s = (await sb.auth.getSession()).data.session; if (s) sb.realtime.setAuth(s.access_token); } catch(e){}
      if (n !== liveN) return;
      var ch = liveCh = sb.channel("bat-live-" + n);
      TABLES.forEach(function(t){ ch.on("postgres_changes", { event: "*", schema: "public", table: t }, function(){ if (ch === liveCh) onTable(t); }); });
      ch.subscribe(function(status){ if (ch === liveCh) onTable("__status", status); });
    },
    /* Patch 1.48: the results PDF kept with each entry (private bucket, sql/15) */
    docs: {
      upload: async function(name, file){ fail(await sb.storage.from("result-pdfs").upload(name, file, { contentType: "application/pdf", upsert: false })); },
      download: async function(name){ return fail(await sb.storage.from("result-pdfs").download(name)); },
      list: async function(search){
        var all = [], size = 1000;
        for (;;){
          var rows = fail(await sb.storage.from("result-pdfs").list("", { limit: size, offset: all.length, search: search || undefined, sortBy: { column: "name", order: "asc" } })) || [];
          all = all.concat(rows); if (rows.length < size) return all;
        }
      },
      /* Storage says nothing when a rule blocks a delete; it just returns fewer files */
      remove: async function(names){ var r = fail(await sb.storage.from("result-pdfs").remove(names)) || []; if (r.length < names.length) throw new Error("The file wasn't deleted"); }
    },
    storage: {
      upload: async function(path, file){ fail(await sb.storage.from("suggestion-shots").upload(path, file, { contentType: file.type || "image/png", upsert: false })); return path; },
      remove: async function(paths){ fail(await sb.storage.from("suggestion-shots").remove(paths)); },
      signedUrls: async function(paths, seconds){
        var r = fail(await sb.storage.from("suggestion-shots").createSignedUrls(paths, seconds || 3600)) || [];
        var out = {}; r.forEach(function(x){ if (x.signedUrl) out[x.path] = x.signedUrl; }); return out;
      }
    }
  };
})();
