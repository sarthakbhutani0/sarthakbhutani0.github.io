-- Who can touch what.
--
-- Visitors have no access to any table. They reach the site's content only through the
-- functions in the next migration. A signed-in account is no better off than a visitor
-- unless it is the owner's. If the owner has set up two-step sign-in, a session that skipped
-- the second step counts for nothing, and neither does one that has been signed out.

-- Filled in by scripts/db-setup.ts from the ADMIN_EMAIL secret.
create table private.admins (
  email text primary key check (email = lower(email))
);

create function private.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    join private.admins a on a.email = lower(u.email)
    -- The pass a browser gets is good for an hour. Signing out can't call it back, but it ends
    -- the session it was made for, and without that the pass opens nothing.
    join auth.sessions s on s.user_id = u.id and s.id = (select (auth.jwt() ->> 'session_id')::uuid)
    where u.id = (select auth.uid())
      -- Anyone can type an address into a sign-up form. Only its owner can confirm it.
      and u.email_confirmed_at is not null
      and (
        (select auth.jwt() ->> 'aal') = 'aal2'
        or not exists (select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified')
      )
  );
$$;

create function private.require_admin() returns void
language plpgsql stable set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise sqlstate 'PT403' using message = 'Only the site owner can do this';
  end if;
end
$$;

-- Some Supabase projects hand every new table to every visitor by default, others to
-- nobody. Starting from nothing gives the same result on both.
revoke all on all tables in schema public from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;

-- Every table gets the same rule: the owner, or nobody. A loop means a table can't be forgotten.
do $$
declare
  name text;
begin
  for name in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', name);
    execute format(
      'create policy "Owner only" on public.%I to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', name);
  end loop;
end
$$;

grant select, insert, update, delete
  on public.settings, public.experience, public.projects, public.certifications, public.skill_groups, public.education,
     public.posts, public.pages, public.drills, public.resources, public.questions, public.guests
  to authenticated;
grant select, update, delete on public.messages to authenticated;
grant select, delete on public.revisions to authenticated;
grant select on public.page_views, public.thanks, public.drill_runs to authenticated;

-- Uploads. Anyone can open a file whose address they have, as with any image on the web.
-- Only the owner can add, replace, delete or list them. SVG and HTML are left out because
-- both can carry scripts.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 10485760, array['image/webp', 'image/jpeg', 'image/png', 'image/gif', 'image/avif', 'application/pdf'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "Owner manages media" on storage.objects to authenticated
  using (bucket_id = 'media' and (select private.is_admin()))
  with check (bucket_id = 'media' and (select private.is_admin()));
