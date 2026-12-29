export interface SitemapPage {
  url: string;
  /** When its words last changed. Null when the page doesn't say. */
  changed: string | null;
}

export const readSitemap = (xml: string): SitemapPage[] =>
  [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(([, entry]) => ({
    url: /<loc>([^<]+)<\/loc>/.exec(entry!)?.[1]?.trim().replaceAll("&amp;", "&") ?? "",
    changed: /<lastmod>([^<]+)<\/lastmod>/.exec(entry!)?.[1] ?? null,
  }));

/** The pages that changed after a moment. Without one there was no site before, so all of them are new. */
export const changedSince = (pages: SitemapPage[], moment: string): string[] =>
  pages.filter(({ changed }) => !moment || (changed !== null && Date.parse(changed) > Date.parse(moment))).map(({ url }) => url);
