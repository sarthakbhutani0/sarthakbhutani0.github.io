/** Goes over everything on the site and points at what a visitor would trip over. */
import { problemsIn } from "@/labs/on-call/check";
import { AREAS } from "@/lib/areas";
import type { DrillScript, Settings } from "@/lib/content/schema";
import { addDays, shortDate } from "@/lib/dates";
import { LABS } from "@/lib/labs";
import { linksIn } from "@/lib/links";
import { collections, isScheduled, type CollectionName, type Row } from "./collections";

export interface Finding {
  id: string;
  title: string;
  /** What's wrong, in one sentence. */
  text: string;
  /** Where in the admin it can be put right. */
  href: string;
}

type Rows = Record<CollectionName, Row[]>;

/** Pages that exist whatever is in the database. */
const FIXED = ["/", "/blog/", "/projects/", "/resume/", "/labs/", "/labs/on-call/", "/ask/", "/guests/", "/library/", ...LABS.map((lab) => `/labs/${lab.slug}/`), ...AREAS.map((area) => `/skills/${area}/`)];

const bodyOf = (row: Row) => [row.summary, row.body, row.answer, row.lesson].filter((part) => typeof part === "string").join("\n\n");
const isLive = (name: CollectionName, row: Row) => (["posts", "pages", "questions"].includes(name) ? row.status === "published" : row.visible !== false);

export function findingsIn(rows: Rows, settings: Settings, today: string): Finding[] {
  const found: Finding[] = [];
  const live = (name: CollectionName) => rows[name].filter((row) => isLive(name, row));
  const pages = new Set([
    ...FIXED,
    ...live("posts").filter((row) => !isScheduled(row)).map((row) => `/blog/${row.slug}/`),
    ...live("projects").map((row) => `/projects/${row.slug}/`),
    ...live("drills").map((row) => `/labs/on-call/${row.slug}/`),
    ...live("pages").map((row) => `/${row.slug}/`),
  ]);
  /** Null when there's nothing wrong with it. Files and other sites aren't looked at. */
  const wrongWith = (url: string): string | null => {
    if (url.startsWith("http://") && !/^http:\/\/(localhost|\d)/.test(url)) return `The link to ${url.slice(7).split("/")[0]} isn't secure. Try it with https.`;
    if (!url.startsWith("/") || url.startsWith("//")) return null;
    const path = url.replace(/[?#].*$/, "");
    if (/\.\w+$/.test(path) || pages.has(path.endsWith("/") ? path : `${path}/`)) return null;
    return `It links to ${path}, and there's nothing there.`;
  };

  for (const collection of collections) {
    const { name, path, title } = collection;
    for (const row of live(name)) {
      const say = (text: string) => found.push({ id: `${name}${row.id}${text}`, title: title(row), text, href: `#/${path}/${row.id}` });
      const problems = new Set<string>();
      for (const { picture, words, url } of linksIn(bodyOf(row))) {
        if (picture && !words) problems.add("A picture has no description. People who can't see it, and search engines, only get that.");
        if (picture && /^describe the picture$/i.test(words)) problems.add("A picture still says “Describe the picture”.");
        const wrong = picture ? null : wrongWith(url);
        if (wrong) problems.add(wrong);
      }
      for (const link of (row.links as { url: string }[] | undefined) ?? []) {
        const wrong = wrongWith(link.url);
        if (wrong) problems.add(wrong);
      }
      if ((name === "posts" || name === "pages") && !String(row.body).trim()) problems.add("It's on the site with nothing in it.");
      if (name === "drills" && problemsIn(row.script as DrillScript).length > 0) problems.add("It can't be solved the way it's written.");
      if (name === "certifications" && row.expires_on) {
        const day = String(row.expires_on);
        if (day >= today && day <= addDays(today, 120)) problems.add(`It expires on ${shortDate(day)}.`);
      }
      problems.forEach(say);
    }
  }

  for (const area of settings.areas.list) {
    for (const { url } of linksIn(area.body)) {
      const wrong = wrongWith(url);
      if (wrong) found.push({ id: `area${area.id}${wrong}`, title: area.name, text: wrong, href: "#/areas" });
    }
  }
  return found;
}
