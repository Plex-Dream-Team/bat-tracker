/* Data layer. Everything the app reads or writes goes through window.API, so the app never talks to Supabase
   directly. tests/mock-api.js provides the same shape for offline tests. */
(function(){
  if (window.__BAT_API__){ window.API = window.__BAT_API__; return; }
  var cfg = window.BAT_CONFIG || {};
  var sb = window.supabase.createClient(cfg.url, cfg.key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  var TABLES = ["profiles", "clients", "sites", "settings", "entries", "entry_events", "suggestions"];
  var ORDER = { entry_events: "created_at", suggestions: "created", entries: "created_at", clients: "name", sites: "name", profiles: "display_name", settings: "key" };
  function fail(r){ if (r.error) throw r.error; return r.data; }
  async function loadTable(t){
    var all = [], from = 0, size = 1000;
    for (;;){
      var r = await sb.from(t).select("*").order(ORDER[t] || "id", { ascending: true }).range(from, from + size - 1);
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
        if (o.order) q = q.order(o.order, { ascending: !o.desc });
        if (o.limit) return fail(await q.limit(o.limit)) || [];
        var rows = fail(await q.range(from, from + size - 1)) || []; all = all.concat(rows);
        if (rows.length < size) return all;
        from += size;
      }
    },
    upsertMany: async function(t, rows, onConflict){ fail(await sb.from(t).upsert(rows, { onConflict: onConflict })); },
    rpc: async function(fn, args){ return fail(await sb.rpc(fn, args || {})); },
    subscribe: function(onTable){
      var ch = sb.channel("bat-live");
      TABLES.forEach(function(t){ ch.on("postgres_changes", { event: "*", schema: "public", table: t }, function(){ onTable(t); }); });
      ch.subscribe(function(status){ onTable("__status", status); });
      return ch;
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
