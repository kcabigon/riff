import { useLayoutEffect, useState } from "react";

// Presentation preferences belong to the signed-in writer on this browser.
export function useHomePreference(
  userId: string,
  preference: "visited-feed" | "hide-banner"
) {
  const key = `riff:home:${userId}:${preference}`;
  const [enabled, setEnabled] = useState(false);
  useLayoutEffect(() => {
    try {
      setEnabled(localStorage.getItem(key) === "1");
    } catch {
      setEnabled(false);
    }
  }, [key]);

  function update(value: boolean) {
    setEnabled(value);
    try {
      if (value) localStorage.setItem(key, "1");
      else localStorage.removeItem(key);
    } catch {
      // The control still works for this visit when browser storage is disabled.
    }
  }
  return [enabled, update] as const;
}
