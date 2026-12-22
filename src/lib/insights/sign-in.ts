import { cookies } from "next/headers";
import { sources, validId } from "./events";
import { collecting, record } from "./store";

// Carry only an opaque journey ID through the email so a link opened in
// another browser still matches the request. Never log the link or email.
export async function signInJourney(url: string) {
  if (!collecting()) return { url };
  try {
    const jar = await cookies();
    const flow = jar.get("riff_flow")?.value;
    const flowId = validId(flow) ? flow : crypto.randomUUID();
    const source =
      sources.find((value) => value === jar.get("riff_source")?.value) ?? null;
    const ref = jar.get("riff_ref")?.value;
    const referral = validId(ref) ? ref : null;
    const link = new URL(url);
    link.searchParams.set("journey", flowId);
    return {
      url: link.toString(),
      sent: (ok: boolean) =>
        record(
          {
            kind: ok ? "link_sent" : "link_failed",
            flowId,
            source,
            referral,
          },
          flowId
        ),
    };
  } catch {
    return { url };
  }
}
