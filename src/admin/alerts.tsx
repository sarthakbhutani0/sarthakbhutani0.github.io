"use client";

/** A note on the owner's phone when somebody writes in, through the free ntfy app. */
import { useEffect, useState } from "react";
import { Bell, Check, Copy } from "@/components/icons";
import styles from "./admin.module.css";
import { ask, db, messageOf } from "./db";
import { useConfirm } from "./dialog";
import { answerTo } from "./publishing";
import { Said, type Note } from "./screen";

/** Anyone who knows the topic can read the alerts, so nobody should be able to guess it. */
function newTopic(): string {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  // Numbers past the last whole round of letters are thrown away, so every letter is as likely.
  const fair = 256 - (256 % letters.length);
  let topic = "";
  while (topic.length < 24) {
    for (const byte of crypto.getRandomValues(new Uint8Array(32))) if (byte < fair && topic.length < 24) topic += letters[byte % letters.length];
  }
  return `site-${topic}`;
}

export function AlertSettings() {
  const confirm = useConfirm();
  const [topic, setTopic] = useState<string | null | undefined>(undefined);
  const [note, setNote] = useState<Note>({ text: "" });
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    ask<string | null>(db().rpc("alert_topic")).then(setTopic, (error) => setNote({ text: messageOf(error), bad: true }));
  }, []);

  const attempt = async (work: () => Promise<Note>) => {
    setBusy(true);
    try {
      setNote(await work());
    } catch (error) {
      setNote({ text: messageOf(error), bad: true });
    } finally {
      setBusy(false);
    }
  };

  const make = () =>
    void attempt(async () => {
      const made = newTopic();
      await ask(db().rpc("save_alert_topic", { topic: made }));
      setTopic(made);
      setCopied(false);
      return { text: "" };
    });
  const test = () =>
    void attempt(async () => {
      const status = await answerTo(await ask<number>(db().rpc("test_alert")));
      return status === 200 ? { text: "Sent. Your phone should have buzzed by now." } : { text: `ntfy didn't take it${status ? ` (${status})` : ""}. Try again in a minute.`, bad: true };
    });
  const stop = async () => {
    const sure = await confirm({ title: "Turn off phone alerts?", text: "Messages, questions and guests still wait for you here. Your phone just won't say so.", yes: "Turn them off", no: "Keep them" });
    if (!sure) return;
    void attempt(async () => {
      await ask(db().rpc("forget_alert_topic"));
      setTopic(null);
      return { text: "Alerts are off." };
    });
  };

  return (
    <div className={styles.narrow}>
      <p>
        Your phone can tell you when somebody sends a message, asks a question or wants to be a guest. An alert only says that it happened. Who it was and what they wrote never leaves your database.
      </p>
      {topic === null && (
        <div className={styles.buttons}>
          <button type="button" className="button small" disabled={busy} onClick={make}>
            <Bell size={18} aria-hidden="true" />
            Turn on alerts
          </button>
        </div>
      )}
      {topic && (
        <ol className={styles.steps}>
          <li>
            Install <a href="https://ntfy.sh/#subscribe-phone" target="_blank" rel="noopener">ntfy</a> on your phone. It&apos;s free, it&apos;s open source and it doesn&apos;t want an account.
          </li>
          <li>
            In the app, press the plus and add this topic. Treat it like a password, because anyone who has it gets the same alerts.
            <div className={styles.topic}>
              <code>{topic}</code>
              <button type="button" className="button small quiet" onClick={() => void navigator.clipboard.writeText(topic).then(() => setCopied(true))}>
                {copied ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          </li>
          <li>
            See if it works.
            <div className={styles.buttons}>
              <button type="button" className="button small" disabled={busy} onClick={test}>
                Send a test
              </button>
            </div>
          </li>
        </ol>
      )}
      <Said note={note} />
      {topic && (
        <div className={styles.buttons}>
          <button type="button" className={styles.textButton} disabled={busy} onClick={make}>
            Make a new topic
          </button>
          <button type="button" className={styles.textButton} disabled={busy} onClick={() => void stop()}>
            Turn alerts off
          </button>
        </div>
      )}
    </div>
  );
}
