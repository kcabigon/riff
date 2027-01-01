import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyUnsubscribeToken } from "@/lib/email-unsubscribe";
import { logFailure } from "@/lib/log-failure";

// POST /api/email/unsubscribe
// Public endpoint (no session required) authenticated solely by an HMAC-signed
// unsubscribe token. Supports both:
//   1. RFC 8058 one-click unsubscribe from Gmail / Apple Mail / Yahoo:
//      POST /api/email/unsubscribe?token=... (form body: List-Unsubscribe=One-Click)
//   2. Interactive actions from /unsubscribe:
//      POST /api/email/unsubscribe with JSON { token, action?, all? }
//
// Never mutates on GET so email link scanners cannot silently unsubscribe users.
export async function POST(req: Request) {
  try {
    const url = new URL(req.url);
    let token = url.searchParams.get("token");
    let action: "unsubscribe" | "resubscribe" = "unsubscribe";
    let all = false;

    const contentType = req.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const body = (await req.json().catch(() => ({}))) as {
        token?: unknown;
        action?: unknown;
        all?: unknown;
      };
      if (typeof body.token === "string") token = body.token;
      if (body.action === "resubscribe") action = "resubscribe";
      if (body.all === true) all = true;
    }

    const verified = verifyUnsubscribeToken(token);
    if (!verified) {
      return NextResponse.json(
        { error: "Invalid unsubscribe link" },
        { status: 400 }
      );
    }

    const enabled = action === "resubscribe";
    const data = all
      ? { emailNotifications: enabled, emailMarketing: enabled }
      : verified.scope === "reminders"
        ? { emailMarketing: enabled }
        : { emailNotifications: enabled };

    // updateMany avoids leaking whether an account still exists and handles
    // case-insensitive matching cleanly.
    await prisma.user.updateMany({
      where: { email: { equals: verified.email, mode: "insensitive" } },
      data,
    });

    return NextResponse.json({
      ok: true,
      scope: all ? "all" : verified.scope,
      subscribed: enabled,
    });
  } catch (error) {
    logFailure("Email unsubscribe failed", error);
    return NextResponse.json(
      { error: "Failed to update email preference" },
      { status: 500 }
    );
  }
}
