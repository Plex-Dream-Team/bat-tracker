-- Patch 1.5: the admin can set a temporary password for a teammate from Admin Settings, Team, and email it.
-- Safe to run twice. Applied to the live project by Claude through the Supabase connector on Dec 3, 2026.

-- Team list for the admin: login email, whether they've picked their own password, whether they've signed in.
create or replace function public.admin_team()
returns table (id uuid, email text, pw_set boolean, signed_in boolean)
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'Only the admin can see the team list'; end if;
  return query
    select u.id, u.email::text,
           coalesce((u.raw_user_meta_data ->> 'pw_set')::boolean, false),
           u.last_sign_in_at is not null
    from auth.users u;
end $$;

-- Set a teammate's temporary password. Their next sign-in asks them to choose their own (pw_set is cleared).
create or replace function public.admin_temp_password(target uuid, pw text)
returns void
language plpgsql security definer set search_path = public, extensions, auth as $$
begin
  if not public.is_admin() then raise exception 'Only the admin can set temporary passwords'; end if;
  if target = auth.uid() then raise exception 'Use Change Password for your own login'; end if;
  if coalesce(length(pw), 0) < 8 then raise exception 'Temporary passwords need at least 8 characters'; end if;
  update auth.users
     set encrypted_password = extensions.crypt(pw, extensions.gen_salt('bf')),
         raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) - 'pw_set',
         updated_at = now()
   where id = target;
  if not found then raise exception 'No login found for that person'; end if;
end $$;

revoke all on function public.admin_team() from public, anon;
revoke all on function public.admin_temp_password(uuid, text) from public, anon;
grant execute on function public.admin_team() to authenticated;
grant execute on function public.admin_temp_password(uuid, text) to authenticated;
