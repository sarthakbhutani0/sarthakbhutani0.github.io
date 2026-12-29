/** The local Supabase the tests run against. Never a hosted one: the address comes from the CLI. */
import { execFileSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { FORMAT } from "../src/lib/content/schema.ts";
import { LOCAL_OWNER, type LocalDatabase } from "../scripts/local-db.ts";

export const status = JSON.parse(
  execFileSync("npx", ["supabase", "status", "--output", "json"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: "1" },
  }),
) as LocalDatabase;

export const sql = postgres(status.DB_URL, { max: 2, onnotice: () => {} });

export const CONTENT = [
  "settings", "experience", "projects", "certifications", "skill_groups", "education", "posts", "pages", "drills", "resources", "questions", "guests",
] as const;

/** Notes down what's in the local database. Tests overwrite it, and call this at the end to put it back. */
export async function remember(): Promise<() => Promise<unknown>> {
  const rows = async (table: string) => (await sql`select to_jsonb(t) as row from public.${sql(table)} t`).map(({ row }) => row);
  const settings = Object.fromEntries((await rows("settings")).map((row) => [row.key, row.value]));
  const lists = await Promise.all(CONTENT.slice(1).map(async (table) => [table, await rows(table)]));
  const content = { format: FORMAT, settings, ...Object.fromEntries(lists) };
  return async () => Object.keys(settings).length > 0 && sql`select public.import_content(${sql.json(content)})`;
}

const options = { auth: { persistSession: false, autoRefreshToken: false } };
export const visitor = createClient(status.API_URL, status.PUBLISHABLE_KEY, options);
const service = createClient(status.API_URL, status.SECRET_KEY, options);

/** Makes a fresh, confirmed account and returns a client signed in to it. */
export async function account(email: string): Promise<SupabaseClient> {
  await sql`delete from auth.users where email = ${email}`;
  const made = await service.auth.admin.createUser({ email, password: LOCAL_OWNER.password, email_confirm: true });
  if (made.error) throw made.error;
  const client = createClient(status.API_URL, status.PUBLISHABLE_KEY, options);
  const signedIn = await client.auth.signInWithPassword({ email, password: LOCAL_OWNER.password });
  if (signedIn.error) throw signedIn.error;
  return client;
}

/** The six digits an authenticator app would show now. */
export function totp(secret: string, at = Date.now()): string {
  const bits = [...secret.replace(/=+$/, "")].map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const hash = createHmac("sha1", key).update(counter).digest();
  const code = (hash.readUInt32BE(hash.at(-1)! & 15) & 0x7fffffff) % 1_000_000;
  return String(code).padStart(6, "0");
}
