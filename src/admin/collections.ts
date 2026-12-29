/** Every kind of entry the owner can edit: what it's called, its fields, and how it's listed. */
import type { z } from "zod";
import type { Area } from "@/lib/areas";
import {
  areasSchema, certificationSchema, drillSchema, educationSchema, experienceSchema, homeSchema, pageSchema, postSchema,
  profileSchema, projectSchema, questionSchema, resourceSchema, resumeSchema, siteSchema, skillGroupSchema,
  type Backup, type ResourceKind, type Settings, type Skill,
} from "@/lib/content/schema";
import { fullDate, period, shortDate, today, years } from "@/lib/dates";
import { ago, count, localMoment } from "./text";

export const COLLECTION_NAMES = [
  "experience", "projects", "certifications", "skill_groups", "education", "posts", "pages", "drills", "resources", "questions", "guests",
] as const satisfies Exclude<keyof Backup, "format" | "settings">[];
export type CollectionName = (typeof COLLECTION_NAMES)[number];
export type Values = Record<string, unknown>;
export type Row = Values & { id: string; updated_at: string };

export type Field = { name: string; label: string; help?: string } & (
  | { kind: "text" | "date" | "moment" | "number" | "area" | "switch" | "chips" | "link" | "links" | "sections" | "areas" | "skills" | "script" }
  /** Outlines are a way to start, for when the box is still empty. */
  | { kind: "markdown"; outlines?: Record<string, string> }
  | { kind: "textarea" | "lines"; rows: number }
  | { kind: "slug"; from: string; prefix: string }
  | { kind: "choice"; options: Record<string, string>; numeric?: true }
  /** One entry of another list, or nothing. */
  | { kind: "pick"; from: CollectionName; none: string }
  /** Free text, with what other entries already use as suggestions. */
  | { kind: "suggest"; from: CollectionName }
  | { kind: "file"; accept: "image" | "pdf" }
);

/** For entries that are written first and shown later. Everything else is shown or hidden. */
export interface Publishing {
  shown: string;
  waiting: string;
  /** The field that remembers when. */
  stamp?: string;
  publish: string;
  unpublish: string;
  keep: string;
}

export interface Collection {
  name: CollectionName;
  /** Its place in the admin's address. */
  path: string;
  one: string;
  many: string;
  intro: string;
  /** The colour of its screens. An entry with an area of its own has that one's. */
  area: Area;
  /** Has a pattern on the site, so it has the same one in here. */
  art?: true;
  schema: z.ZodType;
  blank: Values;
  title: (row: Row) => string;
  detail: (row: Row) => string;
  /** Null when there is nothing to say, which means it is live. */
  state: (row: Row) => string | null;
  /** Leave out for lists the owner puts in order by hand. */
  sort?: (a: Row, b: Row) => number;
  /** Puts a list under headings, in the order given. */
  groups?: { titles: string[]; of: (row: Row) => string };
  publishing?: Publishing;
  /** Where it can be seen on the site. */
  address?: (row: Row) => string;
  fields: Field[];
  side: Field[];
}

const text = (row: Values, name: string) => String(row[name] ?? "");
const newestFirst = (name: string) => (a: Row, b: Row) => text(b, name).localeCompare(text(a, name));
const hidden = (row: Row) => (row.visible ? null : "Hidden");
const show: Field = { name: "visible", kind: "switch", label: "Show on the site" };
const area: Field = { name: "area", kind: "area", label: "Area", help: "Decides its place under Skills, and its colour." };

export const isScheduled = (row: Values) => row.status === "published" && Date.parse(String(row.published_at)) > Date.now();

const DRAFTS: Publishing = { shown: "published", waiting: "draft", stamp: "published_at", publish: "Publish", unpublish: "Unpublish", keep: "Save draft" };

/** The hardest part of a post is the first line. */
const OUTLINES = {
  "Something broke": "## What I saw\n\n\n\n## What I thought it was\n\n\n\n## What it was\n\n\n\n## How to check yours\n\n```bash\n\n```\n",
  "How to do something": "## What you need first\n\n- \n\n## The steps\n\n1. \n\n## How to tell that it worked\n\n```bash\n\n```\n",
  "Something I had wrong": "## What I used to think\n\n\n\n## What changed my mind\n\n\n\n## What I do now\n\n",
  "A cheat sheet": "## When something is down\n\n| Type this | It tells you |\n| --- | --- |\n| `` | |\n\n## Every day\n\n| Type this | It tells you |\n| --- | --- |\n| `` | |\n",
};

const COLLECTIONS: Collection[] = [
  {
    name: "posts", path: "posts", one: "post", many: "Posts", area: "ai", art: true,
    publishing: DRAFTS,
    intro: "Articles, short notes and cheat sheets. Nobody sees a draft but you.",
    schema: postSchema,
    blank: { slug: "", kind: "article", area: "infrastructure", title: "", summary: "", body: "", tags: [], series: "", cover: "", status: "draft", published_at: null },
    title: (row) => text(row, "title"),
    detail: (row) => `${POST_KINDS[text(row, "kind")]}, ${row.status === "published" ? fullDate(text(row, "published_at")) : `edited ${ago(row.updated_at)}`}`,
    state: (row) => (isScheduled(row) ? localMoment(text(row, "published_at")) : null),
    groups: { titles: ["Drafts", "Scheduled", "On the site"], of: (row) => (row.status === "draft" ? "Drafts" : isScheduled(row) ? "Scheduled" : "On the site") },
    sort: (a, b) => newestFirst(a.status === "draft" ? "updated_at" : "published_at")(a, b),
    address: (row) => `/blog/${row.slug}/`,
    fields: [
      { name: "title", kind: "text", label: "Title" },
      { name: "summary", kind: "textarea", rows: 2, label: "Summary", help: "Shown in lists, in search results and when somebody shares the link." },
      { name: "body", kind: "markdown", label: "Text", outlines: OUTLINES },
    ],
    side: [
      { name: "kind", kind: "choice", label: "Kind", options: { article: "Article", note: "Short note", cheatsheet: "Cheat sheet" } },
      area,
      { name: "slug", kind: "slug", from: "title", prefix: "/blog/", label: "Address" },
      { name: "published_at", kind: "moment", label: "Publish date", help: "Filled in when you publish. Pick a date in the future and the post goes up by itself." },
      { name: "tags", kind: "chips", label: "Tags", help: "A skill's bubble links to posts tagged with its name." },
      { name: "series", kind: "suggest", from: "posts", label: "Part of a series", help: "Posts with the same series name link to each other." },
      { name: "cover", kind: "file", accept: "image", label: "Picture at the top" },
    ],
  },
  {
    name: "pages", path: "pages", one: "page", many: "Pages", area: "infrastructure",
    publishing: { ...DRAFTS, stamp: undefined },
    intro: "Extra pages, such as what's on your desk or what you're up to now.",
    schema: pageSchema,
    blank: { slug: "", title: "", summary: "", body: "", in_nav: false, status: "draft", position: 0 },
    title: (row) => text(row, "title"),
    detail: (row) => `/${row.slug}/`,
    state: (row) => (row.status === "draft" ? "Draft" : null),
    address: (row) => `/${row.slug}/`,
    fields: [
      { name: "title", kind: "text", label: "Title" },
      { name: "summary", kind: "textarea", rows: 2, label: "Summary", help: "Shown under the title and when somebody shares the link." },
      { name: "body", kind: "markdown", label: "Text" },
    ],
    side: [
      { name: "slug", kind: "slug", from: "title", prefix: "/", label: "Address" },
      { name: "in_nav", kind: "switch", label: "Show in the main menu", help: "Otherwise it's linked at the foot of every page." },
    ],
  },
  {
    name: "drills", path: "drills", one: "drill", many: "Drills", area: "observability",
    intro: "Broken systems for visitors to fix. You write what the machine answers, and they work out what's wrong.",
    schema: drillSchema,
    blank: {
      slug: "", title: "", summary: "", area: "infrastructure", difficulty: 1, pager: "", lesson: "", visible: false, position: 0,
      script: { prompt: "root@server:~#", metric: "Requests failing", commands: [{ match: ["uptime"], output: "" }, { match: ["systemctl status app"], output: "" }, { match: ["systemctl restart app"], output: "", sets: ["fixed"] }], hints: [""], solution: ["systemctl restart app"] },
    },
    title: (row) => text(row, "title"),
    detail: (row) => text(row, "summary"),
    state: hidden,
    address: (row) => `/labs/on-call/${row.slug}/`,
    fields: [
      { name: "title", kind: "text", label: "Title" },
      { name: "summary", kind: "textarea", rows: 2, label: "Summary", help: "What's odd about it, without giving the answer away." },
      { name: "pager", kind: "textarea", rows: 2, label: "What the pager says", help: "Start with a time, such as 02:47, and it gets a line of its own." },
      { name: "script", kind: "script", label: "The machine" },
      { name: "lesson", kind: "markdown", label: "What was going on", help: "Shown once it's fixed." },
    ],
    side: [
      { name: "difficulty", kind: "choice", numeric: true, label: "How hard", options: { 1: "Gentle", 2: "Tricky", 3: "Nasty" } },
      area,
      { name: "slug", kind: "slug", from: "title", prefix: "/labs/on-call/", label: "Address" },
      show,
    ],
  },
  {
    name: "resources", path: "library", one: "item", many: "Library", area: "networking",
    intro: "Talks, courses, books and docs worth somebody's evening.",
    schema: resourceSchema,
    blank: { kind: "video", title: "", by: "", url: "", note: "", area: "infrastructure", visible: true, position: 0 },
    title: (row) => text(row, "title"),
    detail: (row) => [RESOURCES[row.kind as ResourceKind], row.by].filter(Boolean).join(", "),
    state: hidden,
    address: (row) => `/library/#${row.id}`,
    fields: [
      { name: "title", kind: "text", label: "Title" },
      { name: "url", kind: "text", label: "Address", help: "Where it can be found. Use the official page if there is one." },
      { name: "by", kind: "text", label: "Who made it" },
      { name: "note", kind: "textarea", rows: 3, label: "Why it's good", help: "One or two sentences in your own words. That's what makes this list worth more than a search." },
    ],
    side: [{ name: "kind", kind: "choice", label: "Kind", options: { video: "Talk or video", course: "Course", book: "Book", docs: "Documentation", tool: "Tool", article: "Article" } }, area, show],
  },
  {
    name: "questions", path: "questions", one: "question", many: "Questions", area: "low-latency",
    publishing: { shown: "published", waiting: "new", stamp: "answered_at", publish: "Publish the answer", unpublish: "Take it off the site", keep: "Save for later" },
    intro: "Asked by visitors. A question only appears on the site once you've answered it and said so.",
    schema: questionSchema,
    blank: { name: "", question: "", answer: "", post_id: null, status: "new", answered_at: null },
    title: (row) => text(row, "question"),
    detail: (row) => `${text(row, "name") || "Somebody"}, ${ago(text(row, "created_at"))}`,
    state: () => null,
    groups: { titles: ["Waiting for an answer", "On the site", "Put away"], of: (row) => ({ new: "Waiting for an answer", published: "On the site", archived: "Put away" })[text(row, "status")]! },
    sort: newestFirst("created_at"),
    address: (row) => `/ask/#${row.id}`,
    fields: [
      { name: "question", kind: "textarea", rows: 2, label: "The question", help: "Fix typos if you like, but keep what they meant." },
      { name: "answer", kind: "markdown", label: "Your answer" },
    ],
    side: [
      { name: "name", kind: "text", label: "Asked by", help: "Shown with the question. Empty means “Somebody”." },
      { name: "post_id", kind: "pick", from: "posts", none: "No post", label: "About a post", help: "The answer then also shows up under that post." },
    ],
  },
  {
    name: "experience", path: "work", one: "job", many: "Work", area: "infrastructure",
    intro: "Each job is a server in the rack on the home page. Skills are modules in the server where you used them.",
    schema: experienceSchema,
    blank: { kind: "job", company: "", label: "", tape: "", area: "infrastructure", title: "", location: "", started_on: "", ended_on: null, story: "", points: [], visible: true },
    title: (row) => `${row.title}, ${row.company}`,
    detail: (row) => (row.kind === "freelance" ? years : period)(text(row, "started_on"), row.ended_on as string | null),
    state: hidden,
    sort: newestFirst("started_on"),
    fields: [
      { name: "title", kind: "text", label: "Job title" },
      { name: "company", kind: "text", label: "Company" },
      { name: "location", kind: "text", label: "Location" },
      { name: "story", kind: "textarea", rows: 4, label: "What it was like", help: "A few sentences, the way you'd tell a friend." },
      { name: "points", kind: "lines", rows: 7, label: "What you did", help: "One point on each line. Your résumé uses these too." },
    ],
    side: [
      { name: "kind", kind: "choice", label: "Kind", options: { job: "Job", freelance: "Freelance" }, help: "Freelance work shows only its years." },
      { name: "started_on", kind: "date", label: "Started" },
      { name: "ended_on", kind: "date", label: "Ended", help: "Leave it empty if you're still there." },
      { name: "label", kind: "text", label: "Name on the server", help: "Up to 12 letters, such as AKAMAI." },
      { name: "tape", kind: "text", label: "Masking tape", help: "A few handwritten words stuck to the server. Leave it empty for no tape." },
      area,
      show,
    ],
  },
  {
    name: "projects", path: "projects", one: "project", many: "Projects", area: "ai", art: true,
    intro: "Things you built, in this order. Each one has a page of its own.",
    schema: projectSchema,
    blank: { slug: "", title: "", summary: "", before: "", after: "", result: "", area: "infrastructure", experience_id: null, finished: true, body: "", tags: [], links: [], cover: "", visible: true, position: 0 },
    title: (row) => text(row, "title"),
    detail: (row) => text(row, "result") || text(row, "summary"),
    state: hidden,
    address: (row) => `/projects/${row.slug}/`,
    fields: [
      { name: "title", kind: "text", label: "Title" },
      { name: "summary", kind: "textarea", rows: 2, label: "Summary", help: "One or two sentences. Used on the page, on your résumé and when somebody shares the link." },
      { name: "before", kind: "text", label: "Before", help: "How things were when you started." },
      { name: "after", kind: "text", label: "After" },
      { name: "result", kind: "text", label: "Result", help: "A few words, ideally with a number you can back up." },
      { name: "body", kind: "markdown", label: "The full story" },
    ],
    side: [
      area,
      { name: "experience_id", kind: "pick", from: "experience", none: "Not part of a job", label: "Part of" },
      { name: "finished", kind: "switch", label: "Finished", help: "Off puts a learner's plate on it, so nobody takes it for done." },
      { name: "slug", kind: "slug", from: "title", prefix: "/projects/", label: "Address" },
      { name: "tags", kind: "chips", label: "Built with" },
      { name: "links", kind: "links", label: "Links" },
      { name: "cover", kind: "file", accept: "image", label: "Picture at the top" },
      show,
    ],
  },
  {
    name: "skill_groups", path: "skills", one: "group", many: "Skills", area: "security",
    intro: "Everything you can do. The first few of each job are in the rack on the home page. The L-plate means you're still learning it.",
    schema: skillGroupSchema,
    blank: { name: "", area: "infrastructure", skills: [], visible: true, position: 0 },
    title: (row) => text(row, "name"),
    detail: (row) => count((row.skills as Skill[]).length, "skill"),
    state: hidden,
    fields: [
      { name: "name", kind: "text", label: "Name of the group" },
      { name: "skills", kind: "skills", label: "Skills" },
    ],
    side: [area, show],
  },
  {
    name: "certifications", path: "certificates", one: "certification", many: "Certifications", area: "infrastructure",
    intro: "Leave the date empty for one you're studying for. It gets a learner's plate until you've passed.",
    schema: certificationSchema,
    blank: { name: "", short_name: "", issuer: "", area: "infrastructure", issued_on: null, expires_on: null, verify_url: "", visible: true },
    title: (row) => text(row, "name"),
    detail: (row) =>
      !row.issued_on ? "Still studying"
      : !row.expires_on ? "Doesn't expire"
      : `${text(row, "expires_on") < today() ? "Expired" : "Valid until"} ${shortDate(text(row, "expires_on"))}`,
    state: hidden,
    sort: (a, b) => Number(Boolean(a.issued_on)) - Number(Boolean(b.issued_on)) || newestFirst("issued_on")(a, b),
    fields: [
      { name: "name", kind: "text", label: "Full name" },
      { name: "issuer", kind: "text", label: "Issued by" },
      { name: "verify_url", kind: "text", label: "Link to check it", help: "Such as its public page on Credly. Visitors see it as “Check it”." },
    ],
    side: [
      { name: "short_name", kind: "text", label: "Short name", help: "What everybody calls it, such as CKA." },
      { name: "issued_on", kind: "date", label: "Earned", help: "Empty while you're still studying." },
      { name: "expires_on", kind: "date", label: "Expires", help: "Empty if it never does." },
      area,
      show,
    ],
  },
  {
    name: "education", path: "education", one: "qualification", many: "Education", area: "networking",
    intro: "Degrees and diplomas, for the résumé.",
    schema: educationSchema,
    blank: { degree: "", school: "", location: "", finished: new Date().getFullYear(), visible: true },
    title: (row) => text(row, "degree"),
    detail: (row) => `${row.school}, ${row.finished}`,
    state: hidden,
    sort: (a, b) => Number(b.finished) - Number(a.finished),
    fields: [
      { name: "degree", kind: "text", label: "Qualification" },
      { name: "school", kind: "text", label: "School" },
      { name: "location", kind: "text", label: "Location" },
    ],
    side: [{ name: "finished", kind: "number", label: "Year you finished" }, show],
  },
];

const POST_KINDS: Record<string, string> = { article: "Article", note: "Short note", cheatsheet: "Cheat sheet" };
const RESOURCES: Record<ResourceKind, string> = { video: "Talk or video", course: "Course", book: "Book", docs: "Documentation", tool: "Tool", article: "Article" };

export const collections = COLLECTIONS;
export const collectionAt = (path: string | undefined) => COLLECTIONS.find((c) => c.path === path);
export const collectionNamed = (name: CollectionName) => COLLECTIONS.find((c) => c.name === name)!;

export interface SettingsScreen {
  key: keyof Settings;
  title: string;
  intro: string;
  schema: z.ZodType;
  fields: Field[];
  area: Area;
  address?: string;
}

const markup = "**Two stars** make bold text and [words](/address) make a link.";

export const settingsScreens: Record<string, SettingsScreen> = {
  home: {
    key: "home", title: "Home page", address: "/", schema: homeSchema, area: "infrastructure",
    intro: "The opening, what it says when somebody pulls a plug, and which sections follow.",
    fields: [
      { name: "title", kind: "text", label: "Headline" },
      { name: "intro", kind: "textarea", rows: 3, label: "Introduction", help: markup },
      { name: "unplugged_title", kind: "text", label: "Headline while something is unplugged" },
      { name: "unplugged", kind: "textarea", rows: 2, label: "Text while something is unplugged", help: "{names} turns into the names of the servers that are off." },
      { name: "crowded_title", kind: "text", label: "Headline when the others have no room left" },
      { name: "crowded", kind: "textarea", rows: 2, label: "Text when the others have no room left", help: "{names} are the servers that are off, and {count} is how many modules found no free bay." },
      { name: "down_title", kind: "text", label: "Headline when everything is unplugged" },
      { name: "down", kind: "textarea", rows: 2, label: "Text when everything is unplugged" },
      { name: "sections", kind: "sections", label: "Sections", help: "One with nothing in it is left out by itself." },
    ],
  },
  areas: {
    key: "areas", title: "Areas", schema: areasSchema, area: "ai",
    intro: "The six things you do. Each has its own page under Skills, which is what people find when they search for it.",
    fields: [{ name: "list", kind: "areas", label: "Areas" }],
  },
  resume: {
    key: "resume", title: "Résumé", address: "/resume/", schema: resumeSchema, area: "security",
    intro: "Puts itself together from your work, projects, skills and certifications. The PDF is made fresh each time the site is rebuilt.",
    fields: [
      { name: "summary", kind: "textarea", rows: 4, label: "Summary" },
      { name: "show_projects", kind: "switch", label: "Include projects", help: "Only the ones that weren't part of a job. The jobs already tell about theirs." },
      { name: "file_url", kind: "file", accept: "pdf", label: "Your own PDF", help: "Offered for download instead of the one the site makes." },
    ],
  },
  profile: {
    key: "profile", title: "Profile", schema: profileSchema, area: "infrastructure",
    intro: "Your name and links, used everywhere.",
    fields: [
      { name: "name", kind: "text", label: "Name" },
      { name: "headline", kind: "text", label: "What you do", help: "A few words. Shown next to your name in search results." },
      { name: "location", kind: "text", label: "Location" },
      { name: "email", kind: "text", label: "Public email", help: "Everybody will see it, spammers too. Leave it empty and people use the contact form." },
      { name: "links", kind: "links", label: "Links" },
    ],
  },
  site: {
    key: "site", title: "Site", schema: siteSchema, area: "networking",
    intro: "Names and switches for the whole site.",
    fields: [
      { name: "title", kind: "text", label: "Name of the site", help: "Shown in browser tabs and search results." },
      { name: "description", kind: "textarea", rows: 2, label: "Description", help: "What search engines show under the name." },
      { name: "contact_form", kind: "switch", label: "People can send you messages" },
      { name: "questions_open", kind: "switch", label: "People can ask questions" },
      { name: "guests_open", kind: "switch", label: "People can put their name in the rack" },
      { name: "guests_intro", kind: "textarea", rows: 2, label: "What the guests page says" },
      { name: "library_intro", kind: "textarea", rows: 2, label: "What the library says" },
      { name: "footer_note", kind: "text", label: "Last line of every page" },
      { name: "status_url", kind: "text", label: "Status page", help: "The address of your UptimeRobot status page. The footer links to it." },
      { name: "count_views", kind: "switch", label: "Count page views", help: "Without cookies, and not for browsers that ask not to be tracked." },
      { name: "allow_search_engines", kind: "switch", label: "Let search engines in" },
      { name: "google_code", kind: "text", label: "Google Search Console code", help: "Only the code from the tag they give you. It proves the site is yours." },
      { name: "bing_code", kind: "text", label: "Bing Webmaster Tools code" },
    ],
  },
};
