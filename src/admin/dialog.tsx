"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "@/components/icons";
import styles from "./admin.module.css";

/**
 * The browser's own dialog: it traps focus, closes with Escape and dims the page. It's put at
 * the end of the page, because one opened from a form may have a form of its own.
 */
export function Dialog({ title, onClose, size, dark, children }: { title: string; onClose: () => void; size?: "wide" | "huge"; dark?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return createPortal(
    <dialog
      ref={ref}
      className={`${styles.dialog} ${dark ? "night" : ""}`}
      data-size={size}
      data-dark={dark || undefined}
      aria-label={title}
      onCancel={(event) => (event.preventDefault(), onClose())}
      // React passes events on to where the dialog was opened from. The form there mustn't hear them.
      onKeyDown={(event) => event.stopPropagation()}
      onSubmit={(event) => event.stopPropagation()}
    >
      <header>
        <h2>{title}</h2>
        <button type="button" className={styles.icon} onClick={onClose} aria-label="Close">
          <X size={20} aria-hidden="true" />
        </button>
      </header>
      {children}
    </dialog>,
    document.body,
  );
}

interface Question {
  title: string;
  text: string;
  /** What the confirming button says, such as "Delete post". */
  yes: string;
  no?: string;
  /** For answers that lose nothing. */
  calm?: boolean;
}

const Confirm = createContext<(question: Question) => Promise<boolean>>(async () => false);
export const useConfirm = () => useContext(Confirm);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [asked, setAsked] = useState<(Question & { answer: (yes: boolean) => void }) | null>(null);

  const confirm = useCallback(
    (question: Question) =>
      new Promise<boolean>((resolve) => {
        setAsked({
          ...question,
          answer: (yes) => {
            setAsked(null);
            resolve(yes);
          },
        });
      }),
    [],
  );

  return (
    <Confirm value={confirm}>
      {children}
      {asked && (
        <Dialog title={asked.title} onClose={() => asked.answer(false)}>
          <p>{asked.text}</p>
          <div className={styles.buttons}>
            <button type="button" className={`button small ${asked.calm ? "" : styles.danger}`} onClick={() => asked.answer(true)}>
              {asked.yes}
            </button>
            <button type="button" className="button small quiet" onClick={() => asked.answer(false)}>
              {asked.no ?? "Cancel"}
            </button>
          </div>
        </Dialog>
      )}
    </Confirm>
  );
}
