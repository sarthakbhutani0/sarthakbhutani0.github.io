import { readFileSync } from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { publicContent, withoutBodies } from "../../src/lib/content/public.ts";
import { backupSchema, guestSchema, siteContentSchema, type Backup } from "../../src/lib/content/schema.ts";
import { looseRules, openDoors, TABLES, VISITOR_FUNCTIONS, written } from "../../scripts/lib/locks.ts";
import { LOCAL_OWNER } from "../../scripts/local-db.ts";
import { fixture, IDS } from "../fixture.ts";
import { account, CONTENT, remember, sql, status, totp, visitor } from "../stack.ts";

const OWNER = LOCAL_OWNER.email;

const seed = fixture();
const post = (over: Partial<Backup["posts"][number]>) => ({
  slug: "a-post", kind: "article", area: "ai", title: "A post", summary: "About it", body: "Words", tags: [], series: "", cover: "", status: "draft", published_at: null, ...over,
});
const version = async () => (await visitor.rpc("site_version")).data as string;
const content = async (bodies = false) => (await visitor.rpc("site_content", { with_bodies: bodies })).data;

let owner: SupabaseClient;
let stranger: SupabaseClient;
let putBack: () => Promise<unknown>;

beforeAll(async () => {
  putBack = await remember();
  await sql`delete from private.admins`;
  await sql`insert into private.admins values (${OWNER})`;
  owner = await account(OWNER);
  stranger = await account("stranger@example.com");
});

beforeEach(async () => {
  await sql`select public.import_content(${sql.json(seed)})`;
  await sql`truncate private.hits, public.messages, public.page_views, public.thanks, public.drill_runs, public.revisions`;
  await sql`delete from vault.secrets where name in ('alert_topic', 'publish_key')`;
});

afterAll(async () => {
  await sql`delete from private.admins where email <> ${OWNER}`;
  await putBack();
  await sql.end();
});

describe("a visitor", () => {
  it.each(TABLES)("can't read or change %s", async (table) => {
    expect((await visitor.from(table).select()).error?.code).toBe("42501");
    expect((await visitor.from(table).insert({})).error?.code).toBe("42501");
    expect((await visitor.from(table).update({ updated_at: null }).not("ctid", "is", null)).error).not.toBeNull();
    expect((await visitor.from(table).delete().not("ctid", "is", null)).error).not.toBeNull();
  });

  it("can run ten functions and nothing else", async () => {
    const callable = (role: string) => sql<{ name: string }[]>`
      select n.nspname || '.' || p.proname as name
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private') and has_function_privilege(${role}, p.oid, 'execute')
      order by 1`;
    const open = VISITOR_FUNCTIONS.map((name) => `public.${name}`);
    expect((await callable("anon")).map((f) => f.name)).toEqual(open);
    expect((await callable("authenticated")).map((f) => f.name).filter((name) => !open.includes(name))).toEqual([
      "private.is_admin", "public.alert_topic", "public.drill_totals", "public.forget_alert_topic", "public.forget_publish_key", "public.import_content", "public.is_admin",
      "public.publish", "public.publish_target", "public.reorder", "public.request_result", "public.save_alert_topic", "public.save_publish_key",
      "public.test_alert", "public.view_totals",
    ]);
  });

  it("finds no table without its rule", async () => {
    const open = await sql`
      select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
        and (not c.relrowsecurity or not exists (select 1 from pg_policy p where p.polrelid = c.oid and p.polname = 'Owner only'))`;
    expect(open).toEqual([]);
    expect((await sql`select tablename from pg_tables where schemaname = 'public' order by 1`).map((t) => t.tablename)).toEqual([...TABLES].sort());
  });

  it("can't reach the private schema", async () => {
    const { error } = await visitor.schema("private").from("admins").select();
    expect(error?.code).toBe("PGRST106");
  });

  it("can't create an account", async () => {
    const { error } = await visitor.auth.signUp({ email: "new@example.com", password: "correct horse battery" });
    expect(error?.code).toBe("signup_disabled");
  });
});

describe("a signed-in stranger", () => {
  it.each(TABLES)("sees nothing in %s", async (table) => {
    const { data, error } = await stranger.from(table).select();
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("can't change anything", async () => {
    expect((await stranger.from("posts").insert(post({}))).error?.code).toBe("42501");
    expect((await stranger.from("posts").update({ title: "Hacked" }).neq("title", "").select()).data).toEqual([]);
    expect((await stranger.from("projects").delete().neq("title", "").select()).data).toEqual([]);
    expect((await stranger.rpc("import_content", { content: seed })).error?.code).toBe("42501");
    await stranger.rpc("reorder", { kind: "projects", ids: seed.projects.map((p) => p.id).reverse() });
    expect((await content()).projects[0].title).toBe(seed.projects[0]!.title);
  });

  it("can't use the owner's functions", async () => {
    expect((await stranger.rpc("is_admin")).data).toBe(false);
    for (const [name, args] of [
      ["publish", {}],
      ["publish_target", {}],
      ["request_result", { request: 1 }],
      ["forget_publish_key", {}],
      ["save_publish_key", { repository: "a/b", token: "x".repeat(40) }],
      ["alert_topic", {}],
      ["save_alert_topic", { topic: "x".repeat(20) }],
      ["forget_alert_topic", {}],
      ["test_alert", {}],
    ] as const) {
      const { error, status: code } = await stranger.rpc(name, args);
      expect(error?.message, name).toBe("Only the site owner can do this");
      expect(code, name).toBe(403);
    }
  });
});

describe("the look at the locks that every deploy takes", () => {
  it("finds nothing wrong here", async () => {
    expect(await looseRules(sql)).toEqual([]);
    // It compares every function, so it has to have found all of them in the files.
    const made = await sql<{ name: string }[]>`
      select n.nspname || '.' || p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')`;
    expect([...written().keys()].sort()).toEqual(made.map(({ name }) => name).sort());
    expect(await openDoors(status.API_URL, status.PUBLISHABLE_KEY)).toEqual([]);
  });

  /** Does something to the database, looks at the locks, and takes it back. */
  const after = async (change: string) => {
    const undo = new Error("undo");
    let found: string[] = [];
    await sql
      .begin(async (tx) => {
        await tx.unsafe(change);
        found = await looseRules(tx as unknown as typeof sql);
        throw undo;
      })
      .catch((error) => expect(error).toBe(undo));
    return found;
  };

  it("notices when somebody loosened a rule by hand", async () => {
    const found = await after(`
      alter table public.posts disable row level security;
      create policy "Let me in" on public.messages for select to authenticated using (true);
      create table public.notes (id int);
      grant select on public.guests to anon;
      create function public.everything() returns text language sql as 'select 1::text';
      create function public.on_new_table() returns event_trigger language plpgsql as 'begin end';`);
    expect(found).toEqual([
      'The table messages has an extra rule, "Let me in"',
      'The table notes has lost its "Owner only" rule',
      'The table posts has lost its "Owner only" rule',
      "Visitors can reach the table guests directly",
      "Visitors can run the function everything",
    ]);
  });

  it.each([
    ["a rule that lets everybody in under its old name", `alter policy "Owner only" on public.messages using (true)`, "The rule on the table messages has been changed"],
    ["a rule for visitors too", `alter policy "Owner only" on public.posts to anon, authenticated`, "The rule on the table posts has been changed"],
    ["open uploads", `alter policy "Owner manages media" on storage.objects with check (bucket_id = 'media')`, "The rule on the table storage.objects has been changed"],
    ["a doorman who nods at everybody", `create or replace function private.is_admin() returns boolean language sql as 'select true'`, "The function private.is_admin isn't the one in supabase/migrations any more"],
    ["one of the owner's functions without its first line", `create or replace function public.forget_publish_key() returns void language plpgsql security definer as 'begin end'`, "The function public.forget_publish_key isn't the one in supabase/migrations any more"],
  ])("notices %s", async (_, change, says) => {
    expect(await after(change)).toEqual([says]);
  });

  it("notices an open door from the outside", async () => {
    await sql`grant select on public.messages to anon`;
    try {
      expect(await openDoors(status.API_URL, status.PUBLISHABLE_KEY)).toEqual(["Anybody can read the table messages"]);
    } finally {
      await sql`revoke select on public.messages from anon`;
    }
  });
});

describe("the owner", () => {
  it("can add, change and delete", async () => {
    expect((await owner.rpc("is_admin")).data).toBe(true);
    const added = await owner.from("posts").insert(post({})).select().single();
    expect(added.error).toBeNull();
    const changed = await owner.from("posts").update({ title: "New title" }).eq("id", added.data.id).select().single();
    expect(changed.data.title).toBe("New title");
    expect(changed.data.updated_at > added.data.updated_at).toBe(true);
    expect((await owner.from("posts").delete().eq("id", added.data.id).select()).data).toHaveLength(1);
  });

  it("isn't recognised until the address is confirmed", async () => {
    await sql`update auth.users set email_confirmed_at = null where email = ${OWNER}`;
    try {
      expect((await owner.rpc("is_admin")).data).toBe(false);
      expect((await owner.from("posts").select()).data).toEqual([]);
    } finally {
      await sql`update auth.users set email_confirmed_at = now() where email = ${OWNER}`;
    }
  });

  it("is out the moment a session ends, even with the pass still in hand", async () => {
    const client = createClient(status.API_URL, status.PUBLISHABLE_KEY, { auth: { persistSession: false } });
    const pass = (await client.auth.signInWithPassword({ email: OWNER, password: LOCAL_OWNER.password })).data.session!.access_token;
    const read = () =>
      fetch(`${status.API_URL}/rest/v1/posts?select=id`, { headers: { apikey: status.PUBLISHABLE_KEY, authorization: `Bearer ${pass}` } }).then((answer) => answer.json() as Promise<unknown[]>);
    expect((await read()).length).toBeGreaterThan(0);
    await client.auth.signOut({ scope: "local" });
    expect(await read()).toEqual([]);
    // The owner's other session has nothing to do with that one.
    expect((await owner.rpc("is_admin")).data).toBe(true);
  });

  it("must finish the second step once it is switched on", async () => {
    const client = await account("two-step@example.com");
    await sql`insert into private.admins values ('two-step@example.com')`;
    expect((await client.rpc("is_admin")).data).toBe(true);

    const enrolled = await client.auth.mfa.enroll({ factorType: "totp" });
    // Starting to set it up, then giving up, must not lock the owner out.
    expect((await client.rpc("is_admin")).data).toBe(true);
    const verified = await client.auth.mfa.challengeAndVerify({ factorId: enrolled.data!.id, code: totp(enrolled.data!.totp!.secret) });
    expect(verified.error).toBeNull();
    expect((await client.rpc("is_admin")).data).toBe(true);
    expect((await client.from("posts").select()).data).not.toEqual([]);

    // A stolen password alone gets a session, but one that can do nothing.
    const thief = createClient(status.API_URL, status.PUBLISHABLE_KEY, { auth: { persistSession: false } });
    await thief.auth.signInWithPassword({ email: "two-step@example.com", password: LOCAL_OWNER.password });
    expect((await thief.rpc("is_admin")).data).toBe(false);
    expect((await thief.from("posts").select()).data).toEqual([]);
  });

  it("can put a list in a new order", async () => {
    const ids = seed.projects.map((p) => p.id).reverse();
    expect((await owner.rpc("reorder", { kind: "projects", ids })).error).toBeNull();
    expect((await content()).projects.map((p: { id: string }) => p.id)).toEqual(ids);
    expect((await owner.rpc("reorder", { kind: "messages", ids })).status).toBe(400);
  });
});

describe("public content", () => {
  /** The database and JavaScript write the same moment differently. */
  const sameDates = (value: unknown) =>
    JSON.parse(JSON.stringify(value), (_, v) => (typeof v === "string" && /^\d{4}-\d\d-\d\dT/.test(v) ? new Date(v).toISOString() : v));

  it("matches what the build makes from a file, for the test site and for the real one", async () => {
    const real = backupSchema.parse(JSON.parse(readFileSync(path.resolve(import.meta.dirname, "../../content/seed.json"), "utf8")));
    for (const site of [seed, real]) {
      await sql`select public.import_content(${sql.json(site)})`;
      const shape = siteContentSchema.omit({ version: true });
      const expected = { ...publicContent(site, new Date()), version: "seed" };
      expect(sameDates(shape.parse(await content(true)))).toEqual(sameDates(shape.parse(expected)));
      // A script with nothing in it isn't a valid drill, so the short version is compared drill by drill.
      const { drills, ...short } = await content();
      const { drills: expectedDrills, ...expectedShort } = withoutBodies(expected);
      const rest = shape.omit({ drills: true });
      expect(sameDates(rest.parse(short))).toEqual(sameDates(rest.parse(expectedShort)));
      expect(sameDates(drills)).toEqual(sameDates(expectedDrills));
    }
  });

  it("leaves out drafts, scheduled posts, hidden entries and anything not approved yet", async () => {
    await owner.from("posts").insert(post({ slug: "later", title: "Secret plan", status: "published", published_at: "2099-01-01T00:00:00Z" }));
    await owner.from("projects").update({ visible: false, title: "Secret project" }).eq("slug", "second-project");
    await owner.from("drills").insert({ slug: "hidden", title: "Secret drill", summary: "x", area: "ai", pager: "x", script: {}, visible: false });
    const everything = JSON.stringify(await content(true));
    // The test site also has a draft post, an unanswered question and a guest nobody has let in.
    expect(everything).not.toMatch(/secret/i);
    expect(everything).toContain("Post words");
    expect(JSON.stringify(await content())).not.toMatch(/words/);

    const body = async (kind: string, slug: string) => (await visitor.rpc("entry_body", { kind, slug })).data;
    expect(await body("posts", "live-post")).toBe("Post words");
    expect(await body("posts", "draft-post")).toBeNull();
    expect(await body("posts", "later")).toBeNull();
    expect(await body("projects", "second-project")).toBeNull();
    expect(await body("pages", "about-this")).toBe("Page words");
    expect(await body("questions", IDS.question)).toBe("Slowly");
    expect(await body("questions", seed.questions[1]!.id)).toBeNull();
    expect(JSON.parse(await body("drills", "a-drill"))).toEqual({ script: seed.drills[0]!.script, lesson: "Drill words" });
    expect(await body("drills", "hidden")).toBeNull();
    expect(await body("messages", "live-post")).toBeNull();
  });

  it("gets a new version only when visitors would see a change", async () => {
    const start = await version();
    await owner.from("posts").insert(post({ slug: "quiet" }));
    await owner.from("posts").update({ body: "More" }).eq("slug", "quiet");
    expect(await version()).toBe(start);

    await owner.from("experience").update({ story: seed.experience[0]!.story }).eq("id", seed.experience[0]!.id);
    expect(await version()).toBe(start);

    await owner.from("experience").update({ story: "Changed" }).eq("id", seed.experience[0]!.id);
    const edited = await version();
    expect(edited).not.toBe(start);

    await owner.from("posts").update({ status: "published", published_at: new Date(Date.now() + 1200).toISOString() }).eq("slug", "quiet");
    expect(await version()).toBe(edited);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(await version()).not.toBe(edited);
  });
});

describe("the contact form", () => {
  const send = (over: Record<string, string> = {}) =>
    visitor.rpc("send_message", { name: "Ada", email: "ada@example.com", body: "Hello, about the job", website: "", ...over });
  const inbox = async () => (await owner.from("messages").select()).data!;

  it("delivers a message only the owner can read", async () => {
    expect((await send()).error).toBeNull();
    expect(await inbox()).toMatchObject([{ name: "Ada", email: "ada@example.com", body: "Hello, about the job", read: false }]);
    expect((await stranger.from("messages").select()).data).toEqual([]);
  });

  it("explains what is wrong", async () => {
    expect((await send({ name: " " })).error?.hint).toMatch(/your name/);
    expect((await send({ email: "ada@example" })).error?.hint).toMatch(/incomplete/);
    expect((await send({ body: "Hi" })).error?.hint).toMatch(/between 10 and 4,000/);
    expect((await send({ body: "x".repeat(4001) })).error?.hint).toMatch(/between 10 and 4,000/);
    expect(await inbox()).toEqual([]);
  });

  it("drops bots without telling them", async () => {
    expect((await send({ website: "https://spam.example" })).error).toBeNull();
    expect(await inbox()).toEqual([]);
  });

  it("stops one visitor after five in an hour", async () => {
    for (let i = 0; i < 5; i++) expect((await send()).error).toBeNull();
    const sixth = await send();
    expect(sixth.status).toBe(429);
    expect(sixth.error?.hint).toMatch(/try again in an hour/);
    expect(await inbox()).toHaveLength(5);
  });

  it("stops one visitor after ten in a day, so nobody can use up everybody's share", async () => {
    // As if every one of them came an hour after the last.
    const later = () => sql`delete from private.hits where bucket like 'message %' and bucket not like '% today'`;
    for (let i = 0; i < 10; i++) {
      expect((await send()).error).toBeNull();
      await later();
    }
    const next = await send();
    expect(next.status).toBe(429);
    expect(next.error?.hint).toMatch(/try again tomorrow/);
    expect(await inbox()).toHaveLength(10);
  });

  it("takes a whole IPv6 network for one visitor", async () => {
    // Cloudflare adds this header to the real thing, and doesn't let anybody else do it.
    const from = (address: string) =>
      createClient(status.API_URL, status.PUBLISHABLE_KEY, { auth: { persistSession: false }, global: { headers: { "cf-connecting-ip": address } } })
        .rpc("send_message", { name: "Ada", email: "ada@example.com", body: "Hello, about the job" });
    for (let i = 1; i <= 5; i++) expect((await from(`2001:db8:1:2:${i}::${i}`)).error).toBeNull();
    expect((await from("2001:db8:1:2:ffff::1")).status).toBe(429);
    expect((await from("2001:db8:1:3::1")).error).toBeNull();
    // An old address in new clothes is still one address, and an odd one is no reason to fall over.
    for (const address of ["203.0.113.7", "::ffff:203.0.113.8", "::ffff:203.0.113.9"]) expect((await from(address)).error, address).toBeNull();
  });

  it("can be switched off", async () => {
    await owner.from("settings").update({ value: { ...seed.settings.site, contact_form: false } }).eq("key", "site");
    expect((await send()).error?.hint).toMatch(/switched off/);
  });
});

describe("questions", () => {
  const ask = (over: Record<string, string> = {}) =>
    visitor.rpc("ask_question", { question: "What is a pod, really?", name: "Bo", about: "", website: "", ...over });
  const waiting = async () => (await owner.from("questions").select().eq("status", "new").neq("question", "Secret question?")).data!;

  it("wait for the owner, then show with an answer", async () => {
    expect((await ask({ about: "live-post" })).error).toBeNull();
    const [asked] = await waiting();
    expect(asked).toMatchObject({ name: "Bo", question: "What is a pod, really?", answer: "", post_id: IDS.post });
    expect((await content(true)).questions).toHaveLength(1);

    // Publishing without an answer is refused by the table itself.
    expect((await owner.from("questions").update({ status: "published" }).eq("id", asked.id)).error?.code).toBe("23514");
    await owner.from("questions").update({ status: "published", answer: "A group of containers.", answered_at: "2026-02-02T00:00:00Z" }).eq("id", asked.id);
    expect((await content(true)).questions[0]).toMatchObject({ question: "What is a pod, really?", answer: "A group of containers." });
  });

  it("can't publish themselves, whatever is sent along", async () => {
    const { error } = await visitor.rpc("ask_question", { question: "Can I skip the queue?", status: "published", answer: "Yes" });
    expect(error?.code).toBe("PGRST202");
    expect((await ask({ about: "draft-post" })).error).toBeNull();
    // Asking about a draft doesn't reveal that it exists.
    expect((await waiting())[0].post_id).toBeNull();
  });

  it("are checked, limited and can be switched off", async () => {
    expect((await ask({ question: "Why?" })).error?.hint).toMatch(/between 10 and 600/);
    expect((await ask({ question: "x".repeat(601) })).error?.hint).toMatch(/between 10 and 600/);
    expect((await ask({ name: "x".repeat(41) })).error?.hint).toMatch(/40 characters/);
    expect((await ask({ website: "https://spam.example" })).error).toBeNull();
    expect(await waiting()).toEqual([]);
    for (let i = 0; i < 5; i++) expect((await ask()).error).toBeNull();
    expect((await ask()).status).toBe(429);
    await owner.from("settings").update({ value: { ...seed.settings.site, questions_open: false } }).eq("key", "site");
    expect((await ask()).error?.hint).toMatch(/switched off/);
  });
});

describe("guests in the rack", () => {
  const join = (over: Record<string, string> = {}) =>
    visitor.rpc("join_cluster", { name: "Dee", message: "Hi there", colour: "networking", website: "", ...over });

  it("show up only once the owner lets them in", async () => {
    expect((await join({ name: "  Dee   Dee ", message: "Two\nlines" })).error).toBeNull();
    const guest = (await owner.from("guests").select().eq("name", "Dee Dee").single()).data;
    expect(guest).toMatchObject({ message: "Two lines", colour: "networking", status: "new" });
    expect((await content()).guests).toHaveLength(1);
    await owner.from("guests").update({ status: "shown" }).eq("id", guest.id);
    expect((await content()).guests.map((g: { name: string }) => g.name)).toEqual(["Dee Dee", "Cy"]);
  });

  it("are checked, limited and can be switched off", async () => {
    expect((await join({ name: "" })).error?.hint).toMatch(/between 1 and 20/);
    expect((await join({ name: "x".repeat(21) })).error?.hint).toMatch(/between 1 and 20/);
    expect((await join({ message: "x".repeat(101) })).error?.hint).toMatch(/100 characters/);
    expect((await join({ colour: "url(evil)" })).error?.hint).toMatch(/from the list/);
    expect((await join({ website: "spam" })).error).toBeNull();
    expect((await owner.from("guests").select()).data).toHaveLength(2);
    for (let i = 0; i < 3; i++) expect((await join()).error).toBeNull();
    expect((await join()).status).toBe(429);
    await owner.from("settings").update({ value: { ...seed.settings.site, guests_open: false } }).eq("key", "site");
    expect((await join()).error?.hint).toMatch(/closed/);
  });
});

describe("odd names", () => {
  const join = async (name: string, message = "") => {
    await sql`truncate private.hits`;
    const { error } = await visitor.rpc("join_cluster", { name, message, colour: "ai", website: "" });
    if (error) return error.hint;
    const [guest] = await sql`select id, name, message, colour, status, created_at from public.guests order by created_at desc limit 1`;
    return guest!;
  };

  it.each([
    ["nothing but a character nobody can see", "\uFEFF"],
    ["only joiners", "\u200D\u200C"],
    ["only wide spaces", "\u3000\u00A0\u2003"],
    ["only marks that turn text around", "\u202E\u2066"],
  ])("made of %s are refused", async (_, name) => {
    expect(await join(name)).toMatch(/between 1 and 20/);
  });

  it.each([
    ["turned around", "\u202Emoc.live", "moc.live"],
    ["with gaps in it", "Ada\u200B\u00AD Love\u2060lace", "Ada Lovelace"],
    ["with wide spaces", "\u3000Ada\u00A0\u2003L ", "Ada L"],
    ["in Hindi", "क्\u200Dष", "क्\u200Dष"],
    ["with a family in it", "👩\u200D👩\u200D👧 Dee", "👩\u200D👩\u200D👧 Dee"],
  ])("%s come out as people see them", async (_, name, seen) => {
    expect(await join(name)).toMatchObject({ name: seen });
  });

  it("that the database takes never stop a build", async () => {
    // Twenty emoji are twenty characters here and forty in JavaScript.
    for (const [name, message] of [["🎉".repeat(20), "🚀".repeat(100)], ["Ada", "x".repeat(100)], ["<script>", "https://x.supabase.co/storage/v1/object/public/media/.."]] as const) {
      const guest = await join(name, message);
      expect(guestSchema.safeParse(JSON.parse(JSON.stringify(guest))).error).toBeUndefined();
      expect(guest).toMatchObject({ name, message });
    }
  });
});

describe("thanks", () => {
  it("count once a day per visitor, and only for real posts", async () => {
    const thank = (slug: string) => visitor.rpc("say_thanks", { slug });
    expect((await thank("live-post")).data).toBe(1);
    expect((await thank("live-post")).data).toBe(1);
    expect((await thank("draft-post")).status).toBe(404);
    expect((await thank("nope")).status).toBe(404);
    expect((await content()).thanks).toEqual({ [IDS.post]: 1 });
    // A press shouldn't cause a rebuild.
    const before = await version();
    await sql`truncate private.hits`;
    expect((await thank("live-post")).data).toBe(2);
    expect(await version()).toBe(before);
  });
});

describe("drill results", () => {
  const finish = (seconds: number | null, commands: number | null = 5, slug = "a-drill") => visitor.rpc("finish_drill", { slug, seconds, commands });

  it("say how someone did compared with everyone before", async () => {
    expect((await finish(60)).data).toEqual({ others: 0, slower: 0 });
    expect((await finish(30)).data).toEqual({ others: 1, slower: 1 });
    expect((await finish(45)).data).toEqual({ others: 2, slower: 1 });
  });

  it("refuse impossible ones and stop floods", async () => {
    for (const [seconds, commands] of [[0, 5], [-4, 5], [99999, 5], [30, 0], [30, 5000], [null, 5], [30, null]] as const) {
      expect((await finish(seconds, commands)).status, `${seconds} s, ${commands} commands`).toBe(400);
    }
    expect((await finish(30, 5, "nope")).status).toBe(404);
    for (let i = 0; i < 40; i++) await finish(30);
    expect((await owner.from("drill_runs").select()).data).toHaveLength(30);
  });

  it("are summed up for the owner alone", async () => {
    await sql`insert into public.drill_runs (drill_id, seconds, commands) values (${IDS.drill}, 30, 4), (${IDS.drill}, 50, 6), (${IDS.drill}, 400, 20)`;
    expect((await owner.rpc("drill_totals")).data).toEqual({ [IDS.drill]: { runs: 3, seconds: 50, commands: 6 } });
    expect((await stranger.rpc("drill_totals")).data).toEqual({});
    expect((await visitor.rpc("drill_totals")).error?.code).toBe("42501");
  });

  it("keep the newest thousand", async () => {
    await sql`insert into public.drill_runs (drill_id, seconds, commands) select ${IDS.drill}, 50, 5 from generate_series(1, 1200)`;
    await finish(30);
    expect((await sql`select count(*)::int as n from public.drill_runs`)[0]!.n).toBe(1000);
  });
});

describe("history", () => {
  const versions = async (kind: string, item: string) =>
    (await owner.from("revisions").select("value").eq("kind", kind).eq("item", item).order("id", { ascending: false })).data!.map((r) => r.value);

  it("keeps what was there before each edit, and after a deletion", async () => {
    await owner.from("posts").update({ title: "Second" }).eq("id", IDS.post);
    await owner.from("posts").update({ title: "Third" }).eq("id", IDS.post);
    await owner.from("posts").delete().eq("id", IDS.post);
    expect((await versions("posts", IDS.post)).map((v) => v.title)).toEqual(["Third", "Second", "Live post"]);
    await owner.from("settings").update({ value: { ...seed.settings.profile, name: "New Name" } }).eq("key", "profile");
    expect((await versions("settings", "profile"))[0].value.name).toBe("Ada Example");
  });

  it("ignores saves that change nothing and new positions, and stops at 30", async () => {
    await owner.from("projects").update({ title: seed.projects[0]!.title }).eq("id", IDS.project);
    await owner.rpc("reorder", { kind: "projects", ids: [IDS.otherProject, IDS.project] });
    expect(await versions("projects", IDS.project)).toEqual([]);
    for (let i = 0; i < 35; i++) await owner.from("projects").update({ title: `Title ${i}` }).eq("id", IDS.project);
    const kept = await versions("projects", IDS.project);
    expect(kept).toHaveLength(30);
    expect(kept[0].title).toBe("Title 33");
  });

  it("forgets what a visitor sent once the owner deletes it", async () => {
    for (const [kind, id, change] of [["questions", IDS.question, { question: "Edited?" }], ["guests", IDS.guest, { name: "Edited" }]] as const) {
      await owner.from(kind).update(change).eq("id", id);
      expect(await versions(kind, id)).toHaveLength(1);
      await owner.from(kind).delete().eq("id", id);
      expect(await versions(kind, id)).toEqual([]);
    }
  });

  it("can't be written by anyone, the owner included", async () => {
    expect((await owner.from("revisions").insert({ kind: "posts", item: "x", value: {} })).error?.code).toBe("42501");
    expect((await owner.from("revisions").update({ value: {} }).gt("id", 0)).error?.code).toBe("42501");
  });
});

describe("phone alerts", () => {
  /** Requests are sent when a transaction ends, so inside one they can be read and then thrown away. */
  const queuedBy = async (work: (tx: typeof sql) => Promise<unknown>) => {
    let queued: { url: string; body: string }[] = [];
    await sql.begin(async (tx) => {
      await work(tx as unknown as typeof sql);
      queued = await tx`select url, convert_from(body, 'utf8') as body from net.http_request_queue`;
      throw new Error("undo");
    }).catch((error: Error) => {
      if (error.message !== "undo") throw error;
    });
    return queued;
  };

  it("say that something is waiting, but never what it says or who sent it", async () => {
    const write = (tx: typeof sql) => tx`select public.send_message('Ada Lovelace', 'ada@example.com', 'A very private matter')`;
    expect(await queuedBy(write)).toEqual([]);

    expect((await owner.rpc("save_alert_topic", { topic: "short" })).error?.hint).toMatch(/12 to 64/);
    expect((await owner.rpc("save_alert_topic", { topic: "my-long-secret-topic" })).error).toBeNull();
    expect((await owner.rpc("alert_topic")).data).toBe("my-long-secret-topic");
    const [alert] = await queuedBy(write);
    expect(alert!.url).toBe("https://ntfy.sh/");
    expect(JSON.parse(alert!.body)).toEqual({ topic: "my-long-secret-topic", title: "Your website", message: "Someone sent you a message." });

    expect((await owner.rpc("forget_alert_topic")).error).toBeNull();
    expect((await owner.rpc("alert_topic")).data).toBeNull();
    expect((await owner.rpc("test_alert")).error?.hint).toMatch(/Choose a topic/);
  });
});

it("an unfinished certification can't be made to look earned", async () => {
  const cert = { name: "Later", short_name: "L", issuer: "Them", area: "ai" };
  expect((await owner.from("certifications").insert({ ...cert, verify_url: "https://example.com" })).error?.code).toBe("23514");
  expect((await owner.from("certifications").insert({ ...cert, expires_on: "2030-01-01" })).error?.code).toBe("23514");
  expect((await owner.from("certifications").insert(cert)).error).toBeNull();
});

describe("page counts", () => {
  const view = (path: string, referrer = "") => visitor.rpc("count_view", { path, referrer });
  const counts = async () => (await owner.from("page_views").select("path, source, views").order("path").order("source")).data;

  it("adds up real pages and ignores made-up ones", async () => {
    await view("/");
    await view("/");
    await view("/projects/first-project/", "https://www.linkedin.com/");
    await view("/labs/on-call/a-drill/");
    await view("/skills/ai/");
    await view("/wp-login.php");
    await view("/blog/draft-post/");
    expect(await counts()).toEqual([
      { path: "/", source: "Direct", views: 2 },
      { path: "/labs/on-call/a-drill", source: "Direct", views: 1 },
      { path: "/projects/first-project", source: "LinkedIn", views: 1 },
      { path: "/skills/ai", source: "Direct", views: 1 },
    ]);
  });

  it("are added up for the owner alone, past the API's limit of 1,000 rows", async () => {
    await sql`
      insert into public.page_views (day, path, source, views)
      select date '2026-06-01' + d, '/page-' || p, s, 1
      from generate_series(0, 29) d, generate_series(1, 20) p, unnest(array['LinkedIn', 'Google', 'This site']) s`;
    const { data } = await owner.rpc("view_totals", { since: "2026-06-02" });
    expect(Object.keys(data.days)).toHaveLength(29);
    expect(data.days["2026-06-02"]).toBe(60);
    expect(data.pages[0]).toEqual(["/page-1", 87]);
    expect(data.pages).toHaveLength(6);
    expect(data.sources).toEqual([["Google", 580], ["LinkedIn", 580]]);

    expect((await stranger.rpc("view_totals", { since: "2026-06-02" })).data).toEqual({ days: {}, pages: [], sources: [] });
    expect((await visitor.rpc("view_totals", { since: "2026-06-02" })).error?.code).toBe("42501");
  });

  it("files every referrer under a fixed name", async () => {
    const named = async (referrer: string) => (await sql`select private.source_of(${referrer}, 'https://me.github.io') as name`)[0]!.name;
    expect(await named("https://me.github.io/site/")).toBe("This site");
    expect(await named("https://other.github.io/")).toBe("GitHub");
    expect(await named("https://www.google.co.in/")).toBe("Google");
    expect(await named("https://duckduckgo.com/")).toBe("Other search");
    expect(await named("android-app://com.linkedin.android/")).toBe("LinkedIn");
    expect(await named("https://notlinkedin.com/")).toBe("Other site");
    expect(await named("<script>alert(1)</script>")).toBe("Direct");
  });
});

describe("backups", () => {
  const exported = async () => {
    const read = async (table: string) => (await owner.from(table).select()).data!;
    const settings = Object.fromEntries((await read("settings")).map((row) => [row.key, row.value]));
    const rows = await Promise.all(CONTENT.slice(1).map(async (table) => [table, await read(table)] as const));
    return backupSchema.parse({ format: 2, settings, ...Object.fromEntries(rows) });
  };

  it("restore to exactly what was saved", async () => {
    const before = await exported();
    await owner.from("projects").delete().neq("title", "");
    await owner.from("posts").insert(post({}));
    expect((await owner.rpc("import_content", { content: before })).error).toBeNull();
    const byId = (b: Backup) =>
      Object.fromEntries(Object.entries(b).map(([key, rows]) => [key, Array.isArray(rows) ? [...rows].sort((x, y) => x.id.localeCompare(y.id)) : rows]));
    expect(byId(await exported())).toEqual(byId(before));
  });

  it("keep the counts that visitors made", async () => {
    await visitor.rpc("say_thanks", { slug: "live-post" });
    await visitor.rpc("finish_drill", { slug: "a-drill", seconds: 30, commands: 4 });
    expect((await owner.rpc("import_content", { content: seed })).error).toBeNull();
    expect((await content()).thanks).toEqual({ [IDS.post]: 1 });
    expect((await visitor.rpc("finish_drill", { slug: "a-drill", seconds: 20, commands: 4 })).data).toEqual({ others: 1, slower: 1 });
  });

  it("change nothing when any part is refused", async () => {
    const start = await version();
    const broken = structuredClone(seed) as unknown as { projects: { slug: string }[] };
    broken.projects[1]!.slug = "Not A Slug";
    expect((await owner.rpc("import_content", { content: broken })).error).not.toBeNull();
    expect((await owner.rpc("import_content", { content: { hello: 1 } })).status).toBe(400);
    expect(await version()).toBe(start);
  });
});

describe("rebuilding from the admin", () => {
  const token = "github_pat_" + "A1b2".repeat(10);

  it("sends the saved token to GitHub and never gives it back", async () => {
    expect((await owner.rpc("publish_target")).data).toBeNull();
    expect((await owner.rpc("publish")).error?.hint).toMatch(/Add a GitHub token/);
    expect((await owner.rpc("save_publish_key", { repository: "me/site", token: "short" })).error?.hint).toMatch(/GitHub token/);
    expect((await owner.rpc("save_publish_key", { repository: "me/site", token })).error).toBeNull();
    expect((await owner.rpc("publish_target")).data).toBe("me/site");

    // Look at the request while it is still queued, then take it back, so nothing is sent.
    const [session] = await sql`select s.id, s.user_id from auth.sessions s join auth.users u on u.id = s.user_id where u.email = ${OWNER} order by s.created_at desc limit 1`;
    await sql.begin(async (tx) => {
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: session!.user_id, session_id: session!.id, role: "authenticated", aal: "aal1" })}, true)`;
      await tx`set local role authenticated`;
      const [queued] = await tx`select public.publish() as id`;
      await tx`reset role`;
      const [request] = await tx`select method, url, headers, convert_from(body, 'utf8') as body from net.http_request_queue where id = ${queued!.id}`;
      expect(request).toMatchObject({
        method: "POST",
        url: "https://api.github.com/repos/me/site/actions/workflows/deploy.yml/dispatches",
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(JSON.parse(request!.body)).toEqual({ ref: "main" });
      throw new Error("undo");
    }).catch((error: Error) => {
      if (error.message !== "undo") throw error;
    });

    expect((await sql`select secret from vault.secrets where name = 'publish_key'`)[0]!.secret).not.toContain(token);
    expect((await owner.rpc("forget_publish_key")).error).toBeNull();
    expect((await owner.rpc("publish_target")).data).toBeNull();
  });
});

describe("uploads", () => {
  const image = new Blob([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64")], { type: "image/png" });
  const upload = (client: SupabaseClient, name: string, file = image) => client.storage.from("media").upload(name, file, { upsert: true });

  it("are the owner's alone to add, list and delete", async () => {
    expect((await upload(visitor, "a.png")).error).not.toBeNull();
    expect((await upload(stranger, "a.png")).error).not.toBeNull();
    expect((await upload(owner, "test/a.png")).error).toBeNull();
    expect((await visitor.storage.from("media").list("test")).data).toEqual([]);
    expect((await stranger.storage.from("media").list("test")).data).toEqual([]);
    expect((await owner.storage.from("media").list("test")).data).toHaveLength(1);

    const address = owner.storage.from("media").getPublicUrl("test/a.png").data.publicUrl;
    expect((await fetch(address)).headers.get("content-type")).toBe("image/png");

    await stranger.storage.from("media").remove(["test/a.png"]);
    expect((await owner.storage.from("media").list("test")).data).toHaveLength(1);
    expect((await owner.storage.from("media").remove(["test/a.png"])).data).toHaveLength(1);
  });

  it("can't be files that carry scripts", async () => {
    const svg = new Blob(["<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"], { type: "image/svg+xml" });
    expect((await upload(owner, "test/a.svg", svg)).error?.message).toMatch(/mime type/);
  });
});

it("answers the uptime check, with the key in a header or in the address", async () => {
  const health = `${status.API_URL}/rest/v1/rpc/health`;
  const byHeader = await fetch(health, { headers: { apikey: status.PUBLISHABLE_KEY } });
  expect(await byHeader.json()).toBe("The database is answering");
  const byAddress = await fetch(`${health}?apikey=${status.PUBLISHABLE_KEY}`);
  expect(await byAddress.json()).toBe("The database is answering");
});
