"use client";

import { useContent } from "@/components/content-provider";
import { Lost } from "@/components/lost/lost";
import type { Heading } from "@/lib/markdown";
import { useLatest, type Dated } from "./use-latest";
import { PageView, PostView, ProjectView } from "./views";

export type EntryKind = "posts" | "projects" | "pages";

/** The text of an entry, ready to show. */
export interface EntryText {
  html: string;
  headings: Heading[];
  minutes: number;
}
export type EntryBody = Dated<EntryText>;

const readText = async (source: string): Promise<EntryText> => {
  const { renderMarkdown, readingTime } = await import("@/lib/markdown");
  return { ...renderMarkdown(source), minutes: readingTime(source) };
};

/**
 * One post, project or page. If it has been unpublished since the build, visitors see the
 * not-found message without waiting for a rebuild.
 */
export function Entry({ kind, slug, built }: { kind: EntryKind; slug: string; built: EntryBody | null }) {
  const entry = useContent()[kind].find((item) => item.slug === slug);
  const body = useLatest(kind, slug, entry?.updated_at, built, readText);

  if (!entry) return <Lost />;
  const View = { posts: PostView, projects: ProjectView, pages: PageView }[kind];
  return <View slug={slug} body={body} />;
}
