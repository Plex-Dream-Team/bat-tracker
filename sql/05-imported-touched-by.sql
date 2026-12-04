-- One-time fix (Patch 1.9): imported entries showed "Touched by Imported", or nothing when they had no notes.
-- Josh added all of them, so they take his name: "Touched by Josh G" when they have notes, "Added by Josh G" when not.
-- Only changes the name stamp on imported entries (created_by is null). Notes keep their "Imported" author.
-- Safe to run twice. Josh runs it in Supabase, SQL Editor (the connector's safety check refused it).

update public.entries
   set touched_by_name = 'Josh G'
 where created_by is null
   and touched_by_name in ('Imported', '')
returning touched_by_name;
