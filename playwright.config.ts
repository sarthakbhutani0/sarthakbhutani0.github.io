import { defineConfig, devices } from "@playwright/test";

// Tests the finished build in out/, served the way GitHub Pages serves it. Build it first
// with the same settings, against the local database: npm run db && npm run test:build
const inPipeline = Boolean(process.env.CI);
const address = `http://localhost:4173${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`;

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/around.ts",
  // There is one database, so tests take turns.
  workers: 1,
  forbidOnly: inPipeline,
  retries: inPipeline ? 1 : 0,
  reporter: inPipeline ? [["list"], ["html", { open: "never" }]] : "list",
  // The Chrome that is already on GitHub's runners and most computers, so nothing to download.
  // A button that can't be pressed fails the test at its own line, before the test runs out of time.
  use: { channel: "chrome", baseURL: address, actionTimeout: 20_000, trace: inPipeline ? "on-first-retry" : "off" },
  webServer: { command: "npm start", url: address, reuseExistingServer: !inPipeline },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    // As narrow as WCAG asks for. Most phones are a little wider.
    { name: "phone", use: { ...devices["Pixel 7"], viewport: { width: 320, height: 640 } }, grep: /@phone/ },
  ],
});
