-- What the admin needs beyond reading and writing rows.

create function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select private.is_admin() $$;

-- Saves a new order for a list in one step. Runs as the caller, so the table rules apply.
create function public.reorder(kind text, ids uuid[]) returns void
language plpgsql set search_path = ''
as $$
begin
  if kind not in ('projects', 'skill_groups', 'pages', 'drills', 'resources') then
    raise sqlstate 'PT400' using message = 'This list has no order of its own';
  end if;
  execute format(
    'update public.%I t set position = o.place
     from unnest($1) with ordinality as o (id, place)
     where t.id = o.id and t.position <> o.place', kind)
  using ids;
end
$$;

-- Page views added up by day, by page and by where people came from. It happens here because
-- the API hands out at most 1,000 rows. Runs as the caller, so the table rules apply.
create function public.view_totals(since date) returns jsonb
language sql stable set search_path = ''
as $$
  with counted as (
    select v.day, v.path, v.source, v.views from public.page_views v where v.day >= since
  )
  select jsonb_build_object(
    'days', (select coalesce(jsonb_object_agg(d.day, d.views), '{}') from (select day, sum(views) as views from counted group by day) d),
    'pages', (select coalesce(jsonb_agg(jsonb_build_array(p.path, p.views) order by p.views desc, p.path), '[]')
              from (select path, sum(views) as views from counted group by path order by 2 desc, 1 limit 6) p),
    'sources', (select coalesce(jsonb_agg(jsonb_build_array(s.source, s.views) order by s.views desc, s.source), '[]')
                from (select source, sum(views) as views from counted where source <> 'This site' group by source order by 2 desc, 1 limit 6) s)
  );
$$;

-- How each drill is going: how often it was finished, and what a middling player needed.
-- Runs as the caller, so the table rules apply.
create function public.drill_totals() returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_object_agg(d.drill_id, jsonb_build_object('runs', d.runs, 'seconds', d.seconds, 'commands', d.commands)), '{}')
  from (
    select r.drill_id, count(*) as runs,
           round(percentile_cont(0.5) within group (order by r.seconds)) as seconds,
           round(percentile_cont(0.5) within group (order by r.commands)) as commands
    from public.drill_runs r group by r.drill_id
  ) d;
$$;

-- Replaces all content with a backup, or changes nothing if any part of it is refused.
-- Used by Restore in the admin and to fill a new database from content/seed.json.
-- Runs as the caller, so the table rules apply. Messages and counts are left alone.
create function public.import_content(content jsonb) returns void
language plpgsql set search_path = ''
as $$
declare
  -- Things that are pointed at come before the things that point at them.
  kinds text[] := array['experience', 'projects', 'certifications', 'skill_groups', 'education', 'posts', 'pages', 'drills', 'resources', 'questions', 'guests'];
  kind text;
begin
  if (content ->> 'format') is distinct from '2' or (content -> 'settings') is null then
    raise sqlstate 'PT400' using message = 'This is not a backup of this site';
  end if;
  delete from public.settings where true;
  insert into public.settings (key, value) select s.key, s.value from jsonb_each(content -> 'settings') s;
  foreach kind in array kinds loop
    execute format('delete from public.%I where true', kind);
  end loop;
  foreach kind in array kinds loop
    execute format('insert into public.%1$I select * from jsonb_populate_recordset(null::public.%1$I, $1)', kind) using content -> kind;
  end loop;
end
$$;

-- Rebuilding from the admin. The GitHub token is kept encrypted in Supabase Vault, is only
-- ever sent to api.github.com, and can be replaced or removed but not read back.

create function public.save_publish_key(repository text, token text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  existing uuid;
  secret text;
begin
  perform private.require_admin();
  if repository is null or repository !~ '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$' then
    raise sqlstate 'PT400' using message = 'Bad repository', hint = 'Write the repository as owner/name.';
  end if;
  if token is null or token !~ '^[A-Za-z0-9_]{20,255}$' then
    raise sqlstate 'PT400' using message = 'Bad token', hint = 'That doesn''t look like a GitHub token.';
  end if;

  secret := jsonb_build_object('repository', repository, 'token', token)::text;
  select id into existing from vault.secrets where name = 'publish_key';
  if existing is null then
    perform vault.create_secret(secret, 'publish_key', 'Starts the deploy workflow from the admin');
  else
    perform vault.update_secret(existing, secret);
  end if;
end
$$;

create function public.forget_publish_key() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  delete from vault.secrets where name = 'publish_key';
end
$$;

-- Which repository can be rebuilt from the admin, or null when no key is saved.
create function public.publish_target() returns text
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  return (select decrypted_secret::jsonb ->> 'repository' from vault.decrypted_secrets where name = 'publish_key');
end
$$;

-- Asks GitHub to run the deploy workflow. The answer arrives a moment later, so this
-- returns a number to look it up with.
create function public.publish() returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  key jsonb;
begin
  perform private.require_admin();
  select decrypted_secret::jsonb into key from vault.decrypted_secrets where name = 'publish_key';
  if key is null then
    raise sqlstate 'PT400' using message = 'No key saved', hint = 'Add a GitHub token in Settings first.';
  end if;
  return net.http_post(
    url := format('https://api.github.com/repos/%s/actions/workflows/deploy.yml/dispatches', key ->> 'repository'),
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (key ->> 'token'),
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'site-admin',
      'Content-Type', 'application/json'
    ),
    body := '{"ref": "main"}'::jsonb,
    timeout_milliseconds := 15000
  );
end
$$;

-- The answer to a request sent by publish() or test_alert(): null while waiting, otherwise
-- the HTTP status and any message.
create function public.request_result(request bigint) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  return (
    select jsonb_build_object('status', coalesce(r.status_code, 0), 'message', coalesce(r.error_msg, left(r.content, 300), ''))
    from net._http_response r where r.id = request
  );
end
$$;

-- Alerts on the owner's phone, through the free ntfy app. Anyone who knows the topic can read
-- it, so it works like a password, and alerts never say who wrote or what they wrote.

create function public.save_alert_topic(topic text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  existing uuid;
begin
  perform private.require_admin();
  if topic is null or topic !~ '^[A-Za-z0-9_-]{12,64}$' then
    raise sqlstate 'PT400' using message = 'Bad topic', hint = 'Use 12 to 64 letters, numbers, hyphens or underscores.';
  end if;
  select id into existing from vault.secrets where name = 'alert_topic';
  if existing is null then
    perform vault.create_secret(topic, 'alert_topic', 'Where to send phone alerts');
  else
    perform vault.update_secret(existing, topic);
  end if;
end
$$;

create function public.forget_alert_topic() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  delete from vault.secrets where name = 'alert_topic';
end
$$;

-- The topic, so the owner can type it into another phone, or null when alerts are off.
create function public.alert_topic() returns text
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  return (select decrypted_secret from vault.decrypted_secrets where name = 'alert_topic');
end
$$;

create function public.test_alert() returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  topic text;
begin
  perform private.require_admin();
  select decrypted_secret into topic from vault.decrypted_secrets where name = 'alert_topic';
  if topic is null then
    raise sqlstate 'PT400' using message = 'No topic', hint = 'Choose a topic first.';
  end if;
  return net.http_post(url := 'https://ntfy.sh/', body := jsonb_build_object('topic', topic, 'title', 'Your website', 'message', 'It works. This is what an alert looks like.'));
end
$$;

-- Postgres lets everyone run every new function. Take that back, then allow exactly these.
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;

grant execute on function
  public.health(text), public.site_version(), public.site_content(boolean), public.entry_body(text, text),
  public.send_message(text, text, text, text), public.ask_question(text, text, text, text),
  public.join_cluster(text, text, text, text), public.say_thanks(text), public.finish_drill(text, int, int),
  public.count_view(text, text)
  to anon, authenticated;

grant execute on function
  private.is_admin(), public.is_admin(), public.reorder(text, uuid[]), public.view_totals(date), public.drill_totals(), public.import_content(jsonb),
  public.save_publish_key(text, text), public.forget_publish_key(), public.publish_target(), public.publish(), public.request_result(bigint),
  public.save_alert_topic(text), public.forget_alert_topic(), public.alert_topic(), public.test_alert()
  to authenticated;
