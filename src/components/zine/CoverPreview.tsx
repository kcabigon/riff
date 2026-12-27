"use client";

import { memo, useLayoutEffect, useRef } from "react";
import ZineCover, { fitCover } from "./ZineCover";
import { SHEET } from "./sheet";

// Three fit side by side in the cover's controls
const PANEL_WIDTH = 94;

type PreviewProps = Parameters<typeof ZineCover>[0] & {
  fontsLoaded: number;
  width?: number;
};

/**
 * Whether two previews look the same. Most changes to a cover leave most of
 * its previews alone, and they're a lot to draw.
 */
function looksSame(before: PreviewProps, after: PreviewProps): boolean {
  const same = <T extends object>(a: T, b: T, skip?: keyof T) =>
    (Object.keys({ ...a, ...b }) as (keyof T)[]).every(
      (key) => key === skip || a[key] === b[key]
    );
  const { cover, photos, ...rest } = before;
  const { cover: nextCover, photos: nextPhotos, ...nextRest } = after;
  return (
    same(rest, nextRest) &&
    // (each draws its own style, not the cover's)
    same(cover, nextCover, "style") &&
    photos.join() === nextPhotos.join()
  );
}

/** A cover with a zine's own photos and words, in miniature. */
const CoverPreview = memo(function CoverPreview({
  fontsLoaded,
  width = PANEL_WIDTH,
  ...cover
}: PreviewProps) {
  const ref = useRef<HTMLSpanElement>(null);
  // (and again when a font comes in)
  useLayoutEffect(() => {
    if (ref.current) fitCover(ref.current);
  }, [fontsLoaded, cover]);
  const scale = width / SHEET.width;
  return (
    <span
      ref={ref}
      className="zn-template-page"
      style={{ width, height: SHEET.height * scale }}
      aria-hidden="true"
    >
      <span
        style={{
          width: SHEET.width,
          height: SHEET.height,
          transform: `scale(${scale})`,
        }}
      >
        <ZineCover {...cover} small />
      </span>
    </span>
  );
}, looksSame);

export default CoverPreview;
