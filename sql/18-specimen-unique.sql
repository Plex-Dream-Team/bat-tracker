-- Patch 1.59: one entry per specimen ID, enforced by the database. The form's duplicate check only knows the entries this
-- tracker has loaded, so two people saving the same specimen within a second of each other could both get through.
-- The key matches the app's specKey: letters and digits only, upper case, leading zeros dropped. Blank IDs (and all-zero
-- ones) aren't covered. Changes no existing data (there were no duplicates). Safe to run twice.
-- Applied by Claude through the Supabase connector on Dec 9, 2026, under Josh's standing approval for database changes,
-- after he chose it from Audit 3's recommendations ("Do the first two").

create unique index if not exists entries_specimen_key_uq on public.entries
  ((upper(regexp_replace(regexp_replace(specimen_id, '[^A-Za-z0-9]', '', 'g'), '^0+', ''))))
  where specimen_id <> '' and regexp_replace(specimen_id, '[^1-9A-Za-z]', '', 'g') <> '';
