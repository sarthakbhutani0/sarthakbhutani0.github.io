/**
 * Checks the live site after a deploy: GitHub is handing out the new build, every page
 * answers, the main ones work in a real browser, and the database turns strangers away.
 * Also handy by hand:
 *   SITE_URL=https://example.com node scripts/check-live.ts
 */
import type { Release } from "../src/lib/release.ts";
import { DATABASE_KEY, DATABASE_URL, hasDatabase } from "../src/lib/api.ts";
import { LABS } from "../src/lib/labs.ts";
import { UPTIME_PHRASE } from "../src/lib/site.ts";
import { openBrowser } from "./lib/browser.ts";
import { openDoors } from "./lib/locks.ts";
import { fail, summarise } from "./lib/report.ts";
import { readSitemap } from "./lib/sitemap.ts";

const site = (process.env.SITE_URL ?? "").replace(/\/+$/, "");
const wanted = process.env.BUILT_AT ?? "";
/** GitHub says a new version can take ten minutes to appear. */
const patience = Number(process.env.WAIT_SECONDS || 600) * 1000;
if (!URL.canParse(site)) throw new Error("SITE_URL is missing");

/** A different address every time, because GitHub's servers may keep a copy for ten minutes. */
const get = (address: string) =>
  fetch(`${address}?check=${Date.now()}`, { redirect: "manual", signal: AbortSignal.timeout(20_000) });

/** Waits for the build that was just deployed. Without BUILT_AT, any build will do. */
async function liveBuild(): Promise<Release> {
  const deadline = Date.now() + patience;
  for (let last = ""; ; ) {
    try {
      const response = await get(`${site}/build.json`);
      const release = response.ok ? ((await response.json()) as Release) : null;
      if (release && (!wanted || release.built_at === wanted)) return release;
      last = release ? `it still has the build from ${release.built_at}` : `build.json answered ${response.status}`;
    } catch (error) {
      last = (error as Error).message;
    }
    if (Date.now() > deadline) throw new Error(`The new build isn't live after ${patience / 1000} seconds: ${last}`);
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
}

async function checkAddresses(): Promise<string[]> {
  const pages = readSitemap(await (await get(`${site}/sitemap.xml`)).text()).map(({ url }) => url);
  if (!pages.length) fail("The sitemap is empty");
  for (const page of pages) if (!page.startsWith(`${site}/`)) fail(`The sitemap points to another site: ${page}`);

  const html = new Set([...pages, `${site}/blog/`, `${site}/admin/`]);
  const expected: [address: string, status: number, type: string][] = [
    ...[...html].map((page): [string, number, string] => [page, 200, "text/html"]),
    [`${site}/resume.pdf`, 200, "application/pdf"],
    [`${site}/og/home.png`, 200, "image/png"],
    [`${site}/feed.xml`, 200, "xml"],
    [`${site}/robots.txt`, 200, "text/plain"],
    [`${site}/search.json`, 200, "json"],
    [`${site}/stills/all-day.webp`, 200, "image/webp"],
    [`${site}/stills/all-day-small.webp`, 200, "image/webp"],
    [`${site}/no-such-page/`, 404, "text/html"],
  ];
  for (const [address, status, type] of expected) {
    const response = await get(address);
    const found = response.headers.get("content-type") ?? "nothing";
    if (response.status !== status) fail(`${address} answered ${response.status}, not ${status}`);
    else if (!found.includes(type)) fail(`${address} is ${found}, not ${type}`);
    else if (type === "text/html" && !(await response.text()).includes(UPTIME_PHRASE)) fail(`${address} isn't one of this site's pages`);
  }
  return pages;
}

/** One page of each kind, watching for anything the browser complains about. */
async function checkInBrowser(pages: string[]) {
  const first = (folder: string) => pages.find((page) => page.startsWith(`${site}/${folder}/`) && page !== `${site}/${folder}/`);
  const visits = [
    `${site}/`, `${site}/resume/`, `${site}/blog/`, first("blog"), first("projects"), first("skills"),
    first("labs/on-call"), ...LABS.map((lab) => `${site}/labs/${lab.slug}/`), `${site}/admin/`,
  ].filter((page) => page !== undefined);

  const browser = await openBrowser();
  try {
    for (const address of visits) {
      const page = await browser.newPage();
      const complaints = new Set<string>();
      let databaseAnswered = false;
      // Files that didn't load are named further down.
      page.on("console", (message) => message.type() === "error" && !/^Failed to load resource/.test(message.text()) && complaints.add(message.text()));
      page.on("pageerror", (error) => complaints.add(error.message));
      page.on("response", (response) => {
        if (response.status() >= 400) complaints.add(`${response.url().split("?")[0]} answered ${response.status()}`);
        else if (hasDatabase && response.url() === `${DATABASE_URL}/rest/v1/rpc/site_version`) databaseAnswered = true;
      });
      await page.goto(address, { waitUntil: "networkidle" });
      if (!(await page.locator("h1").first().isVisible())) complaints.add("there is no heading");
      if (hasDatabase && address === `${site}/` && !databaseAnswered) complaints.add("the database didn't answer");
      for (const complaint of complaints) fail(`${address} in a browser: ${complaint}`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
  return visits.length;
}

async function checkLocks() {
  for (const door of await openDoors(DATABASE_URL, DATABASE_KEY)) fail(door);
}

try {
  const release = await liveBuild();
  const pages = await checkAddresses();
  const visited = await checkInBrowser(pages);
  if (hasDatabase) await checkLocks();
  if (!process.exitCode) {
    summarise(
      `### The site is live\n\n<${site}/>\n\n` +
        `${pages.length} pages answered and ${visited} were opened in Chrome without errors. ${hasDatabase ? "The database turned a stranger away at every door. " : ""}` +
        `Content comes from ${release.content_version === "seed" ? "`content/seed.json`" : "the database"}.`,
    );
  }
} catch (error) {
  fail((error as Error).message);
}
if (process.exitCode) summarise(`### The site was deployed, but something is wrong\n\n<${site}/>\n\nThe errors are listed above.`);
