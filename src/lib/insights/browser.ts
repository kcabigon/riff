import { sourceFor, validId, type BrowserEvent } from "./events";

let enabled = false;

export function enableInsights() {
  enabled = true;
}

function cookie(name: string) {
  return document.cookie
    .split("; ")
    .find((pair) => pair.startsWith(name + "="))
    ?.split("=")[1];
}

function save(name: string, value: string) {
  document.cookie = `${name}=${value}; Max-Age=86400; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
}

// Keep the first entry point through navigation to /login and email resends.
function getFlow() {
  const current = cookie("riff_flow");
  const params = new URLSearchParams(location.search);
  const ref = params.get("ref");
  if (validId(current)) {
    if (validId(ref) && !cookie("riff_ref")) save("riff_ref", ref);
    return current;
  }
  const flow = crypto.randomUUID();
  save("riff_flow", flow);
  save("riff_source", sourceFor(location.pathname, params.get("utm_source")));
  save("riff_ref", validId(ref) ? ref : "");
  return flow;
}

export function track(kind: BrowserEvent, referral?: string) {
  if (!enabled) return;
  try {
    const flowId = getFlow();
    void fetch("/api/insights", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, flowId, referral }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Cookie restrictions must never interrupt a form or navigation.
  }
}

export function inviteLink(url: string) {
  if (!enabled || !globalThis.crypto?.randomUUID) return { url };
  const link = new URL(url, location.origin);
  const referral = crypto.randomUUID();
  link.searchParams.set("ref", referral);
  return { url: link.toString(), referral };
}
