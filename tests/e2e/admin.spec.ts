/** The owner's side: each test does a job from start to finish, then looks at the site. */
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { totp } from "../stack.ts";
import { account, answer, complains, drafts, expect, LOCAL_OWNER, live, openScreen, says, seed, signIn, sql, status, test, visit } from "./setup.ts";

const heading = (page: Page) => page.getByRole("heading", { level: 1 });
/** Clicks an entry in the list that's open. */
const open = (page: Page, title: string) => page.getByRole("main").getByRole("link").filter({ hasText: title }).first().click();
/** A long text's own box, whatever else on the page carries a similar name. */
const box = (page: Page, label: string) => page.getByRole("textbox", { name: label, exact: true });

test.describe("a new post", () => {
  // The pages being looked at were published after the build, so the host answers 404
  // and the site finds them in the database.
  test.use({ expected: [/status of 404/] });

  test("goes from an idea to the site and back without a rebuild @phone", async ({ admin: page }) => {
    await page.getByLabel("What did you learn today?").fill("Draining a node, safely");
    await page.getByRole("button", { name: "Start a draft" }).click();
    await expect(heading(page)).toHaveText("Draining a node, safely");
    await expect(page.getByLabel("Address")).toHaveValue("draining-a-node-safely");

    await page.getByLabel("Summary").fill("");
    await page.getByRole("button", { name: "Publish" }).click();
    await complains(page, "Not saved. Check the fields marked in red.");
    await expect(page.getByLabel("Summary")).toBeFocused();

    await page.getByLabel("Summary").fill("What to check first");
    await box(page, "Text").fill("Start with `kubectl drain`.\n\n## Before you start\n\nLook at the budgets.");
    await page.getByRole("button", { name: "Preview" }).click();
    await expect(page.getByRole("heading", { name: "Before you start" })).toBeVisible();
    await page.getByRole("button", { name: "Save draft" }).click();
    await says(page, "Saved");

    await visit(page, "/blog/draining-a-node-safely/");
    await expect(heading(page)).toHaveText("Nothing runs at this address.");
    await page.goBack();
    await page.getByRole("button", { name: "Publish" }).click();
    await says(page, "Published. It's on the site now.");

    await visit(page, "/blog/draining-a-node-safely/");
    await expect(heading(page)).toHaveText("Draining a node, safely");
    await expect(page.locator("code").filter({ hasText: "kubectl drain" })).toBeVisible();
    await expect(page).toHaveTitle(/^Draining a node, safely \|/);
    await visit(page, "/blog/");
    await page.getByRole("main").getByRole("link", { name: /Draining a node, safely/ }).first().click();
    await expect(heading(page)).toHaveText("Draining a node, safely");

    await visit(page, "/admin/");
    await openScreen(page, "Posts");
    await open(page, "Draining a node");
    await page.getByRole("button", { name: "Unpublish" }).click();
    await says(page, "Taken off the site.");
    await visit(page, "/blog/draining-a-node-safely/");
    await expect(heading(page)).toHaveText("Nothing runs at this address.");
  });
});

test("a post with a future date is scheduled, not shown", async ({ admin: page }) => {
  const [draft] = drafts;
  await openScreen(page, "Posts");
  await open(page, draft!.title);
  await expect(page.getByRole("button", { name: "Publish" })).toBeVisible();
  await page.getByLabel("Publish date").fill("2099-05-01T09:30");
  await page.getByRole("button", { name: "Schedule" }).click();
  await says(page, "Scheduled. It goes live 1 May 2099, 09:30.");
  await openScreen(page, "Posts");
  await expect(page.getByRole("heading", { name: /^Scheduled/ })).toBeVisible();
  await visit(page, "/blog/");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("link", { name: new RegExp(draft!.title) })).toHaveCount(0);
});

test("a post can start from an outline or from a file", async ({ admin: page }) => {
  await openScreen(page, "Posts");
  await page.getByRole("link", { name: "New post" }).click();
  await page.getByRole("button", { name: "Something broke" }).click();
  await expect(box(page, "Text")).toHaveValue(/^## What I saw/);
  await box(page, "Text").fill("");

  // A file dragged out of a folder, as an export from Notion would be.
  const dropped = await page.evaluateHandle(() => {
    const files = new DataTransfer();
    files.items.add(new File(["# From Notion\r\n\r\nIt was DNS."], "export.md", { type: "text/markdown" }));
    return files;
  });
  await box(page, "Text").dispatchEvent("drop", { dataTransfer: dropped });
  await expect(box(page, "Text")).toHaveValue("# From Notion\n\nIt was DNS.");
});

test("home page edits show up straight away", async ({ admin: page }) => {
  const [first, second] = seed.settings.home.sections.filter((section) => section.visible);
  await openScreen(page, "Home page");
  await page.getByLabel("Headline", { exact: true }).fill("Something else entirely.");
  await page.getByRole("group", { name: "Sections" }).getByRole("switch").first().click();
  await page.getByRole("group", { name: "Sections" }).getByRole("button", { name: /^Move .* down$/ }).first().click();
  await page.keyboard.press("Control+s");
  await says(page, "Saved. It's on the site now.");

  await visit(page, "/");
  await expect(heading(page)).toHaveText("Something else entirely.");
  await expect(page.locator(`#${first!.id}`)).toHaveCount(0);
  await expect(page.locator(`#${second!.id}`)).toBeVisible();
});

test("projects can be reordered, hidden, deleted and brought back", async ({ admin: page }) => {
  const [first, second, third] = seed.projects.map((project) => project.title) as [string, string, string];
  const onSite = (index: number) => page.locator(`main a[href*="/projects/${seed.projects[index]!.slug}/"]`);
  const list = page.getByRole("main").getByRole("listitem");
  await openScreen(page, "Projects");
  await page.getByRole("button", { name: `Move ${second} up` }).click();
  await expect(list.first()).toContainText(second);

  await open(page, first);
  await page.getByRole("switch", { name: "Show on the site" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await says(page, "Taken off the site.");

  await openScreen(page, "Projects");
  await open(page, third);
  await page.getByRole("button", { name: "Delete" }).click();
  await answer(page, "Delete project");
  await expect(heading(page)).toHaveText("Projects");
  expect((await sql`select title from public.projects where title = ${third}`).length).toBe(0);

  await visit(page, "/");
  await expect(onSite(1)).toBeVisible();
  await expect(onSite(0)).toHaveCount(0);
  await expect(onSite(2)).toHaveCount(0);

  await visit(page, "/admin/#/projects");
  await page.getByText("Deleted projects").click();
  await page.getByRole("button", { name: "Bring it back" }).click();
  await says(page, `“${third}” is back.`);
  expect((await sql`select title from public.projects where title = ${third}`).length).toBe(1);
});

test("an empty form says what is missing and starts at the top", async ({ admin: page }) => {
  await visit(page, "/admin/#/work/new");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await complains(page, "Not saved. Check the fields marked in red.");
  await expect(page.getByLabel("Job title")).toBeFocused();
  await expect(page.getByLabel("Started")).toHaveAccessibleDescription(/Pick a date/);
});

test("an earlier version can be brought back", async ({ admin: page }) => {
  const [post] = live;
  await openScreen(page, "Posts");
  await open(page, post!.title);
  await page.getByLabel("Summary").fill("A summary I'll regret");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await says(page, "Saved. It's on the site now.");
  await page.getByRole("button", { name: "History" }).click();
  const versions = page.getByRole("dialog", { name: "Earlier versions" });
  await expect(versions).toContainText("A summary I'll regret");
  await versions.getByRole("button", { name: "Go back to this" }).click();
  await expect(page.getByLabel("Summary")).toHaveValue(post!.summary);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(async () => (await sql`select summary from public.posts where id = ${post!.id}`)[0]!.summary).toBe(post!.summary);
});

test("unsaved work survives a wrong click and a crash", async ({ admin: page }) => {
  await openScreen(page, "Education");
  await open(page, seed.education[0]!.degree);
  await page.getByLabel("Location").fill("Somewhere else");
  await openScreen(page, "Posts");
  await answer(page, "Stay here");
  await expect(page.getByLabel("Location")).toHaveValue("Somewhere else");

  // The copy in the browser is written a moment after the last key. Then the tab goes away.
  await page.waitForTimeout(700);
  const address = page.url();
  page.on("dialog", (dialog) => void dialog.accept());
  await page.reload();
  await expect(page).toHaveURL(address);
  await expect(page.getByText("You left something here")).toBeVisible();
  await page.getByRole("button", { name: "Bring it back" }).click();
  await expect(page.getByLabel("Location")).toHaveValue("Somewhere else");
  await openScreen(page, "Posts");
  await answer(page, "Leave");
  await expect(heading(page)).toHaveText("Posts");
});

test("an edit made in another tab is never overwritten", async ({ admin: page }) => {
  await visit(page, "/admin/#/settings/profile");
  await page.getByLabel("Location").fill("Bengaluru");
  await sql`update public.settings set value = jsonb_set(value, '{headline}', '"Changed elsewhere"') where key = 'profile'`;
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await complains(page, "This was changed in another tab");
  await expect(page.getByLabel("Location")).toHaveValue("Bengaluru");
  expect((await sql`select value ->> 'headline' as h from public.settings where key = 'profile'`)[0]!.h).toBe("Changed elsewhere");
});

test("changing a live address warns about broken links", async ({ admin: page }) => {
  const [project] = seed.projects;
  await openScreen(page, "Projects");
  await open(page, project!.title);
  await page.getByLabel("Address").fill("gpus");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText(`Links to /projects/${project!.slug}/ will stop working`);
  await answer(page, "Cancel");
  expect((await sql`select slug from public.projects where slug = 'gpus'`).length).toBe(0);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await answer(page, "Change the address");
  await says(page, "Saved. It's on the site now.");
});

test("pictures are made smaller and can be put in a post", async ({ admin: page }) => {
  // A real 4,000 pixel wide photo, made in the browser.
  const bytes = await page.evaluate(async () => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 4000, height: 3000 });
    const paint = canvas.getContext("2d")!;
    for (let i = 0; i < 400; i++) {
      paint.fillStyle = `hsl(${i * 7} 60% 50%)`;
      paint.fillRect((i * 97) % 4000, (i * 61) % 3000, 300, 300);
    }
    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), "image/jpeg", 0.95));
    return [...new Uint8Array(await blob.arrayBuffer())];
  });
  const photo = { name: "My rack (final).JPG", mimeType: "image/jpeg", buffer: Buffer.from(bytes) };

  await openScreen(page, "Posts");
  await open(page, drafts[0]!.title);
  await page.getByRole("button", { name: "Picture", exact: true }).click();
  await page.getByRole("dialog").locator('input[type="file"]').setInputFiles(photo);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(box(page, "Text")).toHaveValue(/!\[Describe the picture\]\(\S+my-rack-final-\w{6}-1800x1350\.webp\)/);
  await page.getByRole("button", { name: "Preview" }).click();
  const shown = page.getByRole("img", { name: "Describe the picture" });
  await expect.poll(() => shown.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1800);
  await expect(shown).toHaveAttribute("height", "1350");
  await page.getByRole("button", { name: "Save draft" }).click();
  await says(page, "Saved");

  await openScreen(page, "Media");
  const item = page.getByRole("listitem").filter({ hasText: "my-rack-final" });
  await item.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("dialog")).toContainText("It's used on your site");
  await answer(page, "Delete file");
  await expect(item).toHaveCount(0);
});

test("a message from the site waits in the admin until it's read", async ({ admin: page }) => {
  await visit(page, "/#contact");
  const form = page.locator("#contact form");
  await form.getByLabel("Your name").fill("Ada Lovelace");
  await form.getByLabel("Your email").fill("ada@example.com");
  await form.getByLabel("Message").fill("Is the engine for hire?");
  await form.getByRole("button", { name: "Send" }).click();
  await expect(page.locator("#contact")).toContainText("Sent.");

  await visit(page, "/admin/");
  await expect(heading(page)).toHaveText("Somebody's waiting.");
  await expect(page.getByRole("link", { name: "1 waiting Overview" })).toBeVisible();
  await page.getByRole("link", { name: /Ada Lovelace/ }).click();
  await expect(page.getByRole("link", { name: "Reply to ada@example.com" })).toHaveAttribute("href", /^mailto:ada%40example\.com\?/);
  await expect.poll(async () => (await sql`select read from public.messages`)[0]!.read).toBe(true);
  await expect(page.getByRole("link", { name: "All quiet Overview" })).toBeVisible();
  await page.getByRole("button", { name: "Delete" }).click();
  await answer(page, "Delete message");
  await expect(page.getByText("No messages yet.")).toBeVisible();
});

test("a question gets an answer, and the answer becomes a post", async ({ admin: page }) => {
  const asked = "Do you ever sleep?";
  await visit(page, "/ask/");
  await page.getByLabel("Your question").fill(asked);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Got it, thanks.")).toBeVisible();
  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(page.getByText(asked)).toHaveCount(0);

  await visit(page, "/admin/#/questions");
  await open(page, asked);
  await page.getByRole("button", { name: "Publish the answer" }).click();
  await expect(page.getByRole("dialog")).toContainText("There's no answer yet");
  await answer(page, "All right");
  await box(page, "Your answer").fill("Not during a **maintenance window**.");
  await page.getByRole("button", { name: "Publish the answer" }).click();
  await says(page, "Published. It's on the site now.");
  await page.getByRole("button", { name: "Turn it into a post" }).click();
  await expect(heading(page)).toHaveText(asked);
  await expect(box(page, "Text")).toHaveValue("Not during a **maintenance window**.");

  await visit(page, "/ask/");
  await expect(page.getByText(asked)).toBeVisible();
  await expect(page.locator("strong").filter({ hasText: "maintenance window" })).toBeVisible();
});

test("a guest waits at the door until they're let in", async ({ admin: page, browser, baseURL }) => {
  // The visitor's own browser remembers their module, so everybody else gets another one.
  const visitor = await (await browser.newContext({ baseURL })).newPage();
  await visit(visitor, "/guests/");
  await visitor.getByRole("radio", { name: "Violet" }).check({ force: true });
  await visitor.getByLabel("Name", { exact: true }).fill("Grace");
  await visitor.getByLabel(/^Something to say/).fill("Found a moth");
  await visitor.getByRole("button", { name: "Deploy me" }).click();
  await expect(visitor.getByRole("heading", { name: "You're in, Grace." })).toBeVisible();
  await visitor.context().close();

  await visit(page, "/guests/");
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("Grace")).toHaveCount(0);
  await visit(page, "/admin/#/guests");
  await page.getByRole("button", { name: "Let in" }).click();
  await expect(page.getByRole("heading", { name: /^In the rack/ })).toBeVisible();
  await visit(page, "/guests/");
  await expect(page.getByRole("listitem").filter({ hasText: "Grace" })).toContainText("Found a moth");
});

test.describe("a new drill", () => {
  // Its own page isn't built yet, and a browser that looks ahead gets a 404 for it.
  test.use({ expected: [/status of 404/] });

  test("can be written, played and put on the site", async ({ admin: page }) => {
    await openScreen(page, "Drills");
    await page.getByRole("link", { name: "New drill" }).click();
    await page.getByLabel("Title").fill("The clock is wrong");
    await page.getByLabel("Summary").fill("Everybody is five minutes early");
    await page.getByLabel("What the pager says").fill("04:12 Logins failing");
    await expect(page.getByText(/^There's no button to start with\./)).toBeVisible();
    const restart = page.getByRole("listitem").filter({ has: page.locator("summary", { hasText: "systemctl restart app" }) });
    await restart.locator("summary").click();
    await restart.getByLabel("Words on its button").fill("Restart it and hope");
    await expect(page.getByText("It can be solved, by typing and with the buttons alone.")).toBeVisible();
    await page.getByRole("button", { name: "Play it" }).click();
    const trial = page.getByRole("dialog", { name: "Playing what's in the form" });
    await trial.getByRole("button", { name: "I'm on it" }).click();
    await trial.getByRole("button", { name: "Restart it and hope" }).click();
    await expect(trial.getByRole("log")).toContainText("systemctl restart app");
    await expect(trial.getByRole("button", { name: "Break it again" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(trial).toHaveCount(0);

    await box(page, "What was going on").fill("Nobody had started chrony.");
    await page.getByRole("switch", { name: "Show on the site" }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    // A hint is still missing, and a drill that leaves people stuck doesn't get saved.
    await complains(page, "Not saved.");
    await page.getByLabel("Hints, one on each line, gentle first").fill("What does the service say?");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await says(page, "Saved. It's on the site now.");
    await visit(page, "/labs/on-call/");
    await expect(page.getByRole("link", { name: /The clock is wrong/ })).toBeVisible();
  });
});

test("an address the admin doesn't have says so", async ({ admin: page }) => {
  for (const address of ["nothing", "settings/nothing", "settings/constructor"]) {
    await page.goto(`./admin/#/${address}`);
    await expect(heading(page), address).toHaveText("Nothing runs at this address.");
  }
});

test("the finder opens anything by name", async ({ admin: page }) => {
  await page.keyboard.press("Control+k");
  const search = page.getByRole("combobox", { name: /^Find something to edit/ });
  await search.fill(live[1]!.title);
  await search.press("Enter");
  await expect(heading(page)).toHaveText(live[1]!.title);
  await page.keyboard.press("Control+k");
  await search.fill("backup");
  await search.press("Enter");
  await expect(heading(page)).toHaveText("Backup");
});

test("a backup brings everything back", async ({ admin: page }) => {
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("link", { name: "Backup" }).click();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download a backup" }).click();
  const file = await (await downloading).path();
  expect(JSON.parse(readFileSync(file, "utf8")).projects).toHaveLength(seed.projects.length);

  await sql`delete from public.projects`;
  const input = page.locator('input[type="file"]');
  await input.setInputFiles({ name: "holiday.json", mimeType: "application/json", buffer: Buffer.from('{"hello": 1}') });
  await complains(page, "Nothing was changed");
  await input.setInputFiles(file);
  await expect(page.getByRole("dialog")).toContainText(`${seed.projects.length} projects`);
  await answer(page, "Replace everything");
  await says(page, "Restored.");
  await openScreen(page, "Projects");
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(seed.projects.length);
});

test("phone alerts get an address nobody can guess", async ({ admin: page }) => {
  await visit(page, "/admin/#/settings/alerts");
  await page.getByRole("button", { name: "Turn on alerts" }).click();
  await expect(page.getByText(/^site-[a-z2-9]{24}$/)).toBeVisible();
  expect((await sql`select 1 from vault.secrets where name = 'alert_topic'`).length).toBe(1);
});

test.describe("signing in", () => {
  test.use({ expected: [/status of 4\d\d/] });

  test("takes two steps once an authenticator app is set up", async ({ admin: page }) => {
    await page.getByRole("link", { name: /Turn on two-step sign-in/ }).click();
    await page.getByRole("button", { name: "Set it up" }).click();
    await expect.poll(() => page.getByAltText("QR code for your authenticator app").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    const secret = (await page.locator("main code").textContent())!;
    await page.getByLabel("Six-digit code").fill(totp(secret));
    await page.getByRole("button", { name: "Turn it on" }).click();
    await says(page, "Two-step sign-in is on.");

    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Hello, you" })).toBeVisible();
    await signIn(page);
    await page.getByLabel("Six-digit code").fill("000000");
    await page.getByRole("button", { name: "Continue" }).click();
    await complains(page, "That code didn't match");
    await page.getByLabel("Six-digit code").fill(totp(secret));
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(heading(page)).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Admin" })).toBeVisible();
  });

  test("gets a stranger nowhere", async ({ page }) => {
    await account("stranger@example.com");
    await visit(page, "/admin/");
    await signIn(page, "stranger@example.com");
    await expect(page.getByRole("heading", { name: "This account doesn't own the site" })).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    await signIn(page, LOCAL_OWNER.email, "not the password");
    await complains(page, "That email and password don't match.");
    await expect(page.getByRole("navigation", { name: "Admin" })).toHaveCount(0);
  });

  test("again keeps what was being written", async ({ admin: page }) => {
    await openScreen(page, "Posts");
    await open(page, drafts[0]!.title);
    await page.getByLabel("Title").fill("Half a thought");
    // “Sign out everywhere else”, pressed on the phone.
    await sql`delete from auth.sessions`;
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByRole("heading", { name: "Is that still you?" })).toBeVisible();
    await signIn(page);
    await page.getByRole("button", { name: "Bring it back" }).click();
    await expect(page.getByLabel("Title")).toHaveValue("Half a thought");
  });

  /** Everything this browser holds on to. */
  const pockets = (page: Page) => page.evaluate(() => ({ browser: JSON.stringify(localStorage), tab: JSON.stringify(sessionStorage) }));
  const hoursLater = (page: Page) => page.evaluate(() => localStorage.setItem("admin seen", String(Date.now() - 3 * 60 * 60_000)));

  test("belongs to the tab, and closing that leaves nothing behind", async ({ admin: page, context }) => {
    expect((await pockets(page)).tab).toContain("access_token");
    await page.close();

    // Whoever uses the computer next, and knows how the admin works.
    const next = await context.newPage();
    await visit(next, "/");
    expect((await pockets(next)).browser).not.toContain("token");
    await next.evaluate(() => localStorage.setItem("admin keep", "yes"));
    await visit(next, "/admin/");
    await expect(next.getByRole("heading", { name: "Hello, you" })).toBeVisible();
  });

  test("stays when asked to, until signing out", async ({ page, context }) => {
    await sql`insert into private.admins values (${LOCAL_OWNER.email}) on conflict do nothing`;
    await account(LOCAL_OWNER.email);
    await visit(page, "/admin/");
    await page.getByRole("switch", { name: "Keep me signed in on this computer" }).check();
    await signIn(page);
    await expect(page.getByRole("navigation", { name: "Admin" })).toBeVisible();
    await hoursLater(page);
    await page.close();

    const next = await context.newPage();
    await visit(next, "/admin/");
    await expect(next.getByRole("navigation", { name: "Admin" })).toBeVisible();
    await next.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(next.getByRole("heading", { name: "Hello, you" })).toBeVisible();
    const left = await pockets(next);
    expect(left.browser + left.tab).not.toContain("token");
  });

  test("runs out after two quiet hours and takes everything off the page", async ({ admin: page }) => {
    const secret = drafts[0]!.title;
    await openScreen(page, "Posts");
    await expect(page.getByText(secret)).toBeVisible();
    await hoursLater(page);
    // Somebody opens the laptop that was left there.
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(page.getByRole("heading", { name: "Is that still you?" })).toBeVisible();
    expect(await page.content()).not.toContain(secret);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Hello, you" })).toBeVisible();
  });

  test("with a new password takes knowing the old one", async ({ admin: page }) => {
    await visit(page, "/admin/#/settings/sign-in");
    const change = async (old: string, next: string) => {
      await page.getByLabel("The one you have now").fill(old);
      await page.getByLabel("New password").fill(next);
      await page.getByRole("button", { name: "Change password" }).click();
    };
    await change("a guess", "twelve letters or more");
    await complains(page, "That isn't the password you have now.");
    await change(LOCAL_OWNER.password, "short");
    await complains(page, "Use at least 12 characters");
    await change(LOCAL_OWNER.password, "twelve letters or more");
    await says(page, "Your password has been changed.");
  });
});

test("the site can be rebuilt from the overview", async ({ admin: page }) => {
  // GitHub's part is played here. The database's part is covered by the database tests.
  let version = "old";
  await page.route("**/build.json", (route) => route.fulfill({ json: { commit: "abc1234", content_version: version, built_at: "2026-01-01T10:00:00Z" } }));
  await page.route(`${status.API_URL}/rest/v1/rpc/publish_target`, (route) => route.fulfill({ json: "me/site" }));
  await page.route(`${status.API_URL}/rest/v1/rpc/publish`, (route) => route.fulfill({ json: 7 }));
  await page.route(`${status.API_URL}/rest/v1/rpc/request_result`, (route) => route.fulfill({ json: { status: 401 } }));
  await page.clock.install();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your changes are on the site" })).toBeVisible();
  await page.getByRole("button", { name: "Rebuild now" }).click();
  await page.clock.runFor(1500);
  await complains(page, "GitHub didn't accept the token");

  await page.route(`${status.API_URL}/rest/v1/rpc/request_result`, (route) => route.fulfill({ json: { status: 204 } }));
  await page.getByRole("button", { name: "Rebuild now" }).click();
  await page.clock.runFor(1500);
  await says(page, "GitHub is rebuilding the site");
  version = (await sql`select public.site_version() as v`)[0]!.v;
  await page.clock.runFor(11_000);
  await expect(page.getByRole("heading", { name: "The site is up to date" })).toBeVisible();
});
