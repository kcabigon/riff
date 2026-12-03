"use client";

import { useCallback } from "react";
import type { PersonalWrapped } from "@/lib/wrapped";
import type { SlideSound } from "./kit";
import { buildPersonalSlides } from "./personal-slides";
import WrappedStory from "./WrappedStory";

// Someone's own Wrapped: their slides in the shared story, over the cover of
// their latest piece, closing to Home
export default function PersonalWrappedStory({
  wrapped,
}: {
  wrapped: PersonalWrapped;
}) {
  const makeSlides = useCallback(
    (sound: SlideSound, actions: { replay: () => void }) =>
      buildPersonalSlides(wrapped, sound, {
        ...actions,
        profileHref: `/profile/${wrapped.me.id}`,
      }),
    [wrapped]
  );
  const backdrop =
    [...wrapped.pieces].reverse().find((p) => p.coverImage)?.coverImage ?? null;
  return (
    <WrappedStory
      label={`${wrapped.me.name}'s ${wrapped.year} Wrapped`}
      backdrop={backdrop}
      exitHref="/home"
      makeSlides={makeSlides}
    />
  );
}
