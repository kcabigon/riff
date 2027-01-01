"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { enableInsights, track } from "@/lib/insights/browser";

export default function InsightVisits({ start }: { start: number }) {
  const path = usePathname();
  useEffect(() => {
    if (path.startsWith("/admin") || path.startsWith("/dev")) return;
    const visit = () => {
      if (Date.now() < start || document.visibilityState !== "visible") return;
      enableInsights();
      track("visit");
    };
    visit();
    document.addEventListener("visibilitychange", visit);
    return () => document.removeEventListener("visibilitychange", visit);
  }, [path, start]);
  return null;
}
