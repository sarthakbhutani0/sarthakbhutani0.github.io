import type { Metadata } from "next";
import { Entry } from "@/components/entries/entry";
import { entryBody, entryMetadata, entryParams } from "@/lib/content/entries";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export const generateStaticParams = () => entryParams("pages");

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return entryMetadata("pages", slug, `/${slug}/`);
}

export default async function CustomPage({ params }: Props) {
  const { slug } = await params;
  return <Entry kind="pages" slug={slug} built={entryBody("pages", slug)} />;
}
