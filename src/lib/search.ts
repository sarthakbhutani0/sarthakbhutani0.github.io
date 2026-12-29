/** Finding things on the site. Runs in the visitor's browser, so nobody is told what was typed. */
import type { Area } from "./areas.ts";
import type { SiteContent } from "./content/schema.ts";
import { LABS } from "./labs.ts";
import { jobAnchor, slugify } from "./slug.ts";

export interface Doc {
  url: string;
  title: string;
  /** What sort of thing it is, in the visitor's words. */
  kind: string;
  summary: string;
  /** Other words it should be found by. */
  words?: string;
  learning?: boolean;
}

/** The long texts, by address. Fetched when somebody opens the search. */
export type Bodies = Record<string, string>;

const KINDS = { article: "Article", note: "Quick note", cheatsheet: "Cheat sheet" } as const;

export function docsOf(content: SiteContent): Doc[] {
  const { settings } = content;
  const areaName = new Map<Area, string>(settings.areas.list.map((area) => [area.id, area.name]));
  return [
    ...settings.areas.list.map((area) => ({ url: `/skills/${area.id}/`, title: area.name, kind: "Area", summary: area.intro })),
    ...content.posts.map((post) => ({ url: `/blog/${post.slug}/`, title: post.title, kind: KINDS[post.kind], summary: post.summary, words: `${post.tags.join(" ")} ${post.series} ${areaName.get(post.area)}` })),
    ...content.projects.map((project) => ({ url: `/projects/${project.slug}/`, title: project.title, kind: "Project", summary: project.summary, words: `${project.tags.join(" ")} ${project.result}` })),
    ...content.experience.map((job) => ({ url: `/#${jobAnchor(job.label)}`, title: job.company, kind: "Job", summary: job.title, words: job.points.join(" ") })),
    ...(content.drills.length > 0 ? [{ url: "/labs/on-call/", title: "On call", kind: "Lab", summary: "A pager, a terminal and something broken" }] : []),
    ...LABS.map((lab) => ({ url: `/labs/${lab.slug}/`, title: lab.title, kind: "Lab", summary: lab.intro, words: lab.words })),
    ...content.drills.map((drill) => ({ url: `/labs/on-call/${drill.slug}/`, title: drill.title, kind: "Drill", summary: drill.pager, words: "on call drill incident" })),
    ...content.skill_groups.flatMap((group) =>
      group.skills.map((skill) => ({ url: `/skills/${group.area}/#${slugify(skill.name)}`, title: skill.name, kind: "Skill", summary: skill.note, words: group.name, learning: skill.level === "learning" })),
    ),
    ...content.certifications.map((cert) => ({ url: "/#certifications", title: cert.name, kind: "Certification", summary: cert.issuer, words: cert.short_name, learning: !cert.issued_on })),
    ...content.questions.map((question) => ({ url: `/ask/#${question.id}`, title: question.question, kind: "Answer", summary: "" })),
    ...content.resources.map((resource) => ({ url: `/library/#${resource.id}`, title: resource.title, kind: "Library", summary: [resource.by, resource.note].filter(Boolean).join(". "), words: resource.kind })),
    ...content.pages.map((page) => ({ url: `/${page.slug}/`, title: page.title, kind: "Page", summary: page.summary })),
    { url: "/resume/", title: "Résumé", kind: "Page", summary: settings.profile.headline, words: "cv hire" },
  ];
}

/** Lower case and without accents, so "resume" finds "Résumé". */
export const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The commands that have all of the words, in the order they came in. */
export function wanted<T extends { title: string; words: string }>(commands: T[], typed: string): T[] {
  const asked = fold(typed).split(/\s+/);
  return commands.filter((command) => asked.every((word) => ` ${fold(`${command.title} ${command.words}`)}`.includes(` ${word}`)));
}

/** What people type, and what it's called here. */
const SHORT: Record<string, string> = { k8s: "kubernetes", tf: "terraform", o11y: "observability", hft: "latency", vm: "virtual", vms: "virtual", cicd: "pipelines", "ci/cd": "pipelines", certs: "certificate", llm: "model" };

/** Whether a word of the text starts with this. */
const startsWord = (text: string, word: string) => {
  for (let at = text.indexOf(word); at !== -1; at = text.indexOf(word, at + 1)) if (at === 0 || !/[a-z0-9]/.test(text[at - 1]!)) return true;
  return false;
};

function points(title: string, rest: string, summary: string, body: string, word: string): number {
  if (title.startsWith(word)) return 14;
  if (startsWord(title, word)) return 11;
  if (startsWord(rest, word)) return 6;
  if (startsWord(summary, word)) return 5;
  if (title.includes(word)) return 4;
  if (startsWord(body, word)) return 2;
  return 0;
}

const FIRST = ["Area", "Article", "Cheat sheet", "Quick note", "Project", "Lab", "Page", "Job"];

export interface Found extends Doc {
  /** The piece of the text the words were found in, when they aren't in the title or the summary. */
  piece?: string;
}

/** Everything that has all of the words, best first. No kind may take more than its share of the list. */
export function find(docs: Doc[], typed: string, bodies: Bodies = {}, limit = 12): Found[] {
  const words = fold(typed).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const scored: { doc: Doc; score: number; body: string }[] = [];
  for (const doc of docs) {
    const [title, rest, summary] = [fold(doc.title), fold(`${doc.kind} ${doc.words ?? ""}`), fold(doc.summary)];
    const body = bodies[doc.url] ?? "";
    const folded = fold(body);
    let score = title === words.join(" ") ? 30 : FIRST.includes(doc.kind) ? 2 : 0;
    for (const word of words) {
      const long = SHORT[word];
      const got = Math.max(points(title, rest, summary, folded, word), long ? points(title, rest, summary, folded, long) : 0);
      if (got === 0) {
        score = 0;
        break;
      }
      score += got;
    }
    if (score > 0) scored.push({ doc, score, body });
  }
  scored.sort((a, b) => b.score - a.score);

  const share = Math.ceil(limit / 3);
  const taken = new Map<string, number>();
  const [chosen, spare]: [typeof scored, typeof scored] = [[], []];
  for (const item of scored) {
    const count = taken.get(item.doc.kind) ?? 0;
    taken.set(item.doc.kind, count + 1);
    (count < share ? chosen : spare).push(item);
  }
  return [...chosen, ...spare].slice(0, limit).map(({ doc, body }) => ({ ...doc, piece: pieceOf(doc, body, words) }));
}

function pieceOf(doc: Doc, body: string, words: string[]): string | undefined {
  const known = fold(`${doc.title} ${doc.summary}`);
  const missing = words.find((word) => !known.includes(word));
  if (!missing || !body) return undefined;
  const at = fold(body).indexOf(missing);
  if (at === -1) return undefined;
  const from = at < 40 ? 0 : body.indexOf(" ", at - 40) + 1;
  const to = body.lastIndexOf(" ", at + 90);
  return `${from > 0 ? "… " : ""}${body.slice(from, to > at ? to : undefined)}${to > at && to < body.length - 1 ? " …" : ""}`;
}

/** Splits a text into plain and matching parts, for showing why it was found. */
export function marked(text: string, typed: string): { text: string; hit: boolean }[] {
  const folded = fold(text);
  // Folding can change the length of unusual text. Then the positions wouldn't fit, so nothing is marked.
  if (folded.length !== text.length) return [{ text, hit: false }];
  const hits = new Uint8Array(text.length);
  for (const word of fold(typed).split(/\s+/).filter(Boolean)) {
    for (let at = folded.indexOf(word); at !== -1; at = folded.indexOf(word, at + word.length)) {
      if (at === 0 || !/[a-z0-9]/.test(folded[at - 1]!) || word.length > 2) hits.fill(1, at, at + word.length);
    }
  }
  const parts: { text: string; hit: boolean }[] = [];
  for (let i = 0; i < text.length; i++) {
    const hit = hits[i] === 1;
    const last = parts.at(-1);
    if (last && last.hit === hit) last.text += text[i];
    else parts.push({ text: text[i]!, hit });
  }
  return parts;
}
