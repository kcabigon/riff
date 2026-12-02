"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { delay } from "./walls";
import {
  IMAGE_HEIGHT,
  IMAGE_WIDTH,
  renderCardImage,
  saveImage,
} from "./save-image";

// Screen height the card leaves for the slide's padding and the Save button
const RESERVED_HEIGHT = 216;
// Longest to wait for the copy's photos and fonts before making the image
// anyway (a photo that never loads shouldn't block saving forever)
const ASSET_TIMEOUT_MS = 10000;

type ImageState = "preparing" | "ready" | "failed";

// A Wrapped card people can save to their phone, for any Wrapped (club or
// personal). Shows the card in a frame on the slide, a Save image button under
// it (outside the frame, so it isn't in the picture), and an off-screen copy
// the picture is made from.
//
// The card is always laid out at the image's size (360×640) and scaled to fit
// the screen, so it never overflows on a short phone and looks exactly like
// the saved image. renderCard(forImage) should fill that 360×640 box; the
// frame, shadow and entrance come from here. forImage is true for the
// off-screen copy (give it a solid background).
//
// The image is made as soon as the copy's photos and fonts have loaded, and
// the button waits for it: phones only open the share sheet straight after a
// tap, with no time to draw the image then.
export default function SavableCard({
  fileName,
  renderCard,
  accent = "#00FF66",
}: {
  fileName: string; // e.g. from imageFileName()
  renderCard: (forImage: boolean) => ReactNode;
  accent?: string; // the frame's shadow
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLDivElement>(null);
  const blobRef = useRef<Blob | null>(null);
  const [scale, setScale] = useState(0);
  const [state, setState] = useState<ImageState>("preparing");
  const [saveFailed, setSaveFailed] = useState(false);

  // Scale the 360×640 card to the frame's width
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => setScale(stage.clientWidth / IMAGE_WIDTH);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const prepare = useCallback(async () => {
    const node = imageRef.current;
    if (!node) return;
    setState("preparing");
    try {
      await assetsLoaded(node);
      blobRef.current = await renderCardImage(node);
      setState("ready");
    } catch {
      blobRef.current = null;
      setState("failed");
    }
  }, []);

  useEffect(() => {
    void prepare();
  }, [prepare]);

  const onClick = async () => {
    if (state === "failed") {
      void prepare();
      return;
    }
    const blob = blobRef.current;
    if (state !== "ready" || !blob) return;
    setSaveFailed(false);
    try {
      // Nothing awaited before this, so the tap still counts on phones
      await saveImage(blob, fileName);
    } catch {
      setSaveFailed(true);
    }
  };

  const label =
    state === "preparing"
      ? "Preparing…"
      : state === "failed"
        ? "Try again"
        : "Save image";

  const box: CSSProperties = { width: IMAGE_WIDTH, height: IMAGE_HEIGHT };

  return (
    <>
      <div
        className="wr-drop"
        style={
          {
            ...delay(150),
            "--shadow": accent,
            // A phone screen's shape, as large as fits above the button
            width: `min(100%, calc((100dvh - ${RESERVED_HEIGHT}px) * 9 / 16))`,
            margin: "0 auto",
            border: "2px solid #FFFFFF",
            boxShadow: `8px 8px 0 0 ${accent}`,
            background: "rgba(0,0,0,0.45)",
          } as CSSProperties
        }
      >
        <div
          ref={stageRef}
          style={{
            position: "relative",
            aspectRatio: `${IMAGE_WIDTH} / ${IMAGE_HEIGHT}`,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              ...box,
              position: "absolute",
              top: 0,
              left: 0,
              transform: `scale(${scale})`,
              transformOrigin: "top left",
              visibility: scale > 0 ? "visible" : "hidden",
            }}
          >
            {renderCard(false)}
          </div>
        </div>
      </div>

      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          top: 0,
          left: -10000,
          pointerEvents: "none",
        }}
      >
        <div ref={imageRef} style={{ ...box, color: "#FFFFFF" }}>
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
          onClick={onClick}
          disabled={state === "preparing"}
          aria-busy={state === "preparing"}
          style={{
            border: "2px solid #000000",
            padding: "8px 32px",
            background: "#FFFFFF",
            boxShadow: `4px 4px 0 0 ${accent}`,
            fontFamily: "var(--font-dm-sans)",
            fontSize: "16px",
            fontWeight: 300,
            color: state === "preparing" ? "#9C9C9C" : "#000000",
            cursor: state === "preparing" ? "default" : "pointer",
          }}
        >
          {label}
        </button>
        {(state === "failed" || saveFailed) && (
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

// Resolves once the fonts and every photo in node have loaded (or failed), or
// after ASSET_TIMEOUT_MS. The copy sits off screen, where lazy photos would
// never start loading, so they're switched to load now.
async function assetsLoaded(node: HTMLElement): Promise<void> {
  const images = [...node.querySelectorAll("img")];
  images.forEach((img) => {
    img.loading = "eager";
  });
  const loaded = Promise.all([
    document.fonts.ready,
    ...images.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener("error", () => resolve(), { once: true });
          })
    ),
  ]);
  await Promise.race([
    loaded,
    new Promise((resolve) => window.setTimeout(resolve, ASSET_TIMEOUT_MS)),
  ]);
}
