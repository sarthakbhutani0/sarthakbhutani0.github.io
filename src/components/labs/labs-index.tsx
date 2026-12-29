"use client";

import { useContent } from "@/components/content-provider";
import { Opening } from "@/components/entries/opening";
import styles from "./lab.module.css";
import { LabCards } from "./lab-cards";
import { Shelf } from "./shelf";

export function LabsIndex() {
  const { settings, drills } = useContent();
  const section = settings.home.sections.find(({ id }) => id === "labs");
  return (
    <>
      <Opening title={section?.title ?? "Labs"} summary={section?.intro} />
      <div className={`night ${styles.room}`}>
        <div className="wrap">
          <LabCards level="h2" />
          {drills.length > 0 && (
            <section className={styles.under}>
              <h2 className="heading">What&apos;s ringing</h2>
              <Shelf level="h3" />
            </section>
          )}
        </div>
      </div>
    </>
  );
}

export function OnCallIndex() {
  const { drills } = useContent();
  return (
    <>
      <Opening
        title="On call"
        summary="Pick a pager. Behind each one is a machine with something wrong with it, and a terminal. The machines are pretend. The ways they break aren't."
      />
      <div className={`night ${styles.room}`}>
        <div className="wrap">{drills.length > 0 ? <Shelf /> : <p>Nothing is ringing. Enjoy it.</p>}</div>
      </div>
    </>
  );
}
