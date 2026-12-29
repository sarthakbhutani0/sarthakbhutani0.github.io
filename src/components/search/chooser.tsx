"use client";

import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Search, X } from "@/components/icons";
import { marked } from "@/lib/search";
import styles from "./search.module.css";

export interface Choice {
  id: string;
  title: string;
  kind: string;
  icon: ReactNode;
  summary?: string;
  /** Leaves the search open, for things people like to do twice. */
  stay?: boolean;
  run: () => void;
}

interface Props {
  label: string;
  placeholder: string;
  /** What to offer for the words typed so far. */
  choicesFor: (words: string) => Choice[];
  /** Shown when there's nothing to offer. */
  nothing: (words: string) => ReactNode;
  close: () => void;
}

/** A box to type in and a list to pick from, for the site's search and the admin's. */
export function Chooser({ label, placeholder, choicesFor, nothing, close }: Props) {
  const list = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [typed, setTyped] = useState("");
  const [at, setAt] = useState(0);
  const words = useDeferredValue(typed.trim());
  const choices = useMemo(() => choicesFor(words), [choicesFor, words]);
  const chosen = Math.min(at, choices.length - 1);

  useEffect(() => {
    const before = document.activeElement;
    dialog.current!.showModal();
    return () => {
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, []);

  const run = (choice: Choice | undefined) => {
    if (!choice) return;
    if (!choice.stay) close();
    choice.run();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && choices.length > 0) {
      event.preventDefault();
      const next = (chosen + step + choices.length) % choices.length;
      setAt(next);
      document.getElementById(`${list}-${next}`)?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      // The list runs a moment behind fast fingers. Enter goes by what was typed, not by what was drawn.
      const typedNow = typed.trim();
      const now = typedNow === words ? choices : choicesFor(typedNow);
      run(now[Math.min(at, now.length - 1)]);
    }
  };

  return (
    <dialog ref={dialog} className={styles.dialog} aria-label="Search" onClose={close} onClick={(event) => event.target === event.currentTarget && close()}>
      <div className={styles.panel} onKeyDown={onKeyDown}>
        <div className={styles.ask}>
          <Search size={20} aria-hidden="true" />
          <input
            // The dialog was opened to type in, so the cursor starts here.
            autoFocus
            type="text"
            role="combobox"
            aria-label={label}
            aria-expanded={choices.length > 0}
            aria-controls={list}
            aria-activedescendant={choices.length > 0 ? `${list}-${chosen}` : undefined}
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="go"
            placeholder={placeholder}
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value);
              setAt(0);
            }}
          />
          <button type="button" className={styles.close} onClick={close} aria-label="Close the search">
            <X size={22} aria-hidden="true" />
          </button>
        </div>
        <ul id={list} role="listbox" aria-label="Results" className={styles.results} hidden={choices.length === 0}>
          {choices.map((choice, i) => (
            <li
              key={choice.id}
              id={`${list}-${i}`}
              role="option"
              aria-selected={i === chosen}
              onPointerMove={() => setAt(i)}
              onClick={() => run(choice)}
            >
              <span className={styles.icon}>{choice.icon}</span>
              <span className={styles.what}>
                <b>
                  <Marked text={choice.title} typed={words} />
                </b>
                {choice.summary && (
                  <small>
                    <Marked text={choice.summary} typed={words} />
                  </small>
                )}
              </span>
              <span className={styles.kind}>{choice.kind}</span>
            </li>
          ))}
        </ul>
        {words && choices.length === 0 && <div className={styles.none}>{nothing(words)}</div>}
        <p className="visually-hidden" role="status">
          {words && `${choices.length} ${choices.length === 1 ? "result" : "results"}`}
        </p>
        <p className={styles.keys} aria-hidden="true">
          <kbd>↑</kbd>
          <kbd>↓</kbd> to choose, <kbd>Enter</kbd> to open, <kbd>Esc</kbd> to leave
        </p>
      </div>
    </dialog>
  );
}

const Marked = ({ text, typed }: { text: string; typed: string }) =>
  typed ? marked(text, typed).map((part, i) => (part.hit ? <mark key={i}>{part.text}</mark> : part.text)) : text;
