// integration: antenna
//
// Server only. The signed handoff between Riff and Antenna, built to the
// contract in Antenna's repo (.claude/plans/riff-antenna-page.md → "The
// handoff contract"):
//
// 1. Ticket (Riff → Antenna, in the browser): "Create Antenna" opens
//    `<antenna>/import/riff?ticket=<payload>.<sig>`, payload = base64url of
//    { v: 1, piece, email, exp: now + 600 }, sig = HMAC(payload).
// 2. Export (Antenna → Riff, server to server): Antenna asks
//    `/api/antenna/piece?piece&email&exp&sig`, sig = HMAC("piece|email|exp").
//    It answers { id, url, title, subtitle, cover, html, author } (export.ts).
// 3. Return (Antenna → Riff, in the browser): after publishing, "Add to your
//    Riff piece" opens `/write/<piece>?antenna=<story link>&sig=<sig>`,
//    sig = HMAC("return|piece|username/slug"). Riff adds the story only with
//    a valid sig (attach.ts), so no one else's link can put a story in a
//    piece. It doesn't expire: all it can do is add that story to that piece.
//
// base64url: URL-safe base64 without padding. HMAC: HMAC-SHA256 with
// RIFF_ANTENNA_SECRET, as base64url. Signatures compare in constant time.
// RIFF_ANTENNA_SECRET is the same value in both apps (production with
// production, everything else with everything else); never in code or the
// browser.

import { createHmac, timingSafeEqual } from "node:crypto";
import { ANTENNA_URL } from "./config";

/** How long a ticket lasts: Antenna holds the writer's place after that. */
const TICKET_SECONDS = 600;

function secret(): string | null {
  return process.env.RIFF_ANTENNA_SECRET || null;
}

function base64url(text: string): string {
  return Buffer.from(text, "utf8").toString("base64url");
}

function hmac(key: string, text: string): string {
  return createHmac("sha256", key).update(text).digest("base64url");
}

function sameSignature(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

const nowSeconds = () => Math.floor(Date.now() / 1000);

/**
 * Where "Create Antenna" sends the writer: Antenna's receive page with a
 * ticket for this piece and its author's verified email. Null when the
 * secret isn't set (the handoff can't work without it).
 */
export function createAntennaTicketUrl(
  pieceId: string,
  email: string
): string | null {
  const key = secret();
  if (!key) return null;
  const payload = base64url(
    JSON.stringify({
      v: 1,
      piece: pieceId,
      email,
      exp: nowSeconds() + TICKET_SECONDS,
    })
  );
  const ticket = `${payload}.${hmac(key, payload)}`;
  return `${ANTENNA_URL}/import/riff?ticket=${encodeURIComponent(ticket)}`;
}

/**
 * Antenna's request for a piece, if it's genuine and not expired: the piece
 * and the email it vouches for. Null for anything else (the route then
 * answers a plain 404).
 */
export function verifyExportRequest(
  params: URLSearchParams
): { pieceId: string; email: string } | null {
  const key = secret();
  if (!key) return null;
  const piece = params.get("piece");
  const email = params.get("email");
  const exp = params.get("exp");
  const sig = params.get("sig");
  if (!piece || !email || !exp || !sig) return null;
  // Antenna signs for 60 seconds; anything claiming much longer is refused,
  // so a leaked request can't be replayed for long
  const expires = /^\d+$/.test(exp) ? Number(exp) : 0;
  if (expires < nowSeconds() || expires > nowSeconds() + 300) return null;
  if (!sameSignature(sig, hmac(key, `${piece}|${email}|${exp}`))) return null;
  return { pieceId: piece, email };
}

/**
 * Whether Antenna signed this return: "add the story username/slug to this
 * piece". False for anything else, and when the secret isn't set.
 */
export function verifyReturnSignature(
  pieceId: string,
  story: { username: string; slug: string },
  sig: string
): boolean {
  const key = secret();
  if (!key || !sig) return false;
  return sameSignature(
    sig,
    hmac(key, `return|${pieceId}|${story.username}/${story.slug}`)
  );
}
