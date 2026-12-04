-- Patch 1.5: teammates can view every suggestion but change only their own.
-- Safe to run twice. Applied to the live project by Claude through the Supabase connector on Dec 3, 2026.

-- Screenshots: anyone signed in could delete any screenshot. Now only the person who uploaded it, or the admin.
drop policy if exists "bat shots remove" on storage.objects;
create policy "bat shots remove" on storage.objects for delete to authenticated
  using (bucket_id = 'suggestion-shots' and (owner_id = auth.uid()::text or public.is_admin()));

-- Suggestions: on an edit by anyone but the admin, keep who sent it and when, whatever the page sends.
create or replace function public.suggestions_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.author := auth.uid();
      new.author_name := public.my_name();
    end if;
  else
    if (new.status is distinct from old.status or new.done_note is distinct from old.done_note)
       and auth.uid() is not null and not public.is_admin() then
      raise exception 'Only the admin can mark suggestions done';
    end if;
    if auth.uid() is not null and not public.is_admin() then
      new.author := old.author;
      new.author_name := old.author_name;
      new.created := old.created;
    end if;
  end if;
  return new;
end $$;
