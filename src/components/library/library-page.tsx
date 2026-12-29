"use client";

import Link from "next/link";
import { useContent } from "@/components/content-provider";
import { Opening } from "@/components/entries/opening";
import styles from "./library.module.css";
import { Reading } from "./reading";

export function LibraryPage() {
  const { settings, resources } = useContent();
  return (
    <>
      <Opening title="Library" summary={settings.site.library_intro} />
      <div className={`wrap ${styles.library}`}>
        {resources.length === 0 && <p>The shelves are empty for now.</p>}
        {settings.areas.list.map((area) => {
          const own = resources.filter((resource) => resource.area === area.id);
          return own.length > 0 ? (
            <section key={area.id} className={`split ${styles.shelf}`}>
              <h2>
                <Link href={`/skills/${area.id}/`}>{area.name}</Link>
              </h2>
              <Reading resources={own} />
            </section>
          ) : null;
        })}
      </div>
    </>
  );
}
