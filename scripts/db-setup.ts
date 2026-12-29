/**
 * Runs in the pipeline after the migrations, and is safe to repeat:
 *   1. fills an empty database from content/seed.json
 *   2. records whose account owns the site, from ADMIN_EMAIL
 *   3. makes sure nobody loosened the access rules by hand
 *
 * Logs of a public repository are public, so nothing here prints content or an address.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";
import { backupSchema } from "../src/lib/content/schema.ts";
import { looseRules } from "./lib/locks.ts";
import { problems } from "./lib/problems.ts";
import { fail, warn } from "./lib/report.ts";
import { isLocal, trusted } from "./lib/server.ts";

const address = process.env.SUPABASE_DB_URL ?? "";
const owner = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();

if (!URL.canParse(address)) throw new Error("SUPABASE_DB_URL is missing or isn't a connection string.");
const sql = postgres(address, { max: 1, prepare: false, ssl: isLocal(address) ? false : { ca: trusted() }, connect_timeout: 20 });

try {
  const [{ filled }] = await sql<[{ filled: boolean }]>`select exists (select 1 from public.settings) as filled`;
  if (filled) {
    console.log("The database already has content, so it was left alone");
  } else {
    const seed = backupSchema.safeParse(JSON.parse(await readFile(path.resolve(import.meta.dirname, "../content/seed.json"), "utf8")));
    if (!seed.success) throw new Error(`content/seed.json is not valid:\n${problems(seed.error)}`);
    await sql`select public.import_content(${sql.json(seed.data)})`;
    console.log("Filled the empty database from content/seed.json");
  }

  if (!owner) {
    await sql`delete from private.admins`;
    warn("ADMIN_EMAIL isn't set, so nobody can use the admin.");
  } else {
    await sql.begin(async (tx) => {
      await tx`delete from private.admins where email <> ${owner}`;
      await tx`insert into private.admins (email) values (${owner}) on conflict do nothing`;
    });
    const [account] = await sql<{ confirmed: boolean }[]>`
      select email_confirmed_at is not null as confirmed from auth.users where lower(email) = ${owner}`;
    if (!account) warn("ADMIN_EMAIL has no account yet. Add one in Supabase under Authentication > Users, with Auto Confirm on.");
    else if (!account.confirmed) warn("The ADMIN_EMAIL account isn't confirmed yet, so it can't use the admin.");
    else console.log("The owner's account is ready");
  }

  const loose = await looseRules(sql);
  for (const what of loose) fail(`${what}. Undo that in the Supabase dashboard. If you meant it, say so in scripts/lib/locks.ts.`);
  if (loose.length === 0) console.log("Every access rule is as it should be");
} catch (error) {
  fail(`The database couldn't be set up: ${(error as Error).message}`);
} finally {
  await sql.end({ timeout: 5 });
}
