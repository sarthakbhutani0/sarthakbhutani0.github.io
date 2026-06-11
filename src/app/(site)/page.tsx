import type { ReactNode } from "react";
import { getPublishedProjects, getSiteConfig, getTextBlocks } from "@/lib/data";
import { Hero } from "@/components/site/hero";
import { About } from "@/components/site/about";
import { Skills } from "@/components/site/skills";
import { ProjectsGallery } from "@/components/site/projects-gallery";
import { ContactSection } from "@/components/site/contact-form";

export default async function HomePage() {
  const [config, blocks, projects] = await Promise.all([
    getSiteConfig(),
    getTextBlocks(),
    getPublishedProjects(),
  ]);

  const block = (key: string) => blocks[key]?.value ?? "";

  // Sections render in the order configured in the admin dashboard;
  // disabled sections are skipped entirely.
  const sections: Record<string, ReactNode> = {
    hero: (
      <Hero
        key="hero"
        config={config}
        headline={block("hero.headline")}
        subheadline={block("hero.subheadline")}
      />
    ),
    about: <About key="about" config={config} body={block("about.body")} />,
    skills: <Skills key="skills" skills={config.skills} />,
    projects: <ProjectsGallery key="projects" projects={projects} />,
    contact: <ContactSection key="contact" blurb={block("contact.blurb")} email={config.email} />,
  };

  return <>{config.sections.filter((s) => s.enabled).map((s) => sections[s.key] ?? null)}</>;
}
