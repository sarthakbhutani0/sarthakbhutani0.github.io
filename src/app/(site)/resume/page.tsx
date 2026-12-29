import type { Metadata } from "next";
import { ResumePage } from "@/components/resume/resume-page";
import { content } from "@/lib/content/build";
import { pageMetadata } from "@/lib/content/entries";

const { profile } = content.settings;

export const metadata: Metadata = pageMetadata({
  title: "Résumé",
  description: `${profile.name}, ${profile.headline.toLowerCase()}. Experience, projects, skills and certifications.`,
  path: "/resume/",
  image: "resume",
});

export default function Page() {
  return <ResumePage />;
}
