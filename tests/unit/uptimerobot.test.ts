import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, expect, it } from "vitest";
import { syncMonitors, UptimeRobot } from "../../scripts/lib/uptimerobot.ts";

/** A small stand-in for UptimeRobot, shaped after the client UptimeRobot publishes for its v3 API. */
let server: Server;
let robot: UptimeRobot;
let monitors: Record<string, unknown>[];
let requests: string[];
let busyFor: number;
let contacts: { status: number; body: unknown };
let refusal: { status: number; body: unknown } | null;

const website = { name: "Portfolio website", url: "https://example.com/site/", phrase: "The site is up" };
const database = { name: "Portfolio database", url: "https://abc.supabase.co/rest/v1/rpc/health?apikey=one", phrase: "The database is answering" };

beforeEach(async () => {
  monitors = [];
  requests = [];
  busyFor = 0;
  refusal = null;
  contacts = {
    status: 200,
    body: [
      { id: 11, type: "Email", status: "Active" },
      { id: 12, type: "ProSms", status: "NotActivated" },
      { id: 13, type: 12, status: 2 },
    ],
  };
  server = createServer(async (request, response) => {
    const reply = (status: number, body: unknown, headers = {}) =>
      response.writeHead(status, { "content-type": "application/json", ...headers }).end(JSON.stringify(body));
    const url = new URL(request.url!, "http://localhost");
    requests.push(`${request.method} ${url.pathname}`);
    if (request.headers.authorization !== "Bearer u1-good") return reply(401, { message: "Unauthorized" });
    if (busyFor-- > 0) return reply(429, { message: "Too many requests" }, { "retry-after": "0" });
    if (url.pathname === "/v3/user/alert-contacts") return reply(contacts.status, contacts.body);

    const id = Number(url.pathname.split("/")[3]);
    if (request.method === "GET") {
      const from = Number(url.searchParams.get("cursor") ?? 0);
      const more = from + 2 < monitors.length;
      return reply(200, { data: monitors.slice(from, from + 2), nextLink: more ? `https://api.uptimerobot.com/v3/monitors?cursor=${from + 2}` : null });
    }
    if (refusal) return reply(refusal.status, refusal.body);
    const body = JSON.parse((await request.toArray()).join(""));
    const saved = request.method === "POST" ? { id: 100 + monitors.length, ...body } : Object.assign(monitors.find((m) => m.id === id)!, body);
    if (request.method === "POST") monitors.push(saved);
    reply(request.method === "POST" ? 201 : 200, saved);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  robot = new UptimeRobot("u1-good", `http://127.0.0.1:${(server.address() as AddressInfo).port}/v3`);
});

afterEach(() => new Promise((resolve) => server.close(resolve)));

it("creates both monitors, checks every five minutes and tells every working contact", async () => {
  expect(await syncMonitors(robot, [website, database])).toEqual([
    { name: "Portfolio website", result: "created", silent: false },
    { name: "Portfolio database", result: "created", silent: false },
  ]);
  expect(monitors).toHaveLength(2);
  expect(monitors[1]).toMatchObject({
    friendlyName: "Portfolio database",
    url: database.url,
    type: "KEYWORD",
    keywordType: "ALERT_NOT_EXISTS",
    keywordValue: "The database is answering",
    interval: 300,
    assignedAlertContacts: [
      { alertContactId: "11", threshold: 0, recurrence: 0 },
      { alertContactId: "13", threshold: 0, recurrence: 0 },
    ],
  });
});

it("changes nothing the second time", async () => {
  await syncMonitors(robot, [website, database]);
  requests = [];
  expect((await syncMonitors(robot, [website, database])).map((o) => o.result)).toEqual(["unchanged", "unchanged"]);
  expect(requests).toEqual(["GET /v3/monitors"]);
});

it("follows the site to a new address, and keeps what was changed in UptimeRobot", async () => {
  await syncMonitors(robot, [website]);
  Object.assign(monitors[0]!, { interval: 900, assignedAlertContacts: [{ alertContactId: "11" }] });
  expect(await syncMonitors(robot, [{ ...website, url: "https://example.dev/" }])).toEqual([
    { name: "Portfolio website", result: "updated", silent: false },
  ]);
  expect(monitors).toHaveLength(1);
  expect(monitors[0]).toMatchObject({ url: "https://example.dev/", interval: 900, assignedAlertContacts: [{ alertContactId: "11" }] });
});

it("knows a monitor by its address after it was renamed, even when the key in the address changes", async () => {
  await syncMonitors(robot, [website, database]);
  monitors[0]!.friendlyName = "My site";
  monitors[1]!.friendlyName = "My database";
  const rotated = { ...database, url: database.url.replace("one", "two") };
  expect((await syncMonitors(robot, [website, rotated])).map((o) => `${o.name} ${o.result}`)).toEqual(["My site unchanged", "My database updated"]);
  expect(monitors).toHaveLength(2);
  expect(monitors[1]).toMatchObject({ friendlyName: "My database", url: rotated.url });
});

it("leaves a monitor someone made by hand for the same address alone", async () => {
  monitors = [{ id: 1, friendlyName: "Handmade", type: "HTTP", url: "https://example.com/site", interval: 300, assignedAlertContacts: [{}] }];
  expect(await syncMonitors(robot, [website])).toEqual([{ name: "Handmade", result: "unchanged", silent: false }]);
  expect(requests).toEqual(["GET /v3/monitors"]);
});

it("reads every page of a long list before deciding a monitor is missing", async () => {
  monitors = Array.from({ length: 5 }, (_, id) => ({ id, friendlyName: `Other ${id}`, type: "HTTP", url: `https://other-${id}.example.com` }));
  await syncMonitors(robot, [website]);
  expect(monitors).toHaveLength(6);
  expect((await syncMonitors(robot, [website]))[0]!.result).toBe("unchanged");
  expect(monitors).toHaveLength(6);
});

it("waits its turn when asked to slow down", async () => {
  busyFor = 2;
  expect((await syncMonitors(robot, [website]))[0]!.result).toBe("created");
  expect(requests.filter((r) => r === "GET /v3/monitors")).toHaveLength(3);
});

it("gives up on a limit that doesn't lift", async () => {
  busyFor = 99;
  await expect(syncMonitors(robot, [website])).rejects.toThrow("it answered 429: Too many requests");
});

it("still creates the monitor when contacts can't be read, and says nobody is told", async () => {
  contacts = { status: 500, body: null };
  expect(await syncMonitors(robot, [website])).toEqual([{ name: "Portfolio website", result: "created", silent: true }]);
  expect(monitors[0]).toMatchObject({ assignedAlertContacts: [] });
});

it("passes on UptimeRobot's own words when it refuses a monitor", async () => {
  refusal = { status: 403, body: { message: "Your plan allows 50 monitors" } };
  expect(await syncMonitors(robot, [website])).toEqual([
    { name: "Portfolio website", result: "failed", reason: "it answered 403: Your plan allows 50 monitors" },
  ]);
});

it("explains a wrong key", async () => {
  const wrong = new UptimeRobot("ur-read-only", `http://127.0.0.1:${(server.address() as AddressInfo).port}/v3`);
  await expect(syncMonitors(wrong, [website])).rejects.toThrow(/has to be the Main API key/);
});
