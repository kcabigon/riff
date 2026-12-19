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

// Let the browser follow momentum. A small nudge should still advance,
// and a quick swipe can cross several stops without locking the next input.
export function setupSnapping(root: HTMLElement) {
  const stops = Array.from(
    root.querySelectorAll<HTMLElement>("section,article")
  );
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function origin(target: EventTarget | null, tolerance = 4) {
    if (
      reduced.matches ||
      !(target instanceof Element) ||
      target.closest("dialog,select,textarea,input") ||
      root.querySelector("dialog[open]") ||
      (window.visualViewport?.scale ?? 1) !== 1
    )
      return -1;
    return stops.findIndex(
      (stop) =>
        Math.abs(stop.getBoundingClientRect().top) < tolerance &&
        stop.offsetHeight <= innerHeight + 2
    );
  }
  function glide(index: number, distance: number, steps = 1) {
    if (index < 0 || root.querySelector("dialog[open]")) return;
    const next = Math.min(
      stops.length - 1,
      Math.max(0, index + Math.sign(distance) * steps)
    );
    if (next !== index)
      stops[next].scrollIntoView({ behavior: "smooth", block: "start" });
  }
  let timer = 0;
  let index = -1;
  let distance = 0;
  function wheel(event: WheelEvent) {
    const { deltaX, deltaY } = event;
    if (event.ctrlKey || Math.abs(deltaY) <= Math.abs(deltaX)) {
      clearTimeout(timer);
      timer = 0;
      return;
    }
    if (!timer || Math.sign(distance) !== Math.sign(deltaY)) {
      // A passive listener can run after the first delta has already scrolled.
      index = origin(event.target, innerHeight / 2);
      distance = 0;
    }
    clearTimeout(timer);
    distance +=
      deltaY *
      (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
    timer = window.setTimeout(() => {
      timer = 0;
      if (
        index >= 0 &&
        Math.abs(distance) >= 14 &&
        Math.abs(distance) < innerHeight * 0.5 &&
        Math.abs(stops[index].getBoundingClientRect().top) < innerHeight / 2
      )
        glide(index, distance);
    }, 70);
  }
  let touch: { x: number; y: number; index: number; time: number } | null =
    null;
  function start(event: TouchEvent) {
    clearTimeout(timer);
    timer = 0;
    touch = null;
    if (event.touches.length !== 1) return;
    const finger = event.touches[0];
    touch = {
      x: finger.clientX,
      y: finger.clientY,
      index: origin(event.target),
      time: event.timeStamp,
    };
  }
  function end(event: TouchEvent) {
    if (!touch || event.touches.length) return;
    const { x, y, index, time } = touch;
    touch = null;
    const finger = event.changedTouches[0];
    const dy = y - finger.clientY;
    if (index < 0 || Math.abs(dy) < Math.max(42, Math.abs(x - finger.clientX)))
      return;
    const travel = Math.abs(dy) / innerHeight;
    const speed = (travel * 1000) / Math.max(event.timeStamp - time, 1);
    const steps = Math.max(1, Math.min(4, Math.round(speed * 0.4)));
    if (travel < 0.5 || steps > 1) glide(index, dy, steps);
  }
  root.addEventListener("focusin", revealFocus);
  window.addEventListener("wheel", wheel, { passive: true });
  root.addEventListener("touchstart", start, { passive: true });
  root.addEventListener("touchend", end, { passive: true });
  return () => {
    clearTimeout(timer);
    root.removeEventListener("focusin", revealFocus);
    window.removeEventListener("wheel", wheel);
    root.removeEventListener("touchstart", start);
    root.removeEventListener("touchend", end);
  };
}
