"use client";

import Link from "next/link";
import { useContent } from "@/components/content-provider";
import type { Dated } from "@/components/entries/use-latest";
import { ArrowLeft } from "@/components/icons";
import { Lost } from "@/components/lost/lost";
import { DIFFICULTY, DrillGame, type DrillText } from "./drill";
import styles from "./lab.module.css";

/** One drill on a page of its own, so it can be linked to and found. */
export function DrillPage({ slug, built }: { slug: string; built: Dated<DrillText> | null }) {
  const drill = useContent().drills.find((item) => item.slug === slug);
  if (!drill) return <Lost />;
  return (
    <div className={`night ${styles.room}`}>
      <div className="wrap">
        <p className={styles.back}>
          <Link href="/labs/on-call/">
            <ArrowLeft size={17} aria-hidden="true" />
            All pagers
          </Link>
          <span>{DIFFICULTY[drill.difficulty]}</span>
        </p>
        <DrillGame drill={drill} built={built} heading="h1" />
      </div>
    </div>
  );
}
