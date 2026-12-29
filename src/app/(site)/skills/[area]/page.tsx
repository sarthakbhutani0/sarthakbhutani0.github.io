import type { Metadata } from "next";
import { AreaHub } from "@/components/skills/area-hub";
import { AREAS, type Area } from "@/lib/areas";
import { content } from "@/lib/content/build";
import { pageMetadata } from "@/lib/content/entries";
import { renderMarkdown } from "@/lib/markdown";

type Props = { params: Promise<{ area: Area }> };

const about = (area: Area) => content.settings.areas.list.find(({ id }) => id === area)!;

export const dynamicParams = false;
export const generateStaticParams = () => AREAS.map((area) => ({ area }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { area } = await params;
  const { name, intro } = about(area);
  return pageMetadata({ title: `${name}: skills, projects and notes`, description: intro, path: `/skills/${area}/`, image: `skills-${area}` });
}

export default async function AreaPage({ params }: Props) {
  const { area } = await params;
  return <AreaHub area={area} html={renderMarkdown(about(area).body).html} />;
}
