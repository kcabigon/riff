import { createHmac, timingSafeEqual } from "node:crypto";

// Signed one-click unsubscribe tokens for Riff emails.
//
// Why signed email tokens instead of requiring login:
// Dormant or logged-out users who click "Unsubscribe" in an email shouldn't hit
// a magic-link login wall just to turn emails off. Tokens carry { v, e, s }
// signed with HMAC-SHA256 using EMAIL_UNSUBSCRIBE_SECRET (falling back to
// NextAuth's AUTH_SECRET / NEXTAUTH_SECRET), compared in constant time.
//
// Tokens intentionally don't expire: an email sitting in someone's inbox for a
// few months should still honor its unsubscribe link cleanly.

export type UnsubscribeScope = "notifications" | "reminders";

export interface VerifiedUnsubscribeToken {
  email: string;
  scope: UnsubscribeScope;
}

const VALID_SCOPES = new Set<UnsubscribeScope>(["notifications", "reminders"]);
// Fixed domain prefix keeps signatures distinct even when falling back to
// AUTH_SECRET / NEXTAUTH_SECRET.
const SIGNING_PREFIX = "unsubscribe:v1:";

function signingSecret(): string | null {
  return (
    process.env.EMAIL_UNSUBSCRIBE_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    null
  );
}

function hmac(key: string, payload: string): string {
  return createHmac("sha256", key)
    .update(`${SIGNING_PREFIX}${payload}`)
    .digest("base64url");
}

function sameSignature(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function createUnsubscribeToken(
  email: string,
  scope: UnsubscribeScope
): string | null {
  const key = signingSecret();
  if (!key) return null;
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return null;
  const payload = Buffer.from(
    JSON.stringify({ v: 1, e: normalizedEmail, s: scope }),
    "utf8"
  ).toString("base64url");
  return `${payload}.${hmac(key, payload)}`;
}

export function verifyUnsubscribeToken(
  token: string | null | undefined
): VerifiedUnsubscribeToken | null {
  if (!token) return null;
  const key = signingSecret();
  if (!key) return null;

  const dot = token.indexOf(".");
  if (dot <= 0 || dot !== token.lastIndexOf(".")) return null;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!payload || !sig) return null;
  if (!sameSignature(sig, hmac(key, payload))) return null;

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { v?: unknown; e?: unknown; s?: unknown };
    if (
      decoded.v !== 1 ||
      typeof decoded.e !== "string" ||
      !decoded.e.includes("@") ||
      typeof decoded.s !== "string" ||
      !VALID_SCOPES.has(decoded.s as UnsubscribeScope)
    ) {
      return null;
    }
    return {
      email: decoded.e.toLowerCase(),
      scope: decoded.s as UnsubscribeScope,
    };
  } catch {
    return null;
  }
}

export function buildUnsubscribeUrls(
  baseUrl: string,
  email: string,
  scope: UnsubscribeScope
): { pageUrl: string; oneClickUrl: string } | null {
  const token = createUnsubscribeToken(email, scope);
  if (!token) return null;
  const qs = `token=${encodeURIComponent(token)}`;
  return {
    pageUrl: `${baseUrl}/unsubscribe?${qs}`,
    oneClickUrl: `${baseUrl}/api/email/unsubscribe?${qs}`,
  };
}
