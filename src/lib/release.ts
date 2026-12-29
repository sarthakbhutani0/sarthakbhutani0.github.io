/** What was built and when. Written by the pipeline into src/generated/release.json. */
export interface Release {
  built_at: string;
  /** The commit's full id. Empty for a local build. */
  commit: string;
  /** The database's site_version() at build time. "seed" when no database is connected. */
  content_version: string;
  /** owner/name on GitHub. Empty for a local build. */
  repository: string;
}
