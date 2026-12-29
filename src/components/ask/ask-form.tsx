"use client";

import { Send, Trap, useSending } from "@/components/forms/sending";
import { Check } from "@/components/icons";
import { askQuestion } from "@/lib/api";
import styles from "./ask.module.css";

/** A question for the owner, on its own or about one post. */
export function AskForm({ about = "", title }: { about?: string; title: string }) {
  const { state, error, onSubmit, place, again } = useSending((value) => askQuestion({ question: value("question"), name: value("name"), about, website: value("website") }));

  if (state === "sent") {
    return (
      <div ref={place} tabIndex={-1} className={styles.sent} role="status">
        <span className="sign">
          <Check size={26} aria-hidden="true" />
        </span>
        <div>
          <p className={styles.formTitle}>Got it, thanks.</p>
          <p>If I can answer it, it shows up on this site, so come back in a few days.</p>
          <button type="button" className="button small" onClick={again}>
            Ask another one
          </button>
        </div>
      </div>
    );
  }
  return (
    <form ref={place} tabIndex={-1} className={styles.form} onSubmit={onSubmit}>
      <p className={styles.formTitle}>{title}</p>
      <label className="field">
        Your question
        <textarea name="question" required minLength={10} maxLength={600} rows={4} />
      </label>
      <label className="field">
        <span>
          Your name <small>(only if you like, it&apos;s shown next to the question)</small>
        </span>
        <input name="name" maxLength={40} autoComplete="nickname" />
      </label>
      <Trap />
      <Send state={state} error={error}>
        Send
      </Send>
    </form>
  );
}
