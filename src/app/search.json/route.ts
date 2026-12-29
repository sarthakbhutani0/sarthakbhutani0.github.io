import { content } from "@/lib/content/build";
import { plainText } from "@/lib/markdown";
import type { Bodies } from "@/lib/search";

export const dynamic = "force-static";

/** The words inside every long text, for the search. Titles and summaries are in the page already. */
export function GET() {
  const bodies: Bodies = {};
  for (const area of content.settings.areas.list) bodies[`/skills/${area.id}/`] = plainText(area.body);
  for (const post of content.posts) bodies[`/blog/${post.slug}/`] = plainText(post.body);
  for (const project of content.projects) bodies[`/projects/${project.slug}/`] = plainText(project.body);
  for (const page of content.pages) bodies[`/${page.slug}/`] = plainText(page.body);
  for (const question of content.questions) bodies[`/ask/#${question.id}`] = plainText(question.answer);
  return Response.json(Object.fromEntries(Object.entries(bodies).filter(([, words]) => words)));
}
