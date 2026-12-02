"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { delay } from "./walls";
import {
  IMAGE_HEIGHT,
  IMAGE_WIDTH,
  renderCardImage,
  saveImage,
} from "./save-image";

// How long after the slide appears to make the image: long enough for the
// card's entrance to finish and its photos to load
const PREPARE_AFTER_MS = 1500;

// A Wrapped card people can save to their phone, for any Wrapped (club or
// personal). Renders the card as it shows on the slide, a Save image button
// under it (outside the card, so it isn't in the picture), and an off-screen
// copy laid out at the image's size, which the picture is made from.
//
// renderCard(false) is the card on the slide; renderCard(true) is the copy
// for the image: it should fill its box (360×640) with no frame, shadow or
// entrance animation.
//
// The image is made ahead, shortly after the slide appears: phones only open
// the share sheet straight after a tap, with no time to draw it then.
export default function SavableCard({
  fileName,
  renderCard,
}: {
  fileName: string; // e.g. from imageFileName()
  renderCard: (forImage: boolean) => ReactNode;
}) {
  const imageRef = useRef<HTMLDivElement>(null);
  const blobRef = useRef<Blob | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    const timer = window.setTimeout(() => {
      if (!imageRef.current) return;
      renderCardImage(imageRef.current)
        .then((blob) => {
          if (live) blobRef.current = blob;
        })
        // Made again on the tap instead
        .catch(() => {});
    }, PREPARE_AFTER_MS);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, []);

  const onSave = async () => {
    if (!imageRef.current || saving) return;
    setSaving(true);
    setFailed(false);
    try {
      const blob = blobRef.current ?? (await renderCardImage(imageRef.current));
      blobRef.current = blob;
      await saveImage(blob, fileName);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {renderCard(false)}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          top: 0,
          left: -10000,
          pointerEvents: "none",
        }}
      >
        <div
          ref={imageRef}
          style={{ width: IMAGE_WIDTH, height: IMAGE_HEIGHT, color: "#FFFFFF" }}
        >
          {renderCard(true)}
        </div>
      </div>
      <div
        data-no-tap
        className="wr-rise"
        style={{ ...delay(700), marginTop: 20, textAlign: "center" }}
      >
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          style={{
            border: "2px solid #000000",
            padding: "8px 32px",
            background: "#FFFFFF",
            boxShadow: "4px 4px 0 0 #00FF66",
            fontFamily: "var(--font-dm-sans)",
            fontSize: "16px",
            fontWeight: 300,
            color: "#000000",
            cursor: saving ? "default" : "pointer",
          }}
        >
          {saving ? "Saving…" : "Save image"}
        </button>
        {failed && (
          <p
            style={{
              margin: "16px 0 0",
              fontFamily: "var(--font-dm-sans)",
              fontSize: "12px",
              fontWeight: 300,
              color: "rgba(255,255,255,0.72)",
            }}
          >
            Couldn&apos;t make the image. Try again.
          </p>
        )}
      </div>
    </>
  );
}
