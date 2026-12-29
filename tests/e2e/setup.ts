/** Every browser test starts from the starter content and fails on any browser error. */
import { test as base, expect, type Page } from "@playwright/test";
import { LOCAL_OWNER } from "../../scripts/local-db.ts";
import { account, sql, status } from "../stack.ts";
import { seed } from "./starter.ts";

export { expect, sql, status, seed, LOCAL_OWNER, account };
export const live = seed.posts.filter((post) => post.status === "published").sort((a, b) => b.published_at!.localeCompare(a.published_at!));
export const drafts = seed.posts.filter((post) => post.status === "draft");

/** Faster than this and the database takes somebody solving a drill for a robot. */
export const A_PERSON = 2500;

/** Opens a path on the site, under whatever base path it was built with. */
export const visit = (page: Page, address: string) => page.goto(`.${address}`);

/** How many pixels stick out at the side. A phone zooms out until nothing seems to, so `innerWidth` won't tell. */
export const overhang = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

export async function signIn(page: Page, email = LOCAL_OWNER.email, password = LOCAL_OWNER.password) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** Goes to one of the admin's screens through its menu. */
export async function openScreen(page: Page, name: string) {
  await expect(page.getByRole("link", { name: "Overview" }).first()).toBeVisible();
  const menu = page.getByRole("button", { name: "Menu" });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: new RegExp(`^${name}`) }).click();
}

/** What the admin says after a save, next to its buttons. */
export const says = (page: Page, text: string | RegExp) => expect(page.getByRole("status").filter({ hasText: text })).toBeVisible();
export const complains = (page: Page, text: string | RegExp) => expect(page.getByRole("alert").filter({ hasText: text })).toBeVisible();
export const answer = (page: Page, name: string) => page.getByRole("dialog").getByRole("button", { name, exact: true }).click();

export const test = base.extend<{ cleanSlate: void; admin: Page; expected: RegExp[] }>({
  /** Browser errors a test means to cause. */
  expected: [[], { option: true }],

  cleanSlate: [
    async ({ page, expected }, run) => {
      await sql`select public.import_content(${sql.json(seed)})`;
      await sql`truncate private.hits, public.messages, public.page_views, public.thanks, public.drill_runs, public.revisions`;
      await sql`delete from vault.secrets where name in ('alert_topic', 'publish_key')`;
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(`${message.text()} ${message.location().url}`);
      });
      await run();
      expect(errors.filter((error) => !expected.some((pattern) => pattern.test(error)))).toEqual([]);
    },
    { auto: true },
  ],

  /** The admin, signed in as its owner with no second step set up. */
  admin: async ({ page }, run) => {
    await sql`insert into private.admins values (${LOCAL_OWNER.email}) on conflict do nothing`;
    await account(LOCAL_OWNER.email);
    await visit(page, "/admin/");
    await signIn(page);
    await expect(page.getByRole("heading", { level: 1, name: "All quiet." })).toBeVisible();
    await run(page);
  },
});
