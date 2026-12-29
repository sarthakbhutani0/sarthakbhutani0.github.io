/** A small made-up site, so the tests don't depend on what the real one says today. */
import { AREAS } from "../src/lib/areas.ts";
import { SECTIONS } from "../src/lib/content/kinds.ts";
import { backupSchema, type Backup } from "../src/lib/content/schema.ts";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const when = "2026-01-01T00:00:00.000Z";
const day = (d: number) => `2026-01-0${d}T00:00:00.000Z`;

export const IDS = { box: id(1), oldBox: id(2), project: id(11), otherProject: id(12), post: id(21), note: id(22), draft: id(23), drill: id(41), question: id(61), guest: id(71) };

export const fixture = (): Backup =>
  backupSchema.parse({
    format: 2,
    settings: {
      profile: { name: "Ada Example", headline: "Keeps things running", location: "Somewhere", email: "", links: [{ label: "GitHub", url: "https://github.com/octocat" }] },
      home: {
        title: "It runs.", intro: "Have a look.", unplugged_title: "Still running.", unplugged: "{names} is off.", crowded_title: "Mostly.", crowded: "{names} is off and {count} have no bay.", down_title: "All off.", down: "Oh dear.",
        sections: SECTIONS.map((section) => ({ id: section, title: section, intro: "", visible: true })),
      },
      areas: { list: AREAS.map((area) => ({ id: area, name: `Area ${area}`, intro: `About ${area}`, body: `Long words about ${area}` })) },
      site: {
        title: "Ada Example", description: "A made-up site for tests", footer_note: "", guests_intro: "", library_intro: "", status_url: "",
        contact_form: true, questions_open: true, guests_open: true, count_views: true, allow_search_engines: true, google_code: "", bing_code: "",
      },
      resume: { summary: "Did things.", show_projects: true, file_url: "" },
    },
    experience: [
      { id: IDS.box, kind: "job", company: "Now Ltd", label: "NOW", tape: "", area: "ai", title: "Engineer", location: "", started_on: "2024-01-01", ended_on: null, story: "Busy.", points: ["Did a thing"], visible: true },
      { id: IDS.oldBox, kind: "freelance", company: "Then Ltd", label: "THEN", tape: "DO NOT UNPLUG", area: "networking", title: "Junior", location: "", started_on: "2020-01-01", ended_on: "2023-12-31", story: "Learnt a lot.", points: [], visible: true },
    ],
    projects: [
      { id: IDS.project, slug: "first-project", title: "First project", summary: "About it", before: "", after: "", result: "", area: "ai", experience_id: IDS.box, finished: true, body: "First words", tags: [], links: [], cover: "", visible: true, position: 0, updated_at: when },
      { id: IDS.otherProject, slug: "second-project", title: "Second project", summary: "About it", before: "", after: "", result: "", area: "security", experience_id: null, finished: false, body: "Second words", tags: ["x"], links: [], cover: "", visible: true, position: 1, updated_at: when },
    ],
    certifications: [
      { id: id(31), name: "Earned one", short_name: "ONE", issuer: "Them", area: "ai", issued_on: "2025-05-05", expires_on: "2099-01-01", verify_url: "https://example.com/one", visible: true },
      { id: id(32), name: "Not yet", short_name: "TWO", issuer: "Them", area: "ai", issued_on: null, expires_on: null, verify_url: "", visible: true },
    ],
    skill_groups: [{ id: id(51), name: "Tools", area: "infrastructure", skills: [{ name: "Hammer", level: "work", note: "Every day", box: IDS.box }], visible: true, position: 0 }],
    education: [{ id: id(52), degree: "Degree", school: "School", location: "", finished: 2016, visible: true }],
    posts: [
      { id: IDS.post, slug: "live-post", kind: "article", area: "ai", title: "Live post", summary: "About it", body: "Post words", tags: ["x"], series: "Set", cover: "", status: "published", published_at: day(2), updated_at: when },
      { id: IDS.note, slug: "live-note", kind: "note", area: "security", title: "Live note", summary: "About it", body: "Note words", tags: [], series: "Set", cover: "", status: "published", published_at: day(1), updated_at: when },
      { id: IDS.draft, slug: "draft-post", kind: "article", area: "ai", title: "Secret draft", summary: "Secret", body: "Secret words", tags: [], series: "", cover: "", status: "draft", published_at: null, updated_at: when },
    ],
    pages: [{ id: id(24), slug: "about-this", title: "About this", summary: "", body: "Page words", in_nav: true, status: "published", position: 0, updated_at: when }],
    drills: [
      {
        id: IDS.drill, slug: "a-drill", title: "A drill", summary: "About it", area: "infrastructure", difficulty: 1, pager: "It broke.",
        script: {
          prompt: "$", metric: "Errors",
          commands: [
            { match: ["look"], output: "It is off.", sets: ["looked"], label: "Look" },
            { match: ["fix", "fix *"], when: ["looked"], output: "Done.", sets: ["fixed"] },
            { match: ["fix"], output: "Fix what?" },
          ],
          hints: ["Look first"], solution: ["look", "fix it"],
        },
        lesson: "Drill words", visible: true, position: 0, updated_at: when,
      },
    ],
    resources: [{ id: id(53), kind: "book", title: "A book", by: "Someone", url: "https://example.com/book", note: "", area: "ai", visible: true, position: 0 }],
    questions: [
      { id: IDS.question, name: "Bo", question: "How do you do it?", answer: "Slowly", post_id: IDS.post, status: "published", created_at: day(1), answered_at: day(2) },
      { id: id(62), name: "", question: "Secret question?", answer: "", post_id: null, status: "new", created_at: day(3), answered_at: null },
    ],
    guests: [
      { id: IDS.guest, name: "Cy", message: "Hello", colour: "graphite", status: "shown", created_at: day(1) },
      { id: id(72), name: "Secret guest", message: "", colour: "ai", status: "new", created_at: day(2) },
    ],
  });
