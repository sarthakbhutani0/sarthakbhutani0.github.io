-- Everything a visitor's browser can ask for. Each function runs with the owner's rights,
-- so each one filters what it returns and limits what it accepts.

-- Rate limits. Unlogged because losing them in a crash costs nothing.
create unlogged table private.hits (
  bucket text not null,
  started_at timestamptz not null,
  hits int not null,
  primary key (bucket, started_at)
);
create index on private.hits (started_at);

create table private.salts (
  day date primary key,
  salt text not null
);

-- True while a bucket has had no more than `most` hits in the current stretch of time.
create function private.allow(who text, most int, per interval) returns boolean
language plpgsql set search_path = ''
as $$
declare
  so_far int;
begin
  delete from private.hits where started_at < now() - interval '1 day';
  insert into private.hits as h (bucket, started_at, hits)
  values (who, date_bin(per, now(), timestamptz '2000-01-01 00:00:00+00'), 1)
  on conflict (bucket, started_at) do update set hits = h.hits + 1
  returning h.hits into so_far;
  return so_far <= most;
end
$$;

-- Tells visitors apart for rate limits without keeping their address: a hash with a secret
-- that is thrown away every day, after which it can't be matched to anyone.
--
-- Cloudflare sits in front of Supabase and sets the first header itself, so it can't be faked.
create function private.visitor() returns text
language plpgsql set search_path = ''
as $$
declare
  headers json := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json;
  address text := coalesce(headers ->> 'cf-connecting-ip', headers ->> 'x-real-ip', '');
  today date := (now() at time zone 'utc')::date;
  secret text;
begin
  -- Whoever has one IPv6 address also has the billions next to it, so together they're one visitor.
  if address like '%:%' and address not like '%.%' then
    address := host(network(set_masklen(address::inet, 64)));
  end if;
  insert into private.salts (day, salt)
  values (today, gen_random_uuid()::text || gen_random_uuid()::text)
  on conflict do nothing;
  delete from private.salts where day < today;
  select salt into secret from private.salts where day = today;
  return encode(sha256(convert_to(secret || address, 'utf8')), 'hex');
end
$$;

-- Stops anyone filling the owner's inbox: a few an hour each, twice that in a day, and a ceiling
-- for everyone together. Without the limit for the day, one visitor could use up everybody's.
create function private.accept(what text, each_hour int, all_day int) returns void
language plpgsql set search_path = ''
as $$
declare
  who text := what || ' ' || private.visitor();
begin
  if not private.allow(who, each_hour, interval '1 hour') then
    raise sqlstate 'PT429' using message = 'Too many from one visitor', hint = 'You''ve sent a few already. Please try again in an hour.';
  end if;
  if not private.allow(who || ' today', each_hour * 2, interval '1 day') then
    raise sqlstate 'PT429' using message = 'Too many from one visitor today', hint = 'You''ve sent quite a few today. Please try again tomorrow.';
  end if;
  if not private.allow(what, all_day, interval '1 day') then
    raise sqlstate 'PT429' using message = 'Too many today', hint = 'There have been too many of these today. Please try again tomorrow.';
  end if;
end
$$;

-- One line of text the way people see it. Leaves out characters that take no room, and those
-- that turn the text after them around. The two joiners stay, because emoji and Hindi need them.
create function private.one_line(words text) returns text
language sql immutable set search_path = ''
as $$
  select btrim(regexp_replace(
    regexp_replace(coalesce(words, ''), '[\s\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]+', ' ', 'g'),
    '[\u0001-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B\u200E\u200F\u202A-\u202E\u2060-\u206F\uFEFF]', '', 'g'));
$$;

-- Whether the owner has switched something on, in the site settings.
create function private.is_open(what text) returns boolean
language sql stable set search_path = ''
as $$ select coalesce((select (s.value ->> what)::boolean from public.settings s where s.key = 'site'), false) $$;

-- Tells the owner's phone that something is waiting, through ntfy.sh. Never what it says, or
-- who sent it. Does nothing until the owner has set a topic in the admin.
create function private.alert(news text) returns void
language plpgsql set search_path = ''
as $$
declare
  topic text;
begin
  select decrypted_secret into topic from vault.decrypted_secrets where name = 'alert_topic';
  if topic is null or not private.allow('alert', 40, interval '1 day') then
    return;
  end if;
  perform net.http_post(url := 'https://ntfy.sh/', body := jsonb_build_object('topic', topic, 'title', 'Your website', 'message', news));
end
$$;

-- For uptime checks. A fixed sentence, so a monitor can look for it. It accepts the public
-- API key as an argument and ignores it, so that a monitor that can only open an address,
-- and can't send headers, can use /rest/v1/rpc/health?apikey=<key>
create function public.health(apikey text default '') returns text
language sql stable security definer set search_path = ''
as $$ select 'The database is answering'::text $$;

-- Changes whenever something visitors can see changes: an edit, a deletion, a scheduled
-- post reaching its time, or a certification passing its expiry date.
create function public.site_version() returns text
language sql stable security definer set search_path = ''
as $$
  select md5(coalesce(string_agg(mark, ' ' order by mark), '')) from (
    select concat(key, extract(epoch from updated_at)) as mark from public.settings
    union all
    select concat(id, extract(epoch from updated_at)) from public.experience where visible
    union all
    select concat(id, extract(epoch from updated_at)) from private.live_projects
    union all
    select concat(id, extract(epoch from updated_at), expires_on < (now() at time zone 'utc')::date) from public.certifications where visible
    union all
    select concat(id, extract(epoch from updated_at)) from public.skill_groups where visible
    union all
    select concat(id, extract(epoch from updated_at)) from public.education where visible
    union all
    select concat(id, extract(epoch from updated_at)) from public.resources where visible
    union all
    select concat(id, extract(epoch from updated_at)) from private.live_posts
    union all
    select concat(id, extract(epoch from updated_at)) from private.live_pages
    union all
    select concat(id, extract(epoch from updated_at)) from private.live_drills
    union all
    select concat(id, extract(epoch from updated_at)) from private.live_questions
    union all
    select concat(id, extract(epoch from updated_at)) from private.live_guests
  ) marks;
$$;

-- The settings, without the long area descriptions unless they were asked for.
create function private.settings_for(with_bodies boolean) returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_object_agg(s.key, case
    when s.key = 'areas' and not with_bodies
      then jsonb_build_object('list', (select coalesce(jsonb_agg(a || '{"body": ""}' order by place), '[]')
                                       from jsonb_array_elements(s.value -> 'list') with ordinality as l (a, place)))
    else s.value end), '{}')
  from public.settings s;
$$;

-- All public content in the shape of SiteContent in schema.ts. The long texts are left out
-- unless asked for, because browsers only need them one at a time.
create function public.site_content(with_bodies boolean default false) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'version', public.site_version(),
    'as_of', (now() at time zone 'utc')::date,
    'settings', private.settings_for(with_bodies),
    'experience', (select coalesce(jsonb_agg(to_jsonb(e) order by e.started_on desc), '[]') from public.experience e where e.visible),
    'certifications', (select coalesce(jsonb_agg(to_jsonb(c) order by c.issued_on desc nulls last, c.name), '[]') from public.certifications c where c.visible),
    'skill_groups', (select coalesce(jsonb_agg(to_jsonb(s) order by s.position), '[]') from public.skill_groups s where s.visible),
    'education', (select coalesce(jsonb_agg(to_jsonb(d) order by d.finished desc), '[]') from public.education d where d.visible),
    'resources', (select coalesce(jsonb_agg(to_jsonb(r) order by r.position), '[]') from public.resources r where r.visible),
    'projects', (select coalesce(jsonb_agg(to_jsonb(p) || thin.body order by p.position), '[]') from private.live_projects p),
    'posts', (select coalesce(jsonb_agg(to_jsonb(p) || thin.body order by p.published_at desc), '[]') from private.live_posts p),
    'pages', (select coalesce(jsonb_agg(to_jsonb(p) || thin.body order by p.position), '[]') from private.live_pages p),
    'drills', (select coalesce(jsonb_agg(to_jsonb(d) || thin.drill order by d.position), '[]') from private.live_drills d),
    'questions', (select coalesce(jsonb_agg(to_jsonb(q) || thin.answer order by q.answered_at desc), '[]') from private.live_questions q),
    'guests', (select coalesce(jsonb_agg(to_jsonb(g) order by g.created_at desc), '[]')
               from (select * from private.live_guests order by created_at desc limit 300) g),
    'thanks', (select coalesce(jsonb_object_agg(t.post_id, t.times), '{}') from public.thanks t join private.live_posts p on p.id = t.post_id)
  )
  from (
    select '{}'::jsonb as body, '{}'::jsonb as answer, '{}'::jsonb as drill where with_bodies
    union all
    select '{"body": ""}', '{"answer": ""}', '{"lesson": "", "script": {"prompt": "", "metric": "", "commands": [], "hints": [], "solution": []}}' where not with_bodies
  ) thin;
$$;

-- The long part of one live thing, or null when there is no such thing. Questions go by their
-- id. A drill needs its script as well as its lesson, so it comes as JSON.
create function public.entry_body(kind text, slug text) returns text
language sql stable security definer set search_path = ''
as $$
  select p.body from private.live_posts p where entry_body.kind = 'posts' and p.slug = entry_body.slug
  union all
  select p.body from private.live_projects p where entry_body.kind = 'projects' and p.slug = entry_body.slug
  union all
  select p.body from private.live_pages p where entry_body.kind = 'pages' and p.slug = entry_body.slug
  union all
  select q.answer from private.live_questions q where entry_body.kind = 'questions' and q.id::text = entry_body.slug
  union all
  select jsonb_build_object('script', d.script, 'lesson', d.lesson)::text from private.live_drills d
  where entry_body.kind = 'drills' and d.slug = entry_body.slug;
$$;

-- In every form below, `website` is a field people can't see. Only a bot fills it in, and it
-- gets no clue that it failed. A hint is safe to show to the person who hit it.

create function public.send_message(name text, email text, body text, website text default '') returns void
language plpgsql security definer set search_path = ''
as $$
declare
  the_name text := private.one_line(name);
  the_email text := btrim(coalesce(email, ''));
  the_body text := btrim(coalesce(body, ''));
begin
  if not private.is_open('contact_form') then
    raise sqlstate 'PT403' using message = 'Form closed', hint = 'The contact form is switched off at the moment.';
  end if;
  if coalesce(website, '') <> '' then
    return;
  end if;
  if length(the_name) not between 1 and 80 then
    raise sqlstate 'PT400' using message = 'Bad name', hint = 'Please add your name, up to 80 characters.';
  end if;
  if length(the_email) > 200 or the_email !~ '^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$' then
    raise sqlstate 'PT400' using message = 'Bad email', hint = 'That email address looks incomplete.';
  end if;
  if length(the_body) not between 10 and 4000 then
    raise sqlstate 'PT400' using message = 'Bad length', hint = 'Please write between 10 and 4,000 characters.';
  end if;
  perform private.accept('message', 5, 200);
  insert into public.messages (name, email, body) values (the_name, the_email, the_body);
  perform private.alert('Someone sent you a message.');
end
$$;

-- A question for the owner to answer in public. `about` is the slug of a post, or empty.
create function public.ask_question(question text, name text default '', about text default '', website text default '') returns void
language plpgsql security definer set search_path = ''
as $$
declare
  the_question text := btrim(coalesce(question, ''));
  the_name text := private.one_line(name);
begin
  if not private.is_open('questions_open') then
    raise sqlstate 'PT403' using message = 'Questions closed', hint = 'Questions are switched off at the moment.';
  end if;
  if coalesce(website, '') <> '' then
    return;
  end if;
  if length(the_question) not between 10 and 600 then
    raise sqlstate 'PT400' using message = 'Bad length', hint = 'Please write between 10 and 600 characters.';
  end if;
  if length(the_name) > 40 then
    raise sqlstate 'PT400' using message = 'Bad name', hint = 'Please keep the name to 40 characters.';
  end if;
  perform private.accept('question', 5, 200);
  insert into public.questions (name, question, post_id)
  values (the_name, the_question, (select p.id from private.live_posts p where p.slug = about));
  perform private.alert('Someone asked you a question.');
end
$$;

-- A visitor's own module for the rack.
create function public.join_cluster(name text, message text, colour text, website text default '') returns void
language plpgsql security definer set search_path = ''
as $$
declare
  the_name text := private.one_line(name);
  the_message text := private.one_line(message);
begin
  if not private.is_open('guests_open') then
    raise sqlstate 'PT403' using message = 'Guests closed', hint = 'The guest server is closed at the moment.';
  end if;
  if coalesce(website, '') <> '' then
    return;
  end if;
  if length(the_name) > 20 or the_name !~ '[^ \u200C\u200D]' then
    raise sqlstate 'PT400' using message = 'Bad name', hint = 'Please keep the name between 1 and 20 characters.';
  end if;
  if length(the_message) > 100 then
    raise sqlstate 'PT400' using message = 'Bad length', hint = 'Please keep the message to 100 characters.';
  end if;
  begin
    perform private.accept('guest', 3, 200);
    insert into public.guests (name, message, colour) values (the_name, the_message, colour);
  exception when check_violation or not_null_violation then
    raise sqlstate 'PT400' using message = 'Bad choice', hint = 'Please pick a colour from the list.';
  end;
  perform private.alert('Someone wants to join your guest server.');
end
$$;

-- "This helped", once a day per visitor and post. Returns the total either way.
create function public.say_thanks(slug text) returns int
language plpgsql security definer set search_path = ''
as $$
declare
  the_post uuid := (select p.id from private.live_posts p where p.slug = say_thanks.slug);
begin
  if the_post is null then
    raise sqlstate 'PT404' using message = 'No such post';
  end if;
  if private.allow('thanks ' || the_post || ' ' || private.visitor(), 1, interval '1 day') and private.allow('thanks', 2000, interval '1 day') then
    insert into public.thanks as t (post_id, times) values (the_post, 1) on conflict (post_id) do update set times = t.times + 1;
  end if;
  return coalesce((select t.times from public.thanks t where t.post_id = the_post), 0);
end
$$;

-- Records a finished drill and says how it compares: how many people have finished it, and
-- what share of them took longer.
create function public.finish_drill(slug text, seconds int, commands int) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  the_drill uuid := (select d.id from private.live_drills d where d.slug = finish_drill.slug);
  everyone int;
  slower int;
begin
  if the_drill is null then
    raise sqlstate 'PT404' using message = 'No such drill';
  end if;
  if seconds not between 2 and 7200 or commands not between 1 and 1000 or seconds is null or commands is null then
    raise sqlstate 'PT400' using message = 'Not a real result';
  end if;
  select count(*), count(*) filter (where r.seconds > finish_drill.seconds) into everyone, slower
  from public.drill_runs r where r.drill_id = the_drill;
  if private.allow('drill ' || private.visitor(), 30, interval '1 hour') and private.allow('drill', 5000, interval '1 day') then
    insert into public.drill_runs (drill_id, seconds, commands) values (the_drill, seconds, commands);
    -- The newest thousand are plenty to compare with.
    delete from public.drill_runs r where r.drill_id = the_drill
      and r.id <= (select o.id from public.drill_runs o where o.drill_id = the_drill order by o.id desc offset 1000 limit 1);
  end if;
  return jsonb_build_object('others', everyone, 'slower', slower);
end
$$;

-- A short, fixed list, so nobody can write their own text into the owner's statistics.
create function private.source_of(referrer text, site text) returns text
language sql immutable set search_path = ''
as $$
  select case
    when host is null then 'Direct'
    when host = here then 'This site'
    when host ~ '(^|\.)google\.' or host = 'com.google.android.googlequicksearchbox' then 'Google'
    when host ~ '(^|\.)(bing|duckduckgo|yahoo|ecosia|brave|yandex|baidu)\.' then 'Other search'
    when host ~ '(^|\.)linkedin\.com$' or host in ('lnkd.in', 'com.linkedin.android') then 'LinkedIn'
    when host ~ '(^|\.)github\.(com|io)$' then 'GitHub'
    when host ~ '(^|\.)credly\.com$' then 'Credly'
    when host ~ '(^|\.)(x|twitter)\.com$' or host = 't.co' then 'X'
    when host ~ '(^|\.)reddit\.com$' then 'Reddit'
    when host ~ '(^|\.)(chatgpt|openai|claude|perplexity|anthropic)\.' then 'AI assistant'
    else 'Other site'
  end
  from (select substring(lower(referrer) from '^[a-z][a-z0-9+.-]*://([^/:?#]+)') as host,
               substring(lower(site) from '^https?://([^/:?#]+)') as here) hosts;
$$;

-- Adds one to a page's total for the day.
create function public.count_view(path text, referrer text default '') returns void
language plpgsql security definer set search_path = ''
as $$
declare
  the_path text := coalesce(nullif(rtrim(left(path, 200), '/'), ''), '/');
  origin text := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json ->> 'origin';
begin
  -- Only pages that exist, so made-up addresses can't fill the table.
  if not (
    the_path in ('/', '/blog', '/resume', '/labs', '/labs/on-call', '/labs/order-book', '/labs/will-it-fit', '/skills', '/ask', '/guests', '/library')
    or the_path in ('/skills/infrastructure', '/skills/ai', '/skills/low-latency', '/skills/networking', '/skills/security', '/skills/observability')
    or exists (select 1 from private.live_posts p where the_path = '/blog/' || p.slug)
    or exists (select 1 from private.live_projects p where the_path = '/projects/' || p.slug)
    or exists (select 1 from private.live_drills d where the_path = '/labs/on-call/' || d.slug)
    or exists (select 1 from private.live_pages p where the_path = '/' || p.slug)
  ) then
    return;
  end if;
  if not private.allow('view ' || private.visitor(), 120, interval '1 hour') then
    return;
  end if;

  insert into public.page_views as v (day, path, source, views)
  values ((now() at time zone 'utc')::date, the_path, private.source_of(left(referrer, 300), origin), 1)
  on conflict on constraint page_views_pkey do update set views = v.views + 1;
end
$$;
