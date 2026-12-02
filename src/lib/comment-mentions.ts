export interface Mention {
  id: string;
  start: number;
  label: string;
}

export interface CommentBody {
  text: string;
  mentions: Mention[];
}

// Ranges use UTF-16 offsets, like JavaScript strings. Validate both submitted
// and stored data before interpreting any substring as a selected account.
export function validMentions(
  text: string,
  value: unknown
): value is Mention[] {
  if (!Array.isArray(value)) return false;
  let end = 0;
  return value.every((m) => {
    if (
      !m ||
      typeof m.id !== "string" ||
      !m.id ||
      typeof m.label !== "string" ||
      !m.label ||
      !Number.isSafeInteger(m.start) ||
      m.start < end ||
      !text.startsWith(m.label, m.start)
    )
      return false;
    end = m.start + m.label.length;
    return true;
  });
}

// Versioned rich bodies share the existing text column with legacy plain text.
// Escape literal input starting with the marker, so pasted data stays literal.
const marker = "\u001eriff-comment/1\n";
export function storeComment(text: string, mentions: Mention[]) {
  const leading = text.length - text.trimStart().length;
  const body = text.trim();
  if (!mentions.length && !body.startsWith(marker)) return body;
  return (
    marker +
    JSON.stringify({
      text: body,
      mentions: mentions.map((m) => ({
        id: m.id,
        label: m.label,
        start: m.start - leading,
      })),
    })
  );
}

export function readComment(stored: string): CommentBody {
  if (stored.startsWith(marker)) {
    try {
      const body = JSON.parse(stored.slice(marker.length));
      if (
        typeof body?.text === "string" &&
        validMentions(body.text, body.mentions)
      )
        return body;
    } catch {
      /* Unrecognized content remains plain text. */
    }
  }
  return { text: stored, mentions: [] };
}

export function exposeComment<T extends { content: string }>(comment: T) {
  const { text, mentions } = readComment(comment.content);
  return { ...comment, content: text, mentions };
}

export function exposeThread<
  C extends { content: string },
  R extends { content: string },
>(thread: C & { replies: R[] }) {
  const { replies, ...parent } = thread;
  return {
    ...exposeComment(parent as Omit<C, "replies"> & { content: string }),
    replies: replies.map(exposeComment),
  };
}

// For an edit sent as plain text only (no mention list): untouched mentions on
// either side of the change are kept, text typed inside a name becomes ordinary
// text, and nobody new is mentioned. The edit boxes send a mention list instead.
export function editedMentions(
  before: string,
  after: string,
  mentions: Mention[]
) {
  if (before === after || !mentions.length) return mentions;
  let prefix = 0;
  while (
    prefix < before.length &&
    prefix < after.length &&
    before[prefix] === after[prefix]
  )
    prefix++;
  let oldEnd = before.length,
    newEnd = after.length;
  while (
    oldEnd > prefix &&
    newEnd > prefix &&
    before[oldEnd - 1] === after[newEnd - 1]
  ) {
    oldEnd--;
    newEnd--;
  }
  return mentions.flatMap((m) => {
    if (m.start + m.label.length <= prefix) return [m];
    if (m.start >= oldEnd) return [{ ...m, start: m.start + newEnd - oldEnd }];
    return [];
  });
}

// A direct mention is a NEW_COMMENT event with a stable, per-recipient key.
// This also preserves its original wording if the author later edits the text.
export const mentionEventPrefix = "mention:";
export function mentionEventId(commentId: string, userId: string) {
  return `${mentionEventPrefix}${commentId}:${userId}`;
}
