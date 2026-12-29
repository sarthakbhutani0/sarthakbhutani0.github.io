/**
 * Runs after the build, on the finished files in out/. It opens the site in Chrome and
 *   1. photographs the 3D scene, for visitors whose browser can't run it
 *   2. prints the résumé page to resume.pdf
 *   3. draws one share image per page
 * Then it removes the pages that only existed for that, and locks every other page down
 * with a content security policy.
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Browser, Page } from "@playwright/test";
import { DENSITY } from "../src/components/cluster/sizes.ts";
import { searchKey } from "../src/lib/search-key.ts";
import { openBrowser } from "./lib/browser.ts";
import { belongs } from "./lib/inline.ts";
import { servePages } from "./lib/pages-server.ts";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "out");
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");
const database = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "") ?? "";

/** The scene, whole and one server at a time, by day and by night. */
async function takeStills(page: Page, site: string) {
  await page.goto(`${site}/stills/`, { waitUntil: "load" });
  await page.waitForFunction(() => window.studio, undefined, { timeout: 60_000 });
  await mkdir(path.join(out, "stills"), { recursive: true });
  const names = await page.evaluate(() => window.studio!.stills.map((still) => still.name));
  for (const name of names) {
    for (const look of ["day", "night"] as const) {
      const pictures = await page.evaluate(([name, look]) => window.studio!.take(name, look), [name, look] as const);
      for (const [file, picture] of [[`${name}-${look}`, pictures.full], [`${name}-${look}-small`, pictures.small]]) {
        if (!picture) continue;
        const bytes = Buffer.from(picture.replace(/^data:image\/webp;base64,/, ""), "base64");
        if (bytes.length < 5000) throw new Error(`The picture ${file} came out empty`);
        await writeFile(path.join(out, "stills", `${file}.webp`), bytes);
      }
    }
  }
  console.log(`Photographed the rack ${names.length * 2} times`);
}

async function printResume(page: Page, site: string) {
  await page.goto(`${site}/resume/`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: path.join(out, "resume.pdf"), preferCSSPageSize: true, tagged: true, outline: true });
}

async function drawCards(page: Page, site: string) {
  await mkdir(path.join(out, "og"), { recursive: true });
  await page.goto(`${site}/card/`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  const names = JSON.parse((await page.locator("[data-names]").getAttribute("data-names"))!) as string[];
  for (const name of names) {
    await page.evaluate((hash) => void (location.hash = hash), name);
    const card = page.locator(`[data-name="${name}"]`);
    await card.waitFor();
    await page.evaluate(() => Promise.all([...document.images].map((image) => image.decode())));
    await card.screenshot({ path: path.join(out, "og", `${name}.png`) });
  }
  console.log(`Printed resume.pdf and drew ${names.length} share images`);
}

async function takePictures(browser: Browser) {
  const port = 4300 + (process.pid % 500);
  const server = await servePages(out, port, basePath);
  const site = `http://localhost:${port}${basePath}`;
  try {
    const open = async (options: { deviceScaleFactor: number }) => {
      const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, colorScheme: "light", reducedMotion: "reduce", ...options });
      page.on("pageerror", (error) => console.error(`  ${page.url()}: ${error.message}`));
      // Use what was built. Asking the database again could print something newer than the page.
      if (database) await page.route(`${database}/**`, (route) => route.abort());
      return page;
    };
    await takeStills(await open({ deviceScaleFactor: DENSITY }), site);
    const page = await open({ deviceScaleFactor: 1 });
    await printResume(page, site);
    await drawCards(page, site);
  } finally {
    server.close();
  }
}

async function* htmlFiles(folder: string): AsyncGenerator<string> {
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) yield* htmlFiles(full);
    else if (entry.name.endsWith(".html")) yield full;
  }
}

/** Every script that's written into a page. The browser says what counts as one, because it's the one that would run it. */
const scriptsIn = (page: Page, html: string) =>
  page.evaluate(
    (text) =>
      [...new DOMParser().parseFromString(text, "text/html").querySelectorAll("script")]
        .filter((script) => !script.hasAttribute("src") && !/^application\/(ld\+)?json$/.test(script.type))
        .map((script) => script.textContent),
    html,
  );

/**
 * GitHub Pages can't send security headers, so the policy goes in a meta tag. Next.js puts
 * its data in inline scripts; each one is allowed by its hash and nothing else can run.
 */
async function addPolicies(page: Page) {
  let count = 0;
  for await (const file of htmlFiles(out)) {
    const html = await readFile(file, "utf8");
    const hashes = new Set<string>();
    for (const code of await scriptsIn(page, html)) {
      if (!belongs(code)) {
        throw new Error(
          `${path.relative(root, file)} has a script in it that doesn't belong there: ${code.slice(0, 90)}\n` +
            "If it came with a new version of Next.js, add its shape to scripts/lib/inline.ts. If not, some text got past the cleaning in src/lib/markdown.ts.",
        );
      }
      hashes.add(`'sha256-${createHash("sha256").update(code).digest("base64")}'`);
    }
    const policy = [
      "default-src 'self'",
      `script-src 'self' ${[...hashes].join(" ")}`,
      "style-src 'self' 'unsafe-inline'",
      `img-src 'self' https: data: blob: ${database}`.trim(),
      `connect-src 'self' ${database}`.trim(),
      "worker-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; ");
    const tag = `<meta http-equiv="Content-Security-Policy" content="${policy}"/>`;
    if (!html.includes("<head>")) throw new Error(`No <head> in ${file}`);
    await writeFile(file, html.replace("<head>", `<head>${tag}`));
    count++;
  }
  console.log(`Added a content security policy to ${count} pages`);
}

/** Takes out the pages that only existed for the pictures. */
async function tidy() {
  const stillsPage = (await readdir(path.join(out, "stills"))).filter((name) => !name.endsWith(".webp")).map((name) => `stills/${name}`);
  const leftovers = ["card", ...stillsPage, "_none", "blog/_none", "projects/_none", "labs/on-call/_none"];
  await Promise.all(leftovers.map((name) => rm(path.join(out, name), { recursive: true, force: true })));
  if (siteUrl) {
    // Proves to Bing and friends that whoever announces a new page owns the site. See scripts/announce.ts.
    const key = await searchKey(siteUrl);
    await writeFile(path.join(out, `${key}.txt`), key);
  }
}

if (!existsSync(out)) throw new Error("out/ is missing. Run the build first.");
const browser = await openBrowser({ webgl: true });
try {
  await takePictures(browser);
  await tidy();
  await addPolicies(await browser.newPage());
} finally {
  await browser.close();
}
