"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { useContentState } from "@/components/content-provider";
import { Entry, type EntryKind } from "@/components/entries/entry";
import { DrillPage } from "@/components/labs/drill-page";
import { hasDatabase } from "@/lib/api";
import { Lost } from "./lost";

type Kind = EntryKind | "drills";

const FOLDERS = new Map<string, Kind>([["", "pages"], ["blog", "posts"], ["projects", "projects"], ["labs/on-call", "drills"]]);

/** What the address would be, if it existed. */
function entryAt(parts: string[]): { kind: Kind; slug: string } | null {
  const slug = parts.at(-1);
  const kind = FOLDERS.get(parts.slice(0, -1).join("/"));
  return kind && slug ? { kind, slug } : null;
}

/** Addresses people try, or get by cutting the end off a longer one. The site has these things, just not there. */
const ELSEWHERE = new Map([
  ["work", "/#work"], ["experience", "/#work"], ["projects", "/#work"],
  ["skills", "/#skills"],
  ["certifications", "/#certifications"], ["certificates", "/#certifications"], ["education", "/#certifications"],
  ["contact", "/#contact"],
  ["cv", "/resume/"],
]);

const never = () => () => {};

/**
 * GitHub Pages serves this for every address it has no file for. That includes a post
 * published a minute ago, so look for it in the database before giving up. And some
 * addresses only need pointing the right way.
 */
export function LateEntry() {
  const parts = usePathname().split("/").filter(Boolean);
  const router = useRouter();
  const { content, settled } = useContentState();
  // This page is built once, for no address in particular. The first drawing has to match that one.
  const started = useSyncExternalStore(never, () => true, () => false);
  const target = started ? entryAt(parts) : null;
  const title = target && content[target.kind].find((item) => item.slug === target.slug)?.title;
  const siteTitle = content.settings.site.title;
  const elsewhere = started && settled && !title ? ELSEWHERE.get(parts.join("/")) : undefined;

  useEffect(() => {
    if (title) document.title = `${title} | ${siteTitle}`;
  }, [title, siteTitle]);

  useEffect(() => {
    if (elsewhere) router.replace(elsewhere);
  }, [elsewhere, router]);

  if (!target || !title) return <Lost looking={elsewhere !== undefined || (hasDatabase && (!started || (target !== null && !settled)))} />;
  return target.kind === "drills" ? <DrillPage slug={target.slug} built={null} /> : <Entry kind={target.kind} slug={target.slug} built={null} />;
}
