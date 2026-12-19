import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

// MWG 091 is a short entrance on track one, never a separate scroll stop.
// Direct links, reversing, keyboard focus and continuing to scroll skip it.
function setupWheel(preview: HTMLElement, reveal: gsap.core.Tween) {
  const track = preview.parentElement!;
  const tilt = preview.querySelector("[data-tilt]")!;
  const ring = preview.querySelector("[data-ring]")!;
  const spin = gsap
    .timeline({ paused: true })
    .set(preview, { autoAlpha: 1 })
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
    .to(tilt, { scale: 1.82, duration: 0.8, ease: "power2.in" }, 3.3)
    .fromTo(
      preview,
      { clipPath: "inset(0 0 0% 0)" },
      { clipPath: "inset(0 0 100% 0)", duration: 0.5, ease: "power3.inOut" },
      3.75
    )
    .set(preview, { autoAlpha: 0 })
    .call(() => reveal.restart(true));
  function skip() {
    if (!spin.isActive()) return;
    spin.progress(1, true).pause();
    reveal.restart(true);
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
        reveal.pause(0);
        spin.restart();
      }
    },
    onLeave: skip,
    onLeaveBack: skip,
  });
  track.addEventListener("focusin", skip);
  return { spin, cleanup: () => track.removeEventListener("focusin", skip) };
}

// MWG 042. Each real card moves up one position per native scroll stop.
// Only the inner cards transform, keeping the articles stable snap targets.
export function setupDecks(scope: HTMLElement) {
  let cleanup: (() => void) | undefined;
  scope.querySelectorAll("[data-deck]").forEach((deck) => {
    const cards = Array.from(deck.querySelectorAll<HTMLElement>("[data-card]"));
    cards.forEach((card, index) => {
      const track = card.parentElement!;
      const timeline = gsap.timeline({
        scrollTrigger: {
          trigger: track,
          start: () => "top " + (index + 1) * track.offsetHeight + "px",
          end: "bottom top",
          scrub: true,
          invalidateOnRefresh: true,
          onRefresh: () =>
            card.toggleAttribute(
              "data-tall",
              track.offsetHeight > innerHeight + 2
            ),
        },
      });
      timeline.set(card, {
        transformOrigin: "center bottom",
        y: () => -index * track.offsetHeight,
        scale: 0.8,
        opacity: 0,
      });
      for (let pos = 0; pos <= index; pos++) {
        const depth = index - pos;
        const front = cards[pos];
        const scale = 1 - depth * 0.045;
        // Keep the bottom edges distinct even on short landscape viewports.
        const room = () =>
          front.parentElement!.offsetHeight -
          front.offsetTop -
          front.offsetHeight -
          12;
        const layers = () =>
          Math.min(cards.length - pos - 1, Math.max(1, Math.floor(room() / 8)));
        timeline.to(card, {
          y: () => {
            if (!depth) return 0;
            const gap = gsap.utils.clamp(0, 15, room() / layers());
            return (
              -depth * track.offsetHeight +
              (front.offsetHeight - card.offsetHeight) / 2 +
              Math.min(depth, layers()) * gap
            );
          },
          scaleX: scale,
          scaleY: () => (scale * front.offsetHeight) / card.offsetHeight,
          opacity: () => (depth <= layers() ? 1 : 0),
          pointerEvents: depth ? "none" : "auto",
          duration: 1,
          ease: "none",
        });
      }
      timeline.to(card, {
        yPercent: -24,
        rotation: index % 2 ? -12 : 12,
        scale: 1.04,
        ease: "power1.in",
        duration: 1,
      });
      const reveal = gsap.fromTo(
        card.querySelector("[data-after]"),
        {
          clipPath: "inset(0 100% 0 0)",
        },
        {
          clipPath: "inset(0 0% 0 0)",
          ease: "power2.inOut",
          delay: 0.5,
          duration: 0.55,
          paused: true,
        }
      );
      const preview = track.querySelector<HTMLElement>("[data-preview]");
      const wheel = preview && setupWheel(preview, reveal);
      if (wheel) cleanup = wheel.cleanup;
      ScrollTrigger.create({
        trigger: track,
        start: "top 10%",
        onEnter: () => {
          if (!wheel?.spin.isActive()) reveal.restart(true);
        },
        onLeaveBack: () => reveal.reverse(),
      });
    });
  });
  return cleanup;
}
