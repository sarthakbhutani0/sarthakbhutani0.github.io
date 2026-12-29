import { describe, expect, it } from "vitest";
import { checkSettings } from "../../scripts/lib/settings.ts";

const token = (role: string) => `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.c2ln`;

const good = {
  NEXT_PUBLIC_SUPABASE_URL: "https://abcdefghijklmnop.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_1234567890",
  SUPABASE_DB_URL: "postgresql://postgres.abcdefghijklmnop:s3cretpass@aws-1-ap-south-1.pooler.supabase.com:5432/postgres",
  ADMIN_EMAIL: "owner@example.com",
};
const errors = (changes: Record<string, string>) => checkSettings({ ...good, ...changes }).errors;

it("is happy with nothing at all, and builds without a database", () => {
  expect(checkSettings({})).toEqual({ errors: [], database: false });
  // Unset variables reach a workflow step as empty text.
  expect(checkSettings({ NEXT_PUBLIC_SUPABASE_URL: "", SUPABASE_DB_URL: " " })).toEqual({ errors: [], database: false });
});

it("is happy with everything filled in", () => {
  expect(checkSettings(good)).toEqual({ errors: [], database: true });
  expect(checkSettings({ ...good, NEXT_PUBLIC_SUPABASE_URL: `${good.NEXT_PUBLIC_SUPABASE_URL}/` }).database).toBe(true);
  expect(checkSettings({ ...good, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: token("anon") }).database).toBe(true);
  expect(checkSettings({ ...good, NEXT_PUBLIC_SUPABASE_URL: "https://db.example.com" }).database).toBe(true);
});

it.each(Object.keys(good).filter((name) => name !== "ADMIN_EMAIL"))("stops when only %s is missing", (name) => {
  const found = checkSettings({ ...good, [name]: "" });
  expect(found.database).toBe(false);
  expect(found.errors).toHaveLength(1);
  expect(found.errors[0]).toMatch(new RegExp(`^${name} is missing`));
});

it("stops when only the owner's address is set to nonsense", () => {
  expect(errors({ ADMIN_EMAIL: "owner" })).toEqual(["ADMIN_EMAIL isn't an email address."]);
  expect(errors({ ADMIN_EMAIL: "" })).toEqual([]);
});

describe("common mix-ups", () => {
  it.each([
    ["a dashboard address", "NEXT_PUBLIC_SUPABASE_URL", "https://supabase.com/dashboard/project/abcdefghijklmnop", /dashboard address/],
    ["an API address", "NEXT_PUBLIC_SUPABASE_URL", "https://abcdefghijklmnop.supabase.co/rest/v1/", /nothing after it/],
    ["a bare project id", "NEXT_PUBLIC_SUPABASE_URL", "abcdefghijklmnop", /should look like/],
    ["the secret key", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_secret_1234567890", /replace the secret key/],
    ["the old secret key", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", token("service_role"), /replace the secret key/],
    ["something else as the key", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "hunter2", /isn't a publishable key/],
    ["the password placeholder", "SUPABASE_DB_URL", good.SUPABASE_DB_URL.replace("s3cretpass", "[YOUR-PASSWORD]"), /placeholder/],
    ["the direct connection", "SUPABASE_DB_URL", "postgresql://postgres:s3cretpass@db.abcdefghijklmnop.supabase.co:5432/postgres", /Session pooler/],
    ["the transaction pooler", "SUPABASE_DB_URL", good.SUPABASE_DB_URL.replace("5432", "6543"), /transaction pooler/],
    ["no password", "SUPABASE_DB_URL", good.SUPABASE_DB_URL.replace(":s3cretpass", ""), /complete connection string/],
    ["a password with a #", "SUPABASE_DB_URL", good.SUPABASE_DB_URL.replace("s3cretpass", "s3#cret"), /letters and numbers/],
    ["a password with a /", "SUPABASE_DB_URL", good.SUPABASE_DB_URL.replace("s3cretpass", "12/cret"), /letters and numbers/],
    ["another kind of address", "SUPABASE_DB_URL", "https://abcdefghijklmnop.supabase.co", /complete connection string/],
    ["another project", "SUPABASE_DB_URL", good.SUPABASE_DB_URL.replace("abcdefghijklmnop", "zyxwvutsrqponmlk"), /two different Supabase projects/],
  ])("explains %s", (_, name, value, message) => {
    const found = errors({ [name]: value });
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(message);
    // Whatever was pasted by mistake may be a secret, and the log may be public.
    expect(found[0]).not.toContain(value);
    expect(found[0]).not.toContain("s3cret");
  });
});

it("lists every problem at once", () => {
  expect(errors({ NEXT_PUBLIC_SUPABASE_URL: "abc", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "abc", SUPABASE_DB_URL: "abc" })).toHaveLength(3);
});
