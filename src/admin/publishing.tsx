"use client";

/** Whether the built pages match the database, and starting a rebuild on GitHub. */
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { fetchVersion } from "@/lib/api";
import { BASE_PATH, local } from "@/lib/site";
import styles from "./admin.module.css";
import { ask, db, messageOf } from "./db";
import { Light, Said, type Note } from "./screen";
import { localMoment } from "./text";

interface Build {
  commit: string;
  content_version: string;
  built_at: string;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The answer to a request the database sent for us, once it has one. */
export async function answerTo(request: number, open: () => boolean = () => true): Promise<number> {
  for (let tries = 0; tries < 20 && open(); tries++) {
    await pause(1000);
    const answer = await ask<{ status: number } | null>(db().rpc("request_result", { request }));
    if (answer) return answer.status;
  }
  return 0;
}

/**
 * For when something was taken off the site. Visitors' browsers hear about it straight away, but
 * its page is a file, and that stays until the next build. So one is asked for if there's a token.
 */
export async function clearAway() {
  try {
    if (await ask<string | null>(db().rpc("publish_target"))) await ask<number>(db().rpc("publish"));
  } catch {
    // Then it happens by itself, within the hour.
  }
}

const REFUSALS: Record<number, string> = {
  0: "GitHub couldn't be reached. Try again in a minute.",
  401: "GitHub didn't accept the token. It may have expired. Make a new one and save it in Settings.",
  403: "The token isn't allowed to start the workflow. It needs the Actions permission set to read and write.",
  404: "GitHub can't find the repository or its deploy workflow. Check the repository name and what the token can reach.",
  422: "GitHub wouldn't start the workflow. Check that it's switched on, under Actions in the repository.",
};

interface Props {
  /** Asks about one page rather than the whole site. */
  path?: string;
  repository?: string;
  onKnown?: (built: boolean) => void;
}

export function SiteState({ path, repository, onKnown }: Props) {
  const [build, setBuild] = useState<Build | null>(null);
  const [version, setVersion] = useState<string | null>(null);
  const [page, setPage] = useState<boolean | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [work, setWork] = useState<Note & { busy: boolean }>({ busy: false, text: "" });
  const open = useRef(true);

  const look = useCallback(async () => {
    const [built, now, there] = await Promise.all([
      fetch(`${BASE_PATH}/build.json`, { cache: "no-store" }).then((r) => r.json() as Promise<Build>),
      fetchVersion(),
      path ? fetch(local(path), { method: "HEAD", cache: "no-store" }).then((r) => r.ok) : null,
    ]);
    const current = built.content_version === now;
    if (open.current) {
      setBuild(built);
      setVersion(now);
      setPage(there);
      onKnown?.(there ?? current);
    }
    return current;
  }, [path, onKnown]);

  useEffect(() => {
    open.current = true;
    look().catch(() => {});
    ask<string | null>(db().rpc("publish_target"))
      .then((found) => open.current && setTarget(found))
      .catch(() => {});
    return () => {
      open.current = false;
    };
  }, [look]);

  const rebuild = async () => {
    try {
      setWork({ busy: true, text: "Asking GitHub to rebuild the site" });
      const status = await answerTo(await ask<number>(db().rpc("publish")), () => open.current);
      if (status < 200 || status > 299) {
        setWork({ busy: false, bad: true, text: REFUSALS[status] ?? `GitHub answered with an error (${status}).` });
        return;
      }
      setWork({ busy: true, text: "GitHub is rebuilding the site. This usually takes a few minutes." });
      for (let tries = 0; tries < 60 && open.current; tries++) {
        await pause(10_000);
        if (await look().catch(() => false)) {
          setWork({ busy: false, text: "" });
          return;
        }
      }
      setWork({ busy: false, bad: true, text: "The site hasn't been rebuilt yet. The Actions tab on GitHub shows what happened." });
    } catch (error) {
      setWork({ busy: false, bad: true, text: messageOf(error) });
    }
  };

  if (!build || !version) return null;
  const current = build.content_version === version;
  const fine = path ? page : current;

  return (
    <section className={styles.build}>
      <div>
        <h2>
          <Light busy={!fine} blink={work.busy} />
          {path ? (page ? "The page is ready to share" : "The page isn't built yet") : current ? "The site is up to date" : "Your changes are on the site"}
        </h2>
        <p>
          {path
            ? page
              ? current ? "Its preview picture and text are in place." : "The preview still shows the version from before your last changes."
              : "Visitors can read it already. LinkedIn and search engines can't until the site is rebuilt, which happens by itself within about an hour."
            : current
              ? `Built ${localMoment(build.built_at)}${build.commit && ` from version ${build.commit.slice(0, 7)}`}.`
              : "Visitors see them already. Search engines and link previews follow when the site is rebuilt, which happens by itself within about an hour."}
        </p>
        {work.text && <Said note={work} />}
      </div>
      {!current && target && (
        <button type="button" className="button small" disabled={work.busy} onClick={() => void rebuild()}>
          {work.busy ? "Rebuilding" : "Rebuild now"}
        </button>
      )}
      {!current && !target && repository && (
        <a className="button small" href={`https://github.com/${repository}/actions/workflows/deploy.yml`} target="_blank" rel="noopener">
          Rebuild on GitHub
        </a>
      )}
      {!current && !target && !repository && (
        <a className="button small quiet" href="#/settings/rebuilding">
          Add a rebuild button
        </a>
      )}
    </section>
  );
}

export function PublishingSettings({ repository }: { repository: string }) {
  const [target, setTarget] = useState<string | null | undefined>(undefined);
  const [note, setNote] = useState<Note>({ text: "" });

  useEffect(() => {
    ask<string | null>(db().rpc("publish_target"))
      .then(setTarget)
      .catch((error) => setNote({ text: messageOf(error), bad: true }));
  }, []);

  const attempt = async (work: () => Promise<void>, done: string) => {
    try {
      await work();
      setNote({ text: done });
    } catch (error) {
      setNote({ text: messageOf(error), bad: true });
    }
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get("repository")).trim();
    void attempt(async () => {
      await ask(db().rpc("save_publish_key", { repository: name, token: String(data.get("token")).trim() }));
      setTarget(name);
      form.reset();
    }, "Saved. The overview now has a button when there's something to rebuild.");
  };

  const forget = () =>
    void attempt(async () => {
      await ask(db().rpc("forget_publish_key"));
      setTarget(null);
    }, "The token is gone from the database. Delete it on GitHub too.");

  return (
    <div className={styles.narrow}>
      <p>
        The site rebuilds by itself, usually within an hour of a change. With a GitHub token you can also do it from here with one button, which is handy right before you share a post.
      </p>
      {target && (
        <p>
          A token is saved for <strong>{target}</strong>.{" "}
          <button type="button" className={styles.textButton} onClick={forget}>
            Remove it
          </button>
        </p>
      )}
      <form onSubmit={save} className={styles.stack}>
        <div className={styles.field}>
          <div className={styles.label}>
            <label htmlFor="repository">Repository</label>
          </div>
          <input id="repository" name="repository" type="text" required defaultValue={target ?? repository} placeholder="owner/name" key={target ?? repository} />
        </div>
        <div className={styles.field}>
          <div className={styles.label}>
            <label htmlFor="token">{target ? "New token" : "Token"}</label>
          </div>
          <input id="token" name="token" type="password" required autoComplete="off" aria-describedby="token-help" />
          <p id="token-help" className={styles.help}>
            On GitHub: Settings, Developer settings, Fine-grained tokens. Give it this repository only, with the Actions permission set to read and write. It&apos;s stored encrypted, and nobody can read it back, you included.
          </p>
        </div>
        <div className={styles.buttons}>
          <button type="submit" className="button small">
            Save the token
          </button>
        </div>
      </form>
      <Said note={note} />
    </div>
  );
}
