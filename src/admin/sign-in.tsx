"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { RackIcon } from "@/components/rack-icon";
import styles from "./admin.module.css";
import { ask, db, explain, messageOf } from "./db";
import { isIdle, setKeep } from "./idle";

/** Where someone is between arriving and being let in. */
export type Phase = "checking" | "signed-out" | "second-step" | "not-owner" | "ready" | "unreachable";

async function findPhase(): Promise<Phase> {
  const { session } = (await db().auth.getSession()).data;
  if (!session) return "signed-out";
  if (isIdle()) {
    await db().auth.signOut({ scope: "local" });
    return "signed-out";
  }
  const { data: level } = await db().auth.mfa.getAuthenticatorAssuranceLevel();
  if (level && level.nextLevel === "aal2" && level.currentLevel !== "aal2") return "second-step";
  return (await ask<boolean>(db().rpc("is_admin"))) ? "ready" : "not-owner";
}

export function usePhase(): [Phase, () => void] {
  const [phase, setPhase] = useState<Phase>("checking");
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    let current = true;
    findPhase().then(
      (found) => current && setPhase(found),
      () => current && setPhase((now) => (now === "ready" ? now : "unreachable")),
    );
    return () => {
      current = false;
    };
  }, [turn]);

  useEffect(() => {
    // Supabase must not be called from inside this handler, so it only asks for another look.
    const { data } = db().auth.onAuthStateChange((event) => {
      if (event !== "TOKEN_REFRESHED" && event !== "INITIAL_SESSION") setTurn((now) => now + 1);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return [phase, () => setTurn((now) => now + 1)];
}

/** The card you have to get past. The mark on it shakes its head at a wrong password. */
export function Door({ busy, tries = 0, children }: { busy?: boolean; tries?: number; children: ReactNode }) {
  return (
    <main className={styles.gate}>
      <div className={styles.card}>
        {/* A new one for every try, so it shakes every time. The form next to it has to stay the same one. */}
        <div key={tries} className={styles.mark} data-no={tries > 0 || undefined} data-busy={busy || undefined}>
          <RackIcon />
        </div>
        {children}
      </div>
    </main>
  );
}

export function Gate({ phase, retry, returning }: { phase: Phase; retry: () => void; returning: boolean }) {
  if (phase === "signed-out") return <SignIn returning={returning} />;
  if (phase === "second-step") return <SecondStep />;
  return (
    <Door busy={phase === "checking"}>
      {phase === "checking" && <p role="status">Opening the admin</p>}
      {phase === "not-owner" && (
        <>
          <h1>This account doesn&apos;t own the site</h1>
          <p>Sign in with the address saved as ADMIN_EMAIL in the repository&apos;s secrets. If you changed it recently, run the deploy workflow once so the database hears about it.</p>
          <button type="button" className="button" onClick={() => void db().auth.signOut()}>
            Sign out
          </button>
        </>
      )}
      {phase === "unreachable" && (
        <>
          <h1>The database isn&apos;t answering</h1>
          <p>Your site is still up, because its pages don&apos;t need the database. Check your connection first. If that&apos;s fine, open your project in Supabase: free projects pause after a quiet week, and one click wakes them.</p>
          <button type="button" className="button" onClick={retry}>
            Try again
          </button>
        </>
      )}
    </Door>
  );
}

/** The lights go out, as on the site when everything is down, for as long as the answer is no. */
function useAlarm(on: boolean) {
  useEffect(() => {
    document.documentElement.dataset.health = on ? "down" : "ok";
    return () => {
      document.documentElement.dataset.health = "ok";
    };
  }, [on]);
}

function SignIn({ returning }: { returning: boolean }) {
  const [problem, setProblem] = useState("");
  const [tries, setTries] = useState(0);
  const [busy, setBusy] = useState(false);
  useAlarm(problem !== "");

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setProblem("");
    setKeep(data.get("keep") === "on");
    const { error } = await db().auth.signInWithPassword({ email: String(data.get("email")).trim(), password: String(data.get("password")) });
    setBusy(false);
    if (!error) return;
    setTries((now) => now + 1);
    setProblem(
      error.code === "invalid_credentials" ? "That email and password don't match."
      : error.code === "email_not_confirmed" ? "This account isn't confirmed yet. Open it in Supabase, under Authentication, Users, and confirm it."
      : error.status === 429 ? "Too many tries. Wait a few minutes, then try again."
      : explain(error),
    );
  };

  return (
    <Door busy={busy} tries={tries}>
      <h1>{returning ? "Is that still you?" : "Hello, you"}</h1>
      {returning && <p>You were signed out. If you were in the middle of something, it&apos;s kept, and you&apos;ll be asked whether you want it back.</p>}
      <form onSubmit={(event) => void signIn(event)} className={styles.stack}>
        <div className={styles.field}>
          <div className={styles.label}>
            <label htmlFor="email">Email</label>
          </div>
          <input id="email" name="email" type="email" required autoComplete="username" />
        </div>
        <div className={styles.field}>
          <div className={styles.label}>
            <label htmlFor="password">Password</label>
          </div>
          <input id="password" name="password" type="password" required autoComplete="current-password" />
        </div>
        <div className={styles.field}>
          <label className={styles.switch}>
            <input type="checkbox" role="switch" name="keep" aria-describedby="keep-help" />
            Keep me signed in on this computer
          </label>
          <p id="keep-help" className={styles.help}>
            Only on your own. Without it you&apos;re signed out when you close the tab.
          </p>
        </div>
        {problem && <p role="alert" className={styles.bad}>{problem}</p>}
        <button type="submit" className="button" disabled={busy}>
          {busy ? "Signing in" : "Sign in"}
        </button>
      </form>
      <details>
        <summary>Can&apos;t sign in?</summary>
        <p>In Supabase, open Authentication, then Users. Delete your account there and add it again with the same email and a new password. This also clears a lost authenticator app. Your content isn&apos;t tied to the account, so nothing is lost.</p>
      </details>
    </Door>
  );
}

function SecondStep() {
  const [problem, setProblem] = useState("");
  const [tries, setTries] = useState(0);
  const [busy, setBusy] = useState(false);
  useAlarm(problem !== "");

  const verify = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get("code")).replace(/\s/g, "");
    setBusy(true);
    setProblem("");
    try {
      const factor = (await ask(db().auth.mfa.listFactors())).totp[0];
      if (!factor) throw new Error("There's no authenticator app on this account any more. Sign out and in again.");
      const { error } = await db().auth.mfa.challengeAndVerify({ factorId: factor.id, code });
      if (error) throw new Error("That code didn't match. Codes change every 30 seconds, so try the newest one.");
    } catch (error) {
      setTries((now) => now + 1);
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Door tries={tries}>
      <h1>And your code</h1>
      <p>Six digits, from your authenticator app.</p>
      <form onSubmit={(event) => void verify(event)} className={styles.stack}>
        <div className={styles.field}>
          <div className={styles.label}>
            <label htmlFor="code">Six-digit code</label>
          </div>
          {/* The person has just asked for this step, so the cursor belongs here. */}
          <input id="code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" required maxLength={7} autoFocus className={styles.code} />
        </div>
        {problem && <p role="alert" className={styles.bad}>{problem}</p>}
        <div className={styles.buttons}>
          <button type="submit" className="button" disabled={busy}>
            Continue
          </button>
          <button type="button" className="button quiet" onClick={() => void db().auth.signOut()}>
            Use another account
          </button>
        </div>
      </form>
    </Door>
  );
}
