"use client";

import { useEffect, useState, type FormEvent } from "react";
import styles from "./admin.module.css";
import { ask, db, explain, messageOf } from "./db";
import { useConfirm } from "./dialog";
import { Said, type Note } from "./screen";

const SHORTEST = 12;

/** What Supabase calls it, and what it means. */
const REFUSED: Record<string, string> = {
  current_password_invalid: "That isn't the password you have now.",
  same_password: "That's the one you have already.",
};

/** Runs something, and says how it went under the form that started it. */
function useAttempt() {
  const [note, setNote] = useState<Note>({ text: "" });
  const [busy, setBusy] = useState(false);
  const attempt = async (work: () => Promise<string>) => {
    setBusy(true);
    try {
      setNote({ text: await work() });
    } catch (error) {
      setNote({ bad: true, text: messageOf(error) });
    } finally {
      setBusy(false);
    }
  };
  return { attempt, busy, shown: <Said note={note} /> };
}

export function AccountSettings() {
  return (
    <div className={styles.narrow}>
      <TwoStep />
      <Password />
      <Elsewhere />
    </div>
  );
}

function Password() {
  const { attempt, busy, shown } = useAttempt();

  const change = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const password = String(data.get("password"));
    void attempt(async () => {
      if (password.length < SHORTEST) throw new Error(`Use at least ${SHORTEST} characters. A few unrelated words work well.`);
      const { error } = await db().auth.updateUser({ password, current_password: String(data.get("current")) });
      if (error) throw new Error(REFUSED[error.code ?? ""] ?? explain(error));
      form.reset();
      return "Your password has been changed.";
    });
  };

  return (
    <section>
      <h2>Password</h2>
      <form onSubmit={change} className={styles.stack}>
        <div className={styles.field}>
          <div className={styles.label}>
            <label htmlFor="current">The one you have now</label>
          </div>
          <input id="current" name="current" type="password" required autoComplete="current-password" />
        </div>
        <div className={styles.field}>
          <div className={styles.label}>
            <label htmlFor="password">New password</label>
          </div>
          <input id="password" name="password" type="password" required autoComplete="new-password" />
        </div>
        <div className={styles.buttons}>
          <button type="submit" className="button small quiet" disabled={busy}>
            Change password
          </button>
        </div>
      </form>
      {shown}
    </section>
  );
}

function Elsewhere() {
  const { attempt, busy, shown } = useAttempt();
  return (
    <section>
      <h2>Other devices</h2>
      <p>You&apos;re signed out when you close the tab or after two quiet hours, unless you asked to stay signed in. If you left it open somewhere, close it from here.</p>
      <div className={styles.buttons}>
        <button
          type="button"
          className="button small quiet"
          disabled={busy}
          onClick={() =>
            void attempt(async () => {
              const { error } = await db().auth.signOut({ scope: "others" });
              if (error) throw error;
              return "Done. Every other device has to sign in again.";
            })
          }
        >
          Sign out everywhere else
        </button>
      </div>
      {shown}
    </section>
  );
}

interface Setup {
  id: string;
  picture: string;
  secret: string;
}

const readFactors = () => ask(db().auth.mfa.listFactors());

function TwoStep() {
  const confirm = useConfirm();
  const { attempt, busy, shown } = useAttempt();
  const [active, setActive] = useState<string | null | undefined>(undefined);
  const [setup, setSetup] = useState<Setup | null>(null);

  useEffect(() => {
    readFactors().then(({ totp }) => setActive(totp[0]?.id ?? null)).catch(() => {});
  }, []);

  const look = async () => setActive((await readFactors()).totp[0]?.id ?? null);

  const begin = () =>
    void attempt(async () => {
      // Clear away an attempt that was started and never finished.
      const unfinished = (await readFactors()).all.filter((factor) => factor.status === "unverified");
      for (const factor of unfinished) await ask(db().auth.mfa.unenroll({ factorId: factor.id }));
      const made = await ask(db().auth.mfa.enroll({ factorType: "totp", friendlyName: "Authenticator app" }));
      setSetup({ id: made.id, picture: made.totp.qr_code, secret: made.totp.secret });
      return "";
    });

  const finish = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get("code")).replace(/\s/g, "");
    void attempt(async () => {
      const { error } = await db().auth.mfa.challengeAndVerify({ factorId: setup!.id, code });
      if (error) throw new Error("That code didn't match. Codes change every 30 seconds, so try the newest one.");
      setSetup(null);
      await look();
      return "Two-step sign-in is on.";
    });
  };

  const stop = async () => {
    const sure = await confirm({ title: "Turn off two-step sign-in?", text: "Your password alone will then be enough to change your site.", yes: "Turn it off", no: "Keep it on" });
    if (!sure) return;
    void attempt(async () => {
      await ask(db().auth.mfa.unenroll({ factorId: active! }));
      await look();
      return "Two-step sign-in is off.";
    });
  };

  if (active === undefined) return null;
  return (
    <section>
      <h2>Two-step sign-in</h2>
      {active && (
        <>
          <p>It&apos;s on. Signing in needs your password and a code from your authenticator app.</p>
          <div className={styles.buttons}>
            <button type="button" className="button small quiet" disabled={busy} onClick={() => void stop()}>
              Turn off
            </button>
          </div>
        </>
      )}
      {!active && !setup && (
        <>
          <p>After your password, you&apos;ll also be asked for a code from an app such as Google Authenticator or 1Password.</p>
          <div className={styles.buttons}>
            <button type="button" className="button small" disabled={busy} onClick={begin}>
              Set it up
            </button>
          </div>
        </>
      )}
      {setup && (
        <form onSubmit={finish} className={styles.stack}>
          <p>Scan this with your authenticator app, then type the code it shows.</p>
          <img src={setup.picture} alt="QR code for your authenticator app" className={styles.qr} width={200} height={200} />
          <p className={styles.help}>
            Can&apos;t scan it? Type this into the app: <code>{setup.secret}</code>
          </p>
          <div className={styles.field}>
            <div className={styles.label}>
              <label htmlFor="code">Six-digit code</label>
            </div>
            <input id="code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" required maxLength={7} className={styles.code} />
          </div>
          <div className={styles.buttons}>
            <button type="submit" className="button small" disabled={busy}>
              Turn it on
            </button>
            <button type="button" className="button small quiet" onClick={() => setSetup(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      {shown}
    </section>
  );
}
