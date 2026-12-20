import { createContext, useEffect, useState, type RefObject } from "react";

type PreviewWindow = { current?: string; mounted: string[] };
export const PreviewContext = createContext<PreviewWindow>({ mounted: [] });

export function usePreviewWindow(root: RefObject<HTMLElement | null>) {
  const [previews, setPreviews] = useState<PreviewWindow>({ mounted: [] });
  useEffect(() => {
    // Measure the natural scroll stops. GSAP moves the cards themselves
    // into a stack, so their visible bounds don't tell us which one is next.
    const stops = Array.from(root.current!.querySelectorAll("section,article"));
    const slugs = stops.map(
      (stop) => stop.querySelector<HTMLElement>("[data-media]")?.dataset.media
    );
    let settle = 0;
    let preload = 0;

    function update() {
      const center = innerHeight / 2;
      const i = stops.findIndex((stop) => {
        const { top, bottom } = stop.getBoundingClientRect();
        return top <= center && center < bottom;
      });
      const current = slugs[i];
      const nearby = [current, slugs[i - 1], slugs[i + 1]].filter(
        (slug): slug is string => !!slug
      );
      // Preserve already decoded neighbors on single steps. On a long
      // jump, give the destination a head start over speculative loads.
      setPreviews((previous) => {
        const mounted = nearby.filter(
          (slug) => slug === current || previous.mounted.includes(slug)
        );
        if (
          current === previous.current &&
          mounted.length === previous.mounted.length
        )
          return previous;
        return { current, mounted };
      });
      if (nearby.length) {
        preload = window.setTimeout(() => {
          setPreviews((previous) =>
            previous.mounted.length === nearby.length
              ? previous
              : { current, mounted: nearby }
          );
        }, 180);
      }
    }

    function schedule() {
      clearTimeout(settle);
      clearTimeout(preload);
      settle = window.setTimeout(update, 65);
    }
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      clearTimeout(settle);
      clearTimeout(preload);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [root]);
  return previews;
}
