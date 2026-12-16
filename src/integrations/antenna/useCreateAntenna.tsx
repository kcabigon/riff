"use client";

// integration: antenna

import { useCallback, useEffect, useState } from "react";
import Toast from "@/components/shared/Toast";
import { ANTENNA_ENABLED } from "./config";

/**
 * "Create Antenna" on one of the author's pieces: asks Riff for a signed
 * ticket (POST /api/antenna/ticket) and goes straight to Antenna's receive
 * page with it, in a new tab (Antenna's "Add to your Riff piece" brings the
 * writer back to the piece's write page). `toast` shows "Opening Antenna…"
 * meanwhile, or what went wrong. `enabled` is false when Antenna is turned
 * off: show no menu item.
 */
export function useCreateAntenna() {
  const [status, setStatus] = useState<
    { kind: "opening" } | { kind: "error"; message: string } | null
  >(null);

  // An error clears itself after a few seconds
  useEffect(() => {
    if (status?.kind !== "error") return;
    const timer = setTimeout(() => setStatus(null), 5000);
    return () => clearTimeout(timer);
  }, [status]);

  const createAntenna = useCallback(async (pieceId: string) => {
    // A new tab, opened now: browsers only allow it during the tap itself,
    // before the ticket arrives. It's pointed at Antenna once it does (or
    // closed, if it doesn't), and gets no handle back to this tab.
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    const fail = (message: string) => {
      tab?.close();
      setStatus({ kind: "error", message });
    };

    setStatus({ kind: "opening" });
    try {
      const res = await fetch("/api/antenna/ticket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pieceId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || typeof data?.url !== "string") {
        fail(
          typeof data?.error === "string"
            ? data.error
            : "Couldn't open Antenna. Try again."
        );
        return;
      }
      if (tab) {
        tab.location.href = data.url;
        setStatus(null);
      } else {
        // The browser blocked the new tab: go in this one instead
        window.location.assign(data.url);
      }
    } catch {
      fail("Couldn't open Antenna. Try again.");
    }
  }, []);

  const toast =
    status?.kind === "opening" ? (
      <Toast message="Opening Antenna…" type="loading" />
    ) : status?.kind === "error" ? (
      <Toast
        message={status.message}
        type="error"
        onDismiss={() => setStatus(null)}
      />
    ) : null;

  return { enabled: ANTENNA_ENABLED, createAntenna, toast };
}
