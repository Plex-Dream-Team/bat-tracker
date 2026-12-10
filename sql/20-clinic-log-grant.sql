-- Patch 1.62: fix for the Clinic Report (1.60). sql/19 made clinic_log and its row rules but never granted the
-- signed-in role access to the table itself, so opening the report got "permission denied for table clinic_log"
-- (and the app wrongly said "isn't set up"). Row rules still decide the rest: everyone signed in reads, only the
-- admin deletes, nobody inserts or updates (only the trigger writes).
-- Lesson: every new table needs a grant to authenticated, not just policies. tests/patch162.py checks the sql/ files.
-- Safe to run twice.
-- Applied by Claude through the Supabase connector on Dec 10, 2026, with Josh's approval in chat.

grant select, delete on public.clinic_log to authenticated;
