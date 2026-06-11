import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySessionToken, type SessionPayload } from "./session";

// A valid bcrypt hash used to equalize timing when the email doesn't match.
const DUMMY_HASH = "$2a$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW";

export async function verifyCredentials(email: string, password: string): Promise<boolean> {
  const adminEmail = process.env.ADMIN_EMAIL ?? "admin@example.com";
  const emailMatches = email.trim().toLowerCase() === adminEmail.trim().toLowerCase();

  const hash = process.env.ADMIN_PASSWORD_HASH;
  if (hash) {
    // Always run the comparison so response timing doesn't leak whether the
    // email was correct.
    const passwordMatches = await bcrypt.compare(password, emailMatches ? hash : DUMMY_HASH);
    return emailMatches && passwordMatches;
  }

  const plain = process.env.ADMIN_PASSWORD || "admin123";
  if (process.env.NODE_ENV === "production" && !process.env.ADMIN_PASSWORD) {
    console.warn(
      "[auth] No ADMIN_PASSWORD_HASH or ADMIN_PASSWORD configured — refusing default password in production."
    );
    return false;
  }
  return emailMatches && password === plain;
}

/** Read and verify the current admin session from the request cookies. */
export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  return verifySessionToken(store.get(SESSION_COOKIE)?.value);
}
