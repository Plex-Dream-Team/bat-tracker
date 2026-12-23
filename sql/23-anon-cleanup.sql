-- Audit 5 (Patch 1.69): housekeeping. sql/19 never took back what Supabase gives new tables by default, so visitors who
-- aren't signed in still held three leftover rights on clinic_log (truncate, references, trigger). None can be used
-- through the app or its web address, and row rules already blocked reading, but nothing should be there. Signed-in
-- people don't need truncate (emptying a whole table) anywhere either. No data changes. Safe to run twice.
revoke all on public.clinic_log from anon;
revoke truncate on all tables in schema public from anon, authenticated;
