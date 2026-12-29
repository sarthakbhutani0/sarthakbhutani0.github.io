/**
 * Starts a complete copy of the database on this machine, in Docker, and points the site
 * at it. Afterwards `npm run dev` has a working admin at http://localhost:3000/admin/
 */
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";

export const LOCAL_OWNER = { email: "owner@example.com", password: "local-only-password" };

const root = path.resolve(import.meta.dirname, "..");
const env = { ...process.env, SUPABASE_TELEMETRY_DISABLED: "1" };
const supabase = (...args: string[]) =>
  execFileSync("npx", ["supabase", ...args], { cwd: root, env, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

export interface LocalDatabase {
  API_URL: string;
  DB_URL: string;
  PUBLISHABLE_KEY: string;
  SECRET_KEY: string;
}

export async function startLocalDatabase(): Promise<LocalDatabase> {
  try {
    supabase("start", "-x", "studio,postgres-meta,imgproxy,vector,supavisor,logflare");
  } catch {
    throw new Error("Supabase couldn't start. Is Docker running? For details, run: npx supabase start");
  }
  const status = JSON.parse(supabase("status", "--output", "json")) as LocalDatabase;

  // 422 means the account is already there from last time.
  const made = await fetch(`${status.API_URL}/auth/v1/admin/users`, {
    method: "POST",
    headers: { apikey: status.SECRET_KEY, "content-type": "application/json" },
    body: JSON.stringify({ ...LOCAL_OWNER, email_confirm: true }),
  });
  if (!made.ok && made.status !== 422) throw new Error(`Could not create the local account: ${await made.text()}`);

  execFileSync(process.execPath, ["scripts/db-setup.ts"], {
    cwd: root,
    env: { ...env, SUPABASE_DB_URL: status.DB_URL, ADMIN_EMAIL: LOCAL_OWNER.email },
    stdio: "inherit",
  });
  return status;
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const status = await startLocalDatabase();
  const file = path.join(root, ".env.local");
  if (existsSync(file)) {
    console.log(".env.local already exists, so it was left alone. It needs these two lines:");
    console.log(`NEXT_PUBLIC_SUPABASE_URL=${status.API_URL}\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${status.PUBLISHABLE_KEY}`);
  } else {
    writeFileSync(file, `NEXT_PUBLIC_SUPABASE_URL=${status.API_URL}\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${status.PUBLISHABLE_KEY}\n`);
  }
  console.log(`
Ready. Start the site with: npm run dev
Admin:    http://localhost:3000/admin/
Email:    ${LOCAL_OWNER.email}
Password: ${LOCAL_OWNER.password}
Stop the database with: npx supabase stop`);
}
