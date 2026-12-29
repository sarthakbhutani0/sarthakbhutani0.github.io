"use client";

import { useContent } from "@/components/content-provider";
import { Send, Trap, useSending } from "@/components/forms/sending";
import { ArrowUpRight, Check } from "@/components/icons";
import { SmartLink } from "@/components/smart-link";
import { hasDatabase, sendMessage } from "@/lib/api";
import styles from "./contact.module.css";
import { Part, type PartProps } from "./part";

export function Contact(part: PartProps) {
  const { profile, site } = useContent().settings;
  const form = hasDatabase && site.contact_form;
  const links = (
    <ul className={styles.links}>
      {profile.email && (
        <li>
          <a href={`mailto:${profile.email}`}>{profile.email}</a>
        </li>
      )}
      {profile.links.map((link) => (
        <li key={link.url}>
          <SmartLink href={link.url}>
            {link.label}
            <ArrowUpRight size={20} aria-hidden="true" />
          </SmartLink>
        </li>
      ))}
    </ul>
  );

  return (
    <Part id="contact" tone="night" {...part}>
      <div className={styles.columns} data-form={form || undefined}>
        {links}
        {form && <ContactForm />}
      </div>
    </Part>
  );
}

function ContactForm() {
  const { state, error, onSubmit, place } = useSending((value) => sendMessage({ name: value("name"), email: value("email"), body: value("message"), website: value("website") }));

  if (state === "sent") {
    return (
      <div ref={place} tabIndex={-1} className={styles.sent} role="status">
        <span className="sign">
          <Check size={28} aria-hidden="true" />
        </span>
        <div>
          <p>Sent.</p>
          <p>I read these myself and I&apos;ll write back to the address you gave.</p>
        </div>
      </div>
    );
  }
  return (
    <form className={styles.form} onSubmit={onSubmit}>
      <div className={styles.pair}>
        <label className="field">
          Your name
          <input name="name" autoComplete="name" required maxLength={80} />
        </label>
        <label className="field">
          Your email
          <input name="email" type="email" autoComplete="email" required maxLength={200} />
        </label>
      </div>
      <label className="field">
        Message
        <textarea name="message" rows={6} required minLength={10} maxLength={4000} />
      </label>
      <Trap />
      <Send state={state} error={error}>
        Send
      </Send>
    </form>
  );
}
