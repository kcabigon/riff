import { NextRequest } from "next/server";
import { getSession } from "@/lib/auth-utils";
import { browserEvents, sources, validId } from "@/lib/insights/events";
import { collecting, record } from "@/lib/insights/store";

// Only anonymous visits and the beginning of a sign-in are public.
// Account IDs always come from the session. Successful actions are recorded
// directly by their server handlers.
export async function POST(request: NextRequest) {
  if (!collecting()) return new Response(null, { status: 204 });
  if (
    request.headers.get("origin") !== request.nextUrl.origin ||
    request.headers.get("content-type") !== "application/json" ||
    Number(request.headers.get("content-length")) > 512
  ) {
    return new Response(null, { status: 403 });
  }
  const payload = await request.json().catch(() => null);
  const kind = browserEvents.find((value) => value === payload?.kind);
  const flowId = payload?.flowId;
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
  const bucket = Math.floor(Date.now() / (30 * 60_000));
  let key: string | undefined;
  if (kind === "visit") key = userId ? `${userId}:${bucket}` : flowId;
  if (kind === "sign_in_started") key = flowId;
  await record({ kind, flowId, source, userId, referral }, key);
  return new Response(null, { status: 204 });
}
