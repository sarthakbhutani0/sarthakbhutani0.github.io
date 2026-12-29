import { ArrowUpRight } from "@/components/icons";
import { SmartLink } from "@/components/smart-link";
import type { Resource, ResourceKind } from "@/lib/content/schema";
import styles from "./library.module.css";

export const RESOURCE: Record<ResourceKind, string> = { video: "Video", course: "Course", book: "Book", docs: "Docs", tool: "Tool", article: "Article" };

/** Things worth watching or reading, each with a line about why. */
export function Reading({ resources }: { resources: Resource[] }) {
  return (
    <ul className={styles.reading}>
      {resources.map((resource) => (
        <li key={resource.id} id={resource.id}>
          <span className={styles.kind}>{RESOURCE[resource.kind]}</span>
          <div>
            <h3>
              <SmartLink href={resource.url}>
                {resource.title}
                <ArrowUpRight size={17} aria-hidden="true" />
              </SmartLink>
            </h3>
            {resource.by && <p className={styles.by}>{resource.by}</p>}
            {resource.note && <p>{resource.note}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}
