/** The snapshot this build was made from. See scripts/content.ts. */
import "server-only";
import contentJson from "@/generated/content.json";
import releaseJson from "@/generated/release.json";
import type { Release } from "@/lib/release";
import type { SiteContent } from "./schema";

export const content = contentJson as unknown as SiteContent;
export const release = releaseJson as unknown as Release;
