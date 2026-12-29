/** Values fixed at build time. Everything an editor can change lives in the content instead. */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");

/** In the head of every page, for the uptime monitor to look for. No edit in the admin can remove it. */
export const UPTIME_PHRASE = "The site is up";

/** Adds the base path to a file or page on this site; leaves other addresses alone. */
export function local(path: string): string {
  return path.startsWith("/") && !path.startsWith("//") ? `${BASE_PATH}${path}` : path;
}

/** Full address of a page, for feeds, the sitemap and share previews. */
export function absolute(path: string): string {
  return path.startsWith("/") ? `${SITE_URL}${path}` : path;
}
