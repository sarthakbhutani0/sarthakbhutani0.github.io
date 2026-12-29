import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { DATABASE_KEY, DATABASE_URL } from "@/lib/api";
import { keeps } from "./idle";

/**
 * Where the pass is kept that you get for signing in. With "Keep me signed in" it stays in this
 * browser. Without it, it belongs to one tab and is gone when that's closed, so whoever uses the
 * computer after you finds nothing.
 */
const pocket = () => (keeps() ? localStorage : sessionStorage);
const passes = {
  getItem: (name: string) => {
    try {
      return pocket().getItem(name);
    } catch {
      // A browser that keeps nothing. Then the sign-in lasts until the page is closed or reloaded.
      return inMemory.get(name) ?? null;
    }
  },
  setItem: (name: string, value: string) => {
    try {
      pocket().setItem(name, value);
    } catch {
      inMemory.set(name, value);
    }
  },
  removeItem: (name: string) => {
    inMemory.delete(name);
    try {
      localStorage.removeItem(name);
      sessionStorage.removeItem(name);
    } catch {}
  },
};
const inMemory = new Map<string, string>();

let client: SupabaseClient | undefined;

/** Made on first use, because this page is also rendered once during the build. */
export const db = () => (client ??= createClient(DATABASE_URL, DATABASE_KEY, { auth: { storage: passes } }));

interface DatabaseError {
  message: string;
  code?: string;
  hint?: string | null;
}

/** Says what went wrong in words the owner can act on. */
export function explain(error: DatabaseError): string {
  if (error.hint) return error.hint;
  if (error.code === "23505") return "Another entry already uses this address. Pick a different one.";
  if (error.code === "42501" || error.code === "PGRST301") return "Your sign-in no longer allows this. Sign out and in again.";
  if (/failed to fetch|networkerror|load failed/i.test(error.message)) {
    return "The database didn't answer. Check your connection. If it keeps happening, open your project in Supabase: free projects pause when they aren't used.";
  }
  return error.message;
}

/** Returns the data, or throws an error whose message can be shown as it is. */
export async function ask<T>(query: PromiseLike<{ data: T | null; error: DatabaseError | null }>): Promise<T> {
  const { data, error } = await query;
  if (error) throw new Error(explain(error));
  return data as T;
}

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
