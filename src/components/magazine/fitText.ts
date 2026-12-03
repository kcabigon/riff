// Fitting display type to its box. The element's font-size is multiplied by
// a number, --fit (1 when there's room), which these lower until it fits.

/**
 * Shrinks an element's type until its longest word fits its width. The
 * element must not break inside words (overflow-wrap: normal), so a word
 * that's too wide shows up as overflow.
 */
export function fitToWidth(el: HTMLElement, smallest = 0.15): number {
  let scale = 1;
  el.style.setProperty("--fit", "1");
  for (let tries = 0; tries < 12; tries++) {
    if (el.clientWidth === 0 || el.scrollWidth <= el.clientWidth + 1) break;
    if (scale <= smallest) break;
    // A touch under the exact ratio, so rounding can't leave it a pixel over
    scale = Math.max(
      smallest,
      scale * (el.clientWidth / el.scrollWidth) * 0.98
    );
    el.style.setProperty("--fit", String(scale));
  }
  return scale;
}

/**
 * Shrinks an element's type (from where it is now) until `box` no longer
 * overflows its height.
 */
export function fitToHeight(
  el: HTMLElement,
  box: HTMLElement,
  smallest = 0.15
): number {
  let scale = Number(el.style.getPropertyValue("--fit") || 1);
  for (let tries = 0; tries < 30; tries++) {
    if (box.clientHeight === 0 || box.scrollHeight <= box.clientHeight + 1) {
      break;
    }
    if (scale <= smallest) break;
    scale = Math.max(smallest, scale * 0.94);
    el.style.setProperty("--fit", String(scale));
  }
  return scale;
}
