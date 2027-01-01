export const VISIT_WINDOW_MS = 30 * 60_000;

export const browserEvents = [
  "visit",
  "sign_in_started",
  "club_started",
  "club_details",
  "club_cadence",
  "invite_copied",
  "invite_shared",
  "sms_opened",
] as const;

export type BrowserEvent = (typeof browserEvents)[number];
export type EventKind =
  | BrowserEvent
  | "link_sent"
  | "link_failed"
  | "signed_in"
  | "signed_up"
  | "club_created"
  | "draft_created"
  | "first_word"
  | "ten_words"
  | "hundred_words"
  | "published"
  | "submitted";

const campaigns = [
  "reddit",
  "instagram",
  "substack",
  "bluesky",
  "discord",
  "newsletter",
] as const;
export const sources = [
  ...campaigns,
  "club_invite",
  "riff_invite",
  "piece_invite",
  "public_piece",
  "direct_or_unknown",
] as const;
export type Source = (typeof sources)[number];

export function sourceFor(path: string, tag: string | null): Source {
  const campaign = campaigns.find((source) => source === tag);
  if (campaign) return campaign;
  if (/^\/clubs\/[^/]+\/join$/.test(path)) return "club_invite";
  if (/^\/riffs\/[^/]+\/join$/.test(path)) return "riff_invite";
  if (/^\/pieces\/[^/]+\/join$/.test(path)) return "piece_invite";
  if (path.startsWith("/p/")) return "public_piece";
  return "direct_or_unknown";
}

export function validId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(
      value
    )
  );
}

export interface InsightEvent {
  kind: EventKind;
  at: Date;
  userId: string | null;
  flowId: string | null;
  source: string | null;
  referral: string | null;
  subjectId: string | null;
}
