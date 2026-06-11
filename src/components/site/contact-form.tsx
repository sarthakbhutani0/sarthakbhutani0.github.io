"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, Send } from "lucide-react";
import { contactInputSchema, type ContactInput } from "@/lib/schema";
import { fetchJson } from "@/lib/utils";
import { Input, Textarea, Label, FieldError } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Reveal, SectionHeading } from "./reveal";

type Field = "name" | "email" | "subject" | "message";

const EMPTY: ContactInput = {
  name: "",
  email: "",
  subject: "",
  message: "",
  company: "",
};

export function ContactSection({ blurb, email }: { blurb: string; email: string }) {
  const [values, setValues] = useState<ContactInput>(EMPTY);
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [status, setStatus] = useState<"idle" | "submitting" | "success">("idle");
  const [serverError, setServerError] = useState<string | null>(null);

  function validate(next: ContactInput): Partial<Record<Field, string>> {
    const result = contactInputSchema.safeParse(next);
    if (result.success) return {};
    const fieldErrors: Partial<Record<Field, string>> = {};
    for (const issue of result.error.issues) {
      const field = issue.path[0] as Field;
      if (!fieldErrors[field]) fieldErrors[field] = issue.message;
    }
    return fieldErrors;
  }

  function setField(field: Field, value: string) {
    const next = { ...values, [field]: value };
    setValues(next);
    // Real-time validation: only surface errors for fields the user has visited.
    setErrors(validate(next));
  }

  function blurField(field: Field) {
    setTouched((t) => ({ ...t, [field]: true }));
    setErrors(validate(values));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setTouched({ name: true, email: true, subject: true, message: true });
    const fieldErrors = validate(values);
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) return;

    setStatus("submitting");
    setServerError(null);
    try {
      await fetchJson("/api/contact", { method: "POST", body: JSON.stringify(values) });
      setStatus("success");
      setValues(EMPTY);
      setTouched({});
    } catch (err) {
      setStatus("idle");
      setServerError(err instanceof Error ? err.message : "Something went wrong.");
    }
  }

  const showError = (field: Field) => (touched[field] ? errors[field] : undefined);

  return (
    <section id="contact" className="scroll-mt-20 border-t border-border py-24">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <SectionHeading eyebrow="Contact" title="Let's build something together" description={blurb} />

        <Reveal>
          <AnimatePresence mode="wait">
            {status === "success" ? (
              <motion.div
                key="success"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="flex flex-col items-center gap-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-12 text-center"
              >
                <CheckCircle2 className="h-12 w-12 text-emerald-500" />
                <h3 className="text-xl font-semibold">Message sent!</h3>
                <p className="text-muted-foreground">
                  Thanks for reaching out — I&apos;ll get back to you soon.
                </p>
                <Button variant="secondary" onClick={() => setStatus("idle")}>
                  Send another message
                </Button>
              </motion.div>
            ) : (
              <motion.form
                key="form"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                onSubmit={onSubmit}
                noValidate
                className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8"
              >
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="contact-name">Name</Label>
                    <Input
                      id="contact-name"
                      value={values.name}
                      onChange={(e) => setField("name", e.target.value)}
                      onBlur={() => blurField("name")}
                      placeholder="Jane Doe"
                      aria-invalid={!!showError("name")}
                      autoComplete="name"
                    />
                    <FieldError message={showError("name")} />
                  </div>
                  <div>
                    <Label htmlFor="contact-email">Email</Label>
                    <Input
                      id="contact-email"
                      type="email"
                      value={values.email}
                      onChange={(e) => setField("email", e.target.value)}
                      onBlur={() => blurField("email")}
                      placeholder="jane@example.com"
                      aria-invalid={!!showError("email")}
                      autoComplete="email"
                    />
                    <FieldError message={showError("email")} />
                  </div>
                </div>

                <div className="mt-5">
                  <Label htmlFor="contact-subject">Subject</Label>
                  <Input
                    id="contact-subject"
                    value={values.subject}
                    onChange={(e) => setField("subject", e.target.value)}
                    onBlur={() => blurField("subject")}
                    placeholder="Let's work together on…"
                    aria-invalid={!!showError("subject")}
                  />
                  <FieldError message={showError("subject")} />
                </div>

                <div className="mt-5">
                  <Label htmlFor="contact-message">Message</Label>
                  <Textarea
                    id="contact-message"
                    rows={5}
                    value={values.message}
                    onChange={(e) => setField("message", e.target.value)}
                    onBlur={() => blurField("message")}
                    placeholder="Tell me about your project, timeline, and goals…"
                    aria-invalid={!!showError("message")}
                  />
                  <div className="mt-1.5 flex items-start justify-between gap-4">
                    <FieldError message={showError("message")} />
                    <span className="ml-auto text-xs text-muted-foreground">
                      {values.message.length}/5000
                    </span>
                  </div>
                </div>

                {/* Honeypot — hidden from real users, attractive to bots */}
                <div className="absolute -left-[9999px] top-auto" aria-hidden>
                  <label htmlFor="contact-company">Company</label>
                  <input
                    id="contact-company"
                    tabIndex={-1}
                    autoComplete="off"
                    value={values.company}
                    onChange={(e) => setValues((v) => ({ ...v, company: e.target.value }))}
                  />
                </div>

                {serverError && (
                  <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-500">
                    {serverError}
                  </p>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
                  {email && (
                    <p className="text-sm text-muted-foreground">
                      Prefer email?{" "}
                      <a href={`mailto:${email}`} className="font-medium text-accent hover:underline">
                        {email}
                      </a>
                    </p>
                  )}
                  <Button
                    type="submit"
                    size="lg"
                    loading={status === "submitting"}
                    className="ml-auto"
                  >
                    <Send className="h-4 w-4" />
                    Send message
                  </Button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </Reveal>
      </div>
    </section>
  );
}
