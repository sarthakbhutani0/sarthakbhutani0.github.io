import type { Experience, Level } from "@/lib/content/schema";
import styles from "./skills.module.css";

/** What each level is called on its button. */
export const LEVEL: Record<Level, string> = { work: "Used at work", built: "Built with it", exam: "Studied", learning: "Still learning" };

/** The small light in front of a skill. The buttons above the list say what each one means. */
export const Mark = ({ level }: { level: Level }) => <i className={styles.mark} data-level={level} aria-hidden="true" />;

/** The answer to "how well do you know it?" */
export function levelSays(level: Level, job?: Pick<Experience, "label" | "kind">): string {
  if (level === "work") return !job ? "Used at work" : job.kind === "freelance" ? "Used in my freelance work" : `Used at ${job.label}`;
  if (level === "built") return "Used it to build something of my own";
  if (level === "exam") return "Passed an exam or finished a course in it";
  return "Learning it now";
}
