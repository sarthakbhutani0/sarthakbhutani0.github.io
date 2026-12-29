import { expect, live, overhang, seed, sql, status, test, visit } from "./setup.ts";

test("every page opens cleanly, fits the screen and has no dead links @phone", async ({ page, request, baseURL }) => {
  test.setTimeout(240_000);
  const folder = new URL(baseURL!).pathname;
  const inside = (url: string) => new URL(url).pathname.replace(folder, "/");
  const pages = [...(await (await request.get("./sitemap.xml")).text()).matchAll(/<loc>([^<]+)/g)].map(([, url]) => inside(url!));
  expect(pages.length).toBeGreaterThan(live.length + seed.projects.length + seed.drills.length);

  // Google calls a page steady while this stays under 0.1.
  await page.addInitScript(() => {
    const moved = { score: 0 };
    Object.assign(window, { moved });
    new PerformanceObserver((list) => {
      for (const shift of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!shift.hadRecentInput) moved.score += shift.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  const ids = new Map<string, string[]>();
  /** Where each address was found first. */
  const links = new Map<string, string>();
  for (const address of [...pages, "/admin/"]) {
    const response = await visit(page, address);
    expect(response!.status(), address).toBe(200);
    await expect(page.locator("h1"), address).toHaveCount(1);
    await page.waitForLoadState("networkidle");
    expect(await overhang(page), address).toBe(0);
    expect(await page.evaluate(() => (window as unknown as { moved: { score: number } }).moved.score), `${address} jumps while it loads`).toBeLessThan(0.1);
    ids.set(address, await page.locator("[id]").evaluateAll((all) => all.map((element) => element.id)));
    for (const url of await page.locator("a[href]").evaluateAll((all) => all.map((link) => (link as HTMLAnchorElement).href))) if (!links.has(url)) links.set(url, address);
  }

  for (const [url, from] of links) {
    if (!url.startsWith(new URL(baseURL!).origin)) continue;
    expect((await request.get(url)).status(), `${url}, linked from ${from}`).toBe(200);
    const target = decodeURIComponent(new URL(url).hash.slice(1));
    const there = ids.get(inside(url));
    if (target && !target.startsWith("/") && there) expect(there, `#${target}, linked from ${from}`).toContain(target);
  }
});

test("the menu leads to each section @phone", async ({ page }) => {
  await visit(page, "/");
  for (const [name, id] of [["Skills", "skills"], ["Work", "work"], ["Contact", "contact"]] as const) {
    const menu = page.getByRole("button", { name: "Menu" });
    if (await menu.isVisible()) await menu.click();
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name }).click();
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    // Not just near it: pictures that load on the way down mustn't push the section away.
    await expect.poll(() => page.locator(`#${id} h2`).first().evaluate((heading) => heading.getBoundingClientRect().top), { timeout: 8000 }).toBeLessThan(400);
    await expect(page.locator(`#${id} h2`).first()).toBeInViewport();
  }
});

test("a link straight to a section works", async ({ page }) => {
  await visit(page, "/#certifications");
  await expect(page.locator("#certifications h2")).toBeInViewport();
  for (const { name } of seed.certifications) await expect(page.locator("#certifications").getByText(name, { exact: true })).toBeVisible();
});

test("the lights stay off", async ({ page }) => {
  await visit(page, "/");
  await page.getByRole("button", { name: "Turn the lights off" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Turn the lights on" })).toBeVisible();
});

test("the résumé, previews, feed and search list are there", async ({ page, request }) => {
  await visit(page, "/resume/");
  const link = page.getByRole("link", { name: /PDF/ });
  const pdf = await request.get(new URL((await link.getAttribute("href"))!, page.url()).href);
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");

  for (const address of ["/", "/resume/", "/labs/order-book/", `/blog/${live[0]!.slug}/`, `/projects/${seed.projects[0]!.slug}/`, `/labs/on-call/${seed.drills[0]!.slug}/`]) {
    await visit(page, address);
    const picture = new URL((await page.locator('meta[property="og:image"]').getAttribute("content"))!);
    const answer = await request.get(new URL(picture.pathname, page.url()).href);
    expect(answer.headers()["content-type"], address).toBe("image/png");
    for (const facts of await page.locator('script[type="application/ld+json"]').allTextContents()) expect(() => JSON.parse(facts), address).not.toThrow();
  }
  expect(await (await request.get("./feed.xml")).text()).toContain(live[0]!.title);
  expect(Object.keys(await (await request.get("./search.json")).json())).toContain(`/blog/${live[0]!.slug}/`);
  for (const file of ["robots.txt", "manifest.webmanifest", "stills/all-day.webp", "stills/all-night.webp"]) expect((await request.get(`./${file}`)).status(), file).toBe(200);
});

test.describe("an address with nothing at it", () => {
  test.use({ expected: [/status of 404/] });

  test("says so, and what fell out of the rack can be caught @phone", async ({ page }) => {
    // One of these could be a page, one a post and one is too deep to be anything. The last one is a word JavaScript knows.
    for (const address of ["/nothing/", "/no/such/page/", "/blog/no-such-post/", "/constructor/x/"]) {
      expect((await visit(page, address))!.status()).toBe(404);
      await expect(page.getByRole("heading", { name: "Nothing runs at this address." })).toBeVisible();
    }
    await page.getByRole("button", { name: "Catch them" }).click();
    await expect(page.locator("canvas")).toBeVisible();
    await page.getByRole("button", { name: "Stop playing" }).click();
    await page.getByRole("link", { name: "Go home" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(seed.settings.home.title);
  });

  test("leads to the right part of the home page when it's named after one", async ({ page }) => {
    for (const [address, part] of [["/skills/", "skills"], ["/projects/", "work"], ["/contact/", "contact"]] as const) {
      await visit(page, address);
      await expect(page).toHaveURL(new RegExp(`/#${part}$`));
      await expect(page.locator(`#${part}`)).toBeInViewport();
    }
  });
});

test.describe("while the database is down", () => {
  test.use({ expected: [/Failed to load resource/] });

  test("the site still stands", async ({ page }) => {
    await page.route(`${status.API_URL}/**`, (route) => route.abort());
    for (const address of ["/", "/blog/", `/blog/${live[0]!.slug}/`, `/labs/on-call/${seed.drills[0]!.slug}/`, "/ask/"]) {
      await visit(page, address);
      await expect(page.locator("h1"), address).toBeVisible();
    }
    await visit(page, "/#contact");
    const form = page.locator("#contact form");
    await form.getByLabel("Your name").fill("Ada");
    await form.getByLabel("Your email").fill("ada@example.com");
    await form.getByLabel("Message").fill("Hello, is this thing on?");
    await form.getByRole("button", { name: "Send" }).click();
    await expect(form.getByRole("alert")).toContainText("That didn't go through");
    await expect(form.getByLabel("Message")).toHaveValue("Hello, is this thing on?");
  });
});

test("visits are counted, unless the browser asks not to be", async ({ browser, baseURL }) => {
  const visitAs = async (settings: object) => {
    const context = await browser.newContext({ baseURL });
    // Test browsers announce themselves, and the site leaves those out as well.
    await context.addInitScript((overrides) => {
      for (const [name, value] of Object.entries(overrides)) Object.defineProperty(Navigator.prototype, name, { get: () => value, configurable: true });
    }, { webdriver: false, ...settings });
    const page = await context.newPage();
    await visit(page, "/");
    await page.waitForLoadState("networkidle");
    await context.close();
  };
  const total = async () => Number((await sql`select coalesce(sum(views), 0) as n from public.page_views where path = '/'`)[0]!.n);

  await visitAs({ globalPrivacyControl: true });
  expect(await total()).toBe(0);
  await visitAs({});
  await expect.poll(total).toBe(1);
});
