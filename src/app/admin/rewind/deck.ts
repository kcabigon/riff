import { setupFeature } from "./preview";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

// MWG 091 is a short entrance on track one, never a separate scroll stop.
// Direct links, reversing, keyboard focus and continuing to scroll skip it.
function setupWheel(
  preview: HTMLElement,
  reveal: ReturnType<typeof setupFeature>
) {
  const track = preview.parentElement!;
  const tilt = preview.querySelector("[data-tilt]")!;
  const ring = preview.querySelector("[data-ring]")!;
  const card = track.querySelector<HTMLElement>("[data-card]")!;
  const face = ring.querySelector<HTMLElement>("[data-face]")!;
  const title = card.querySelector("h3")!;
  const media = card.querySelector("[data-media]")!;
  const author = card.querySelector("[data-author]")!;
  const details = card.querySelectorAll(
    "[data-author] ~ :not(h3), [data-author] a, [data-media] b, [data-card] > span"
  );
  const originalZ = card.style.zIndex;
  const spin = gsap
    .timeline({ paused: true })
    .set(preview, { autoAlpha: 1, "--shade": 0 })
    .fromTo(
      ring,
      { rotationY: 0 },
      {
        rotationY: -360,
        duration: 3.9,
        ease: "power1.inOut",
      },
      0
    )
    .fromTo(
      tilt,
      {
        rotationX: () => (innerWidth < innerHeight ? -28 : -20),
        rotation: -15,
        scale: () => (innerWidth < innerHeight ? 0.53 : 0.81),
      },
      {
        rotationX: () => (innerWidth < innerHeight ? 32 : 17),
        rotation: 11,
        scale: 1,
        duration: 2.3,
        ease: "sine.inOut",
      },
      0
    )
    .to(
      tilt,
      { rotationX: 0, rotation: 0, duration: 1.6, ease: "power2.inOut" },
      2.3
    )
    .to(tilt, { scale: 1.22, duration: 0.52, ease: "power1.in" }, 3.38);

  // At the end of the turn the first face is square to the camera. Start the
  // actual track at those exact screen bounds and unfold it into the layout.
  const land = spin.duration();
  const expand = {
    duration: 0.82,
    ease: "power2.inOut",
    immediateRender: false,
  };
  spin
    .set(card, { zIndex: 21 }, land)
    .fromTo(
      card,
      {
        clipPath: () => {
          const tile = face.getBoundingClientRect();
          const box = card.getBoundingClientRect();
          return `inset(${tile.top - box.top}px ${box.right - tile.right}px ${box.bottom - tile.bottom}px ${tile.left - box.left}px round ${tile.width * 0.08}px)`;
        },
      },
      {
        clipPath: () =>
          "inset(0px 0px 0px 0px round " +
          getComputedStyle(card).borderRadius +
          ")",
        ...expand,
      },
      land
    )
    .fromTo(
      card,
      { opacity: 0 },
      { opacity: 1, duration: 0.09, immediateRender: false },
      land
    )
    .set(details, { opacity: 0 }, land)
    .to(details, { opacity: 1, duration: 0.21 }, land + 0.61)
    .to(preview, { "--shade": 1, duration: 0.4, ease: "power1.inOut" }, land)
    .to(preview, { autoAlpha: 0, duration: 0.14 }, land + 0.68);

  // The live text and image travel with the paper instead of stretching a bitmap.
  // On wide screens the screenshot travels right before it grows, so it
  // clears the title as the portrait cover becomes a landscape card.
  const thumbnail = face.querySelector("span")!;
  const portrait = matchMedia("(max-width: 700px) and (orientation: portrait)");
  const ease = gsap.parseEase("power2.inOut");
  for (const [element, source] of [
    [author, face.querySelector("div")!],
    [title, face.querySelector("strong")!],
    [media, thumbnail],
  ] as const) {
    const image = element === media;
    const h = image ? "right" : "left";
    const v = image ? "bottom" : "top";
    const size = image ? "width" : "height";
    spin
      .set(
        element,
        {
          transformOrigin: h + " " + v,
          x: () =>
            source.getBoundingClientRect()[h] -
            element.getBoundingClientRect()[h],
          y: () =>
            source.getBoundingClientRect()[v] -
            element.getBoundingClientRect()[v],
          scale: () =>
            source.getBoundingClientRect()[size] /
            element.getBoundingClientRect()[size],
        },
        land
      )
      .to(element, { x: 0, y: 0, ...expand }, land)
      .to(
        element,
        {
          ...expand,
          scale: 1,
          ease: (t) => ease(image && !portrait.matches ? t ** 1.55 : t),
        },
        land
      );
  }
  spin
    .set(card, { zIndex: originalZ, clearProps: "clipPath" })
    .set([author, title, media], { clearProps: "transform,transformOrigin" })
    .call(() => reveal.play());
  function skip() {
    if (!spin.isActive()) return;
    spin.progress(1, true).pause();
    const { top, bottom } = track.getBoundingClientRect();
    if (top < innerHeight * 0.12 && bottom > 0) reveal.play();
  }
  ScrollTrigger.create({
    trigger: track,
    start: "top 90%",
    end: "top -2%",
    onEnter: (self) => {
      if (
        self.isActive &&
        location.hash !== "#" + track.id &&
        !track.contains(document.activeElement)
      ) {
        reveal.stop();
        spin.invalidate().restart();
      }
    },
    onLeave: skip,
    onLeaveBack: skip,
  });
  track.addEventListener("focusin", skip);
  return { spin, cleanup: () => track.removeEventListener("focusin", skip) };
}

export function setupDecks(scope: HTMLElement) {
  const cleanup: (() => void)[] = [];
  // MWG 042. Each incoming card waits one position behind the one
  // being lifted. The parent stays in normal flow as a native snap target.
  scope.querySelectorAll<HTMLElement>("[data-card]").forEach((card, i) => {
    const track = card.parentElement!;

    const timeline = gsap.timeline({
      scrollTrigger: {
        trigger: track,
        onRefresh: () =>
          card.toggleAttribute(
            "data-tall",
            track.offsetHeight > innerHeight + 2
          ),
        start: () => "top " + track.offsetHeight + "px",
        end: "bottom top",
        scrub: true,
        invalidateOnRefresh: true,
      },
    });
    timeline
      .fromTo(
        card,
        {
          y: () =>
            track.previousElementSibling ? -track.offsetHeight * 0.945 : 0,
          force3D: true,
          scale: 0.92,
          rotation: i % 2 ? 2 : -2,
          opacity: track.previousElementSibling ? 1 : 0,
          pointerEvents: track.previousElementSibling ? "none" : "auto",
        },
        {
          y: 0,
          scale: 1,
          rotation: 0,
          pointerEvents: "auto",
          opacity: 1,
          ease: "none",
          duration: 1,
        }
      )
      .to(card, {
        yPercent: -24,
        rotation: i % 2 ? -12 : 12,
        scale: 1.04,
        ease: "power1.in",
        duration: 1,
      });
    const reveal = setupFeature(
      card.querySelector<HTMLElement>("[data-media]")!
    );
    cleanup.push(reveal.cleanup);
    const preview = track.querySelector<HTMLElement>("[data-preview]");
    const wheel = preview && setupWheel(preview, reveal);
    if (wheel) cleanup.push(wheel.cleanup);
    ScrollTrigger.create({
      trigger: track,
      start: "top 12%",
      end: "bottom top",
      onToggle: ({ isActive }) => {
        if (!isActive) reveal.stop();
        else if (!wheel?.spin.isActive()) reveal.play();
      },
    });
  });
  return () => cleanup.forEach((dispose) => dispose());
}
