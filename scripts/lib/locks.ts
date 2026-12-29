/**
 * Who can get at the real database. The tests check the rules in this repository, but anybody
 * who can open the Supabase dashboard can loosen them by hand, so every deploy looks again.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Sql } from "postgres";

export const TABLES = [
  "settings", "experience", "projects", "certifications", "skill_groups", "education", "posts", "pages", "drills", "resources", "questions", "guests",
  "messages", "page_views", "thanks", "drill_runs", "revisions",
] as const;

/** Everything a visitor's browser may ask for. */
export const VISITOR_FUNCTIONS = [
  "ask_question", "count_view", "entry_body", "finish_drill", "health", "join_cluster", "say_thanks", "send_message", "site_content", "site_version",
] as const;

/** What the two kinds of rules say, in the words Postgres uses for them. */
const OWNER = "( SELECT private.is_admin() AS is_admin)";
const OWNER_OF_MEDIA = `((bucket_id = 'media'::text) AND ${OWNER})`;

/** The text of every function, as the newest migration that makes it has it. */
export function written(): Map<string, string> {
  const folder = path.resolve(import.meta.dirname, "../../supabase/migrations");
  const files = readdirSync(folder).filter((name) => name.endsWith(".sql")).sort();
  const text = files.map((name) => readFileSync(path.join(folder, name), "utf8")).join("\n");
  return new Map([...text.matchAll(/create (?:or replace )?function ((?:public|private)\.\w+)\([^$]*?\bas \$\$([\s\S]*?)\$\$/gi)].map(([, name, body]) => [name!, body!]));
}

/**
 * From the inside: tables without their rule, functions that aren't the ones in this repository,
 * and anything visitors were given that they shouldn't have.
 */
export async function looseRules(sql: Sql): Promise<string[]> {
  const functions = await sql<{ name: string; body: string }[]>`
    select n.nspname || '.' || p.proname as name, p.prosrc as body
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') order by 1`;
  const wanted = written();
  const changed = functions.filter(({ name, body }) => wanted.has(name) && wanted.get(name) !== body).map(({ name }) => `The function ${name} isn't the one in supabase/migrations any more`);

  const rows = await sql<{ what: string }[]>`
    select format('The table %s has lost its "Owner only" rule', c.relname) as what
    from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
      and (not c.relrowsecurity or not exists (select 1 from pg_policy p where p.polrelid = c.oid and p.polname = 'Owner only'))
    union all
    select format('The table %s has an extra rule, "%s"', p.polrelid::regclass, p.polname)
    from pg_policy p join pg_class c on c.oid = p.polrelid
    where (c.relnamespace = 'public'::regnamespace and p.polname <> 'Owner only')
      or (p.polrelid = 'storage.objects'::regclass and p.polname <> 'Owner manages media')
    union all
    select format('The rule on the table %s has been changed', p.polrelid::regclass)
    from pg_policy p join pg_class c on c.oid = p.polrelid
    where ((c.relnamespace = 'public'::regnamespace and p.polname = 'Owner only') or (p.polrelid = 'storage.objects'::regclass and p.polname = 'Owner manages media'))
      and (pg_get_expr(p.polqual, p.polrelid), pg_get_expr(p.polwithcheck, p.polrelid), p.polcmd::text, p.polroles::regrole[]::text) is distinct from
          (case p.polname when 'Owner only' then ${OWNER} else ${OWNER_OF_MEDIA} end, case p.polname when 'Owner only' then ${OWNER} else ${OWNER_OF_MEDIA} end, '*', '{authenticated}')
    union all
    select format('Visitors can reach the table %s directly', c.relname)
    from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm') and has_table_privilege('anon', c.oid, 'select, insert, update, delete')
    union all
    select format('Visitors can run the function %s', f.proname)
    from pg_proc f
    where f.pronamespace = 'public'::regnamespace and has_function_privilege('anon', f.oid, 'execute') and not f.proname = any (${[...VISITOR_FUNCTIONS]})
      -- Only the database itself can run these. Supabase adds one to some new projects.
      and f.prorettype not in ('trigger'::regtype, 'event_trigger'::regtype)
    order by 1`;
  return [...changed, ...rows.map(({ what }) => what)];
}

const asVisitor = (url: string, key: string) => (path: string, init: RequestInit = {}) =>
  fetch(`${url}${path}`, { ...init, headers: { apikey: key, "content-type": "application/json", ...init.headers }, signal: AbortSignal.timeout(20_000) });

/**
 * Whether strangers can make an account. They'd get to see nothing with it, but somebody who
 * knows the owner's address could take it before the owner does.
 */
export async function signUpsOpen(url: string, key: string): Promise<boolean> {
  const answer = await asVisitor(url, key)("/auth/v1/settings");
  if (!answer.ok) throw new Error(`it answered ${answer.status}`);
  return ((await answer.json()) as { disable_signup?: boolean }).disable_signup !== true;
}

export const CLOSE_SIGN_UPS = "Strangers can make an account in your Supabase project. Open Authentication > Sign In / Providers there and switch off Allow new users to sign up.";

/** From the outside, with nothing but the public key that every visitor's browser has. */
export async function openDoors(url: string, key: string): Promise<string[]> {
  const ask = asVisitor(url, key);
  const open: string[] = [];
  for (const table of TABLES) if ((await ask(`/rest/v1/${table}?select=*&limit=1`)).ok) open.push(`Anybody can read the table ${table}`);
  for (const name of ["publish_target", "alert_topic", "drill_totals"])
    if ((await ask(`/rest/v1/rpc/${name}`, { method: "POST", body: "{}" })).ok) open.push(`Anybody can run the owner's function ${name}`);
  // The last three are Supabase's own. Requests with your GitHub token wait in net for a moment.
  for (const schema of ["private", "net", "vault", "auth"])
    if ((await ask("/rest/v1/anything?select=*", { headers: { "accept-profile": schema } })).status !== 406) open.push(`The ${schema} schema is exposed through the API. Take it off the list in Supabase, under Settings > Data API`);
  const files = await ask("/storage/v1/object/list/media", { method: "POST", body: JSON.stringify({ prefix: "", limit: 1 }) });
  if (files.ok && ((await files.json()) as unknown[]).length > 0) open.push("Anybody can list the uploads");
  if (await signUpsOpen(url, key)) open.push(CLOSE_SIGN_UPS);
  return open;
}
