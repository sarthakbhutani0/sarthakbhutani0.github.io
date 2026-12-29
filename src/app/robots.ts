import type { MetadataRoute } from "next";
import { content } from "@/lib/content/build";
import { BASE_PATH, SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: content.settings.site.allow_search_engines
      ? { userAgent: "*", allow: `${BASE_PATH}/`, disallow: `${BASE_PATH}/admin/` }
      : { userAgent: "*", disallow: `${BASE_PATH}/` },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
