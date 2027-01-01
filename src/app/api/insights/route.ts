import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { getSession } from "@/lib/auth-utils";
import {
  browserEvents,
  sources,
  validId,
  VISIT_WINDOW_MS,
} from "@/lib/insights/events";
import { collecting, record } from "@/lib/insights/store";

const MAX_BYTES = 512;

// Shed bursts before parsing or looking up a session. The database also
// enforces a shared budget for anonymous events across app instances.
let minute = 0;
let requests = 0;
function allowRequest() {
  const now = Math.floor(Date.now() / 60_000);
  if (now !== minute) {
    minute = now;
    requests = 0;
  }
  return ++requests <= 180;
}

async function readBody(request: NextRequest) {
  if (Number(request.headers.get("content-length")) > MAX_BYTES) return 413;
  const reader = request.body?.getReader();
  if (!reader) return 400;
  const bytes = new Uint8Array(MAX_BYTES);
  let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      if (size + chunk.value.byteLength > MAX_BYTES) {
        void reader.cancel().catch(() => {});
        return 413;
      }
      bytes.set(chunk.value, size);
      size += chunk.value.byteLength;
    }
    const value: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size))
    );
    if (!value || typeof value !== "object" || Array.isArray(value)) return 400;
    return value as Record<string, unknown>;
  } catch {
    return 400;
  } finally {
    reader.releaseLock();
  }
}

// Only anonymous visits and the beginning of a sign-in are public.
// Account IDs always come from the session. Successful actions are recorded
// directly by their server handlers.
export async function POST(request: NextRequest) {
  if (!collecting()) return new Response(null, { status: 204 });
  if (
    request.headers.get("origin") !== request.nextUrl.origin ||
    request.headers.get("content-type") !== "application/json"
  ) {
    return new Response(null, { status: 403 });
  }
  if (!allowRequest()) return new Response(null, { status: 429 });
  const payload = await readBody(request);
  if (typeof payload === "number")
    return new Response(null, { status: payload });
  const kind = browserEvents.find((value) => value === payload.kind);
  const flowId = payload.flowId;
  if (
    !kind ||
    !validId(flowId) ||
    flowId !== request.cookies.get("riff_flow")?.value
  ) {
    return new Response(null, { status: 400 });
  }
  const session = await getSession();
  const userId = session?.user.id ?? null;
  if (!userId && kind !== "visit" && kind !== "sign_in_started") {
    return new Response(null, { status: 401 });
  }
  const source =
    sources.find(
      (value) => value === request.cookies.get("riff_source")?.value
    ) ?? null;
  const isInvite =
    kind === "invite_shared" ||
    kind === "invite_copied" ||
    kind === "sms_opened";
  const referral =
    isInvite && validId(payload.referral) ? payload.referral : null;
  // Collapse repeated renders and tab focus within the same half-hour.
  const bucket = Math.floor(Date.now() / VISIT_WINDOW_MS);
  let key: string | undefined;
  // Keep the account ID out of the permanent event key when the FK is cleared.
  if (kind === "visit")
    key = userId
      ? createHash("sha256").update(`${userId}:${bucket}`).digest("hex")
      : flowId;
  if (kind === "sign_in_started") key = flowId;
  const result = await record({ kind, flowId, source, userId, referral }, key);
  if (result === "limited") return new Response(null, { status: 429 });
  if (result === "unavailable") return new Response(null, { status: 503 });
  return new Response(null, { status: 204 });
}
