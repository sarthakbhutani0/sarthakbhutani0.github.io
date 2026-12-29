"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useContent } from "@/components/content-provider";
import { countView, hasDatabase } from "@/lib/api";

/**
 * Adds one to the page's total for the day. There is no cookie and no visitor id, and
 * browsers that ask not to be tracked are left out. To stop floods, the database keeps a
 * scrambled form of the address the request came from for up to a day (see visitor() in
 * supabase/migrations).
 */
export function ViewCounter() {
  const pathname = usePathname();
  const enabled = useContent().settings.site.count_views;
  const counted = useRef<string | null>(null);

  useEffect(() => {
    const asked = navigator as Navigator & { globalPrivacyControl?: boolean };
    if (!hasDatabase || !enabled || counted.current === pathname) return;
    if (asked.globalPrivacyControl || asked.doNotTrack === "1" || asked.webdriver) return;
    const referrer = counted.current === null ? document.referrer : location.href;
    counted.current = pathname;
    countView(pathname, referrer).catch(() => {});
  }, [pathname, enabled]);

  return null;
}
