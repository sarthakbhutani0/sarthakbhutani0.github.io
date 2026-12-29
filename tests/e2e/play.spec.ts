/** The parts of the site that do something when they're touched. */
import type { Locator, Response } from "@playwright/test";
import { A_PERSON, expect, live, seed, sql, test, visit } from "./setup.ts";

/**
 * What's in the scene: how much of it is shadow, which is black you can see the page through, how
 * much is anything at all on the left, where the words are, and where the red switch is on the
 * page. How high the rack stands depends on the jobs in it. Has to be read in the frame that drew it.
 */
const measure = (scene: Locator) =>
  scene.evaluate(
    (canvas: HTMLCanvasElement) =>
      new Promise<{ shadow: number; left: number; red: [number, number] }>((resolve) =>
        requestAnimationFrame(() => {
          const { width, height } = canvas;
          const copy = Object.assign(document.createElement("canvas"), { width, height }).getContext("2d")!;
          copy.drawImage(canvas, 0, 0);
          const { data } = copy.getImageData(0, 0, width, height);
          let [shadow, left] = [0, 0];
          const [across, down]: [number[], number[]] = [[], []];
          for (let dot = 0; dot < width * height; dot++) {
            const [red, green, blue, alpha] = data.subarray(dot * 4, dot * 4 + 4) as unknown as [number, number, number, number];
            if (alpha > 30 && alpha < 90) shadow++;
            if (alpha > 0 && dot % width < width * 0.45) left++;
            if (alpha === 255 && red > 180 && green < 100 && blue < 110) {
              across.push(dot % width);
              down.push(Math.floor(dot / width));
            }
          }
          // The L-plates are red as well, but the switch is a lot more of it.
          const middle = (dots: number[]) => dots.sort((a, b) => a - b)[dots.length >> 1] ?? 0;
          const place = canvas.getBoundingClientRect();
          const size = place.width / width;
          resolve({ shadow: shadow / (width * height), left: left / (width * height), red: [place.left + middle(across) * size, place.top + middle(down) * size] });
        }),
      ),
  );
const [box] = [...seed.experience].sort((a, b) => a.started_on.localeCompare(b.started_on));

test("unplugging a server changes the whole site until it's plugged back in @phone", async ({ page, isMobile }) => {
  await visit(page, "/");
  const title = page.getByRole("heading", { level: 1 });
  const servers = page.getByRole("group", { name: "Servers you can unplug" }).getByRole("switch");
  const total = await servers.count();
  // A phone has no room for this. It has the title, and the page losing its light.
  const running = (up: string) => page.getByRole("banner").getByRole("link", { name: `${up} running` });
  await expect(running(`All ${total}`)).toHaveCount(isMobile ? 0 : 1);

  await servers.first().click();
  await expect(title).toHaveText(seed.settings.home.unplugged_title);
  await expect(page.locator("html")).toHaveAttribute("data-health", "warn");
  await expect(running(`${total - 1} of ${total}`)).toHaveCount(isMobile ? 0 : 1);

  // Going to another page by its link keeps it unplugged, and that page offers to put it right.
  await page.getByRole("contentinfo").getByRole("link", { name: "Blog" }).click();
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(seed.settings.home.unplugged_title);
  await page.getByRole("button", { name: "Plug it back in" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-health", "ok");

  await visit(page, "/");
  // With the last one the lights go out. The lamp in the header brings them back, and so does the button.
  for (const place of ["banner", "main"] as const) {
    for (let i = 0; i < total; i++) await servers.nth(i).click();
    await expect(title).toHaveText(seed.settings.home.down_title);
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
    await page.getByRole(place).getByRole("button", { name: "Plug everything back in" }).click();
    await expect(title).toHaveText(seed.settings.home.title);
    await expect(page.locator("html")).toHaveCSS("color-scheme", "light dark");
  }
});

test.describe("in 3D", () => {
  // A quarter of the dots is a quarter of the work, and everything is still in the same place.
  test.use({ deviceScaleFactor: ({ isMobile }, run) => run(isMobile ? 1 : 0.5) });

  test("the rack comes to life, reacts, and is gone on the next page @phone", async ({ page, isMobile }) => {
    // These machines have no graphics card. They can draw the rack when they're told to, but need
    // up to a few seconds for every picture, and the page can't do anything else meanwhile.
    test.setTimeout(240_000);
    page.setDefaultTimeout(60_000);
    const slowly = expect.configure({ timeout: 60_000 });
    await page.addInitScript(() => sessionStorage.setItem("cluster", "live"));
    await visit(page, "/");
    const rack = page.locator("canvas[data-live]");
    await slowly(rack).toBeVisible();
    // The photo it takes the place of has shadows, so they'd be missed. Without them this is about 0.002.
    await slowly.poll(async () => (await measure(rack)).shadow).toBeGreaterThan(0.006);
    const { red } = await measure(rack);

    // The servers themselves can be pressed, so nothing invisible may lie on top of them.
    const title = page.getByRole("heading", { level: 1 });
    const press = async ([x, y]: [number, number], words: string) => {
      await page.mouse.move(x, y);
      await slowly(page.locator("canvas + p")).toContainText(words);
      await page.mouse.down();
      await page.mouse.up();
    };
    await press(isMobile ? [48, 556] : [760, 355], "Press to unplug it");
    await slowly(title).toHaveText(seed.settings.home.unplugged_title);
    await slowly(rack).toBeVisible();
    if (!isMobile) {
      await press(red, "Press to switch everything off");
      await slowly(title).toHaveText(seed.settings.home.down_title);
      await press(red, "Press to switch everything back on");
      await slowly(title).toHaveText(seed.settings.home.title);

      // The words are on the left, at the top and next to every job. Nothing may stand behind them.
      expect((await measure(rack)).left).toBe(0);
      await page.getByRole("banner").getByRole("link", { name: "Work" }).click();
      await page.waitForTimeout(4_000);
      expect((await measure(rack)).left).toBe(0);
    }
    await page.getByRole("contentinfo").getByRole("link", { name: "Blog" }).click();
    await slowly(page).toHaveURL(/\/blog\/$/);
    await slowly(rack).toHaveCount(0);
  });
});

test("without a graphics card the photo stays, the switches work, and the 3D code isn't downloaded @phone", async ({ page }) => {
  const scripts: Response[] = [];
  const photos: string[] = [];
  page.on("response", (response) => {
    if (response.request().resourceType() === "script") scripts.push(response);
    if (response.url().includes("/stills/all-")) photos.push(response.url().split("/").at(-1)!);
  });
  await visit(page, "/");
  await page.waitForLoadState("networkidle");
  await expect(page.locator("canvas[data-live]")).toHaveCount(0);
  await expect(page.locator('main img[src*="/stills/all-"]:visible').first()).toBeVisible();
  // One photo, in the size that fits. The large one is more than twice as heavy.
  expect(photos).toEqual([test.info().project.name === "phone" ? "all-day-small.webp" : "all-day.webp"]);
  await page.getByRole("switch").first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(seed.settings.home.unplugged_title);
  await page.waitForLoadState("networkidle");
  const code = await Promise.all(scripts.map((script) => script.text()));
  expect(code.filter((text) => text.includes("WebGLRenderer"))).toHaveLength(0);
});

for (const drill of seed.drills) {
  test(`the drill “${drill.title}” can be solved`, async ({ page }) => {
    await visit(page, `/labs/on-call/${drill.slug}/`);
    await page.getByRole("button", { name: "I'm on it" }).click();
    const typed = page.getByLabel("Type a command");
    await page.getByRole("button", { name: "Give me a hint" }).click();
    await expect(page.getByRole("log")).toContainText(drill.script.hints[0]!.replaceAll("`", "").slice(0, 20));
    await page.waitForTimeout(A_PERSON);
    for (const command of drill.script.solution) {
      await typed.fill(command);
      await typed.press("Enter");
    }
    await expect(page.getByRole("status").filter({ hasText: "Fixed in" })).toContainText("You're the first one here to do it.");
    await expect.poll(async () => (await sql`select commands from public.drill_runs`).length).toBe(1);
  });
}

test("a drill can be solved with nothing but the buttons @phone", async ({ page }) => {
  const drill = seed.drills[0]!;
  await visit(page, `/labs/on-call/${drill.slug}/`);
  await page.getByRole("button", { name: "I'm on it" }).click();
  await page.waitForTimeout(A_PERSON);
  // Somebody who presses every button they haven't pressed yet gets there in the end.
  const pressed = new Set<string>();
  const fixed = page.getByRole("status").filter({ hasText: "Fixed in" });
  const offers = page.locator("main button:has(code)");
  for (let turn = 0; turn < 40 && !(await fixed.isVisible()); turn++) {
    const names = await offers.allTextContents();
    const next = names.findIndex((name) => !pressed.has(name));
    if (next < 0) break;
    pressed.add(names[next]!);
    await offers.nth(next).click();
  }
  await expect(fixed).toBeVisible();
  await visit(page, "/labs/on-call/");
  await expect(page.getByRole("link", { name: new RegExp(drill.title) })).toContainText("Your best is");
});

test("the order book takes an order and gives it back", async ({ page }) => {
  await visit(page, "/labs/order-book/");
  const hold = page.getByRole("button", { name: "Hold the market" });
  await hold.scrollIntoViewIfNeeded();
  await hold.click();
  await page.getByRole("radio", { name: "10" }).check({ force: true });
  await page.getByRole("button", { name: /^Queue to buy 10 at/ }).last().click();
  const mine = page.getByText(/^Buying 10 at/);
  await expect(mine).toBeVisible();
  await page.getByRole("button", { name: /^Leave the line/ }).click();
  await expect(mine).toHaveCount(0);
  await page.getByRole("button", { name: "Buy now" }).click();
  await expect(page.getByText(/^You hold 10 shares/)).toBeVisible();
  await page.getByRole("button", { name: "Sell now" }).click();
  await expect(page.getByText(/^You're out, and/)).toBeVisible();
});

test("two order books can race each other", async ({ page }) => {
  test.setTimeout(90_000);
  await visit(page, "/labs/order-book/");
  await page.getByRole("button", { name: "Start the race" }).click();
  await expect(page.getByRole("status").filter({ hasText: "times faster" })).toBeVisible({ timeout: 60_000 });
});

test("the calculator knows what doesn't fit, and what would", async ({ page }) => {
  await visit(page, "/labs/will-it-fit/");
  const verdict = page.getByRole("status").filter({ hasText: /fit|big/ });
  await expect(verdict).toHaveText(/^It fits/);
  await page.getByRole("radio", { name: /Llama 3.1 70B/ }).check({ force: true });
  await page.getByRole("radio", { name: /H100/ }).check({ force: true });
  await expect(verdict).toHaveText("Too big.");
  await page.getByRole("button", { name: /^Use \d cards$/ }).click();
  await expect(verdict).toHaveText(/^It fits|^Just about/);
});

test("search finds words inside posts, and does things too", async ({ page }) => {
  const post = live[0]!;
  const word = post.body.match(/\b[a-z]{9,}\b/)![0];
  await visit(page, "/");
  await page.keyboard.press("Control+k");
  const box = page.getByRole("combobox", { name: "Search" });
  await box.fill(post.title.split(" ").slice(0, 3).join(" "));
  await expect(page.getByRole("option").first()).toContainText(post.title);
  await box.fill(word);
  await expect(page.getByRole("option").filter({ hasText: new RegExp(word, "i") }).first()).toBeVisible();

  await box.fill("lights");
  await box.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await box.fill(post.title);
  await box.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(post.title);
});

test("skills can be found, and tell you where they're from @phone", async ({ page }) => {
  await visit(page, "/#skills");
  const group = seed.skill_groups.find((item) => item.skills.some((skill) => skill.note))!;
  const skill = group.skills.find((item) => item.note)!;
  await page.getByLabel("Find a skill").fill(skill.name);
  const chip = page.locator("#skills").getByRole("button", { name: skill.name, exact: true });
  await chip.click();
  await expect(page.locator("#skills [popover]")).toContainText(skill.note);
  await page.keyboard.press("Escape");
  await expect(page.locator("#skills [popover]")).toHaveCount(0);
  await page.getByLabel("Find a skill").fill("juggling");
  await expect(page.getByText("Nothing here called “juggling”. Yet.")).toBeVisible();
});

test("the oldest job is on the page, with what it taught", async ({ page }) => {
  await visit(page, "/");
  const job = page.locator("article").filter({ hasText: box!.company });
  await expect(job.getByRole("heading", { level: 3 })).toHaveText(box!.company);
  await expect(job.getByRole("list", { name: /^What runs on/ })).toBeVisible();
});
