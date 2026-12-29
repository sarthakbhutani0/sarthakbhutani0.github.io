/**
 * Tells Bing and the other search engines behind IndexNow which pages are new or changed, so
 * they don't find out weeks later. Google isn't one of them: it reads the sitemap when it
 * likes. Trouble here is only a warning, because by now the site is live.
 */
import { searchKey } from "../src/lib/search-key.ts";
import { summarise, warn } from "./lib/report.ts";
import { changedSince, readSitemap } from "./lib/sitemap.ts";

const site = (process.env.SITE_URL ?? "").replace(/\/+$/, "");
const service = process.env.INDEXNOW_URL ?? "https://api.indexnow.org/indexnow";
if (!URL.canParse(site)) throw new Error("SITE_URL is missing");

async function read(address: string) {
  const response = await fetch(`${address}?check=${Date.now()}`, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`${address} answered ${response.status}`);
  return response.text();
}

async function announce() {
  const { host, pathname } = new URL(site);
  const closed = `Disallow: ${pathname.replace(/\/*$/, "/")}`;
  if ((await read(`${site}/robots.txt`)).split(/\r?\n/).includes(closed)) {
    return summarise("**Search engines:** not told, because the site asks them to stay away.");
  }

  const pages = changedSince(readSitemap(await read(`${site}/sitemap.xml`)), process.env.PREVIOUS_BUILD ?? "");
  if (pages.length === 0) return summarise("**Search engines:** nothing to tell them, because no page has new words.");

  // The key is a file on the site. Showing the same one here proves this comes from its owner.
  const key = await searchKey(site);
  const response = await fetch(service, {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host, key, keyLocation: `${site}/${key}.txt`, urlList: pages }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`the service answered ${response.status}`);
  summarise(`**Search engines:** told about ${pages.length} new or changed ${pages.length === 1 ? "page" : "pages"}.`);
}

await announce().catch((error: Error) => warn(`Search engines weren't told about the changes, because ${error.message}.`));
