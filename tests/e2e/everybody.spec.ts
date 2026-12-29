/**
 * Whether people who see badly, or not at all, can use the site. axe checks every rule of
 * WCAG 2.2 (levels A and AA) that a program can check. For the rest, put the mouse away and try.
 */
import type { Locator, Page } from "@playwright/test";
import axe from "axe-core";
import { A_PERSON, expect, live, overhang, seed, test, visit } from "./setup.ts";

const RULES = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

/** Looks at the page as it is now. Whatever is wrong with it fails the test, but not before the test has seen the rest. */
async function check(page: Page, where: string) {
  await page.evaluate(axe.source);
  const { violations, incomplete } = await page.evaluate(
    (runOnly) => (window as unknown as { axe: typeof axe }).axe.run(document, { runOnly, resultTypes: ["violations", "incomplete"] }),
    RULES,
  );
  const problems = violations.flatMap((rule) => rule.nodes.map((node) => `${rule.help}. ${node.html.slice(0, 200)}`));
  // Words in exactly the colour of what's behind them might be hidden on purpose, so axe only wonders about those. Here they never are.
  for (const node of incomplete.flatMap((rule) => rule.nodes)) {
    if (node.any.some(({ data }) => data?.messageKey === "equalRatio")) problems.push(`Nobody can see these words. ${node.html.slice(0, 200)}`);
  }
  const over = await overhang(page);
  if (over > 0) problems.push(`${over} pixels stick out at the side.`);
  expect.soft(problems, where).toEqual([]);
}

/** Makes the window as tall as the page. The bar with the buttons would cover part of a form, and axe calls what's left too small to press. */
async function unroll(page: Page) {
  const { width, height } = page.viewportSize()!;
  const needed = await page.evaluate(() => document.documentElement.scrollHeight);
  if (needed > height) await page.setViewportSize({ width, height: needed });
}

const addresses = (links: Locator) => links.evaluateAll((all) => all.map((link) => (link as HTMLAnchorElement).hash));

/** One page of every kind. */
const pages = [
  "/",
  "/blog/",
  `/blog/${live[0]!.slug}/`,
  `/projects/${seed.projects[0]!.slug}/`,
  `/skills/${seed.settings.areas.list[0]!.id}/`,
  "/labs/",
  "/labs/on-call/",
  `/labs/on-call/${seed.drills[0]!.slug}/`,
  "/labs/order-book/",
  "/labs/will-it-fit/",
  "/library/",
  "/guests/",
  "/ask/",
  "/resume/",
  `/${seed.pages.find((entry) => entry.status === "published")!.slug}/`,
  "/admin/",
  "/no/such/page/",
];

for (const look of ["light", "dark"] as const) {
  test.describe(look === "light" ? "by day" : "by night", () => {
    test.use({ colorScheme: look, contextOptions: { reducedMotion: "reduce" }, expected: [/status of 404/] });

    test("everybody can use the site @phone", async ({ page }) => {
      test.setTimeout(120_000);
      for (const address of pages) {
        await visit(page, address);
        await page.waitForLoadState("networkidle");
        await check(page, address);
      }
    });

    test("everybody can use what only shows up along the way @phone", async ({ page, isMobile }) => {
      test.setTimeout(120_000);
      await visit(page, "/");
      const servers = page.getByRole("group", { name: "Servers you can unplug" }).getByRole("switch");
      await servers.first().click();
      await check(page, "one server unplugged");
      await page.getByRole("contentinfo").getByRole("link", { name: "Blog" }).click();
      await expect(page.getByRole("button", { name: "Plug it back in" })).toBeVisible();
      await check(page, "another page, with a server unplugged");
      await visit(page, "/");
      for (const server of await servers.all()) await server.click();
      // Further down, the bar at the top may cover half a button, and axe calls the other half too small to press.
      await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
      await check(page, "everything unplugged");

      if (isMobile) {
        await page.getByRole("button", { name: "Menu" }).click();
        await check(page, "the menu");
        await page.keyboard.press("Escape");
      }
      await page.keyboard.press("Control+k");
      const search = page.getByRole("combobox", { name: "Search" });
      await search.fill(live[0]!.title);
      await expect(page.getByRole("option").first()).toBeVisible();
      await check(page, "something found");
      await search.fill("qwxzv");
      await expect(page.getByRole("option")).toHaveCount(0);
      await check(page, "nothing found");
      await page.keyboard.press("Escape");
      await expect(search).toBeHidden();

      const skill = seed.skill_groups.flatMap((group) => group.skills).find((item) => item.note)!;
      await visit(page, "/#skills");
      await page.locator("#skills").getByRole("button", { name: skill.name, exact: true }).click();
      await expect(page.locator("#skills [popover]")).toBeVisible();
      await check(page, "a skill");

      // The one with the most kinds of writing in what it teaches: words, commands and code.
      const drill = seed.drills.find(({ lesson }) => lesson.includes("```") && /[^`]`[^`]/.test(lesson))!;
      await visit(page, `/labs/on-call/${drill.slug}/`);
      await page.getByRole("button", { name: "I'm on it" }).click();
      await page.getByRole("button", { name: "Give me a hint" }).click();
      await check(page, "a drill going on");
      await page.waitForTimeout(A_PERSON);
      for (const command of drill.script.solution) {
        await page.getByLabel("Type a command").fill(command);
        await page.getByLabel("Type a command").press("Enter");
      }
      await expect(page.getByRole("status").filter({ hasText: "Fixed in" })).toBeVisible();
      await check(page, "a drill solved");

      // The thanks take the place of a long form. Nobody should be left looking at what was below it.
      await visit(page, "/guests/");
      await page.getByLabel("Name", { exact: true }).fill("Ada");
      await page.getByRole("button", { name: "Deploy me" }).click();
      await expect(page.getByRole("heading", { name: "You're in, Ada." })).toBeInViewport();
      await check(page, "a new guest");
      await visit(page, "/ask/");
      await page.getByLabel("Your question").fill("Is this thing on, by any chance?");
      await page.getByRole("button", { name: "Send" }).click();
      await expect(page.getByText("Got it, thanks.")).toBeInViewport();
      await check(page, "a question on its way");

      await visit(page, "/labs/will-it-fit/");
      await page.getByRole("radio", { name: /Llama 3.1 70B/ }).check({ force: true });
      await expect(page.getByRole("status").filter({ hasText: "Too big." })).toBeVisible();
      await check(page, "a model that doesn't fit");
    });

    test("everybody can use the admin @phone", async ({ admin: page }) => {
      test.setTimeout(120_000);
      const screens = await addresses(page.getByRole("navigation", { name: "Admin", includeHidden: true }).locator("a"));
      await visit(page, "/admin/#/settings");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      screens.push(...(await addresses(page.getByRole("main").locator('a[href^="#/settings/"]'))));
      expect(new Set(screens).size).toBeGreaterThan(20);
      for (const screen of screens) {
        await visit(page, `/admin/${screen}`);
        await expect(page.getByRole("heading", { level: 1 }), screen).toBeVisible();
        await unroll(page);
        await check(page, screen);
        // On a list, the form behind its first line as well.
        const entry = page.getByRole("main").locator(`a[href^="${screen}/"]:not([href$="/new"], [href^="#/settings"])`).first();
        if (!(await entry.isVisible())) continue;
        const address = (await entry.getAttribute("href"))!;
        await entry.click();
        await expect(page).toHaveURL(new RegExp(`${address}$`));
        await expect(page.getByRole("heading", { level: 1 }), address).toBeVisible();
        await unroll(page);
        await check(page, address);
      }
    });
  });
}
