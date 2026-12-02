import { Dispatch, SetStateAction, useCallback, useRef } from "react";
import { CommentAuthor } from "@/types";
import { PENDING_REACTION_PREFIX } from "@/lib/reactions";

interface ReactableComment {
  id: string;
  content: string;
  selectionStart: number | null;
  selectionEnd: number | null;
  selectedText: string;
  authorId: string;
  createdAt: string;
  updatedAt: string;
  author: CommentAuthor;
  replies: {
    id: string;
    content: string;
    authorId: string;
    createdAt: string;
    updatedAt: string;
    author: CommentAuthor;
  }[];
}

export interface ReactionAnchor {
  selectionStart: number | null;
  selectionEnd: number | null;
  selectedText: string;
}

function byPosition<T extends ReactableComment>(list: T[]): T[] {
  return [...list].sort(
    (a, b) => (a.selectionStart ?? 0) - (b.selectionStart ?? 0)
  );
}

// Reactions show up (and go away) the moment they're tapped, and save in the
// background. Waiting on the save first made a one-tap reaction feel slow,
// since creating a comment takes several database round trips. If a save
// fails, the change is undone.
export function useCommentReactions<T extends ReactableComment>({
  currentUser,
  pieceId,
  riffId,
  clubId,
  setComments,
  setActiveHighlightIds,
}: {
  currentUser: CommentAuthor;
  pieceId: string;
  riffId: string | null;
  clubId: string | null;
  setComments: Dispatch<SetStateAction<T[]>>;
  setActiveHighlightIds: Dispatch<SetStateAction<string[]>>;
}) {
  // Reactions taken back while still saving: deleted as soon as they save
  const cancelledRef = useRef(new Set<string>());

  const react = useCallback(
    async (anchor: ReactionAnchor, emoji: string) => {
      // Only the passage itself, even when a whole comment is passed in
      const passage = {
        selectionStart: anchor.selectionStart,
        selectionEnd: anchor.selectionEnd,
        selectedText: anchor.selectedText,
      };
      const tempId = `${PENDING_REACTION_PREFIX}${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      const pending = {
        id: tempId,
        content: emoji,
        ...passage,
        authorId: currentUser.id,
        author: currentUser,
        createdAt: now,
        updatedAt: now,
        replies: [],
      } as unknown as T;
      setComments((prev) => byPosition([...prev, pending]));

      try {
        const res = await fetch("/api/comments/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: emoji,
            pieceId,
            riffId,
            clubId,
            ...passage,
          }),
        });
        if (!res.ok) throw new Error(`Reaction failed: ${res.status}`);
        const { comment } = await res.json();
        if (cancelledRef.current.delete(tempId)) {
          fetch(`/api/comments/${comment.id}`, { method: "DELETE" }).catch(
            (err) => console.error("Error removing reaction:", err)
          );
          return;
        }
        // Keep the optimistic timestamp so the reaction doesn't reorder
        setComments((prev) =>
          prev.map((c) =>
            c.id === tempId
              ? ({ ...comment, createdAt: now, replies: [] } as T)
              : c
          )
        );
        setActiveHighlightIds((prev) =>
          prev.map((id) => (id === tempId ? comment.id : id))
        );
      } catch (err) {
        cancelledRef.current.delete(tempId);
        console.error("Error saving reaction:", err);
        setComments((prev) => prev.filter((c) => c.id !== tempId));
        setActiveHighlightIds((prev) => prev.filter((id) => id !== tempId));
      }
    },
    [currentUser, pieceId, riffId, clubId, setComments, setActiveHighlightIds]
  );

  // remainingIds: what's left on the passage, earliest first. If the removed
  // reaction led the group, the next one takes over, so an open passage stays
  // open instead of closing under the reader.
  const unreact = useCallback(
    async (toRemove: T[], remainingIds: string[]) => {
      if (toRemove.length === 0) return;
      const removeIds = toRemove.map((c) => c.id);
      setComments((prev) => prev.filter((c) => !removeIds.includes(c.id)));
      // Kept so a failed removal can reselect what was selected
      let previousActive: string[] | null = null;
      setActiveHighlightIds((prev) => {
        previousActive = prev;
        return [
          ...new Set(
            prev.flatMap((id) =>
              removeIds.includes(id)
                ? remainingIds.length > 0
                  ? [remainingIds[0]]
                  : []
                : [id]
            )
          ),
        ];
      });

      // Still saving: removed once the save finishes (see react)
      for (const id of removeIds) {
        if (id.startsWith(PENDING_REACTION_PREFIX))
          cancelledRef.current.add(id);
      }
      const saved = toRemove.filter(
        (c) => !c.id.startsWith(PENDING_REACTION_PREFIX)
      );
      if (saved.length === 0) return;

      const results = await Promise.all(
        saved.map(({ id }) =>
          fetch(`/api/comments/${id}`, { method: "DELETE" })
            // 404: already gone (taken back in another tab), so it's removed
            .then((res) => res.ok || res.status === 404)
            .catch(() => false)
        )
      );
      const failed = saved.filter((_, i) => !results[i]);
      if (failed.length > 0) {
        console.error("Error removing reaction");
        setComments((prev) => byPosition([...prev, ...failed]));
        const restore = previousActive;
        if (restore) setActiveHighlightIds(restore);
      }
    },
    [setComments, setActiveHighlightIds]
  );

  return { react, unreact };
}
