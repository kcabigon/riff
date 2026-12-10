"use client";

import { useState } from "react";
import {
  homePreferenceCookieName,
  type HomePreference,
} from "@/lib/home-preferences";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

// Presentation preferences belong to the signed-in writer on this browser.
// Persisted in a cookie so /home can read the initial value on the server and
// render the saved state on first paint without a flash or layout shift.
export function useHomePreference(
  userId: string,
  preference: HomePreference,
  initialValue = false
) {
  const name = homePreferenceCookieName(userId, preference);
  const [enabled, setEnabled] = useState(initialValue);

  function update(value: boolean) {
    setEnabled(value);
    try {
      const secure =
        typeof window !== "undefined" && window.location.protocol === "https:"
          ? "; Secure"
          : "";
      document.cookie = value
        ? `${name}=1; Path=/; Max-Age=${ONE_YEAR_SECONDS}; SameSite=Lax${secure}`
        : `${name}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
    } catch {
      // The control still works for this visit when browser cookies are blocked.
    }
  }

  return [enabled, update] as const;
}
