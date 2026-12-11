"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { startAnalytics, trackScreen } from "@/lib/analytics";

// Starts anonymous tap analytics and records each screen opened (see src/lib/analytics.ts)
export default function AnalyticsTracker() {
  const pathname = usePathname();

  useEffect(() => startAnalytics(), []);

  useEffect(() => {
    if (pathname) trackScreen(pathname);
  }, [pathname]);

  return null;
}
