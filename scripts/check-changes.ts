/**
 * Runs on a schedule. Says whether the database holds something newer than the live site, so
 * the workflow can rebuild it. Visitors already see edits as soon as they are saved. The
 * rebuild is what puts them in front of search engines, link previews and the PDF.
 */
import { ApiError, fetchVersion } from "../src/lib/api.ts";
import type { Release } from "../src/lib/release.ts";
import { failuresSince, pagesSite, siteAddress } from "./lib/github.ts";
import { fail, output } from "./lib/report.ts";

/** GitHub emails the owner about every failed run, so after one, stay quiet for a while. */
const QUIET_HOURS = 6;

async function changed(): Promise<boolean> {
  if (process.env.GITHUB_EVENT_NAME === "schedule" && (await failuresSince("watch.yml", new Date(Date.now() - QUIET_HOURS * 3_600_000)))) {
    console.log(`A run failed in the last ${QUIET_HOURS} hours, so this one does nothing`);
    return false;
  }

  const pages = await pagesSite();
  const response = pages && (await fetch(`${siteAddress(pages).url}/build.json?check=${Date.now()}`, { signal: AbortSignal.timeout(20_000) }));
  if (!response?.ok) {
    console.log("There is no live site to compare with yet. Run the Deploy workflow first.");
    return false;
  }
  const live = (await response.json()) as Release;

  let version: string;
  try {
    version = await fetchVersion(AbortSignal.timeout(20_000));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      console.log("The database hasn't been set up yet. Run the Deploy workflow first.");
    } else {
      const reason = error instanceof ApiError ? `it answered ${error.status}` : "nothing answered";
      fail(`The database can't be reached: ${reason}. Supabase pauses a free project after a quiet week. Open yours at supabase.com and press Resume project. The site itself is still up.`);
    }
    return false;
  }
  const same = version === live.content_version;
  console.log(same ? `Nothing has changed since the build from ${live.built_at}` : "The content has changed, so the site will be rebuilt");
  return !same;
}

output("changed", String(await changed()));
