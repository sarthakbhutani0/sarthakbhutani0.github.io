"use client";

import Link from "next/link";
import { useState } from "react";
import { useCluster } from "@/components/cluster/provider";
import { useContent } from "@/components/content-provider";
import { Opening } from "@/components/entries/opening";
import { Send, Trap, useSending, useSwap } from "@/components/forms/sending";
import { Module } from "@/components/module/module";
import { hasDatabase, joinCluster } from "@/lib/api";
import { GUEST_COLOURS, guestColour, type GuestColour } from "@/lib/areas";
import type { Guest } from "@/lib/content/schema";
import styles from "./guests.module.css";

export function GuestsPage() {
  const { guests, settings } = useContent();
  const { own, setOwn } = useCluster();
  const { place, swap } = useSwap();
  const open = hasDatabase && settings.site.guests_open;
  const waiting = own && !guests.some((guest) => guest.id === own.id) ? own : null;
  const shown = waiting ? [waiting, ...guests] : guests;

  return (
    <>
      <Opening title={open ? "Deploy yourself" : "Guests"} summary={settings.site.guests_intro} />
      {open && (
        <div className={`night ${styles.workshop}`}>
          <div className="wrap">
            {waiting ? (
              <Waiting
                guest={waiting}
                place={place}
                onAgain={() => {
                  swap();
                  setOwn(null);
                }}
              />
            ) : (
              <Workshop
                place={place}
                onSent={(guest) => {
                  swap();
                  setOwn(guest);
                }}
              />
            )}
          </div>
        </div>
      )}
      <section className={`wrap ${styles.wall}`}>
        <h2 className="heading">{shown.length > 0 ? "Who's running" : "Nobody here yet"}</h2>
        {shown.length === 0 && <p>{open ? "The server is empty. Whoever comes first gets the first bay." : "The door is closed at the moment."}</p>}
        <ul>
          {shown.map((guest) => (
            <li key={guest.id}>
              <Module color={guestColour(guest.colour)} light={guest.id === waiting?.id ? "waiting" : "on"} className={styles.guest}>
                {guest.name}
              </Module>
              {guest.message && <p>{guest.message}</p>}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

const COLOUR_NAMES: Record<GuestColour, string> = {
  infrastructure: "Blue", ai: "Teal", "low-latency": "Orange", networking: "Sky blue", security: "Violet", observability: "Yellow", graphite: "Graphite",
};

/** Try a colour on, then send it. What you see is what everybody else gets. */
function Workshop({ place, onSent }: { place: (element: HTMLElement | null) => void; onSent: (guest: Guest) => void }) {
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [colour, setColour] = useState<GuestColour>("ai");
  const { state, error, onSubmit } = useSending(async (value) => {
    await joinCluster({ name: value("name"), message: value("message"), colour, website: value("website") });
    onSent({ id: crypto.randomUUID(), name: value("name"), message: value("message"), colour, status: "new", created_at: new Date().toISOString() });
  });

  return (
    <div className={styles.columns}>
      <form ref={place} tabIndex={-1} className={styles.form} onSubmit={onSubmit}>
        <label className="field">
          Name
          <input name="name" required maxLength={20} value={name} onChange={(event) => setName(event.target.value)} autoComplete="nickname" />
        </label>
        <label className="field">
          <span>
            Something to say <small>(100 letters, or nothing at all)</small>
          </span>
          <input name="message" maxLength={100} value={message} onChange={(event) => setMessage(event.target.value)} autoComplete="off" />
        </label>
        <fieldset className={styles.colours}>
          <legend>Colour</legend>
          {GUEST_COLOURS.map((option) => (
            <label key={option}>
              <input type="radio" name="colour" checked={colour === option} onChange={() => setColour(option)} />
              <span style={{ background: guestColour(option) }} />
              <span className="visually-hidden">{COLOUR_NAMES[option]}</span>
            </label>
          ))}
        </fieldset>
        <Trap />
        <Send state={state} error={error}>
          Deploy me
        </Send>
      </form>
      <Preview name={name} message={message} colour={colour} light="off" />
    </div>
  );
}

/** Their module in a bay of the Guests server, with the label it shows when somebody points at it. */
function Preview({ name, message, colour, light }: { name: string; message: string; colour: GuestColour; light: "waiting" | "off" }) {
  return (
    <div className={styles.preview} aria-hidden="true">
      <p className={styles.says} data-quiet={!message || undefined}>
        {message || "Nothing to say"}
      </p>
      <div className={styles.server}>
        <p>
          <i />
          Guests
        </p>
        <Module color={guestColour(colour)} light={light} size="large" className={styles.model}>
          {name || "Your name"}
        </Module>
      </div>
    </div>
  );
}

function Waiting({ guest, place, onAgain }: { guest: Guest; place: (element: HTMLElement | null) => void; onAgain: () => void }) {
  return (
    <div className={styles.columns}>
      <div ref={place} tabIndex={-1} className={styles.done} role="status">
        <h2>You&apos;re in, {guest.name}.</h2>
        <p>I read every name before everybody can see it, so give me a day or so. On your own screen you&apos;re already running.</p>
        <p className={styles.buttons}>
          <Link href="/" className="button">
            Go and see
          </Link>
          <button type="button" className="button quiet" onClick={onAgain}>
            Make another one
          </button>
        </p>
      </div>
      <Preview {...guest} light="waiting" />
    </div>
  );
}
