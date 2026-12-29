import { chromium, type Browser } from "@playwright/test";

/** Machines without a graphics card can still draw 3D, slowly, when they're told it's fine. */
const WEBGL = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];

/** GitHub's machines have Chrome. Elsewhere Playwright's own browser will do. */
export async function openBrowser({ webgl = false } = {}): Promise<Browser> {
  const args = webgl ? WEBGL : [];
  try {
    return await chromium.launch({ channel: "chrome", args });
  } catch {
    return chromium.launch({ args });
  }
}
