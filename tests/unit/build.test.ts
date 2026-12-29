import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import net, { type AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import tls from "node:tls";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { belongs } from "../../scripts/lib/inline.ts";
import { introduction } from "../../scripts/lib/server.ts";
import { uploads } from "../../scripts/lib/uploads.ts";
import { themeScript } from "../../src/components/shell/theme.ts";

describe("scripts in the finished pages", () => {
  it.each([
    ["the theme", themeScript],
    ["the first piece of data", "(self.__next_f=self.__next_f||[]).push([0])"],
    ["a piece of data", 'self.__next_f.push([1,"1:\\"$Sreact.fragment\\"\\n2:I[1,[\\"/a.js\\"],\\"x\\"]\\n"])'],
    ["what to load", '(globalThis["TURBOPACK"] || (globalThis["TURBOPACK"] = [])).push({"otherChunks":["static/chunks/a-b.js"],"runtimeModuleIds":[94553]});'],
  ])("%s is approved", (_, code) => expect(belongs(code)).toBe(true));

  it.each([
    ["something else", "alert(1)"],
    ["something else with a familiar start", 'self.__next_f.push([1,"a"]);alert(1)'],
    ["something else at the end of the data", 'self.__next_f.push([1,"a"+alert(1)])'],
    ["data that breaks out of its quotes", 'self.__next_f.push([1,"a\\\\"+alert(1)+"b"])'],
    ["a changed theme", `${themeScript}alert(1)`],
    ["nothing", ""],
  ])("%s isn't", (_, code) => expect(belongs(code)).toBe(false));
});

describe("uploads that are copied into the site", () => {
  const PREFIX = "https://abc.supabase.co/storage/v1/object/public/media/";
  const found = (text: string) => [...text.matchAll(uploads(PREFIX))].map((match) => match[1]);

  it("are pictures and PDFs", () => {
    expect(found(`![](${PREFIX}cover-1200x600.webp) and ${PREFIX}2026/cv.v2.pdf.`)).toEqual(["cover-1200x600.webp", "2026/cv.v2.pdf"]);
  });

  it.each([
    ["climb out of the folder", ".."],
    ["climb out further in", "a/../../secret.png"],
    ["hide behind a dot", ".github/x.png"],
    ["are pages", "x.html"],
    ["are pages called pictures", "x.png.html"],
    ["are drawings that can carry scripts", "x.svg"],
    ["are nothing", ""],
  ])("never %s", (_, file) => expect(found(`"${PREFIX}${file}"`)).toEqual([]));

  it("don't come from anywhere else", () => expect(found("https://abc.supabase.co.evil.example/storage/v1/object/public/media/a.png")).toEqual([]));
});

const openssl = spawnSync("openssl", ["version"]).status === 0;

describe.skipIf(!openssl)("the database server", () => {
  const folder = mkdtempSync(path.join(os.tmpdir(), "tls-"));
  const read = (name: string) => readFileSync(path.join(folder, name), "utf8");
  const heard: string[] = [];
  let server: net.Server;
  let encrypts = true;
  const address = () => `postgresql://postgres.abc:s3cret@localhost:${(server.address() as AddressInfo).port}/postgres`;

  beforeAll(async () => {
    const name = ["-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost"];
    execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-keyout", "key.pem", "-out", "cert.pem", ...name], { cwd: folder, stdio: "ignore" });
    server = net.createServer((socket) => {
      socket.on("error", () => {});
      socket.once("data", () => {
        socket.write(encrypts ? "S" : "N");
        if (!encrypts) return void socket.on("data", (data) => heard.push(data.toString()));
        const secure = new tls.TLSSocket(socket, { isServer: true, key: read("key.pem"), cert: read("cert.pem") });
        secure.on("error", () => {});
        secure.on("data", (data) => heard.push(data.toString()));
      });
    });
    await new Promise<void>((ready) => server.listen(0, ready));
  });
  afterAll(() => {
    server.close();
    rmSync(folder, { recursive: true });
  });

  it("is believed when somebody I trust vouches for it", async () => {
    expect(await introduction(address(), [read("cert.pem")])).toEqual({ proven: true });
  });

  it("gets nothing at all when nobody does", async () => {
    expect(await introduction(address())).toMatchObject({ proven: false, answered: true, reason: "DEPTH_ZERO_SELF_SIGNED_CERT" });
    encrypts = false;
    expect(await introduction(address())).toMatchObject({ proven: false, answered: true });
    encrypts = true;
    expect(heard).toEqual([]);
  });

  it("isn't mistaken for one that isn't there", async () => {
    expect(await introduction("postgresql://a:b@localhost:1/postgres")).toMatchObject({ proven: false, answered: false });
  });
});
