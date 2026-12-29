import type { Metadata } from "next";
import { JsonLd } from "@/components/json-ld";
import { DrillPage } from "@/components/labs/drill-page";
import { content } from "@/lib/content/build";
import { drillText, entryParams, NO_ENTRIES, pageMetadata } from "@/lib/content/entries";
import { trailFacts } from "@/lib/content/facts";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => entryParams("drills");

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const drill = content.drills.find((item) => item.slug === slug);
  if (!drill) return { robots: { index: false } };
  return pageMetadata({ title: `${drill.title}: a troubleshooting drill`, description: drill.summary, path: `/labs/on-call/${slug}/`, image: `drills-${slug}` });
}

export default async function Drill({ params }: Props) {
  const { slug } = await params;
  const drill = content.drills.find((item) => item.slug === slug);
  return (
    <>
      {drill && <JsonLd data={trailFacts(["Labs", "/labs/"], ["On call", "/labs/on-call/"], [drill.title, `/labs/on-call/${slug}/`])} />}
      <DrillPage slug={slug} built={slug === NO_ENTRIES ? null : drillText(slug)} />
    </>
  );
}
