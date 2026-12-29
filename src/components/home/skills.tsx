import { SkillWall } from "@/components/skills/skill-wall";
import { Part, type PartProps } from "./part";

export const Skills = (part: PartProps) => (
  <Part id="skills" tone="paper" {...part}>
    <SkillWall />
  </Part>
);
