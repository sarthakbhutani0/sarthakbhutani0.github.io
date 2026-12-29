/**
 * The few database calls the public site makes. Plain fetch keeps the Supabase client,
 * which only the admin needs, out of every visitor's download.
 */
import type { GuestColour } from "./areas.ts";
import type { SiteContent } from "./content/schema.ts";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "") ?? "";
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

export const DATABASE_URL = url;
export const DATABASE_KEY = key;
export const hasDatabase = Boolean(url && key);

export class ApiError extends Error {
  readonly status: number;
  /** Set by the database's own checks; safe to show to the person who hit it. */
  readonly hint: string | null;

  constructor(status: number, message: string, hint: string | null) {
    super(message);
    this.status = status;
    this.hint = hint;
  }
}

async function call<T>(name: string, args: Record<string, unknown> = {}, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: key, "content-type": "application/json" },
    body: JSON.stringify(args),
    ...init,
  });
  const body = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, body?.message ?? `HTTP ${response.status}`, body?.hint ?? null);
  return body as T;
}

/** Changes whenever public content changes, including when a scheduled post goes live. */
export const fetchVersion = (signal?: AbortSignal) => call<string>("site_version", {}, { signal });

/** All public content. Bodies are left out unless asked for, to keep the refresh small. */
export const fetchContent = (options: { bodies?: boolean; signal?: AbortSignal } = {}) =>
  call<SiteContent>("site_content", { with_bodies: options.bodies ?? false }, { signal: options.signal });

export type BodyKind = "posts" | "pages" | "projects" | "drills" | "questions";

/** The long part of one published thing. Null when there is no such thing. A question goes by its id. */
export const fetchBody = (kind: BodyKind, slug: string, signal?: AbortSignal) =>
  call<string | null>("entry_body", { kind, slug }, { signal });

/** `website` is a trap for bots: a field people can't see. */
interface Form {
  website: string;
}

export const sendMessage = (message: Form & { name: string; email: string; body: string }) => call<null>("send_message", { ...message });

export const askQuestion = (question: Form & { question: string; name: string; about: string }) => call<null>("ask_question", { ...question });

export const joinCluster = (guest: Form & { name: string; message: string; colour: GuestColour }) => call<null>("join_cluster", { ...guest });

/** Adds one, at most once a day per visitor, and returns the total. */
export const sayThanks = (slug: string) => call<number>("say_thanks", { slug });

/** Compares a finished drill with everyone else's. */
export const finishDrill = (slug: string, seconds: number, commands: number) =>
  call<{ others: number; slower: number }>("finish_drill", { slug, seconds, commands });

export const countView = (path: string, referrer: string) => call<null>("count_view", { path, referrer }, { keepalive: true });
