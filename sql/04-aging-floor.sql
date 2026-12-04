-- One-time fix: an imported entry whose collection date was mistyped (1/18/26 for 11/18/26) kept its
-- "last touched" and "added" stamps from the typo after the date was fixed. This moves any stamp that is earlier
-- than the entry's collection date to noon Pacific on the collection day, as the import did for every other row.
-- Only that one entry matched on Dec 3, 2026. Safe to run twice (the second run changes nothing).
-- Josh runs it in Supabase, SQL Editor (the connector's safety check refused it).
-- A permanent trigger version was dropped: a collection date typed in the future would have pushed the stamp
-- forward, and fixing the date wouldn't pull it back. The app's followUpFrom (Patch 1.5) handles the display.

update public.entries
   set touched_at = (collected_on::timestamp + interval '12 hours') at time zone 'America/Los_Angeles',
       created_at = case when created_by is null
                         then (collected_on::timestamp + interval '12 hours') at time zone 'America/Los_Angeles'
                         else created_at end
 where collected_on is not null
   and touched_at < (collected_on::timestamp at time zone 'America/Los_Angeles')
returning collected_on, touched_at;
