// Emoji reactions on the read page. A reaction is an ordinary comment whose
// whole text is one of these emoji, anchored to the passage like any comment,
// so it counts, notifies and re-anchors after edits exactly as comments do.
// The keys are internal framing for the five choices; readers only see emoji.
export const REACTIONS = [
  // Two emoji that read as one: a sparkle on the writing itself. Stored and
  // matched as the pair, so it shows as "✨✍️" in emails and the bell too.
  // motionMs: how long the emotion's motion runs (read/reactions.css reads it
  // from --motion-ms, so this is the only place it's set)
  {
    key: "craft",
    emoji: "✨✍️",
    name: "sparkle and writing hand",
    motionMs: 1000,
  }, // nice move, it worked
  { key: "felt", emoji: "❤️", name: "heart", motionMs: 2300 }, // this hit me
  { key: "resonance", emoji: "💯", name: "100", motionMs: 550 }, // this is true
  { key: "surprise", emoji: "😮", name: "surprise", motionMs: 1100 }, // didn't see that coming
  { key: "humor", emoji: "😂", name: "laughing", motionMs: 1100 }, // made me laugh
] as const;

// Gap between emoji when several play their motion one after another
export const MOTION_STAGGER_MS = 120;

// How long a reaction's motion runs, by its key
export function motionMs(key: string): number {
  return REACTIONS.find((r) => r.key === key)?.motionMs ?? 0;
}

export const LONGEST_MOTION_MS = Math.max(...REACTIONS.map((r) => r.motionMs));

const REACTION_EMOJI = new Set<string>(REACTIONS.map((r) => r.emoji));

// Reactions shown before the server has saved them carry this id prefix
export const PENDING_REACTION_PREFIX = "pending-";

export function isReaction(content: string): boolean {
  return REACTION_EMOJI.has(content.trim());
}

// The internal key (craft, felt…) for a reaction's emoji, which picks its motion
export function reactionKey(emoji: string): string | undefined {
  return REACTIONS.find((r) => r.emoji === emoji.trim())?.key;
}

// For stacked images that share the same text offset (no text between them),
// image comments store selectionEnd = selectionStart + stackIndex (0 for the
// first/only image, 1 for the second, etc.). Legacy comments have
// selectionEnd === selectionStart (or null), which yields 0.
export function imageStackIndex(
  selectionStart: number | null,
  selectionEnd?: number | null
): number {
  if (selectionStart === null || selectionEnd == null) return 0;
  return Math.max(0, selectionEnd - selectionStart);
}

// The grouping key for a passage: reactions on exactly the same text share it.
// Stacked images at the same text offset include their stack index so reactions
// on the second image never merge into the first.
export function passageKey(
  selectionStart: number | null,
  selectedText: string,
  selectionEnd?: number | null
): string {
  if (selectedText === "[Image]" && selectionStart !== null) {
    const stackIdx = imageStackIndex(selectionStart, selectionEnd);
    return stackIdx > 0
      ? `${selectionStart}|${stackIdx}|${selectedText}`
      : `${selectionStart}|${selectedText}`;
  }
  return `${selectionStart ?? "none"}|${selectedText}`;
}

interface GroupableComment {
  id: string;
  content: string;
  selectedText: string;
  selectionStart: number | null;
  selectionEnd?: number | null;
  createdAt: string;
  replies?: unknown[];
}

// Collapses every reaction on the same passage into one group: one sticker in
// the text, one row in the margin. The earliest reaction leads the group: its
// id is the one the highlight, sticker and sidebar use. A reaction that somehow has
// replies stays a plain comment, so its replies never get hidden.
export function groupReactions<T extends GroupableComment>(
  comments: T[]
): {
  visible: T[];
  groups: Record<string, T[]>;
  leadOf: Record<string, string>;
} {
  const byPassage = new Map<string, T[]>();
  for (const c of comments) {
    if (!isReaction(c.content) || (c.replies?.length ?? 0) > 0) continue;
    const key = passageKey(c.selectionStart, c.selectedText, c.selectionEnd);
    const members = byPassage.get(key) ?? [];
    members.push(c);
    byPassage.set(key, members);
  }

  const groups: Record<string, T[]> = {};
  const leadOf: Record<string, string> = {};
  const hidden = new Set<string>();
  for (const members of byPassage.values()) {
    members.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const lead = members[0];
    groups[lead.id] = members;
    for (const m of members) {
      leadOf[m.id] = lead.id;
      if (m.id !== lead.id) hidden.add(m.id);
    }
  }

  return {
    visible: comments.filter((c) => !hidden.has(c.id)),
    groups,
    leadOf,
  };
}

interface SummarizableReaction {
  id: string;
  content: string;
  authorId: string;
  author: {
    id: string;
    name: string | null;
    username: string | null;
  };
}

export interface ReactionSummary<A> {
  // The reaction's internal key (craft, felt…), which picks its motion
  key: string;
  emoji: string;
  authors: A[];
  // The viewer's reactions with this emoji, saved or still saving (what
  // tapping removes)
  mineIds: string[];
  hasReacted: boolean;
}

// One entry per emoji used on a passage, always in the picker's order so pills
// don't jump around as people react.
export function summarizeReactions<T extends SummarizableReaction>(
  members: T[],
  currentUserId: string
): ReactionSummary<T["author"]>[] {
  return REACTIONS.flatMap((r) => {
    const withEmoji = members.filter((m) => m.content.trim() === r.emoji);
    if (withEmoji.length === 0) return [];

    const authors: T["author"][] = [];
    const seen = new Set<string>();
    for (const m of withEmoji) {
      if (seen.has(m.authorId)) continue;
      seen.add(m.authorId);
      authors.push(m.author);
    }
    const mine = withEmoji.filter((m) => m.authorId === currentUserId);
    const mineIds = mine.map((m) => m.id);

    return [
      {
        key: r.key,
        emoji: r.emoji,
        authors,
        mineIds,
        hasReacted: mine.length > 0,
      },
    ];
  });
}

// Everyone who reacted, first names only, with the viewer first when they've
// reacted: "You", "You and Kyle", "You, Kyle and Derek". Long lists wrap
// onto more lines rather than shortening.
export function reactorNames(
  authors: { id: string; name: string | null; username: string | null }[],
  currentUserId: string
): string {
  const ordered = [
    ...authors.filter((a) => a.id === currentUserId),
    ...authors.filter((a) => a.id !== currentUserId),
  ];
  const names = ordered.map((a) =>
    a.id === currentUserId
      ? "You"
      : a.name?.split(" ")[0] || a.username || "Someone"
  );
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

// The reactions a passage's sticker shows at the end of its text in riff
// mode, in picker order. The sticker shows the first two, then "+1" etc.
export interface StickerItem {
  key: string;
  emoji: string;
}

export function stickerItems(members: { content: string }[]): StickerItem[] {
  return REACTIONS.filter((r) =>
    members.some((m) => m.content.trim() === r.emoji)
  ).map((r) => ({ key: r.key, emoji: r.emoji }));
}

// Every reaction's exact stored text, for database filters (comments are
// saved trimmed, and a reaction's whole text is its emoji)
export const REACTION_CONTENTS: string[] = REACTIONS.map((r) => r.emoji);

// "2 comments and 3 reactions", "1 new reaction", "4 new comments": counts
// that tell written comments from reactions. Both zero reads as "0 comments".
export function describeCounts(
  comments: number,
  reactions: number,
  adjective = ""
): string {
  const word = (n: number, noun: string, withAdjective: boolean) =>
    `${n} ${withAdjective && adjective ? `${adjective} ` : ""}${noun}${n === 1 ? "" : "s"}`;
  const parts: string[] = [];
  if (comments > 0 || reactions === 0)
    parts.push(word(comments, "comment", true));
  if (reactions > 0) parts.push(word(reactions, "reaction", comments === 0));
  return parts.join(" and ");
}
