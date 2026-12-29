"use client";

import { useCallback, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ApiError } from "@/lib/api";
import styles from "./sending.module.css";

export type Value = (name: string) => string;

/**
 * For a form and the thanks that take its place. The button somebody pressed is gone by then, so
 * what came instead gets the focus: a phone scrolls to it, a screen reader reads it, and the
 * keyboard goes on from there. Nothing moves before somebody has pressed something.
 */
export function useSwap() {
  const swapped = useRef(false);
  const place = useCallback((element: HTMLElement | null) => {
    if (swapped.current) element?.focus();
  }, []);
  const swap = useCallback(() => {
    swapped.current = true;
  }, []);
  return { place, swap };
}

/** What every form here has in common: sending once, saying so, and keeping the words if it fails. */
export function useSending(send: (value: Value) => Promise<unknown>) {
  const [state, setState] = useState<"ready" | "sending" | "sent">("ready");
  const [error, setError] = useState<string | null>(null);
  const { place, swap } = useSwap();

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === "sending") return;
    const data = new FormData(event.currentTarget);
    setState("sending");
    setError(null);
    try {
      await send((name) => String(data.get(name) ?? "").trim());
      swap();
      setState("sent");
    } catch (problem) {
      setError((problem instanceof ApiError && problem.hint) || "That didn't go through. Check your connection and try again. What you wrote is still here.");
      setState("ready");
    }
  };
  return { state, error, onSubmit, place, again: () => setState("ready") };
}

/** People never see this field. Programs that fill in forms tend to complete it, and give themselves away. */
export const Trap = () => (
  <label className="visually-hidden" aria-hidden="true">
    Leave this empty
    <input name="website" tabIndex={-1} autoComplete="off" />
  </label>
);

export function Send({ state, error, children }: { state: "ready" | "sending" | "sent"; error: string | null; children: ReactNode }) {
  return (
    <>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <button type="submit" className="button" disabled={state === "sending"}>
        {state === "sending" ? "Sending" : children}
      </button>
    </>
  );
}
