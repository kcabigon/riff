// Turns a Wrapped card on screen into a PNG, and hands it to the phone's
// share sheet ("Save Image" puts it in Photos) or downloads it on desktop.

import { domToBlob } from "modern-screenshot";

// The card is laid out at 360×640 (see SummaryCard's forImage copy) and
// drawn at 3x: 1080×1920, a phone screen's shape
const SCALE = 3;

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
