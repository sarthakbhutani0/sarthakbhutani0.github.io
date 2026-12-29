/**
 * What every browser test starts from: the starter content, with most of its drafts published.
 * The real site may begin without a single post, and the pages for posts need testing all the same.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { backupSchema, type Backup } from "../../src/lib/content/schema.ts";

/** This many stay drafts. */
const UNREAD = 3;

const starter = backupSchema.parse(JSON.parse(readFileSync(path.resolve(import.meta.dirname, "../../content/seed.json"), "utf8")));

export const seed: Backup = {
  ...starter,
  posts: starter.posts.map((post, i, all) => (i < all.length - UNREAD ? { ...post, status: "published", published_at: new Date(Date.UTC(2026, 11, 28, 9, -i)).toISOString() } : { ...post, status: "draft", published_at: null })),
};
