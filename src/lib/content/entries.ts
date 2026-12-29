/** Turns posts, projects and pages into static pages. Build time only. */
import "server-only";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { EntryBody, EntryKind } from "@/components/entries/entry";
import type { Dated } from "@/components/entries/use-latest";
import type { DrillText } from "@/components/labs/drill";
import { readingTime, renderMarkdown } from "@/lib/markdown";
import { SITE_URL } from "@/lib/site";
import { content } from "./build";

/**
 * Next.js refuses to export a route with no pages, which is the case before the first post
 * is published. One stand-in keeps the route, and scripts/finish.ts deletes its file.
 */
export const NO_ENTRIES = "_none";

export const entryParams = (kind: EntryKind | "drills") => (content[kind].length > 0 ? content[kind].map(({ slug }) => ({ slug })) : [{ slug: NO_ENTRIES }]);

export function entryBody(kind: EntryKind, slug: string): EntryBody {
  const entry = content[kind].find((item) => item.slug === slug);
  if (!entry) notFound();
  return { updatedAt: entry.updated_at, ...renderMarkdown(entry.body), minutes: readingTime(entry.body) };
}

/** A drill's script and lesson, ready to play. */
export function drillText(slug: string): Dated<DrillText> & { slug: string } {
  const drill = content.drills.find((item) => item.slug === slug);
  if (!drill) notFound();
  return { slug, updatedAt: drill.updated_at, script: drill.script, lesson: renderMarkdown(drill.lesson).html };
}

export function entryMetadata(kind: EntryKind, slug: string, path: string): Metadata {
  const entry = content[kind].find((item) => item.slug === slug);
  if (!entry) return { robots: { index: false } };
  const post = kind === "posts" ? content.posts.find((item) => item.slug === slug) : undefined;
  return pageMetadata({
    title: entry.title,
    description: entry.summary || content.settings.site.description,
    path,
    image: `${kind}-${slug}`,
    article: post && { publishedTime: post.published_at!, modifiedTime: post.updated_at, tags: post.tags },
  });
}

/** The tags search engines and link previews read. Share images are drawn by scripts/finish.ts. */
export function pageMetadata(page: {
  title: string;
  description: string;
  path: string;
  image: string;
  article?: { publishedTime: string; modifiedTime: string; tags: string[] };
}): Metadata {
  const url = `${SITE_URL}${page.path}`;
  const image = { url: `${SITE_URL}/og/${page.image}.png`, width: 1200, height: 630, alt: page.title };
  const shared = { url, title: page.title, description: page.description, siteName: content.settings.site.title, images: [image] };
  return {
    title: page.path === "/" ? { absolute: page.title } : page.title,
    description: page.description,
    alternates: { canonical: url },
    openGraph: page.article ? { type: "article", ...shared, ...page.article } : { type: "website", ...shared },
    twitter: { card: "summary_large_image", title: page.title, description: page.description, images: [image] },
  };
}
