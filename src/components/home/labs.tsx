"use client";

import { useContent } from "@/components/content-provider";
import type { Dated } from "@/components/entries/use-latest";
import { DrillGame, type DrillText } from "@/components/labs/drill";
import { LabCards } from "@/components/labs/lab-cards";
import styles from "./labs.module.css";
import { Part, type PartProps } from "./part";

/** The first drill, ready to play right here, because a link to a game gets fewer players than a game. */
export function Labs({ drillText, ...part }: PartProps & { drillText: (Dated<DrillText> & { slug: string }) | null }) {
  const [first] = useContent().drills;
  return (
    <Part id="labs" tone="night" {...part}>
      {first && <DrillGame drill={first} built={drillText?.slug === first.slug ? drillText : null} heading="h3" />}
      <div className={styles.more}>
        <LabCards />
      </div>
    </Part>
  );
}
