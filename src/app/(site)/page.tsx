import type { Metadata } from "next";
import { HomePage } from "@/components/home/home-page";
import { JsonLd } from "@/components/json-ld";
import { content } from "@/lib/content/build";
import { drillText, pageMetadata } from "@/lib/content/entries";
import { profileFacts } from "@/lib/content/facts";

const { profile, site } = content.settings;

export const metadata: Metadata = pageMetadata({
  title: `${site.title}: ${profile.headline}`,
  description: site.description,
  path: "/",
  image: "home",
});

export default function Page() {
  return (
    <>
      <JsonLd data={profileFacts()} />
      <HomePage drillText={content.drills[0] ? drillText(content.drills[0].slug) : null} />
    </>
  );
}
