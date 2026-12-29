/**
 * Writes src/generated/content.json, the one snapshot every page is built from.
 *
 * With a database connected, content comes from there and any failure stops the build, so
 * a bad day at the database can never replace the live site with old or empty content.
 * With no database connected, the site is built from content/seed.json.
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { DATABASE_URL, fetchContent, hasDatabase } from "../src/lib/api.ts";
import { publicContent } from "../src/lib/content/public.ts";
import { backupSchema, guestSchema, siteContentSchema, type SiteContent } from "../src/lib/content/schema.ts";
import type { Release } from "../src/lib/release.ts";
import { problems } from "./lib/problems.ts";
import { fail, warn } from "./lib/report.ts";
import { uploads } from "./lib/uploads.ts";

const root = path.resolve(import.meta.dirname, "..");
const mediaDir = path.join(root, "public/media");

async function fromDatabase(): Promise<SiteContent> {
  let raw: unknown;
  for (let attempt = 1; ; attempt++) {
    try {
      raw = await fetchContent({ bodies: true, signal: AbortSignal.timeout(20_000) });
      break;
    } catch (error) {
      if (attempt === 4) throw new Error(`Could not read content from ${DATABASE_URL}: ${(error as Error).message}`);
      await new Promise((resolve) => setTimeout(resolve, 2 ** attempt * 1000));
    }
  }
  const parsed = siteContentSchema.safeParse(withoutOddGuests(raw));
  if (!parsed.success) throw new Error(`Content in the database is not valid:\n${problems(parsed.error)}`);
  return copyMedia(parsed.data);
}

async function fromSeed(): Promise<SiteContent> {
  const parsed = backupSchema.safeParse(JSON.parse(await readFile(path.join(root, "content/seed.json"), "utf8")));
  if (!parsed.success) throw new Error(`content/seed.json is not valid:\n${problems(parsed.error)}`);
  return { version: "seed", ...publicContent(parsed.data, new Date()) };
}

/** Visitors write these themselves. An odd one shouldn't get this far, but it's no reason to stop a deploy. */
function withoutOddGuests(raw: unknown): unknown {
  const { guests, ...rest } = raw as { guests?: unknown };
  if (!Array.isArray(guests)) return raw;
  const fine = guests.filter((guest) => guestSchema.safeParse(guest).success);
  if (fine.length < guests.length) warn(`Left out ${guests.length - fine.length} guest(s) with a name or a message that isn't valid. Hide them in the admin.`);
  return { ...rest, guests: fine };
}

/** Copies uploaded files into the site, so pages keep their images if the database is paused. */
async function copyMedia(content: SiteContent): Promise<SiteContent> {
  const prefix = `${DATABASE_URL}/storage/v1/object/public/media/`;
  const json = JSON.stringify(content);
  const pattern = uploads(prefix);
  const copied = new Set<string>();

  for (const file of new Set([...json.matchAll(pattern)].map((match) => match[1]!))) {
    const target = path.join(mediaDir, file);
    const response = await fetch(prefix + file, { signal: AbortSignal.timeout(60_000) });
    if (!response.ok) {
      console.warn(`  missing in storage, left as a link: ${file}`);
      continue;
    }
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, Buffer.from(await response.arrayBuffer()));
    copied.add(file);
  }
  if (copied.size) console.log(`  copied ${copied.size} media file(s)`);
  return JSON.parse(json.replace(pattern, (address, file: string) => (copied.has(file) ? `/media/${file}` : address))) as SiteContent;
}

async function write() {
  // Taken before the content is read, so an edit made meanwhile counts as newer than this build.
  const built_at = new Date().toISOString();
  await rm(mediaDir, { recursive: true, force: true });
  const content = hasDatabase ? await fromDatabase() : await fromSeed();
  await mkdir(path.join(root, "src/generated"), { recursive: true });
  await writeFile(path.join(root, "src/generated/content.json"), JSON.stringify(content));

  const release: Release = {
    built_at,
    commit: process.env.GITHUB_SHA ?? "",
    content_version: content.version,
    repository: process.env.GITHUB_REPOSITORY ?? "",
  };
  await writeFile(path.join(root, "src/generated/release.json"), JSON.stringify(release));

  console.log(
    `Content ${content.version} from ${hasDatabase ? "the database" : "content/seed.json"}: ` +
      `${content.projects.length} projects, ${content.certifications.length} certifications, ` +
      `${content.posts.length} posts, ${content.pages.length} pages`,
  );
}

await write().catch((error: Error) => fail(error.message));
