import { useCallback, useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { extractImageNames, extractImageUrls } from "@/lib/image-urls";

// Remembers every Riff image a piece held during this editing session, and
// when the writer leaves (closes the tab, navigates away, or the page is
// hidden on a phone) asks the server to delete the ones no longer in it.
// Nothing is deleted while editing: a cut image comes back on paste, and undo
// keeps working. The server still deletes only images nothing links to.
export function useReleaseRemovedImages(
  pieceId: string,
  editor: Editor | null,
  coverImage: string | null,
  initialContent: string | null
) {
  // File name → full URL, for every image seen this session, seeded with
  // what the piece held when the editor opened.
  const [seen] = useState(() => extractImageUrls(initialContent, coverImage));
  const coverRef = useRef(coverImage);
  const lastHtmlRef = useRef(initialContent ?? "");

  const remember = useCallback(
    (source: string | null | undefined) => {
      extractImageUrls(source).forEach((url, name) => seen.set(name, url));
    },
    [seen]
  );

  useEffect(() => {
    coverRef.current = coverImage;
    remember(coverImage);
  }, [coverImage, remember]);

  // Track images added during the session (debounced: getHTML walks the doc).
  useEffect(() => {
    if (!editor) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onUpdate = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        lastHtmlRef.current = editor.getHTML();
        remember(lastHtmlRef.current);
      }, 1000);
    };
    editor.on("update", onUpdate);
    return () => {
      if (timer) clearTimeout(timer);
      editor.off("update", onUpdate);
    };
  }, [editor, remember]);

  useEffect(() => {
    const release = () => {
      const html =
        editor && !editor.isDestroyed ? editor.getHTML() : lastHtmlRef.current;
      remember(html);

      // Anything still in the piece or used as its cover stays.
      const inUse = new Set(extractImageNames(html, coverRef.current));
      const urls: string[] = [];
      for (const [name, url] of seen) {
        if (!inUse.has(name)) urls.push(url);
      }
      if (urls.length === 0) return;

      const body = new Blob([JSON.stringify({ urls })], {
        type: "application/json",
      });
      // sendBeacon survives the page closing; fetch keepalive is the fallback.
      const sent = navigator.sendBeacon?.(
        `/api/pieces/${pieceId}/release-images`,
        body
      );
      if (!sent) {
        fetch(`/api/pieces/${pieceId}/release-images`, {
          method: "POST",
          body,
          keepalive: true,
          headers: { "Content-Type": "application/json" },
        }).catch(() => {});
      }
      extractImageNames(...urls).forEach((name) => seen.delete(name));
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") release();
    };

    window.addEventListener("pagehide", release);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", release);
      document.removeEventListener("visibilitychange", onVisibility);
      // Leaving the write page within the app (no pagehide).
      release();
    };
  }, [editor, pieceId, remember, seen]);
}
