import type { MetadataRoute } from "next";
import { content } from "@/lib/content/build";
import { BASE_PATH } from "@/lib/site";

export const dynamic = "force-static";

/** What a phone needs to put the site on its home screen. */
export default function manifest(): MetadataRoute.Manifest {
  const { site, profile } = content.settings;
  return {
    name: site.title,
    short_name: profile.name.split(" ")[0],
    description: site.description,
    start_url: `${BASE_PATH}/`,
    display: "browser",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: `${BASE_PATH}/icon.svg`, sizes: "any", type: "image/svg+xml" },
      { src: `${BASE_PATH}/apple-icon.png`, sizes: "180x180", type: "image/png" },
    ],
  };
}
