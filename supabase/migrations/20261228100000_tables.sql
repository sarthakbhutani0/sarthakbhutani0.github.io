-- What the site shows, plus what visitors send in.
-- Column names match src/lib/content/schema.ts, so rows need no translation on the way out.

create extension if not exists pg_net;

create schema private;
revoke all on schema private from public;

-- The same six areas as src/lib/areas.ts.
create domain public.area as text
  check (value in ('infrastructure', 'ai', 'low-latency', 'networking', 'security', 'observability'));
-- The last part of a page's address.
create domain public.slug as text
  check (value ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(value) <= 80);

create table public.settings (
  key text primary key check (key in ('profile', 'home', 'areas', 'site', 'resume')),
  value jsonb not null check (jsonb_typeof(value) = 'object'),
  updated_at timestamptz not null default now()
);

create table public.experience (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'job' check (kind in ('job', 'freelance')),
  company text not null check (company <> ''),
  label text not null check (label <> ''),
  tape text not null default '',
  area public.area not null,
  title text not null check (title <> ''),
  location text not null default '',
  started_on date not null,
  ended_on date check (ended_on >= started_on),
  story text not null default '',
  points text[] not null default '{}',
  visible boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  slug public.slug not null unique,
  title text not null check (title <> ''),
  summary text not null check (summary <> ''),
  before text not null default '',
  after text not null default '',
  result text not null default '',
  area public.area not null,
  experience_id uuid references public.experience (id) on delete set null,
  finished boolean not null default true,
  body text not null default '',
  tags text[] not null default '{}',
  links jsonb not null default '[]' check (jsonb_typeof(links) = 'array'),
  cover text not null default '',
  visible boolean not null default true,
  position int not null default 0 check (position >= 0),
  updated_at timestamptz not null default now()
);

create table public.certifications (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name <> ''),
  short_name text not null check (short_name <> ''),
  issuer text not null check (issuer <> ''),
  area public.area not null,
  -- Empty means still studying. The two checks below stop an unfinished one from looking earned.
  issued_on date,
  expires_on date,
  verify_url text not null default '',
  visible boolean not null default true,
  updated_at timestamptz not null default now(),
  check (expires_on is null or (issued_on is not null and expires_on > issued_on)),
  check (issued_on is not null or verify_url = '')
);

create table public.skill_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name <> ''),
  area public.area not null,
  skills jsonb not null default '[]' check (jsonb_typeof(skills) = 'array'),
  visible boolean not null default true,
  position int not null default 0 check (position >= 0),
  updated_at timestamptz not null default now()
);

create table public.education (
  id uuid primary key default gen_random_uuid(),
  degree text not null check (degree <> ''),
  school text not null check (school <> ''),
  location text not null default '',
  finished int not null check (finished between 1950 and 2100),
  visible boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  slug public.slug not null unique,
  kind text not null default 'article' check (kind in ('article', 'note', 'cheatsheet')),
  area public.area not null,
  title text not null check (title <> ''),
  summary text not null check (summary <> ''),
  body text not null default '',
  tags text[] not null default '{}',
  series text not null default '',
  cover text not null default '',
  status text not null default 'draft' check (status in ('draft', 'published')),
  -- A date in the future schedules the post.
  published_at timestamptz,
  updated_at timestamptz not null default now(),
  check (status = 'draft' or published_at is not null)
);

create table public.pages (
  id uuid primary key default gen_random_uuid(),
  slug public.slug not null unique
    check (slug not in ('admin', 'blog', 'projects', 'resume', 'labs', 'skills', 'ask', 'guests', 'library', 'media', 'og', 'card', 'stills', 'feed', '404')),
  title text not null check (title <> ''),
  summary text not null default '',
  body text not null default '',
  in_nav boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published')),
  position int not null default 0 check (position >= 0),
  updated_at timestamptz not null default now()
);

-- Practice incidents for the on-call lab.
create table public.drills (
  id uuid primary key default gen_random_uuid(),
  slug public.slug not null unique,
  title text not null check (title <> ''),
  summary text not null check (summary <> ''),
  area public.area not null,
  difficulty int not null default 1 check (difficulty between 1 and 3),
  pager text not null check (pager <> ''),
  script jsonb not null check (jsonb_typeof(script) = 'object'),
  lesson text not null default '',
  visible boolean not null default true,
  position int not null default 0 check (position >= 0),
  updated_at timestamptz not null default now()
);

-- Things worth watching, reading or trying.
create table public.resources (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('video', 'course', 'book', 'docs', 'tool', 'article')),
  title text not null check (title <> ''),
  by text not null default '',
  url text not null check (url <> ''),
  note text not null default '',
  area public.area not null,
  visible boolean not null default true,
  position int not null default 0 check (position >= 0),
  updated_at timestamptz not null default now()
);

-- Asked by visitors. Nothing shows until the owner answers and publishes it.
create table public.questions (
  id uuid primary key default gen_random_uuid(),
  name text not null default '',
  question text not null check (question <> ''),
  answer text not null default '',
  post_id uuid references public.posts (id) on delete set null,
  status text not null default 'new' check (status in ('new', 'published', 'archived')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  updated_at timestamptz not null default now(),
  check (status <> 'published' or (answer <> '' and answered_at is not null))
);

-- Visitors who put a module of their own in the rack. Nothing shows until the owner says so.
create table public.guests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name <> ''),
  message text not null default '',
  colour text not null check (colour in ('infrastructure', 'ai', 'low-latency', 'networking', 'security', 'observability', 'graphite')),
  status text not null default 'new' check (status in ('new', 'shown', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  body text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

-- One row per page, source and day. There is nothing about the visitor to store.
create table public.page_views (
  day date not null,
  path text not null,
  source text not null,
  views int not null default 0,
  primary key (day, path, source)
);

-- How often "This helped" was pressed. Not tied to the posts table, so that restoring a
-- backup, which replaces every post, doesn't set the counts back to nothing.
create table public.thanks (
  post_id uuid primary key,
  times int not null default 0
);

-- Finished drills, to tell people how they did compared with everyone else.
create table public.drill_runs (
  id bigint generated always as identity primary key,
  drill_id uuid not null,
  seconds int not null,
  commands int not null,
  finished_at timestamptz not null default now()
);
create index on public.drill_runs (drill_id, id);

-- What things looked like before each edit, so any change can be undone.
create table public.revisions (
  id bigint generated always as identity primary key,
  kind text not null,
  item text not null,
  value jsonb not null,
  saved_at timestamptz not null default now()
);
create index on public.revisions (kind, item, id);

-- Every edit is stamped, because site_version() works by looking at the stamps.
-- Restoring a backup inserts rows that keep the dates they had.
create function private.stamp() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.updated_at := case when new is distinct from old then now() else old.updated_at end;
  else
    new.updated_at := coalesce(new.updated_at, now());
  end if;
  return new;
end
$$;

-- Keeps the last 30 versions of everything. A new order in a list isn't a new version. What
-- visitors sent is different: when the owner deletes it, it's gone, history included.
create function private.remember() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  before jsonb := to_jsonb(old);
  which text := coalesce(before ->> 'id', before ->> 'key');
begin
  if tg_op = 'UPDATE' and before - 'position' - 'updated_at' = to_jsonb(new) - 'position' - 'updated_at' then
    return null;
  end if;
  if tg_op = 'DELETE' and tg_table_name in ('questions', 'guests') then
    delete from public.revisions r where r.kind = tg_table_name and r.item = which;
    return null;
  end if;
  insert into public.revisions (kind, item, value) values (tg_table_name, which, before);
  delete from public.revisions r
  where r.kind = tg_table_name and r.item = which
    and r.id <= (select o.id from public.revisions o where o.kind = tg_table_name and o.item = which order by o.id desc offset 30 limit 1);
  return null;
end
$$;

do $$
declare
  name text;
begin
  foreach name in array array['settings', 'experience', 'projects', 'certifications', 'skill_groups', 'education',
                              'posts', 'pages', 'drills', 'resources', 'questions', 'guests'] loop
    execute format('create trigger stamp before insert or update on public.%I for each row execute function private.stamp()', name);
    execute format('create trigger remember after update or delete on public.%I for each row execute function private.remember()', name);
  end loop;
end
$$;

-- The one definition of what visitors may read.
create view private.live_posts as
  select * from public.posts where status = 'published' and published_at <= now();
create view private.live_projects as
  select * from public.projects where visible;
create view private.live_pages as
  select * from public.pages where status = 'published';
create view private.live_drills as
  select * from public.drills where visible;
create view private.live_questions as
  select * from public.questions where status = 'published';
create view private.live_guests as
  select * from public.guests where status = 'shown';
