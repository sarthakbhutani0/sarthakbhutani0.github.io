"use client";

import type { ComponentProps } from "react";
import { useContent } from "@/components/content-provider";
import { hasDatabase } from "@/lib/api";
import type { SectionId, SiteContent } from "@/lib/content/schema";
import { Certificates } from "./certificates";
import { Contact } from "./contact";
import { Labs } from "./labs";
import { Questions } from "./questions";
import { Skills } from "./skills";
import { Stage } from "./stage";
import { Writing } from "./writing";

/** A part with nothing to show is left out, even when it's switched on. */
const HAS: Record<SectionId, (content: SiteContent) => boolean> = {
  work: ({ experience }) => experience.length > 0,
  labs: () => true,
  skills: ({ skill_groups }) => skill_groups.length > 0,
  certifications: ({ certifications, education }) => certifications.length + education.length > 0,
  writing: ({ posts }) => posts.length > 0,
  questions: ({ questions, settings }) => questions.length > 0 || (hasDatabase && settings.site.questions_open),
  contact: () => true,
};

/** The parts come in the owner's order. Work is always first, because it shares its stage with the opening. */
export function HomePage({ drillText }: { drillText: ComponentProps<typeof Labs>["drillText"] }) {
  const content = useContent();
  const parts = content.settings.home.sections.filter((section) => section.visible && HAS[section.id](content));
  return (
    <>
      <Stage work={parts.find((part) => part.id === "work") ?? null} />
      {parts.map(({ id, title, intro }) => {
        const text = { title, intro };
        switch (id) {
          case "work":
            return null;
          case "labs":
            return <Labs key={id} {...text} drillText={drillText} />;
          case "skills":
            return <Skills key={id} {...text} />;
          case "certifications":
            return <Certificates key={id} {...text} />;
          case "writing":
            return <Writing key={id} {...text} />;
          case "questions":
            return <Questions key={id} {...text} />;
          case "contact":
            return <Contact key={id} {...text} />;
        }
      })}
    </>
  );
}
