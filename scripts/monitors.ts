/**
 * Keeps two UptimeRobot monitors in step with the site after every deploy: one for the
 * website, one for the database. Trouble here is only a warning, because by now the site is live.
 */
import { DATABASE_KEY, DATABASE_URL, hasDatabase } from "../src/lib/api.ts";
import { UPTIME_PHRASE } from "../src/lib/site.ts";
import { summarise, warn } from "./lib/report.ts";
import { syncMonitors, UptimeRobot, type WantedMonitor } from "./lib/uptimerobot.ts";

/** What health() in the database says. The check also keeps a free Supabase project from being paused. */
async function databaseMonitor(): Promise<WantedMonitor> {
  const phrase = "The database is answering";
  const health = `${DATABASE_URL}/rest/v1/rpc/health`;
  const answers = (address: string, headers?: Record<string, string>) =>
    fetch(address, { headers, signal: AbortSignal.timeout(20_000) }).then(async (r) => r.ok && (await r.text()).includes(phrase), () => false);

  // The key is the public one. In the address is best, because custom headers can need a paid plan.
  const watch = { name: "Portfolio database", url: `${health}?apikey=${DATABASE_KEY}`, phrase };
  if (await answers(watch.url)) return watch;
  const headers = { apikey: DATABASE_KEY };
  return (await answers(health, headers)) ? { ...watch, url: health, headers } : watch;
}

const key = process.env.UPTIMEROBOT_API_KEY?.trim();
const site = process.env.SITE_URL?.replace(/\/+$/, "");

if (!site) {
  throw new Error("SITE_URL is missing");
} else if (!key) {
  summarise("**Monitoring is off.** To turn it on, follow “Watch it with UptimeRobot” in the README.");
} else {
  try {
    const wanted: WantedMonitor[] = [{ name: "Portfolio website", url: `${site}/`, phrase: UPTIME_PHRASE }];
    if (hasDatabase) wanted.push(await databaseMonitor());

    const outcomes = await syncMonitors(new UptimeRobot(key, process.env.UPTIMEROBOT_API_URL), wanted);
    for (const { name, result, reason, silent } of outcomes) {
      if (result === "failed") warn(`UptimeRobot: ${name} wasn't saved, because ${reason}.`);
      else if (silent) warn(`UptimeRobot: ${name} alerts nobody yet. Open it in UptimeRobot and choose who to notify.`);
    }
    summarise(`**UptimeRobot:** ${outcomes.map(({ name, result }) => `${name} ${result}`).join(", ")}.`);
  } catch (error) {
    warn(`UptimeRobot couldn't be updated, because ${(error as Error).message}.`);
  }
}
