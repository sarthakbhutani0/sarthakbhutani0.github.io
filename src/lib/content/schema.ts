/**
 * The shape of everything on the site.
 *
 * One definition serves four places: the starter content in content/seed.json, the
 * build, the admin's forms, and the backup file you can export and restore. Field
 * names match the database columns, so nothing is renamed on the way through.
 *
 * Relative imports with ".ts" are deliberate: Node runs the files in scripts/ directly.
 */
import { z } from "zod";
import { AREAS, GUEST_COLOURS } from "../areas.ts";
import { isSafeHref } from "../href.ts";
import { JOB_KINDS, LEVELS, POST_KINDS, RESOURCE_KINDS, SECTIONS } from "./kinds.ts";

const text = (max: number) => z.string().trim().max(max);
const required = (max: number) => text(max).min(1, "Required");
const id = z.uuid();
const day = z.iso.date();
const slug = z
  .string()
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lower-case letters, numbers and hyphens");
const href = required(500).refine(isSafeHref, "Use a full https:// address, or a path starting with /");
const link = z.object({ label: required(60), url: href });
const tags = z.array(required(40)).max(20);
const moment = z.iso.datetime({ offset: true });
const area = z.enum(AREAS);
const position = z.int().min(0);
/** Every value of a list, once each, in an order the owner chooses. */
const eachOnce = <T extends { id: string }>(count: number) => [
  (list: T[]) => list.length === count && new Set(list.map((item) => item.id)).size === count,
  "Each one must appear once",
] as const;

export const profileSchema = z.object({
  name: required(80),
  headline: required(160),
  location: text(80),
  /** Shown publicly when set. Left empty, visitors use the contact form instead. */
  email: z.union([z.email(), z.literal("")]),
  links: z.array(link).max(8),
});

export const homeSchema = z.object({
  title: required(60),
  intro: required(300),
  /** When something is unplugged. {names} becomes the names of what is off. */
  unplugged_title: required(60),
  unplugged: required(240),
  /** When there are more modules than free bays. */
  crowded_title: required(60),
  crowded: required(240),
  /** When everything is. */
  down_title: required(60),
  down: required(240),
  sections: z
    .array(z.object({ id: z.enum(SECTIONS), title: required(60), intro: text(300), visible: z.boolean() }))
    .refine(...eachOnce(SECTIONS.length)),
});

export const areasSchema = z.object({
  list: z.array(z.object({ id: area, name: required(40), intro: required(300), body: text(8000) })).refine(...eachOnce(AREAS.length)),
});

export const siteSchema = z.object({
  title: required(80),
  description: required(200),
  footer_note: text(200),
  /** What the pages with guests and with the reading list open with. */
  guests_intro: text(300),
  library_intro: text(300),
  status_url: z.union([href, z.literal("")]),
  contact_form: z.boolean(),
  questions_open: z.boolean(),
  guests_open: z.boolean(),
  count_views: z.boolean(),
  allow_search_engines: z.boolean(),
  /** The codes Google Search Console and Bing Webmaster Tools ask for, to prove the site is yours. */
  google_code: text(120).regex(/^[\w-]*$/, "Only the code itself, without the rest of the tag"),
  bing_code: text(120).regex(/^[\w-]*$/, "Only the code itself, without the rest of the tag"),
});

export const resumeSchema = z.object({
  summary: required(800),
  show_projects: z.boolean(),
  /** Your own PDF. Left empty, the pipeline prints one from the résumé page. */
  file_url: z.union([href, z.literal("")]),
});

export const settingsSchema = z.object({
  profile: profileSchema,
  home: homeSchema,
  areas: areasSchema,
  site: siteSchema,
  resume: resumeSchema,
});

export const experienceSchema = z
  .object({
    id,
    kind: z.enum(JOB_KINDS),
    company: required(120),
    /** Printed on its server in the rack. */
    label: required(12),
    /** Handwritten on masking tape, stuck to the box. */
    tape: text(16),
    area,
    title: required(120),
    location: text(80),
    started_on: day,
    ended_on: day.nullable(),
    /** What the job was like, in a few sentences. */
    story: text(1200),
    points: z.array(required(400)).max(12),
    visible: z.boolean(),
  })
  .refine((role) => !role.ended_on || role.ended_on >= role.started_on, {
    path: ["ended_on"],
    message: "The end date is before the start date",
  });

export const projectSchema = z.object({
  id,
  slug,
  title: required(100),
  summary: required(300),
  before: text(120),
  after: text(120),
  result: text(80),
  area,
  /** The job it was part of, if any. */
  experience_id: id.nullable(),
  /** False puts a learner's plate on it. */
  finished: z.boolean(),
  body: text(40_000),
  tags,
  links: z.array(link).max(6),
  cover: z.union([href, z.literal("")]),
  visible: z.boolean(),
  position,
  updated_at: moment,
});

export const certificationSchema = z
  .object({
    id,
    name: required(160),
    short_name: required(16),
    issuer: required(80),
    area,
    /** Empty while still studying, which shows a learner's plate instead of a date. */
    issued_on: day.nullable(),
    expires_on: day.nullable(),
    verify_url: z.union([href, z.literal("")]),
    visible: z.boolean(),
  })
  .refine((cert) => !cert.expires_on || (cert.issued_on && cert.expires_on > cert.issued_on), {
    path: ["expires_on"],
    message: "The expiry date needs an earlier date for when it was earned",
  })
  .refine((cert) => cert.issued_on || !cert.verify_url, {
    path: ["verify_url"],
    message: "A certificate you're still studying for has nothing to verify yet",
  });

export const skillSchema = z.object({
  name: required(40),
  level: z.enum(LEVELS),
  /** Where it was used, or what is being learnt. One line. */
  note: text(200),
  /** The job it's from. That's the server its module is in. */
  box: id.nullable(),
});

export const skillGroupSchema = z.object({
  id,
  name: required(60),
  area,
  skills: z.array(skillSchema).max(40),
  visible: z.boolean(),
  position,
});

export const educationSchema = z.object({
  id,
  degree: required(160),
  school: required(200),
  location: text(80),
  finished: z.int().min(1950).max(2100),
  visible: z.boolean(),
});

export const postSchema = z.object({
  id,
  slug,
  kind: z.enum(POST_KINDS),
  area,
  title: required(140),
  summary: required(300),
  body: text(200_000),
  tags,
  /** Posts with the same series name are linked to each other, oldest first. */
  series: text(80),
  cover: z.union([href, z.literal("")]),
  status: z.enum(["draft", "published"]),
  /** A future date schedules the post. */
  published_at: moment.nullable(),
  updated_at: moment,
});

/** Addresses the site already uses, so a page can't take them. */
export const RESERVED_SLUGS = [
  "admin", "blog", "projects", "resume", "labs", "skills", "ask", "guests", "library", "media", "og", "card", "stills", "feed", "404",
] as const;

export const pageSchema = z.object({
  id,
  slug: slug.refine((s) => !(RESERVED_SLUGS as readonly string[]).includes(s), "The site already uses this address"),
  title: required(140),
  summary: text(300),
  body: text(200_000),
  in_nav: z.boolean(),
  status: z.enum(["draft", "published"]),
  position,
  updated_at: moment,
});

/** One thing the pretend machine in a drill understands. The first match wins. */
export const drillCommandSchema = z.object({
  /** What people may type. "*" stands for anything. */
  match: z.array(required(120)).min(1).max(12),
  /** Conditions that must hold. "!name" means it must not. */
  when: z.array(required(40)).max(6).optional(),
  output: text(4000),
  /** Conditions this command switches on. The drill ends when "fixed" is on. */
  sets: z.array(required(40)).max(6).optional(),
  clears: z.array(required(40)).max(6).optional(),
  /** Offered as a button, for people who don't know the command. */
  label: text(60).optional(),
  /** Conditions before the button appears. Anyone who types the command can use it sooner. */
  offer_when: z.array(required(40)).max(6).optional(),
  /** Said by the site, not the machine: a nudge, or what just went wrong. */
  aside: text(300).optional(),
});

export const drillScriptSchema = z.object({
  /** Shown before the cursor, such as root@web-03:~# */
  prompt: required(60),
  /** What the graph measures while things are broken. */
  metric: required(60),
  commands: z.array(drillCommandSchema).min(3).max(60),
  /** Given one at a time to anyone who asks for help. */
  hints: z.array(required(300)).min(1).max(8),
  /** Commands that solve it. The tests play them, so a drill can't be impossible. */
  solution: z.array(required(120)).min(1).max(20),
});

export const drillSchema = z.object({
  id,
  slug,
  title: required(100),
  summary: required(300),
  area,
  /** 1 is a gentle start, 3 is hard. */
  difficulty: z.int().min(1).max(3),
  /** The message that wakes you up. */
  pager: required(300),
  script: drillScriptSchema,
  /** What was really going on, shown once it's fixed. */
  lesson: text(20_000),
  visible: z.boolean(),
  position,
  updated_at: moment,
});

export const resourceSchema = z.object({
  id,
  kind: z.enum(RESOURCE_KINDS),
  title: required(140),
  by: text(80),
  url: href,
  note: text(300),
  area,
  visible: z.boolean(),
  position,
});

export const questionSchema = z.object({
  id,
  /** Empty when the person didn't leave one. */
  name: text(40),
  question: required(600),
  /** Markdown. Needed before a question can be shown. */
  answer: text(10_000),
  /** The post it was asked under, if any. */
  post_id: id.nullable(),
  status: z.enum(["new", "published", "archived"]),
  created_at: moment,
  answered_at: moment.nullable(),
});

/** Counts characters as the database does. JavaScript counts an emoji as two, and guests like those. */
const letters = (max: number) => z.string().trim().refine((words) => [...words].length <= max, `At most ${max} characters`);

export const guestSchema = z.object({
  id,
  name: letters(20).min(1, "Required"),
  message: letters(100),
  colour: z.enum(GUEST_COLOURS),
  status: z.enum(["new", "shown", "hidden"]),
  created_at: moment,
});

export const FORMAT = 2;

/** Everything, drafts included: the seed file and the admin's backup. */
export const backupSchema = z.object({
  format: z.literal(FORMAT),
  settings: settingsSchema,
  experience: z.array(experienceSchema),
  projects: z.array(projectSchema),
  certifications: z.array(certificationSchema),
  skill_groups: z.array(skillGroupSchema),
  education: z.array(educationSchema),
  posts: z.array(postSchema),
  pages: z.array(pageSchema),
  drills: z.array(drillSchema),
  resources: z.array(resourceSchema),
  questions: z.array(questionSchema),
  guests: z.array(guestSchema),
});

/** What the public site is built from: visible, published and approved entries only. */
export const siteContentSchema = backupSchema.omit({ format: true }).extend({
  /** Changes whenever public content changes. "seed" means no database is connected. */
  version: z.string().min(1),
  as_of: day,
  /** How many people pressed "This helped", by the post's id. */
  thanks: z.record(z.string(), z.int().min(0)),
});

export type SectionId = (typeof SECTIONS)[number];
export type Level = (typeof LEVELS)[number];
export type PostKind = (typeof POST_KINDS)[number];
export type ResourceKind = (typeof RESOURCE_KINDS)[number];
export type Link = z.infer<typeof link>;
export type Profile = z.infer<typeof profileSchema>;
export type Home = z.infer<typeof homeSchema>;
export type AreaInfo = z.infer<typeof areasSchema>["list"][number];
export type Site = z.infer<typeof siteSchema>;
export type Resume = z.infer<typeof resumeSchema>;
export type Settings = z.infer<typeof settingsSchema>;
export type Experience = z.infer<typeof experienceSchema>;
export type Project = z.infer<typeof projectSchema>;
export type Certification = z.infer<typeof certificationSchema>;
export type Skill = z.infer<typeof skillSchema>;
export type SkillGroup = z.infer<typeof skillGroupSchema>;
export type Education = z.infer<typeof educationSchema>;
export type Post = z.infer<typeof postSchema>;
export type Page = z.infer<typeof pageSchema>;
export type DrillCommand = z.infer<typeof drillCommandSchema>;
export type DrillScript = z.infer<typeof drillScriptSchema>;
export type Drill = z.infer<typeof drillSchema>;
export type Resource = z.infer<typeof resourceSchema>;
export type Question = z.infer<typeof questionSchema>;
export type Guest = z.infer<typeof guestSchema>;
export type Backup = z.infer<typeof backupSchema>;
export type SiteContent = z.infer<typeof siteContentSchema>;
