import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { NotificationType } from "@prisma/client";
import { requireAuth } from "@/lib/auth-utils";
import { hasAdminAccess } from "@/lib/admin-access";
import { getBaseUrl } from "@/lib/env";
import { logFailure } from "@/lib/log-failure";
import { prisma } from "@/lib/prisma";
import {
  resolveBroadcastCtaUrl,
  resolveBroadcastRecipients,
  VALID_SEGMENTS,
  type BroadcastSegment,
} from "@/lib/admin-broadcast";
import {
  buildFounderBroadcastEmail,
  deliverIdempotent,
  deliverMany,
  getFounderReplyTo,
  type OutgoingEmail,
} from "@/lib/resend";

// Allow up to 60s on Vercel for larger recipient lists (matching the daily
// cron route), since sends go through Resend's per-recipient idempotency loop.
export const maxDuration = 60;

// Reuses an unused legacy NotificationType with isRead: true so sent founder
// broadcasts show up in /admin's Last Notification column AND feed the 7-day
// global cooldown in lifecycle-emails.ts (preventing an automated dormant
// check-in right after a manual founder note).
const BROADCAST_LOG = NotificationType.RIFF_STARTED;

interface BroadcastPayload {
  mode?: unknown;
  segment?: unknown;
  userIds?: unknown;
  subject?: unknown;
  preview?: unknown;
  body?: unknown;
  includeGreeting?: unknown;
  signature?: unknown;
  ctaLabel?: unknown;
  ctaUrl?: unknown;
  confirm?: unknown;
  expectedCount?: unknown;
}

// Derived server-side from the UTC day + broadcast content + recipient ID so
// even a full browser reload after a timed-out request produces the exact same
// per-recipient Resend idempotency key and never double-emails anyone.
function broadcastIdempotencyKey(
  parts: {
    baseUrl: string;
    utcDay: string;
    segment: BroadcastSegment;
    subject: string;
    preview: string;
    includeGreeting: boolean;
    body: string;
    signature: string;
    ctaLabel: string;
    ctaUrl: string | null;
  },
  recipientId: string
): string {
  return (
    "broadcast/" +
    createHash("sha256")
      .update(
        JSON.stringify([
          parts.baseUrl,
          parts.utcDay,
          parts.segment,
          parts.subject,
          parts.preview,
          parts.includeGreeting,
          parts.body,
          parts.signature,
          parts.ctaLabel,
          parts.ctaUrl,
          recipientId,
        ])
      )
      .digest("hex")
  );
}

// POST /api/admin/broadcast
// Admin-only endpoint powering the /admin Founder Broadcast composer:
//   - mode: "preview" → returns rendered HTML + live recipient count (no send)
//   - mode: "test"    → sends 1 [TEST] email to the logged-in admin only
//   - mode: "send"    → verifies confirm + expectedCount + broadcastId, then
//                       sends personalized emails with per-recipient Resend
//                       idempotency keys so retries/timeouts never double-send
export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    if (!hasAdminAccess(user.email)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const payload = (await req.json().catch(() => ({}))) as BroadcastPayload;
    const mode = payload.mode;
    if (mode !== "preview" && mode !== "test" && mode !== "send") {
      return NextResponse.json({ error: "Invalid mode" }, { status: 400 });
    }

    const segment = payload.segment as BroadcastSegment;
    if (!VALID_SEGMENTS.has(segment)) {
      return NextResponse.json({ error: "Invalid segment" }, { status: 400 });
    }

    const userIds = Array.isArray(payload.userIds)
      ? payload.userIds.filter((id): id is string => typeof id === "string")
      : undefined;

    const subject =
      typeof payload.subject === "string" ? payload.subject.trim() : "";
    const body = typeof payload.body === "string" ? payload.body.trim() : "";
    const preview =
      typeof payload.preview === "string" ? payload.preview.trim() : "";
    const includeGreeting = payload.includeGreeting !== false;
    const signature =
      typeof payload.signature === "string" ? payload.signature.trim() : "";
    const ctaLabel =
      typeof payload.ctaLabel === "string" ? payload.ctaLabel.trim() : "";
    const ctaUrlRaw =
      typeof payload.ctaUrl === "string" ? payload.ctaUrl.trim() : "";

    if (!subject) {
      return NextResponse.json(
        { error: "Subject line is required" },
        { status: 400 }
      );
    }
    if (subject.length > 160) {
      return NextResponse.json(
        { error: "Subject line must be 160 characters or less" },
        { status: 400 }
      );
    }
    if (!body) {
      return NextResponse.json(
        { error: "Message body is required" },
        { status: 400 }
      );
    }
    if (body.length > 10_000) {
      return NextResponse.json(
        { error: "Message is too long" },
        { status: 400 }
      );
    }
    if (ctaLabel && !ctaUrlRaw) {
      return NextResponse.json(
        { error: "Add a button link or leave the button label blank" },
        { status: 400 }
      );
    }

    const { url: resolvedCtaUrl, error: ctaError } =
      resolveBroadcastCtaUrl(ctaUrlRaw);
    if (ctaError) {
      return NextResponse.json({ error: ctaError }, { status: 400 });
    }

    const replyTo = getFounderReplyTo();
    const adminFirstName =
      user.firstName?.trim() || user.name?.trim().split(/\s+/)[0] || null;

    if (mode === "preview") {
      const recipients = await resolveBroadcastRecipients({ segment, userIds });
      const sample = buildFounderBroadcastEmail({
        firstName: recipients[0]?.firstName ?? adminFirstName ?? "Rivy",
        includeGreeting,
        subject,
        preview,
        body,
        signature,
        ctaLabel: ctaLabel || null,
        ctaUrl: resolvedCtaUrl,
        replyTo,
      });
      return NextResponse.json({
        subject: sample.subject,
        preview: sample.preview,
        html: sample.html,
        replyTo: replyTo ?? null,
        recipientCount: recipients.length,
        sampleRecipients: recipients.slice(0, 6).map((r) => ({
          name: r.name,
          email: r.email,
        })),
      });
    }

    if (mode === "test") {
      if (!user.email) {
        return NextResponse.json(
          { error: "Your account has no email address" },
          { status: 400 }
        );
      }
      const testEmail = buildFounderBroadcastEmail({
        firstName: adminFirstName,
        includeGreeting,
        subject: `[TEST] ${subject}`,
        preview,
        body,
        signature,
        ctaLabel: ctaLabel || null,
        ctaUrl: resolvedCtaUrl,
        replyTo,
      });
      const [delivered] = await deliverMany(
        [{ to: user.email, email: testEmail }],
        "adminBroadcastTest"
      );
      if (!delivered) {
        return NextResponse.json(
          { error: "Resend rejected the test email — check server logs" },
          { status: 502 }
        );
      }
      return NextResponse.json({ ok: true, sentTo: user.email });
    }

    // mode === "send"
    if (payload.confirm !== true) {
      return NextResponse.json(
        { error: "Explicit confirmation is required before sending" },
        { status: 400 }
      );
    }

    if (
      typeof payload.expectedCount !== "number" ||
      !Number.isInteger(payload.expectedCount) ||
      payload.expectedCount < 1
    ) {
      return NextResponse.json(
        { error: "Expected recipient count is required" },
        { status: 400 }
      );
    }

    const recipients = await resolveBroadcastRecipients({ segment, userIds });
    if (recipients.length === 0) {
      return NextResponse.json(
        { error: "No opted-in recipients match this segment" },
        { status: 400 }
      );
    }

    if (recipients.length !== payload.expectedCount) {
      return NextResponse.json(
        {
          error: `Audience changed (now ${recipients.length} opted-in ${recipients.length === 1 ? "person" : "people"}) — please review and confirm again.`,
          recipientCount: recipients.length,
          sampleRecipients: recipients.slice(0, 6).map((r) => ({
            name: r.name,
            email: r.email,
          })),
        },
        { status: 409 }
      );
    }

    const baseUrl = getBaseUrl();
    const utcDay = new Date().toISOString().slice(0, 10);
    const keyBase = {
      baseUrl,
      utcDay,
      segment,
      subject,
      preview,
      includeGreeting,
      body,
      signature,
      ctaLabel,
      ctaUrl: resolvedCtaUrl,
    };
    const outgoing: Array<{
      recipientId: string;
      key: string;
      message: OutgoingEmail;
    }> = recipients.map((recipient) => ({
      recipientId: recipient.id,
      key: broadcastIdempotencyKey(keyBase, recipient.id),
      message: {
        to: recipient.email,
        email: buildFounderBroadcastEmail({
          firstName: recipient.firstName,
          includeGreeting,
          subject,
          preview,
          body,
          signature,
          ctaLabel: ctaLabel || null,
          ctaUrl: resolvedCtaUrl,
          replyTo,
        }),
      },
    }));

    const delivered = await deliverIdempotent(
      outgoing.map((o) => ({ message: o.message, key: o.key })),
      "adminBroadcast"
    );
    const deliveredItems = outgoing.filter((_, i) => delivered[i]);
    const sentCount = deliveredItems.length;
    const failedCount = outgoing.length - sentCount;

    if (deliveredItems.length > 0) {
      await prisma.notification.createMany({
        data: deliveredItems.map((item) => ({
          recipientId: item.recipientId,
          type: BROADCAST_LOG,
          isRead: true,
        })),
      });
    }

    return NextResponse.json({
      ok: true,
      sentCount,
      failedCount,
      totalMatched: recipients.length,
    });
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    logFailure("Admin broadcast failed", error);
    return NextResponse.json(
      { error: "Failed to process broadcast" },
      { status: 500 }
    );
  }
}
