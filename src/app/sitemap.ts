import type { MetadataRoute } from "next";
import { hasDatabase } from "@/lib/api";
import { content } from "@/lib/content/build";
import { LABS } from "@/lib/labs";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

/** The newest of these moments, or nothing. A date nobody can explain is worse than none. */
const latest = (...rows: { updated_at: string }[][]) => rows.flat().map((row) => row.updated_at).sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1);

export default function sitemap(): MetadataRoute.Sitemap {
  // A post that waited for its date became new on that date, not when it was last edited.
  const posts = content.posts.map((post) => ({ ...post, updated_at: [post.updated_at, post.published_at!].sort((a, b) => Date.parse(a) - Date.parse(b))[1]! }));
  const { projects, pages, drills, questions, resources, guests, settings } = content;
  const page = (path: string, lastModified?: string) => ({ url: `${SITE_URL}${path}`, ...(lastModified && { lastModified }) });
  return [
    page("/", latest(posts, projects)),
    page("/resume/"),
    ...(posts.length > 0 ? [page("/blog/", latest(posts))] : []),
    ...posts.map((post) => page(`/blog/${post.slug}/`, post.updated_at)),
    ...projects.map((project) => page(`/projects/${project.slug}/`, project.updated_at)),
    ...settings.areas.list.map((area) => page(`/skills/${area.id}/`)),
    page("/labs/"),
    ...LABS.map((lab) => page(`/labs/${lab.slug}/`)),
    ...(drills.length > 0 ? [page("/labs/on-call/", latest(drills))] : []),
    ...drills.map((drill) => page(`/labs/on-call/${drill.slug}/`, drill.updated_at)),
    ...(questions.length > 0 ? [page("/ask/", questions[0]!.answered_at!)] : []),
    ...(resources.length > 0 ? [page("/library/")] : []),
    ...(guests.length > 0 || (hasDatabase && settings.site.guests_open) ? [page("/guests/")] : []),
    ...pages.map((item) => page(`/${item.slug}/`, item.updated_at)),
  ];
}
