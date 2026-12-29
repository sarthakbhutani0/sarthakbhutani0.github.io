import { content } from "@/lib/content/build";
import { renderMarkdown } from "@/lib/markdown";
import { BASE_PATH, SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

const escape = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

/** Readers show posts away from this site, so its own links and images need full addresses. */
function forReaders(markdown: string): string {
  const origin = new URL(SITE_URL).origin;
  return renderMarkdown(markdown).html.replaceAll(new RegExp(`(href|src)="(${BASE_PATH}/[^/"][^"]*)"`, "g"), `$1="${origin}$2"`);
}

export function GET() {
  const { site } = content.settings;
  const items = content.posts.map((post) => {
    const url = `${SITE_URL}/blog/${post.slug}/`;
    return [
      "<item>",
      `<title>${escape(post.title)}</title>`,
      `<link>${url}</link>`,
      `<guid isPermaLink="true">${url}</guid>`,
      `<pubDate>${new Date(post.published_at!).toUTCString()}</pubDate>`,
      ...[content.settings.areas.list.find((area) => area.id === post.area)!.name, ...post.tags].map((tag) => `<category>${escape(tag)}</category>`),
      `<description>${escape(post.summary)}</description>`,
      `<content:encoded>${escape(forReaders(post.body))}</content:encoded>`,
      "</item>",
    ].join("\n");
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
<channel>
<title>${escape(site.title)}</title>
<link>${SITE_URL}/</link>
<description>${escape(site.description)}</description>
<language>en</language>
<atom:link href="${SITE_URL}/feed.xml" rel="self" type="application/rss+xml"/>
${items.join("\n")}
</channel>
</rss>
`;
  return new Response(xml, { headers: { "content-type": "application/rss+xml; charset=utf-8" } });
}
