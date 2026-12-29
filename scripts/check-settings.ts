/**
 * The pipeline's first step. Finds every missing or mixed-up setting at once, before
 * anything is touched, and tells the later jobs where the site will live and whether this
 * code still has to be tested.
 */
import type { Release } from "../src/lib/release.ts";
import { onlyForMain, pagesSite, siteAddress, type PagesSite } from "./lib/github.ts";
import { CLOSE_SIGN_UPS, signUpsOpen } from "./lib/locks.ts";
import { fail, output, summarise, warn } from "./lib/report.ts";
import { introduction, isLocal } from "./lib/server.ts";
import { checkSettings } from "./lib/settings.ts";

const { errors, database } = checkSettings(process.env);

/** What only the servers themselves can tell. Only asked once the settings make sense. */
async function askAround() {
  const api = process.env.NEXT_PUBLIC_SUPABASE_URL!.trim().replace(/\/+$/, "");
  try {
    if (await signUpsOpen(api, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!.trim())) errors.push(CLOSE_SIGN_UPS);
  } catch (error) {
    errors.push(
      `Your Supabase project can't be reached: ${(error as Error).message}. A free one is paused after a quiet week. Open it at supabase.com and press Resume project.`,
    );
  }

  const connection = process.env.SUPABASE_DB_URL!.trim();
  const server = isLocal(connection) ? { proven: true as const } : await introduction(connection);
  if (!server.proven && server.answered) {
    errors.push(
      `The server in SUPABASE_DB_URL couldn't prove that it's Supabase's (${server.reason}), so the password wasn't sent. Copy the address again from Connect > Session pooler. ` +
        "If it's the right one, Supabase has a new certificate: download it under Database > Settings > SSL Configuration and add it to supabase/certificates.pem.",
    );
  } else if (!server.proven) {
    errors.push(`The server in SUPABASE_DB_URL can't be reached (${server.reason}). Copy the address again from Connect > Session pooler in Supabase.`);
  }

  try {
    if (!(await onlyForMain("github-pages"))) {
      errors.push(
        "Every branch of this repository can use the secrets in the github-pages environment. Open Settings > Environments > github-pages, set Deployment branches and tags to Selected branches and tags, and make main the only one in the list.",
      );
    }
  } catch (error) {
    warn(`Couldn't find out which branches can use the github-pages environment: ${(error as Error).message}. It should only be main.`);
  }
}
if (database) await askAround();

let pages: PagesSite | null = null;
try {
  pages = await pagesSite();
  if (!pages) {
    errors.unshift(
      "GitHub Pages is off. Open Settings > Pages and set Source to GitHub Actions. On a free GitHub account the repository has to be public first.",
    );
  } else if (pages.build_type !== "workflow") {
    errors.unshift("GitHub Pages is set to deploy from a branch. Open Settings > Pages and set Source to GitHub Actions.");
  }
} catch (error) {
  errors.unshift(`Couldn't find out whether GitHub Pages is on: ${(error as Error).message}.`);
}

/** What's online now. Null before the first deploy. */
async function liveBuild(site: string): Promise<Release | null> {
  try {
    const response = await fetch(`${site}/build.json?check=${Date.now()}`, { signal: AbortSignal.timeout(20_000) });
    return response.ok ? ((await response.json()) as Release) : null;
  } catch {
    return null;
  }
}

if (errors.length || !pages) {
  errors.forEach(fail);
  summarise(
    `### Nothing was deployed\n\n${errors.map((error) => `- ${error}`).join("\n")}\n\n` +
      "After fixing this, open the Deploy workflow and choose Run workflow.",
  );
} else {
  const { url, basePath } = siteAddress(pages);
  const live = await liveBuild(url);
  output("site_url", url);
  output("base_path", basePath);
  output("database", String(database));
  // To tell search engines later what's new.
  output("previous_build", live?.built_at ?? "");
  // Code only gets online by passing the tests, so what's online doesn't need them again.
  output("tested", String(Boolean(live?.commit) && live!.commit === process.env.GITHUB_SHA));
  if (!database) {
    summarise(
      "### No database yet\n\nThe site is built from `content/seed.json` and the admin is off. " +
        "To turn it on, follow “Connect the database” in the README.",
    );
  }
}
