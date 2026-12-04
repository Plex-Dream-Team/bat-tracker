-- Patch 1.34 (Josh, Dec 4, 2026): "give us the ability to edit/remove notes as long as we are the ones who placed the note".
-- Removing own notes already worked (admin can also remove any note). This adds editing: only the note's author, only
-- the text, and edited_at records when. The trigger keeps the author, entry, kind and time from being changed.
-- Safe to run twice.

alter table public.entry_events add column if not exists edited_at timestamptz;

create or replace function public.events_before_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.kind <> 'note' then raise exception 'Only notes can be edited'; end if;
  new.entry_id := old.entry_id; new.kind := old.kind; new.author := old.author;
  new.author_name := old.author_name; new.created_at := old.created_at;
  if new.body is distinct from old.body then new.edited_at := now(); else new.edited_at := old.edited_at; end if;
  return new;
end $$;
drop trigger if exists events_bu on public.entry_events;
create trigger events_bu before update on public.entry_events for each row execute function public.events_before_update();

drop policy if exists "edit own notes" on public.entry_events;
create policy "edit own notes" on public.entry_events for update to authenticated
  using (kind = 'note' and author = auth.uid()) with check (kind = 'note' and author = auth.uid());
