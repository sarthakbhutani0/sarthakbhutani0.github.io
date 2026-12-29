/**
 * Reads the repository's settings and says, in plain words, what is missing or mixed up.
 * Values are never repeated back, because the logs of a public repository are public.
 */
export interface Findings {
  /** Each one stops the deploy. */
  errors: string[];
  /** Whether there is a database to update. */
  database: boolean;
}

const VARIABLES = "Settings > Secrets and variables > Actions > Variables";
const SECRETS = "Settings > Environments > github-pages";

export function checkSettings(env: Record<string, string | undefined>): Findings {
  const read = (name: string) => (env[name] ?? "").trim();
  const url = read("NEXT_PUBLIC_SUPABASE_URL");
  const key = read("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  const connection = read("SUPABASE_DB_URL");
  const owner = read("ADMIN_EMAIL");

  // Nothing set is fine: the site is built from content/seed.json. Half set never is.
  if (!url && !key && !connection) return { errors: [], database: false };

  const errors = [
    url ? wrongUrl(url) : `NEXT_PUBLIC_SUPABASE_URL is missing. Add it under ${VARIABLES}.`,
    key ? wrongKey(key) : `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is missing. Add it under ${VARIABLES}.`,
    connection
      ? wrongConnection(connection)
      : `SUPABASE_DB_URL is missing, so the database's tables can't be created or updated. Add it under ${SECRETS}.`,
    owner && !/^[^\s@]+@[^\s@]+$/.test(owner) ? "ADMIN_EMAIL isn't an email address." : null,
  ].filter((error) => error !== null);

  if (!errors.length && project(url) && projectOfConnection(connection) && project(url) !== projectOfConnection(connection)) {
    errors.push("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_DB_URL belong to two different Supabase projects.");
  }
  return { errors, database: errors.length === 0 };
}

const parse = (address: string) => (URL.canParse(address) ? new URL(address) : null);

/** The project's id, from https://<id>.supabase.co */
const project = (url: string) => parse(url)?.hostname.match(/^([a-z0-9]+)\.supabase\.co$/)?.[1];

/** The project's id, from the user name of a pooler connection: postgres.<id> */
const projectOfConnection = (connection: string) => parse(connection)?.username.match(/^postgres\.([a-z0-9]+)$/)?.[1];

function wrongUrl(url: string): string | null {
  const address = parse(url);
  if (address?.hostname === "supabase.com") {
    return "NEXT_PUBLIC_SUPABASE_URL is a dashboard address. Use the project's own URL, which ends in .supabase.co.";
  }
  if (address?.protocol !== "https:" || address.pathname !== "/" || address.search) {
    return "NEXT_PUBLIC_SUPABASE_URL should look like https://abcdefghijkl.supabase.co, with nothing after it.";
  }
  return null;
}

function wrongKey(key: string): string | null {
  if (key.startsWith("sb_publishable_") || role(key) === "anon") return null;
  if (key.startsWith("sb_secret_") || role(key) === "service_role") {
    return (
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY holds the secret key, which would give every visitor full control of the database. " +
      "Put the publishable key there, then replace the secret key in Supabase, because this log may be public."
    );
  }
  return "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY isn't a publishable key. It should start with sb_publishable_.";
}

/** Supabase's older keys are tokens that say which role they stand for. */
function role(key: string): string | undefined {
  try {
    return JSON.parse(Buffer.from(key.split(".")[1] ?? "", "base64url").toString("utf8")).role;
  } catch {
    return undefined;
  }
}

function wrongConnection(connection: string): string | null {
  if (/\[.*\]/.test(connection)) {
    return "SUPABASE_DB_URL still has a placeholder in square brackets. Replace it, brackets included, with the database password.";
  }
  const address = parse(connection);
  if (!address || !/^postgres(ql)?:$/.test(address.protocol) || !address.username || !address.password || !address.hostname.includes(".")) {
    return (
      "SUPABASE_DB_URL isn't a complete connection string. Copy it again from Connect > Session pooler in Supabase. " +
      "If the database password has symbols in it, reset it to letters and numbers first."
    );
  }
  if (/^db\.[a-z0-9]+\.supabase\.co$/.test(address.hostname)) {
    return "SUPABASE_DB_URL is the direct connection, which GitHub's machines can't reach. Copy the one called Session pooler.";
  }
  if (address.port === "6543") {
    return "SUPABASE_DB_URL is the transaction pooler, which can't run the updates. Copy the one called Session pooler.";
  }
  return null;
}
