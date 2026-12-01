import type { SweepOutcome } from "@/lib/cadence";

export function getRiffDisplayTitle(
  riff: {
    volumeNumber?: number | null;
    title?: string | null;
    status: string;
  },
  predictedVolumeNumber?: number
): string {
  if (riff.status === "ACTIVE" || riff.status === "DRAFT") {
    return (
      riff.title ||
      (predictedVolumeNumber ? `Volume ${predictedVolumeNumber}` : "")
    );
  }
  // REVEALED / COMPLETED
  if (!riff.volumeNumber) return riff.title || "Untitled Riff"; // fallback for old data without volumeNumber
  return riff.title
    ? `Volume ${riff.volumeNumber}: ${riff.title}`
    : `Volume ${riff.volumeNumber}`;
}

// Returns only the pieces that have been submitted (submittedAt is set).
export function getSubmittedPieces<
  T extends { submittedAt: string | Date | null },
>(pieces: T[]): T[] {
  return pieces.filter((p) => p.submittedAt !== null);
}

// Returns true if the given piece was authored by the given user — the
// recurring "is this mine" check threaded through riff-page read tracking,
// badges, and comments (own pieces skip the Unread badge, never get a
// PieceRead row from normal viewing, and are excluded from ring
// denominators and "have you read anything" checks).
export function isAuthoredBy(
  piece: { authorId: string },
  userId: string
): boolean {
  return piece.authorId === userId;
}

// A riff participant's read/comment activity, used for the "Read by" strip.
export interface RiffContributor {
  user: { id: string; name: string | null; avatarUrl: string | null };
  readCount: number;
  commentCount: number;
  // One-tap emoji reactions, counted apart from written comments
  reactionCount?: number;
  // Submitted pieces minus the contributor's own, if they submitted one —
  // see piecesToRead computation in src/app/riffs/[id]/page.tsx.
  piecesToRead: number;
}

// Returns true if every participant who has actually started writing
// (wordCount > 0) has submitted a piece. Participants who joined but never
// wrote anything (e.g. clicked "New draft" and abandoned it) don't count —
// otherwise a single abandoned 0-word draft would block early reveal.
//
// Checked per-participant rather than by comparing aggregate counts: a
// count comparison can false-positive if someone submits a 0-word piece
// (nothing blocks that) — it would pad the submitted count without ever
// appearing in the started-participants count, letting the two numbers
// coincidentally match while a real, actively-writing participant still
// hasn't submitted.
export function allPiecesSubmitted<T extends { user: { id: string } }>(
  participants: T[],
  pieces: {
    submittedAt: string | Date | null;
    piece: { authorId: string; wordCount: number };
  }[]
): boolean {
  const startedParticipants = participants.filter((p) =>
    pieces.some(
      (pr) => pr.piece.authorId === p.user.id && pr.piece.wordCount > 0
    )
  );
  return (
    startedParticipants.length > 0 &&
    startedParticipants.every((p) =>
      pieces.some(
        (pr) => pr.piece.authorId === p.user.id && pr.submittedAt !== null
      )
    )
  );
}

// Returns true if the riff deadline has passed.
// Who a reveal would include and leave out. `members` is the club roster for
// club riffs; club members only become participants once they join or start
// a draft, so without it a host who submits first reads as "1 of 1".
// Clubless riffs have no roster — pass null and everyone is a participant.
export interface RevealRosterUser {
  id: string;
  name: string | null;
  avatarUrl: string | null;
}

export function getRevealRoster(
  participants: { user: RevealRosterUser }[],
  pieces: { submittedAt: string | Date | null; piece: { authorId: string } }[],
  members: { user: RevealRosterUser }[] | null
): {
  submitted: RevealRosterUser[];
  writing: RevealRosterUser[];
  notStarted: RevealRosterUser[];
} {
  const submittedIds = new Set(
    pieces.filter((p) => p.submittedAt !== null).map((p) => p.piece.authorId)
  );
  const participantIds = new Set(participants.map((p) => p.user.id));
  return {
    submitted: participants
      .filter((p) => submittedIds.has(p.user.id))
      .map((p) => p.user),
    writing: participants
      .filter((p) => !submittedIds.has(p.user.id))
      .map((p) => p.user),
    notStarted: (members ?? [])
      .filter((m) => !participantIds.has(m.user.id))
      .map((m) => m.user),
  };
}

// Whether the Reveal button should offer an early (pre-deadline) reveal.
// Club riffs wait for every club member to submit; clubless riffs keep the
// looser allPiecesSubmitted rule. "Reveal now" in the menu stays available
// either way for a deliberate early reveal.
export function isReadyToReveal(
  participants: { user: RevealRosterUser }[],
  pieces: {
    submittedAt: string | Date | null;
    piece: { authorId: string; wordCount: number };
  }[],
  members: { user: RevealRosterUser }[] | null
): boolean {
  if (!members) return allPiecesSubmitted(participants, pieces);
  const { submitted, writing, notStarted } = getRevealRoster(
    participants,
    pieces,
    members
  );
  return (
    submitted.length > 0 && writing.length === 0 && notStarted.length === 0
  );
}

export function isPastDeadline(deadline: string | Date | null): boolean {
  return deadline ? new Date(deadline).getTime() < Date.now() : false;
}

// Converts a YYYY-MM-DD date string to an ISO timestamp at end-of-day
// in the user's local timezone, so "May 15" expires at 11:59pm local time.
export function toEndOfDay(dateString: string): string {
  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(year, month - 1, day, 23, 59, 59, 999).toISOString();
}

// Client-side only: creates a riff (DRAFT) then immediately activates it —
// the two-request "create riff" flow shared by CreateRiffModal (club riffs)
// and CreateRiffOverlay (the clubless flow). Callers own their own
// loading/error UI state; this just returns a result to act on.
//
// A new club's first riff no longer comes through here: it is created server
// side inside the club's own transaction (see createActiveClubRiff in
// lib/club-riff), because two requests from a browser cannot be made atomic
// and a half-created club is the one case that must not happen.
export async function createAndActivateRiff(
  createEndpoint: string,
  body: {
    title?: string | null;
    prompt?: string | null;
    deadline: string | null;
  }
): Promise<{ ok: true; riffId: string } | { ok: false; error: string }> {
  const createRes = await fetch(createEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!createRes.ok) {
    const data = await createRes.json();
    return { ok: false, error: data.error || "Failed to create riff" };
  }

  const { riff } = await createRes.json();

  const activateRes = await fetch(`/api/riffs/${riff.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "ACTIVE" }),
  });

  if (!activateRes.ok) {
    return {
      ok: false,
      error: "Riff created but failed to activate. Please try again.",
    };
  }

  return { ok: true, riffId: riff.id };
}

// Inverse of toEndOfDay — extracts the LOCAL calendar date (YYYY-MM-DD) from
// a stored deadline, for pre-filling a <input type="date">. Must read local
// date components, not toISOString()'s UTC date: an end-of-day deadline
// (23:59:59.999 local) crosses into the next UTC calendar day for any
// timezone behind UTC, which would silently shift the date forward by one
// every time it round-trips through toEndOfDay again on save.
export function toLocalDateInputValue(date: string | Date): string {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Standalone finish dates are stored as calendar days in UTC — older records
// at UTC midnight (00:00:00.000Z) and newer ones at UTC noon (12:00:00.000Z).
export function isDateOnlyUtc(date: string | Date): boolean {
  const d = new Date(date);
  if (isNaN(d.getTime())) return false;
  return (
    d.getUTCMinutes() === 0 &&
    d.getUTCSeconds() === 0 &&
    d.getUTCMilliseconds() === 0 &&
    (d.getUTCHours() === 0 || d.getUTCHours() === 12)
  );
}

// Formats a stored piece date for <input type="date">. Preserves the UTC
// calendar day for date-only values (both legacy UTC-midnight and UTC-noon)
// so opening and saving never shifts the day in any timezone (e.g. Phoenix
// UTC-7 or Auckland UTC+13). Falls back to local date for real timestamps.
export function toPieceDateInputValue(date: string | Date): string {
  const d = new Date(date);
  if (isDateOnlyUtc(d)) {
    const year = d.getUTCFullYear();
    const month = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  return toLocalDateInputValue(d);
}

// Parses a YYYY-MM-DD date input for a piece's display date as UTC noon so
// formatting in any timezone renders the exact calendar day chosen. Rejects
// invalid calendar dates and future dates.
export function parsePieceDateInput(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900) return null;

  const parsed = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }

  // Allow up to UTC+14 "today" while rejecting future calendar dates.
  const maxAllowed = Date.now() + 26 * 60 * 60 * 1000;
  if (parsed.getTime() > maxAllowed) return null;

  return parsed;
}

// Returns the date to show for a piece — the latest riff submission, or
// (for riff-less pieces) when it was published standalone. Submission
// always wins over publishedAt when both are somehow present.
export function getPieceDisplayDate(
  publishedAt: string | Date | null,
  submittedAts: (string | Date | null)[]
): string | null {
  const submittedTimes = submittedAts
    .filter((d): d is string | Date => d !== null)
    .map((d) => new Date(d).getTime());

  if (submittedTimes.length > 0) {
    return new Date(Math.max(...submittedTimes)).toISOString();
  }
  return publishedAt ? new Date(publishedAt).toISOString() : null;
}

// Formats a date as "Jan 15" (short month + day, no year).
export function formatDateShort(date: string | Date): string {
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

// Formats a date as "January 15" (full month + day, no year).
export function formatDateLong(date: string | Date): string {
  return new Date(date).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
  });
}

// Returns participants who have submitted a piece.
export function getSubmittedParticipants<T extends { user: { id: string } }>(
  participants: T[],
  pieces: { submittedAt: string | Date | null; piece: { authorId: string } }[]
): T[] {
  return participants.filter((p) =>
    pieces.some(
      (piece) =>
        piece.submittedAt !== null && piece.piece.authorId === p.user.id
    )
  );
}

// Returns participants who have not yet submitted a piece.
export function getWaitingParticipants<T extends { user: { id: string } }>(
  participants: T[],
  pieces: { submittedAt: string | Date | null; piece: { authorId: string } }[]
): T[] {
  return participants.filter(
    (p) =>
      !pieces.some(
        (piece) =>
          piece.submittedAt !== null && piece.piece.authorId === p.user.id
      )
  );
}

// Returns true if the user still has unread submitted pieces in a riff.
export function hasUnreadPieces(
  riffId: string,
  readCounts: Record<string, number>,
  submittedCount: number
): boolean {
  return (readCounts[riffId] || 0) < submittedCount;
}

// Returns true if the user has read all submitted pieces in a riff.
export function isRiffFullyRead(
  riffId: string,
  readCounts: Record<string, number>,
  submittedCount: number
): boolean {
  return submittedCount > 0 && (readCounts[riffId] || 0) >= submittedCount;
}

// Strips HTML tags from editor content and truncates to a plain-text preview.
export function getContentPreview(html: string, maxLength = 200): string {
  const text = html
    // Image captions aren't part of the writing
    .replace(/<figcaption[^>]*>[\s\S]*?<\/figcaption>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

  if (text.length <= maxLength) return text;
  const truncated = text.slice(0, maxLength);
  const lastSpace = truncated.lastIndexOf(" ");
  return `${truncated.slice(0, lastSpace > 0 ? lastSpace : maxLength)}…`;
}

// Sums word counts across a list of pieces.
export function getTotalWordCount(
  pieces: { piece?: { wordCount?: number | null } | null }[]
): number {
  return pieces.reduce((sum, p) => sum + (p.piece?.wordCount || 0), 0);
}

export interface RiffCountdown {
  // "5 days left", "14h 32m left", "Revealing soon", "Deadline passed"
  text: string;
  // Within the last three days, or waiting on the sweep.
  urgent: boolean;
}

// How long a "Revealing soon" waits before giving up on the sweep. Its run
// lands within the hour, so a second hour of margin means it was missed and
// the honest thing left to say is that the deadline passed.
const SOON_WINDOW_MS = 2 * 60 * 60 * 1000;

const SOON_TEXT: Record<SweepOutcome, string> = {
  reveal: "Revealing soon",
  extend: "Extending soon",
  pause: "Pausing soon",
};

// What a riff's countdown reads at `now`. `target` is when something happens:
// the sweep run for auto-reveal clubs, the deadline itself otherwise. Whole
// days until the last 24 hours, then hours and minutes, since that's when
// people are rushing to finish (or waiting to read).
export function getRiffCountdown(
  target: Date,
  outcome: SweepOutcome | null,
  now: number
): RiffCountdown {
  const DAY_MS = 24 * 60 * 60 * 1000;
  const left = target.getTime() - now;

  if (left > DAY_MS) {
    const days = Math.round(left / DAY_MS);
    return {
      text: `${days} ${days === 1 ? "day" : "days"} left`,
      urgent: days <= 3,
    };
  }

  if (left > 0) {
    // Rounded up, so the last seconds read "1m left" rather than "0m left".
    const minutes = Math.ceil(left / 60000);
    const hours = Math.floor(minutes / 60);
    return {
      text: hours > 0 ? `${hours}h ${minutes % 60}m left` : `${minutes}m left`,
      urgent: true,
    };
  }

  if (outcome && -left < SOON_WINDOW_MS) {
    return { text: SOON_TEXT[outcome], urgent: true };
  }
  return { text: "Deadline passed", urgent: false };
}

// Whole days elapsed since a past date, rounded down.
export function daysSince(date: Date): number {
  return Math.floor((Date.now() - date.getTime()) / (24 * 60 * 60 * 1000));
}

// Reminder re-send windows used to live here, scaling how often a nudge could
// repeat to how close the deadline was. Reminders are now pinned to two points
// in a riff's life rather than a repeat interval, so there is no window to
// compute — see milestonesReached in lib/engagement-reminders.
