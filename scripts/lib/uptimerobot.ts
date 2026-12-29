/** Creates and updates UptimeRobot monitors through version 3 of its API. */

export interface WantedMonitor {
  name: string;
  url: string;
  /** The monitor raises an alert when this phrase is missing from the answer. */
  phrase: string;
  headers?: Record<string, string>;
}

export interface Outcome {
  name: string;
  result: "created" | "updated" | "unchanged" | "failed";
  /** Why it failed. */
  reason?: string;
  /** Nobody hears about this monitor's alerts. */
  silent?: boolean;
}

interface Monitor {
  id: number;
  friendlyName: string;
  url: string;
  type: string;
  interval: number;
  keywordType: string | null;
  keywordValue: string | null;
  customHttpHeaders?: Record<string, string> | null;
  sslExpirationReminder?: boolean;
  domainExpirationReminder?: boolean;
  followRedirections?: boolean;
  assignedAlertContacts?: unknown[];
}

interface Page<T> {
  data: T[];
  nextLink?: string | null;
}

const wait = (seconds: number) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));
/** An address without its query or closing slash. The database's has the API key in its query, and keys get replaced. */
const place = (address: string) => address.replace(/\?.*$/, "").replace(/\/+$/, "");

export class UptimeRobot {
  readonly #key: string;
  readonly #base: string;

  constructor(key: string, base = "https://api.uptimerobot.com/v3") {
    this.#key = key;
    this.#base = base;
  }

  async #call<T>(method: "GET" | "POST" | "PATCH", path: string, body?: object): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      const response = await fetch(`${this.#base}${path}`, {
        method,
        headers: { authorization: `Bearer ${this.#key}`, "content-type": "application/json" },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      });
      if (response.ok) return (await response.json()) as T;
      // The free plan allows ten requests a minute.
      if (response.status === 429 && attempt < 4) {
        await wait(Math.min(Number(response.headers.get("retry-after") ?? 20) || 0, 90));
        continue;
      }
      if (response.status === 401) {
        throw new Error("it doesn't accept the key. UPTIMEROBOT_API_KEY has to be the Main API key, not a read-only or monitor key");
      }
      const answer = (await response.json().catch(() => null)) as { message?: string | string[]; error?: { message?: string } } | null;
      const said = [answer?.message ?? answer?.error?.message ?? []].flat().join("; ");
      throw new Error(`it answered ${response.status}${said && `: ${said}`}`);
    }
  }

  async monitors(): Promise<Monitor[]> {
    const all: Monitor[] = [];
    let cursor: string | null = null;
    do {
      const page: Page<Monitor> = await this.#call("GET", `/monitors${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`);
      all.push(...page.data);
      cursor = page.nextLink ? new URL(page.nextLink, this.#base).searchParams.get("cursor") : null;
    } while (cursor);
    return all;
  }

  /** The ids of the owner's working email addresses, phones and so on. */
  async contacts(): Promise<string[]> {
    const contacts = await this.#call<{ id: number; status: string | number }[]>("GET", "/user/alert-contacts");
    return contacts.filter(({ status }) => status === 2 || /^active$/i.test(String(status))).map(({ id }) => String(id));
  }

  create(wanted: WantedMonitor, contacts: string[]) {
    return this.#call("POST", "/monitors", {
      friendlyName: wanted.name,
      url: wanted.url,
      type: "KEYWORD",
      keywordType: "ALERT_NOT_EXISTS",
      keywordValue: wanted.phrase,
      customHttpHeaders: wanted.headers,
      httpMethodType: "GET",
      interval: 300,
      timeout: 30,
      // The free plan only sends one alert, straight away.
      assignedAlertContacts: contacts.map((alertContactId) => ({ alertContactId, threshold: 0, recurrence: 0 })),
      tagNames: [],
      sslExpirationReminder: false,
      domainExpirationReminder: false,
      followRedirections: true,
    });
  }

  /** Changes what is watched. The name, kind, interval and alerts stay as they were set in UptimeRobot. */
  update(monitor: Monitor, wanted: WantedMonitor) {
    return this.#call("PATCH", `/monitors/${monitor.id}`, {
      friendlyName: monitor.friendlyName,
      url: wanted.url,
      type: monitor.type,
      ...(monitor.type === "KEYWORD" && { keywordType: "ALERT_NOT_EXISTS", keywordValue: wanted.phrase }),
      customHttpHeaders: wanted.headers,
      interval: monitor.interval,
      sslExpirationReminder: monitor.sslExpirationReminder ?? false,
      domainExpirationReminder: monitor.domainExpirationReminder ?? false,
      followRedirections: monitor.followRedirections ?? true,
    });
  }
}

const upToDate = (monitor: Monitor, wanted: WantedMonitor) =>
  monitor.url.replace(/\/$/, "") === wanted.url.replace(/\/$/, "") &&
  // A plain HTTP monitor someone made by hand is fine too.
  (monitor.type !== "KEYWORD" || (monitor.keywordType === "ALERT_NOT_EXISTS" && monitor.keywordValue === wanted.phrase)) &&
  Object.entries(wanted.headers ?? {}).every(([name, value]) =>
    Object.entries(monitor.customHttpHeaders ?? {}).some(([n, v]) => n.toLowerCase() === name.toLowerCase() && v === value),
  );

/**
 * Makes sure each wanted monitor exists and watches the right thing. A monitor is recognised
 * by its name or by its address, so it can be renamed in UptimeRobot, and the site can move.
 */
export async function syncMonitors(robot: UptimeRobot, wanted: WantedMonitor[]): Promise<Outcome[]> {
  const existing = await robot.monitors();
  let contacts: string[] | undefined;
  const outcomes: Outcome[] = [];
  for (const want of wanted) {
    try {
      const monitor =
        existing.find(({ friendlyName }) => friendlyName === want.name) ??
        existing.find(({ url }) => url && place(url) === place(want.url));
      if (!monitor) {
        contacts ??= await robot.contacts().catch(() => []);
        await robot.create(want, contacts);
        outcomes.push({ name: want.name, result: "created", silent: contacts.length === 0 });
        continue;
      }
      const silent = monitor.assignedAlertContacts?.length === 0;
      const result = upToDate(monitor, want) ? "unchanged" : "updated";
      if (result === "updated") await robot.update(monitor, want);
      outcomes.push({ name: monitor.friendlyName, result, silent });
    } catch (error) {
      outcomes.push({ name: want.name, result: "failed", reason: (error as Error).message });
    }
  }
  return outcomes;
}
