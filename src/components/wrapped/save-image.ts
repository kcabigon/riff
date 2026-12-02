// Turns a Wrapped card into a PNG, and hands it to the phone's share sheet
// ("Save Image" puts it in Photos) or downloads it on desktop. Used through
// SavableCard; nothing here is specific to club or personal Wrapped.

import { domToBlob } from "modern-screenshot";

// Every saved Wrapped image is laid out at 360×640 (a phone screen) and drawn
// at 3x: 1080×1920. SavableCard sizes its off-screen copy to this.
export const IMAGE_WIDTH = 360;
export const IMAGE_HEIGHT = 640;
const SCALE = 1080 / IMAGE_WIDTH;

// A safe file name from its parts: imageFileName("Write Club", 2026) is
// "write-club-2026-wrapped.png"
export function imageFileName(...parts: (string | number)[]): string {
  const slug = parts
    .join("-")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug || "riff"}-wrapped.png`;
}

export async function renderCardImage(node: HTMLElement): Promise<Blob> {
  return domToBlob(node, {
    type: "image/png",
    scale: SCALE,
    backgroundColor: "#000000",
    onCloneNode: (cloned) => {
      if (!(cloned instanceof HTMLElement)) return;
      // The copy would replay entrance animations from the start (invisible);
      // the image wants their end state
      [cloned, ...cloned.querySelectorAll<HTMLElement>("*")].forEach((el) => {
        el.style.animation = "none";
      });
    },
  });
}

// Must run straight from a tap: phones only open the share sheet then
export async function saveImage(blob: Blob, fileName: string): Promise<void> {
  const file = new File([blob], fileName, { type: "image/png" });
  if (
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (err) {
      // Closing the share sheet isn't a reason to download instead
      if (err instanceof DOMException && err.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
