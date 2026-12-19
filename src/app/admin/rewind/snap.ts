// Keep keyboard, zoom and scrolling inside controls native. Convert one
// wheel gesture (including its trackpad inertia) into one smooth section move.
export function setupSnapping(root: HTMLElement) {
  const stops = Array.from(
    root.querySelectorAll<HTMLElement>("section,article")
  );
  let last = 0,
    direction = 0,
    distance = 0,
    moved = false;
  const currentIndex = () =>
    stops.findIndex(
      (el) => el.getBoundingClientRect().bottom > innerHeight * 0.5
    );
  function move(next: HTMLElement) {
    next.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  // Let the page follow the finger. A short, deliberate flick should advance
  // even when the browser would otherwise spring back to the current snap point.
  let touch: { x: number; y: number; index: number } | null = null;
  let frame = 0;
  function start(event: TouchEvent) {
    cancelAnimationFrame(frame);
    touch = null;
    if (
      event.touches.length !== 1 ||
      root.querySelector("dialog[open]") ||
      window.visualViewport?.scale !== 1
    )
      return;
    const index = currentIndex();
    const rect = stops[index]?.getBoundingClientRect();
    if (!rect || rect.height > innerHeight + 2 || Math.abs(rect.top) > 4)
      return;
    const finger = event.touches[0];
    touch = { x: finger.clientX, y: finger.clientY, index };
  }
  function end(event: TouchEvent) {
    if (!touch || event.touches.length) return;
    const finger = event.changedTouches[0];
    const dy = touch.y - finger.clientY;
    const next = stops[touch.index + Math.sign(dy)];
    if (
      next &&
      Math.abs(dy) > Math.max(42, Math.abs(finger.clientX - touch.x))
    ) {
      frame = requestAnimationFrame(() => move(next));
    }
    touch = null;
  }
  function wheel(event: WheelEvent) {
    const { deltaY, deltaX, target } = event;
    if (
      event.ctrlKey ||
      Math.abs(deltaX) >= Math.abs(deltaY) ||
      !(target instanceof Element) ||
      target.closest("dialog,select,textarea,input") ||
      root.querySelector("dialog[open]")
    )
      return;
    const now = performance.now();
    const sign = Math.sign(deltaY);
    if (now - last > 160 || direction !== sign) {
      distance = 0;
      moved = false;
    }
    direction = sign;
    last = now;
    if (moved) {
      event.preventDefault();
      return;
    }
    const current = currentIndex();
    const rect = stops[current]?.getBoundingClientRect();
    // Let an oversized section pan freely at high text zoom or in landscape.
    if (
      !rect ||
      (rect.height > innerHeight + 2 &&
        (sign > 0 ? rect.bottom > innerHeight + 2 : rect.top < -2))
    )
      return;
    const next = stops[current + sign];
    if (!next) return;
    event.preventDefault();
    distance += Math.abs(deltaY) * (event.deltaMode === 0 ? 1 : 16);
    if (distance < 14) return;
    moved = true;
    move(next);
  }
  // The next card sits beneath the active one. Its links may technically
  // be in view even though the focused link is completely covered.
  function revealFocus(event: FocusEvent) {
    if (
      !(event.target instanceof Element) ||
      !event.target.matches(":focus-visible") ||
      event.target.closest("dialog")
    )
      return;
    const article = event.target.closest("article");
    if (
      article &&
      article.offsetHeight <= innerHeight + 2 &&
      Math.abs(article.getBoundingClientRect().top) > 2
    ) {
      article.scrollIntoView({ behavior: "instant", block: "start" });
    }
  }
  root.addEventListener("focusin", revealFocus);
  window.addEventListener("wheel", wheel, { passive: false });
  root.addEventListener("touchstart", start, { passive: true });
  root.addEventListener("touchend", end, { passive: true });
  return () => {
    cancelAnimationFrame(frame);
    root.removeEventListener("focusin", revealFocus);
    window.removeEventListener("wheel", wheel);
    root.removeEventListener("touchstart", start);
    root.removeEventListener("touchend", end);
  };
}
