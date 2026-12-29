"use client";

import { useRef, useState } from "react";
import { Download } from "@/components/icons";
import { backupSchema, FORMAT, type Backup } from "@/lib/content/schema";
import { today } from "@/lib/dates";
import styles from "./admin.module.css";
import { ask, db, messageOf } from "./db";
import { useConfirm } from "./dialog";
import { Said, type Note } from "./screen";
import { useStore } from "./store";
import { count } from "./text";

export function BackupSettings() {
  const { rows, settings, reload } = useStore();
  const confirm = useConfirm();
  const input = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<Note>({ text: "" });

  const download = () => {
    const values = Object.fromEntries(Object.values(settings).map((row) => [row.key, row.value]));
    const backup = backupSchema.safeParse({ format: FORMAT, settings: values, ...rows });
    if (!backup.success) {
      setNote({ bad: true, text: `Something stored in the database isn't valid, so it can't be backed up: ${backup.error.issues[0]?.path.join(", ")}` });
      return;
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(backup.data, null, 2)], { type: "application/json" }));
    link.download = `site-backup-${today()}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    setNote({ text: "Downloaded." });
  };

  const restore = async (file: File) => {
    let backup: Backup;
    try {
      const checked = backupSchema.safeParse(JSON.parse(await file.text()));
      if (!checked.success) throw new Error();
      backup = checked.data;
    } catch {
      setNote({ bad: true, text: "That file isn't a backup of this site. Nothing was changed." });
      return;
    }
    const sure = await confirm({
      title: "Replace everything with this backup?",
      text: `It has ${count(backup.posts.length, "post")}, ${count(backup.projects.length, "project")}, ${count(backup.drills.length, "drill")} and ${count(backup.certifications.length, "certification")}. What's on your site now will be gone, so download a backup of that first.`,
      yes: "Replace everything",
    });
    if (!sure) return;
    try {
      await ask(db().rpc("import_content", { content: backup }));
      await reload();
      setNote({ text: "Restored. Your site now shows the backup." });
    } catch (error) {
      setNote({ bad: true, text: `${messageOf(error)} Nothing was changed.` });
    }
  };

  return (
    <div className={styles.narrow}>
      <p>
        The free database plan makes no backups of its own, so download one now and then. It has everything you&apos;ve written, drafts included. It doesn&apos;t have uploaded files or messages in it.
      </p>
      <div className={styles.buttons}>
        <button type="button" className="button small" onClick={download}>
          <Download size={18} aria-hidden="true" />
          Download a backup
        </button>
        <button type="button" className="button small quiet" onClick={() => input.current?.click()}>
          Restore from a file
        </button>
        <input
          ref={input}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void restore(file);
          }}
        />
      </div>
      <Said note={note} />
    </div>
  );
}
