/**
 * Visits every link that leads to another site and reports the ones with nothing there any
 * more. Many sites turn robots away, so only a clear "gone" counts.
 *   node scripts/content.ts && node scripts/check-links.ts
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { linksIn } from "../src/lib/links.ts";
import type { SiteContent } from "../src/lib/content/schema.ts";
import { fail, summarise } from "./lib/report.ts";

/** Codes that mean the address itself is wrong, whoever asks. */
const GONE = [404, 410];
const AT_ONCE = 8;

const content = JSON.parse(await readFile(path.resolve(import.meta.dirname, "../src/generated/content.json"), "utf8")) as SiteContent;

/** Every outside link, with the names of the entries it's in. */
const links = new Map<string, Set<string>>();
function collect(value: unknown, where: string) {
  if (Array.isArray(value)) {
    for (const item of value) collect(item, where);
  } else if (typeof value === "object" && value !== null) {
    const { title, name, question } = value as Record<string, unknown>;
    const known = [title, name, question].find((label) => typeof label === "string" && label !== "");
    for (const part of Object.values(value)) collect(part, (known as string | undefined) ?? where);
  } else if (typeof value === "string") {
    const found = /^https?:\/\/\S+$/.test(value) ? [value] : linksIn(value).map(({ url }) => url).filter((url) => /^https?:/.test(url));
    for (const url of found) links.set(url, (links.get(url) ?? new Set()).add(where));
  }
}
collect(content, "The site");

/** Says what's wrong with an address, or nothing when it works or won't tell. */
async function trouble(url: string): Promise<string | null> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { "user-agent": "Mozilla/5.0 (compatible; link check)", accept: "text/html,*/*" },
        signal: AbortSignal.timeout(30_000),
      });
      await response.body?.cancel();
      return GONE.includes(response.status) ? `it answers ${response.status}` : null;
    } catch (error) {
      const code = ((error as Error).cause as { code?: string } | undefined)?.code ?? "";
      if (code !== "ENOTFOUND" && !code.startsWith("CERT_")) return null;
      if (attempt === 2) return code === "ENOTFOUND" ? "that site doesn't exist any more" : "its certificate is broken";
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
}

const waiting = [...links];
let dead = 0;
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let next = waiting.pop(); next; next = waiting.pop()) {
      const [url, places] = next;
      const wrong = await trouble(url);
      if (!wrong) continue;
      dead++;
      fail(`${[...places].join(", ")}: ${url} leads nowhere, ${wrong}`);
    }
  }),
);
summarise(dead === 0 ? `All ${links.size} links to other sites still lead somewhere.` : `### ${dead} of ${links.size} links lead nowhere\n\nThey're listed above. You can fix them in the admin.`);
