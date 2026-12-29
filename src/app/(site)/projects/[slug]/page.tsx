import type { Metadata } from "next";
import { Entry } from "@/components/entries/entry";
import { JsonLd } from "@/components/json-ld";
import { content } from "@/lib/content/build";
import { entryBody, entryMetadata, entryParams } from "@/lib/content/entries";
import { trailFacts } from "@/lib/content/facts";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export const generateStaticParams = () => entryParams("projects");

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return entryMetadata("projects", slug, `/projects/${slug}/`);
}

export default async function Project({ params }: Props) {
  const { slug } = await params;
  const project = content.projects.find((item) => item.slug === slug);
  return (
    <>
      {project && <JsonLd data={trailFacts(["Work", "/#work"], [project.title, `/projects/${slug}/`])} />}
      <Entry kind="projects" slug={slug} built={entryBody("projects", slug)} />
    </>
  );
}
