import { promises as fs } from "fs";
import path from "path";
import type { Db } from "./schema";
import { defaultDb } from "./seed";

/**
 * Lightweight JSON document store with atomic writes.
 *
 * All writes are funnelled through a single promise queue so concurrent
 * mutations never interleave, and each write goes to a temp file followed
 * by an atomic rename so a crash can never leave a half-written database.
 */

export const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
export const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const DB_FILE = path.join(DATA_DIR, "db.json");

let initPromise: Promise<void> | null = null;
let writeQueue: Promise<unknown> = Promise.resolve();
let tmpCounter = 0;

function ensureInitialized(): Promise<void> {
  // Share a single in-flight initialization so concurrent first reads
  // (e.g. parallel prerendering) don't race on creating the database file.
  initPromise ??= (async () => {
    await fs.mkdir(UPLOADS_DIR, { recursive: true });
    try {
      await fs.access(DB_FILE);
    } catch {
      await atomicWrite(defaultDb());
    }
  })();
  return initPromise;
}

async function atomicWrite(db: Db): Promise<void> {
  const tmp = `${DB_FILE}.${process.pid}.${++tmpCounter}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(db, null, 2), "utf8");
  await fs.rename(tmp, DB_FILE);
}

export async function readDb(): Promise<Db> {
  await ensureInitialized();
  const raw = await fs.readFile(DB_FILE, "utf8");
  const parsed = JSON.parse(raw) as Partial<Db>;
  const defaults = defaultDb();
  // Merge so that new top-level collections added in future versions of the
  // app are backfilled into existing database files.
  return {
    projects: parsed.projects ?? defaults.projects,
    media: parsed.media ?? defaults.media,
    textBlocks: parsed.textBlocks ?? defaults.textBlocks,
    config: { ...defaults.config, ...(parsed.config ?? {}) },
    pages: parsed.pages ?? defaults.pages,
    messages: parsed.messages ?? defaults.messages,
  };
}

/**
 * Apply a mutation to the database. Mutations are serialized: each one reads
 * the latest state, applies the mutator, and persists atomically before the
 * next one runs.
 */
export async function updateDb<T>(mutator: (db: Db) => T | Promise<T>): Promise<T> {
  const task = writeQueue.then(async () => {
    const db = await readDb();
    const result = await mutator(db);
    await atomicWrite(db);
    return result;
  });
  // Keep the queue alive even if this task rejects.
  writeQueue = task.catch(() => undefined);
  return task;
}
