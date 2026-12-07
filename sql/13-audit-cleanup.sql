-- Patch 1.43 (Audit 1, A15 and A17). Safe to run more than once.
-- A15: these functions only run from triggers or inside access rules, so nobody calls them directly. Supabase flagged
-- that they could be called without signing in (they couldn't do anything that way). Triggers don't check this
-- permission, so they keep working. is_admin and my_name stay callable by signed-in users because access rules use them.
revoke execute on function public.entries_before_insert(), public.entries_after_insert(), public.entries_status_log(),
  public.events_before_insert(), public.events_after_insert(), public.events_before_update(), public.handle_new_user(),
  public.quest_imports_stamp(), public.suggestions_guard() from public, anon, authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
revoke execute on function public.is_admin(), public.my_name() from public, anon;
grant execute on function public.is_admin(), public.my_name() to authenticated;
revoke execute on function public.admin_team(), public.admin_temp_password(uuid, text) from public, anon;

-- A17: access rules read the signed-in user once per query instead of once per row
drop policy if exists "edit own notes" on public.entry_events;
create policy "edit own notes" on public.entry_events for update to authenticated
  using (kind = 'note' and author = (select auth.uid())) with check (kind = 'note' and author = (select auth.uid()));
drop policy if exists "remove own notes" on public.entry_events;
create policy "remove own notes" on public.entry_events for delete to authenticated
  using (kind = 'note' and (author = (select auth.uid()) or public.is_admin()));
drop policy if exists "edit own" on public.suggestions;
create policy "edit own" on public.suggestions for update to authenticated
  using (author = (select auth.uid()) or public.is_admin()) with check (author = (select auth.uid()) or public.is_admin());
drop policy if exists "remove own" on public.suggestions;
create policy "remove own" on public.suggestions for delete to authenticated
  using (author = (select auth.uid()) or public.is_admin());

-- A17: the admin's write rule on clients and settings no longer doubles up with the everyone-reads rule
drop policy if exists "admin writes" on public.clients;
drop policy if exists "admin adds" on public.clients;
drop policy if exists "admin edits" on public.clients;
drop policy if exists "admin removes" on public.clients;
create policy "admin adds" on public.clients for insert to authenticated with check (public.is_admin());
create policy "admin edits" on public.clients for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin removes" on public.clients for delete to authenticated using (public.is_admin());
drop policy if exists "admin writes" on public.settings;
drop policy if exists "admin adds" on public.settings;
drop policy if exists "admin edits" on public.settings;
drop policy if exists "admin removes" on public.settings;
create policy "admin adds" on public.settings for insert to authenticated with check (public.is_admin());
create policy "admin edits" on public.settings for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin removes" on public.settings for delete to authenticated using (public.is_admin());

-- A17: indexes for the three links Supabase flagged
create index if not exists entries_created_by_idx on public.entries (created_by);
create index if not exists entry_events_author_idx on public.entry_events (author);
create index if not exists suggestions_author_idx on public.suggestions (author);
