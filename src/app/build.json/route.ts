import { release } from "@/lib/content/build";

export const dynamic = "force-static";

/** Lets the pipeline and the admin see which commit and which content are live. */
export function GET() {
  return Response.json({ commit: release.commit, content_version: release.content_version, built_at: release.built_at });
}
