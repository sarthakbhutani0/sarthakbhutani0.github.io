/** The IndexNow key of a site: any fixed string will do, as long as the site shows the same one. */
export async function searchKey(siteUrl: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`indexnow ${siteUrl}`));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("").slice(0, 32);
}
