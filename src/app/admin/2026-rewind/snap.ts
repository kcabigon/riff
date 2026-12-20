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
  function canSnap(target: EventTarget | null) {
    return (
      !reduced.matches &&
      !root.querySelector("[data-spinning]") &&
      target instanceof Element &&
      !target.closest("dialog,select,textarea,input") &&
      !root.querySelector("dialog[open]") &&
      (window.visualViewport?.scale ?? 1) === 1
    );
  }
  function origin(tolerance = 4) {
    return stops.findIndex(
      (stop) =>
        Math.abs(stop.getBoundingClientRect().top) < tolerance &&
        stop.offsetHeight <= innerHeight + 2
    );
  }
  function glide(index: number, distance: number, steps = 1) {
    if (index < 0 || !canSnap(root)) return;
    const next = Math.min(
      stops.length - 1,
      Math.max(0, index + Math.sign(distance) * steps)
    );
    if (next !== index)
      stops[next].scrollIntoView({ behavior: "smooth", block: "start" });
  }
  // On desktop mandatory snap can pull the page back before the first
  // passive wheel event even runs. Let the browser scroll freely, then
  // pick one destination after the last delta, including trackpad inertia.
  let timer = 0;
  let index = -1;
  let distance = 0;
  let aligned: HTMLElement | undefined;
  function followLink(event: MouseEvent) {
    if (
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      !(event.target instanceof Element)
    )
      return;
    const link = event.target.closest<HTMLAnchorElement>('a[href^="#"]');
    if (!link?.hash) return;
    // Jumping to the intro can reveal the phone toolbar and fire resize
    // before the next scroll settles, even when the hash hasn't changed.
    clearTimeout(timer);
    index = -1;
    aligned = stops.find((stop) => stop.id === link.hash.slice(1));
  }
  function resize() {
    // WebKit can keep the old pixel offset when rotating a phone, landing
    // many cards away. Restore only a settled stop, never an active swipe.
    if (aligned && !touch && canSnap(root))
      aligned.scrollIntoView({ behavior: "instant", block: "start" });
  }
  function settle() {
    timer = 0;
    const from = index;
    index = -1;
    if (!canSnap(root)) return;
    const nearest = stops.findIndex((stop) => {
      const { top, bottom } = stop.getBoundingClientRect();
      return top <= innerHeight / 2 && bottom > innerHeight / 2;
    });
    if (nearest < 0) return;
    const stop = stops[nearest];
    const { top, bottom } = stop.getBoundingClientRect();
    aligned = Math.abs(top) <= 1 ? stop : undefined;
    if (!root.hasAttribute("data-wheel")) return;
    if (top <= 1 && bottom >= innerHeight - 1) return;
    if (
      nearest === from &&
      Math.abs(distance) >= 14 &&
      Math.abs(distance) < innerHeight / 2
    ) {
      glide(from, distance);
    } else {
      stop.scrollIntoView({
        behavior: "smooth",
        block: top < 0 ? "end" : "start",
      });
    }
  }
  function queueSnap() {
    const spinning = root.querySelector<HTMLElement>("[data-spinning]");
    if (spinning) {
      clearTimeout(timer);
      index = -1;
      aligned = spinning;
      touch = null;
      return;
    }
    if (reduced.matches) return;
    // On a phone the rotation's scroll event can precede its resize event.
    if (touch || root.hasAttribute("data-wheel")) aligned = undefined;
    clearTimeout(timer);
    timer = window.setTimeout(settle, 85);
  }
  function wheel(event: WheelEvent) {
    const { deltaX, deltaY } = event;
    if (
      event.ctrlKey ||
      Math.abs(deltaY) <= Math.abs(deltaX) ||
      root.querySelector("[data-spinning]")
    )
      return;
    if (index < 0 || Math.sign(distance) !== Math.sign(deltaY)) {
      if (!canSnap(event.target)) return;
      root.setAttribute("data-wheel", "");
      index = origin(innerHeight / 2);
      distance = 0;
    }
    distance +=
      deltaY *
      (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
    queueSnap();
  }
  function arrow(event: KeyboardEvent) {
    if (
      root.querySelector("[data-spinning]") &&
      [
        "ArrowDown",
        "ArrowUp",
        "PageDown",
        "PageUp",
        "Home",
        "End",
        " ",
      ].includes(event.key) &&
      !(event.key === " " && event.target instanceof HTMLButtonElement)
    ) {
      event.preventDefault();
      return;
    }
    // A native smooth jump can pass through both spin triggers on the way.
    if (
      event.key === "End" &&
      !event.defaultPrevented &&
      canSnap(event.target)
    ) {
      event.preventDefault();
      stops.at(-1)?.scrollIntoView({ behavior: "instant", block: "end" });
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    if (
      !root.hasAttribute("data-wheel") ||
      event.defaultPrevented ||
      !canSnap(event.target)
    )
      return;
    index = origin();
    distance = event.key === "ArrowDown" ? 40 : -40;
    queueSnap();
  }
  let touch: { x: number; y: number; index: number; time: number } | null =
    null;
  function start(event: TouchEvent) {
    clearTimeout(timer);
    index = -1;
    // On touch screens native snapping tracks the finger and handles flings.
    touch = null;
    if (event.touches.length !== 1 || !canSnap(event.target)) return;
    root.removeAttribute("data-wheel");
    const finger = event.touches[0];
    touch = {
      x: finger.clientX,
      y: finger.clientY,
      index: origin(),
      time: event.timeStamp,
    };
  }
  function cancelTouch() {
    touch = null;
  }
  function end(event: TouchEvent) {
    if (!touch || event.touches.length) return;
    const { x, y, index, time } = touch;
    cancelTouch();
    const finger = event.changedTouches[0];
    const dy = y - finger.clientY;
    if (index < 0 || Math.abs(dy) < Math.max(42, Math.abs(x - finger.clientX)))
      return;
    aligned = undefined;
    const travel = Math.abs(dy) / innerHeight;
    const speed = (travel * 1000) / Math.max(event.timeStamp - time, 1);
    const steps = Math.max(1, Math.min(4, Math.round(speed * 0.4)));
    if (steps > 1) {
      // Cancel the browser's pending single-stop fling. Otherwise it can
      // pull us back a whole card after the longer glide has finished.
      window.scrollTo({ top: window.scrollY, behavior: "instant" });
    }
    if (travel < 0.5 || steps > 1) glide(index, dy, steps);
  }
  if (!matchMedia("(pointer: coarse)").matches)
    root.setAttribute("data-wheel", "");
  root.addEventListener("click", followLink);
  root.addEventListener("touchcancel", cancelTouch, { passive: true });
  window.addEventListener("resize", resize);
  window.addEventListener("keydown", arrow);
  root.addEventListener("focusin", revealFocus);
  window.addEventListener("scroll", queueSnap, { passive: true });
  window.addEventListener("wheel", wheel, { passive: true });
  root.addEventListener("touchstart", start, { passive: true });
  root.addEventListener("touchend", end, { passive: true });
  return () => {
    clearTimeout(timer);
    root.removeAttribute("data-wheel");
    root.removeEventListener("click", followLink);
    root.removeEventListener("touchcancel", cancelTouch);
    window.removeEventListener("resize", resize);
    window.removeEventListener("keydown", arrow);
    window.removeEventListener("scroll", queueSnap);
    root.removeEventListener("focusin", revealFocus);
    window.removeEventListener("wheel", wheel);
    root.removeEventListener("touchstart", start);
    root.removeEventListener("touchend", end);
  };
}
