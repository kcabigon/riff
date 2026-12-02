"use client";

import { useCallback } from "react";
import type { ClubWrapped } from "@/lib/wrapped";
import { buildSlides } from "./club-slides";
import type { SlideSound } from "./kit";
import WrappedStory from "./WrappedStory";

// A club's Wrapped: its slides in the shared story, over the club's banner,
// closing back to the club
export default function ClubWrappedStory({
  wrapped,
}: {
  wrapped: ClubWrapped;
}) {
  const clubHref = `/clubs/${wrapped.club.id}`;
  const makeSlides = useCallback(
    (sound: SlideSound, actions: { replay: () => void }) =>
      buildSlides(wrapped, sound, {
        ...actions,
        nextRiffHref: wrapped.nextRiff
          ? `/riffs/${wrapped.nextRiff.id}`
          : clubHref,
      }),
    [wrapped, clubHref]
  );
  return (
    <WrappedStory
      label={`${wrapped.club.name} ${wrapped.year} Wrapped`}
      backdrop={wrapped.club.bannerImage}
      exitHref={clubHref}
      makeSlides={makeSlides}
    />
  );
}
