import { unstable_cache, revalidateTag, revalidatePath } from "next/cache";
import { promises as fs } from "fs";
import path from "path";
import { readDb, updateDb, UPLOADS_DIR } from "./db";
import { slugify, uid } from "./utils";
import type {
  ContactInput,
  CustomPage,
  CustomPageInput,
  ContactMessage,
  Db,
  MediaAsset,
  Project,
  ProjectInput,
  SiteConfig,
  TextBlock,
} from "./schema";

/**
 * Read paths are wrapped in `unstable_cache` with tags. Every mutation calls
 * `revalidate()` for the tags it touches, which busts the data cache AND the
 * full-route cache for the public site — so changes made in the admin
 * dashboard are visible on the very next request.
 */

export const TAGS = {
  projects: "projects",
  media: "media",
  content: "content",
  config: "config",
  pages: "pages",
  messages: "messages",
} as const;

function revalidate(...tags: string[]) {
  for (const tag of tags) revalidateTag(tag);
  revalidatePath("/", "layout");
}

const bySortOrder = (a: { sortOrder: number }, b: { sortOrder: number }) =>
  a.sortOrder - b.sortOrder;

/* ------------------------------------------------------------------ */
/* Cached reads                                                        */
/* ------------------------------------------------------------------ */

export const getSiteConfig = unstable_cache(
  async (): Promise<SiteConfig> => (await readDb()).config,
  ["site-config"],
  { tags: [TAGS.config] }
);

export const getPublishedProjects = unstable_cache(
  async (): Promise<Project[]> =>
    (await readDb()).projects.filter((p) => p.published).sort(bySortOrder),
  ["projects-published"],
  { tags: [TAGS.projects] }
);

export const getAllProjects = unstable_cache(
  async (): Promise<Project[]> => (await readDb()).projects.sort(bySortOrder),
  ["projects-all"],
  { tags: [TAGS.projects] }
);

export const getMedia = unstable_cache(
  async (): Promise<MediaAsset[]> => (await readDb()).media.sort(bySortOrder),
  ["media-all"],
  { tags: [TAGS.media] }
);

export const getTextBlocks = unstable_cache(
  async (): Promise<Record<string, TextBlock>> => {
    const blocks = (await readDb()).textBlocks;
    return Object.fromEntries(blocks.map((b) => [b.key, b]));
  },
  ["text-blocks"],
  { tags: [TAGS.content] }
);

export const getPages = unstable_cache(
  async (): Promise<CustomPage[]> => (await readDb()).pages,
  ["pages-all"],
  { tags: [TAGS.pages] }
);

export async function getEnabledPages(): Promise<CustomPage[]> {
  return (await getPages()).filter((p) => p.enabled);
}

export async function getPageBySlug(slug: string): Promise<CustomPage | undefined> {
  return (await getPages()).find((p) => p.slug === slug);
}

// Messages are admin-only and change often; read straight from the store.
export async function getMessages(): Promise<ContactMessage[]> {
  return (await readDb()).messages
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/* ------------------------------------------------------------------ */
/* Projects                                                            */
/* ------------------------------------------------------------------ */

function uniqueSlug(base: string, taken: Set<string>): string {
  let slug = base || "untitled";
  let i = 2;
  while (taken.has(slug)) slug = `${base}-${i++}`;
  return slug;
}

export async function createProject(input: ProjectInput): Promise<Project> {
  const project = await updateDb<Project>((db) => {
    const taken = new Set(db.projects.map((p) => p.slug));
    const t = new Date().toISOString();
    const created: Project = {
      ...input,
      slug: uniqueSlug(input.slug || slugify(input.title), taken),
      id: uid(),
      sortOrder: db.projects.length
        ? Math.max(...db.projects.map((p) => p.sortOrder)) + 1
        : 0,
      createdAt: t,
      updatedAt: t,
    };
    db.projects.push(created);
    return created;
  });
  revalidate(TAGS.projects);
  return project;
}

export async function updateProject(id: string, input: ProjectInput): Promise<Project | null> {
  const project = await updateDb<Project | null>((db) => {
    const existing = db.projects.find((p) => p.id === id);
    if (!existing) return null;
    const taken = new Set(db.projects.filter((p) => p.id !== id).map((p) => p.slug));
    Object.assign(existing, input, {
      slug: uniqueSlug(input.slug || slugify(input.title), taken),
      updatedAt: new Date().toISOString(),
    });
    return existing;
  });
  if (project) revalidate(TAGS.projects);
  return project;
}

export async function deleteProject(id: string): Promise<boolean> {
  const removed = await updateDb<boolean>((db) => {
    const before = db.projects.length;
    db.projects = db.projects.filter((p) => p.id !== id);
    return db.projects.length < before;
  });
  if (removed) revalidate(TAGS.projects);
  return removed;
}

export async function reorderProjects(ids: string[]): Promise<void> {
  await updateDb((db) => {
    const order = new Map(ids.map((id, i) => [id, i]));
    for (const p of db.projects) {
      const next = order.get(p.id);
      if (next !== undefined) p.sortOrder = next;
    }
  });
  revalidate(TAGS.projects);
}

/* ------------------------------------------------------------------ */
/* Media                                                               */
/* ------------------------------------------------------------------ */

export async function addMediaRecord(
  record: Omit<MediaAsset, "id" | "sortOrder" | "createdAt">
): Promise<MediaAsset> {
  const asset = await updateDb<MediaAsset>((db) => {
    const created: MediaAsset = {
      ...record,
      id: uid(),
      sortOrder: db.media.length ? Math.max(...db.media.map((m) => m.sortOrder)) + 1 : 0,
      createdAt: new Date().toISOString(),
    };
    db.media.push(created);
    return created;
  });
  revalidate(TAGS.media);
  return asset;
}

export async function updateMediaAlt(id: string, alt: string): Promise<MediaAsset | null> {
  const asset = await updateDb<MediaAsset | null>((db) => {
    const existing = db.media.find((m) => m.id === id);
    if (!existing) return null;
    existing.alt = alt;
    return existing;
  });
  if (asset) revalidate(TAGS.media);
  return asset;
}

export async function deleteMedia(id: string): Promise<boolean> {
  const removed = await updateDb<MediaAsset | null>((db) => {
    const existing = db.media.find((m) => m.id === id);
    if (!existing) return null;
    db.media = db.media.filter((m) => m.id !== id);
    // Detach the asset from any project that references it.
    for (const p of db.projects) {
      if (p.coverImage === existing.url) p.coverImage = null;
      p.gallery = p.gallery.filter((u) => u !== existing.url);
    }
    return existing;
  });
  if (!removed) return false;
  try {
    await fs.unlink(path.join(UPLOADS_DIR, removed.filename));
  } catch {
    // The record is gone; a missing file on disk is not fatal.
  }
  revalidate(TAGS.media, TAGS.projects);
  return true;
}

export async function reorderMedia(ids: string[]): Promise<void> {
  await updateDb((db) => {
    const order = new Map(ids.map((id, i) => [id, i]));
    for (const m of db.media) {
      const next = order.get(m.id);
      if (next !== undefined) m.sortOrder = next;
    }
  });
  revalidate(TAGS.media);
}

/* ------------------------------------------------------------------ */
/* Text blocks & site config                                           */
/* ------------------------------------------------------------------ */

export async function updateTextBlocks(values: Record<string, string>): Promise<void> {
  await updateDb((db) => {
    const t = new Date().toISOString();
    for (const block of db.textBlocks) {
      if (values[block.key] !== undefined && values[block.key] !== block.value) {
        block.value = values[block.key];
        block.updatedAt = t;
      }
    }
  });
  revalidate(TAGS.content);
}

export async function updateSiteConfig(patch: Partial<SiteConfig>): Promise<SiteConfig> {
  const config = await updateDb<SiteConfig>((db) => {
    db.config = {
      ...db.config,
      ...patch,
      socials: { ...db.config.socials, ...(patch.socials ?? {}) },
    };
    return db.config;
  });
  revalidate(TAGS.config);
  return config;
}

/* ------------------------------------------------------------------ */
/* Custom pages                                                        */
/* ------------------------------------------------------------------ */

const RESERVED_SLUGS = new Set(["admin", "api", "media", "p"]);

export async function createPage(input: CustomPageInput): Promise<CustomPage> {
  const page = await updateDb<CustomPage>((db) => {
    const taken = new Set(db.pages.map((p) => p.slug));
    for (const r of RESERVED_SLUGS) taken.add(r);
    const t = new Date().toISOString();
    const created: CustomPage = {
      ...input,
      slug: uniqueSlug(input.slug || slugify(input.title), taken),
      id: uid(),
      createdAt: t,
      updatedAt: t,
    };
    db.pages.push(created);
    return created;
  });
  revalidate(TAGS.pages);
  return page;
}

export async function updatePage(id: string, input: CustomPageInput): Promise<CustomPage | null> {
  const page = await updateDb<CustomPage | null>((db) => {
    const existing = db.pages.find((p) => p.id === id);
    if (!existing) return null;
    const taken = new Set(db.pages.filter((p) => p.id !== id).map((p) => p.slug));
    for (const r of RESERVED_SLUGS) taken.add(r);
    Object.assign(existing, input, {
      slug: uniqueSlug(input.slug || slugify(input.title), taken),
      updatedAt: new Date().toISOString(),
    });
    return existing;
  });
  if (page) revalidate(TAGS.pages);
  return page;
}

export async function deletePage(id: string): Promise<boolean> {
  const removed = await updateDb<boolean>((db) => {
    const before = db.pages.length;
    db.pages = db.pages.filter((p) => p.id !== id);
    return db.pages.length < before;
  });
  if (removed) revalidate(TAGS.pages);
  return removed;
}

/* ------------------------------------------------------------------ */
/* Contact messages                                                    */
/* ------------------------------------------------------------------ */

export async function addMessage(input: ContactInput): Promise<ContactMessage> {
  return updateDb<ContactMessage>((db) => {
    const created: ContactMessage = {
      id: uid(),
      name: input.name,
      email: input.email,
      subject: input.subject,
      message: input.message,
      read: false,
      createdAt: new Date().toISOString(),
    };
    db.messages.push(created);
    // Keep the mailbox bounded.
    if (db.messages.length > 500) db.messages = db.messages.slice(-500);
    return created;
  });
}

export async function setMessageRead(id: string, read: boolean): Promise<boolean> {
  return updateDb<boolean>((db) => {
    const msg = db.messages.find((m) => m.id === id);
    if (!msg) return false;
    msg.read = read;
    return true;
  });
}

export async function deleteMessage(id: string): Promise<boolean> {
  return updateDb<boolean>((db) => {
    const before = db.messages.length;
    db.messages = db.messages.filter((m) => m.id !== id);
    return db.messages.length < before;
  });
}

/* ------------------------------------------------------------------ */
/* Dashboard stats                                                     */
/* ------------------------------------------------------------------ */

export async function getDashboardStats() {
  const db: Db = await readDb();
  return {
    projects: db.projects.length,
    publishedProjects: db.projects.filter((p) => p.published).length,
    media: db.media.length,
    pages: db.pages.length,
    messages: db.messages.length,
    unreadMessages: db.messages.filter((m) => !m.read).length,
  };
}
