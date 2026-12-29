import type { Backup, DrillScript, SiteContent } from "./schema.ts";

type Rows = Omit<Backup, "format">;

/**
 * Reduces everything to what visitors may see, in display order. The database applies the
 * same rules in site_content(); this copy is for running from the seed file.
 */
export function publicContent(all: Rows, now: Date): Omit<SiteContent, "version"> {
  const visible = <T extends { visible: boolean }>(rows: T[]) => rows.filter((r) => r.visible);
  const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position;
  const live = all.posts.filter((p) => p.status === "published" && p.published_at && new Date(p.published_at) <= now);

  return {
    as_of: now.toISOString().slice(0, 10),
    settings: all.settings,
    experience: visible(all.experience).sort((a, b) => b.started_on.localeCompare(a.started_on)),
    projects: visible(all.projects).sort(byPosition),
    // Newest first, and the ones still being studied for at the end.
    certifications: visible(all.certifications).sort(
      (a, b) => (b.issued_on ?? "").localeCompare(a.issued_on ?? "") || a.name.localeCompare(b.name),
    ),
    skill_groups: visible(all.skill_groups).sort(byPosition),
    education: visible(all.education).sort((a, b) => b.finished - a.finished),
    posts: live.sort((a, b) => b.published_at!.localeCompare(a.published_at!)),
    pages: all.pages.filter((p) => p.status === "published").sort(byPosition),
    drills: visible(all.drills).sort(byPosition),
    resources: visible(all.resources).sort(byPosition),
    questions: all.questions.filter((q) => q.status === "published").sort((a, b) => b.answered_at!.localeCompare(a.answered_at!)),
    guests: all.guests.filter((g) => g.status === "shown").sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 300),
    thanks: {},
  };
}

const NO_SCRIPT: DrillScript = { prompt: "", metric: "", commands: [], hints: [], solution: [] };

/** Drops the long texts, so a page only carries what its lists and links need. */
export function withoutBodies(content: SiteContent): SiteContent {
  const strip = <T extends { body: string }>(rows: T[]) => rows.map((r) => ({ ...r, body: "" }));
  return {
    ...content,
    settings: { ...content.settings, areas: { list: strip(content.settings.areas.list) } },
    posts: strip(content.posts),
    pages: strip(content.pages),
    projects: strip(content.projects),
    drills: content.drills.map((d) => ({ ...d, lesson: "", script: NO_SCRIPT })),
    questions: content.questions.map((q) => ({ ...q, answer: "" })),
  };
}
