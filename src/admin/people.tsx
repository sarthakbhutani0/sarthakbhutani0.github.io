"use client";

/** What visitors sent: messages, and the modules they'd like to see in the rack. */
import { useState, type ReactNode } from "react";
import { Check } from "@/components/icons";
import { Module } from "@/components/module/module";
import { guestColour, type GuestColour } from "@/lib/areas";
import styles from "./admin.module.css";
import type { Row } from "./collections";
import { messageOf } from "./db";
import { useConfirm } from "./dialog";
import { clearAway } from "./publishing";
import { Light, Said, Screen, ViewLink } from "./screen";
import { useStore, type Message, type Store } from "./store";
import { ago, localMoment } from "./text";

export interface Waiting {
  id: string;
  kind: "message" | "question" | "guest";
  name: string;
  text: string;
  at: string;
  href: string;
}

/** Everybody the owner hasn't got to yet, longest wait first. */
export function peopleWaiting({ messages, rows }: Pick<Store, "messages" | "rows">): Waiting[] {
  const isNew = (row: Row) => row.status === "new";
  return [
    ...messages.filter((message) => !message.read).map((message): Waiting => ({ id: message.id, kind: "message", name: message.name, text: message.body, at: message.created_at, href: `#/messages/${message.id}` })),
    ...rows.questions.filter(isNew).map((row): Waiting => ({ id: row.id, kind: "question", name: String(row.name) || "Somebody", text: String(row.question), at: String(row.created_at), href: `#/questions/${row.id}` })),
    ...rows.guests.filter(isNew).map((row): Waiting => ({ id: row.id, kind: "guest", name: String(row.name), text: String(row.message) || "Can I come in?", at: String(row.created_at), href: "#/guests" })),
  ].sort((a, b) => a.at.localeCompare(b.at));
}

/** Runs something a button asked for, and keeps what went wrong. */
function useAttempt() {
  const [problem, setProblem] = useState("");
  const attempt = (work: () => Promise<unknown>) => {
    setProblem("");
    work().catch((error) => setProblem(messageOf(error)));
  };
  return { attempt, shown: problem && <Said note={{ text: problem, bad: true }} /> };
}

/** A mail to answer with, with what they wrote underneath. Mail apps cut very long ones, so this does too. */
function replyTo({ name, email, body }: Message): string {
  const quoted = body.slice(0, 1000).split("\n").map((line) => `> ${line}`).join("\n");
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent("Re: your message")}&body=${encodeURIComponent(`Hi ${name.split(" ")[0]},\n\n\n\n${quoted}`)}`;
}

export function MessagesScreen({ open }: { open?: string }) {
  const { messages, markRead, removeMessage } = useStore();
  const confirm = useConfirm();
  const { attempt, shown } = useAttempt();

  const remove = async (message: Message) => {
    const sure = await confirm({ title: "Delete this message?", text: `What ${message.name} wrote will be gone for good.`, yes: "Delete message" });
    if (sure) attempt(() => removeMessage(message.id));
  };

  return (
    <Screen title="Messages" intro="Sent with the contact form. Nobody can read them but you." art={{ name: "Messages", area: "infrastructure" }}>
      {shown}
      {messages.length === 0 && <p>No messages yet.</p>}
      <ul className={styles.messages}>
        {messages.map((message) => (
          <li key={message.id}>
            <span className={styles.initial} data-unread={!message.read || undefined} aria-hidden="true">
              {message.name.trim()[0]?.toUpperCase()}
            </span>
            <details open={message.id === open || undefined} onToggle={(event) => event.currentTarget.open && !message.read && attempt(() => markRead(message.id, true))}>
              <summary data-unread={!message.read || undefined}>
                <strong>
                  {message.name}
                  {!message.read && (
                    <>
                      <Light busy />
                      <span className="visually-hidden">New</span>
                    </>
                  )}
                </strong>
                <time dateTime={message.created_at} title={localMoment(message.created_at)}>
                  {ago(message.created_at)}
                </time>
                <span>{message.body}</span>
              </summary>
              <p>{message.body}</p>
              <div className={styles.buttons}>
                <a className="button small" href={replyTo(message)}>
                  Reply to {message.email}
                </a>
                <button type="button" className={styles.textButton} onClick={() => attempt(() => markRead(message.id, !message.read))}>
                  {message.read ? "Mark as unread" : "Mark as read"}
                </button>
                <button type="button" className={styles.textButton} onClick={() => void remove(message)}>
                  Delete
                </button>
              </div>
            </details>
          </li>
        ))}
      </ul>
    </Screen>
  );
}

export function GuestsScreen() {
  const { rows, save, remove } = useStore();
  const confirm = useConfirm();
  const { attempt, shown } = useAttempt();
  const byAge = [...rows.guests].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const having = (status: string) => byAge.filter((row) => row.status === status);
  const waiting = having("new").reverse();
  const put = (guest: Row, status: string) => save("guests", { ...guest, status });

  const ask = async (guest: Row) => {
    const sure = await confirm({ title: `Delete ${guest.name}?`, text: "The name and the message will be gone for good.", yes: "Delete" });
    if (sure) attempt(() => remove("guests", guest.id));
  };
  const letAllIn = () =>
    attempt(async () => {
      for (const guest of waiting) await put(guest, "shown");
    });

  return (
    <Screen
      title="Guests"
      intro="Visitors can put their name on a module and ask to run in your rack. You read every name first, because it's your site they'd be on."
      art={{ name: "Guests", area: "ai" }}
      actions={<ViewLink path="/guests/" />}
    >
      <div>
        {shown}
        {rows.guests.length === 0 && <p>Nobody has asked yet.</p>}
        <Wall title="At the door" guests={waiting} action={waiting.length > 1 && <button type="button" className="button small" onClick={letAllIn}>Let everyone in</button>}>
          {(guest) => (
            <>
              <button type="button" className="button small" onClick={() => attempt(() => put(guest, "shown"))}>
                <Check size={17} aria-hidden="true" />
                Let in
              </button>
              <button type="button" className="button small quiet" onClick={() => attempt(() => put(guest, "hidden"))}>
                No thanks
              </button>
            </>
          )}
        </Wall>
        <Wall title="In the rack" guests={having("shown")}>
          {(guest) => (
            <button type="button" className={styles.textButton} onClick={() => attempt(() => put(guest, "hidden").then(clearAway))}>
              Hide
            </button>
          )}
        </Wall>
        <Wall title="Not let in" guests={having("hidden")}>
          {(guest) => (
            <>
              <button type="button" className={styles.textButton} onClick={() => attempt(() => put(guest, "shown"))}>
                Let in after all
              </button>
              <button type="button" className={styles.textButton} onClick={() => void ask(guest)}>
                Delete
              </button>
            </>
          )}
        </Wall>
      </div>
    </Screen>
  );
}

function Wall({ title, guests, action, children }: { title: string; guests: Row[]; action?: ReactNode; children: (guest: Row) => ReactNode }) {
  if (guests.length === 0) return null;
  return (
    <section>
      <div className={styles.cardHead}>
        <h2>
          {title} <small>{guests.length}</small>
        </h2>
        {action}
      </div>
      <ul className={styles.guests}>
        {guests.map((guest) => (
          <li key={guest.id}>
            <Module color={guestColour(guest.colour as GuestColour)} light={guest.status === "shown" ? "on" : guest.status === "new" ? "waiting" : "off"}>
              {String(guest.name)}
            </Module>
            {guest.message !== "" && <p>{String(guest.message)}</p>}
            <small>{ago(String(guest.created_at))}</small>
            <div>{children(guest)}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}
