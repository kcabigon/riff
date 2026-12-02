"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ChevronIcon } from "@/components/shared/icons";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import type { SlideDef, SlideSound } from "./kit";
import { FullScreenWall } from "./walls";
import { createWrappedAudio, type WrappedAudio } from "./wrapped-audio";
import "./wrapped.css";

const MUTE_KEY = "riff-wrapped-muted";

// The mute choice persists in localStorage, which can throw when a browser
// blocks site storage; then it just isn't remembered
function readMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}
function saveMuted(muted: boolean) {
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    // not remembered; fine
  }
}
// Taps in this share of the width (from the left) go back
const BACK_ZONE = 0.3;
// How far a finger has to travel sideways to count as a swipe
const SWIPE_PX = 50;
// How dark the banner sits behind a slide unless the slide says otherwise
const DEFAULT_DIM = 0.84;
const EMPTY_SLIDE: SlideDef = { key: "empty", energy: 0, content: null };

// The full-screen story every Wrapped plays in (club and personal): tap the
// right of the screen (or swipe left) to go forward, the left third (or swipe
// right) to go back; desktop also gets arrows, and the arrow keys and space
// work too. The score starts on the first tap, since browsers only allow
// sound after one.
//
// makeSlides builds the slides; keep it stable (useCallback) so they aren't
// rebuilt on every render. replay restarts the story from the first slide.
export default function WrappedStory({
  label,
  backdrop: defaultBackdrop,
  exitHref,
  makeSlides,
}: {
  label: string; // what the story is called, for screen readers
  backdrop: string | null; // the photo behind slides that don't bring their own
  exitHref: string; // where Close and Escape go
  makeSlides: (
    sound: SlideSound,
    actions: { replay: () => void }
  ) => SlideDef[];
}) {
  const router = useRouter();
  const [storedIndex, setIndex] = useState(0);
  // Bumped on replay so every slide's animations run again
  const [round, setRound] = useState(0);
  const [muted, setMuted] = useState(false);
  const audioRef = useRef<WrappedAudio | null>(null);

  useEffect(() => {
    setMuted(readMuted());
  }, []);

  const sound = useMemo<SlideSound>(
    () => ({
      countTick: (p) => audioRef.current?.countTick(p),
      land: () => audioRef.current?.land(),
    }),
    []
  );

  const replay = useCallback(() => {
    setIndex(0);
    setRound((r) => r + 1);
  }, []);

  const slides = useMemo(
    () => makeSlides(sound, { replay }),
    [makeSlides, sound, replay]
  );
  // Kept within the slides there are, in case a rebuild returns fewer; with
  // none at all the story shows an empty slide rather than crashing
  const index = Math.min(storedIndex, Math.max(0, slides.length - 1));
  const slide = slides[index] ?? EMPTY_SLIDE;
  // The default photo (a club's banner) sits behind every slide unless a
  // slide brings its own (a line over its piece's cover); with none it's black
  const backdrop =
    slide.backdrop === undefined ? defaultBackdrop : slide.backdrop;
  const dim = slide.dim ?? DEFAULT_DIM;

  // Start the score inside a tap (the only time browsers allow it)
  const ensureAudio = useCallback(() => {
    if (muted) return;
    if (audioRef.current) audioRef.current.wake();
    else audioRef.current = createWrappedAudio();
  }, [muted]);

  useEffect(() => () => audioRef.current?.dispose(), []);

  // Each slide sets the music's energy
  useEffect(() => {
    audioRef.current?.setScene(slide.energy, slide.mood);
  }, [slide]);

  const go = useCallback(
    (delta: number) => {
      ensureAudio();
      // Worked out here, not in a state updater (React may run those twice)
      const next = Math.max(0, Math.min(slides.length - 1, index + delta));
      if (next === index) return;
      audioRef.current?.slideChange();
      setIndex(next);
    },
    [ensureAudio, slides.length, index]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === " ") {
        e.preventDefault();
        go(1);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        go(-1);
      } else if (e.key === "Escape") {
        router.push(exitHref);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, router, exitHref]);

  // Tap the left third to go back, anywhere else to go forward (like
  // Instagram and Spotify stories). Controls, links and players don't count.
  const onTap = (e: React.MouseEvent<HTMLDivElement>) => {
    // A swipe also fires a click when the finger lifts; it already moved
    if (swipedRef.current) {
      swipedRef.current = false;
      return;
    }
    const target = e.target as HTMLElement;
    if (target.closest("[data-no-tap], button, a, iframe")) return;
    go(e.clientX < window.innerWidth * BACK_ZONE ? -1 : 1);
  };

  // Swipe left for the next slide, right for the one before. Mostly-vertical
  // drags are scrolling a tall slide, so they're left alone.
  const touchRef = useRef<{ x: number; y: number } | null>(null);
  const swipedRef = useRef(false);
  const onTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    touchRef.current = { x: t.clientX, y: t.clientY };
    swipedRef.current = false;
  };
  const onTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchRef.current;
    touchRef.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.5) {
      swipedRef.current = true;
      go(dx < 0 ? 1 : -1);
    }
  };

  // Arrows only where there's a mouse and room beside the slide: touch screens
  // tap and swipe, and a narrow window would have them over the text
  const hasMouse = useMediaQuery(
    "(hover: hover) and (pointer: fine) and (min-width: 700px)"
  );

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    saveMuted(next);
    if (!next && !audioRef.current) {
      audioRef.current = createWrappedAudio();
      audioRef.current?.setScene(slide.energy, slide.mood);
    } else {
      audioRef.current?.setMuted(next);
    }
  };

  // Mute and close get the arrows' frosted round treatment (.wr-glass)
  const controlStyle: React.CSSProperties = { width: 40, height: 40 };

  return (
    <div
      role="region"
      aria-roledescription="story"
      aria-label={label}
      onClick={onTap}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      style={{
        position: "fixed",
        inset: 0,
        background: "#000000",
        color: "#FFFFFF",
        overflow: "hidden",
        userSelect: "none",
        cursor: "pointer",
        zIndex: 50,
      }}
    >
      {/* Progress */}
      <div
        style={{
          position: "absolute",
          top: 12,
          left: 12,
          right: 12,
          display: "flex",
          gap: 4,
          zIndex: 2,
        }}
      >
        {slides.map((s, i) => (
          <div
            key={s.key}
            style={{
              flex: 1,
              height: 4,
              background: "rgba(255,255,255,0.3)",
              overflow: "hidden",
            }}
          >
            <div
              className="wr-progress-fill"
              style={{
                height: "100%",
                background: "#FFFFFF",
                transform: `scaleX(${i <= index ? 1 : 0})`,
              }}
            />
          </div>
        ))}
      </div>

      {/* Desktop arrows: the app's frosted round arrows, at the screen edges */}
      {hasMouse && index > 0 && (
        <StoryArrow direction="left" onClick={() => go(-1)} />
      )}
      {hasMouse && index < slides.length - 1 && (
        <StoryArrow direction="right" onClick={() => go(1)} />
      )}

      {/* The navbar's Riff lockup (logo + wordmark), top left */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          top: 28,
          left: 16,
          height: 40,
          display: "flex",
          alignItems: "center",
          gap: 8,
          zIndex: 2,
          pointerEvents: "none",
        }}
      >
        <Image
          src="/images/landing/riff_logo.svg"
          alt=""
          width={43}
          height={28}
          priority
        />
        <span
          style={{
            fontFamily: "var(--font-playfair)",
            fontSize: "24px",
            fontWeight: 900,
            fontStyle: "italic",
            color: "#FFFFFF",
            lineHeight: 1,
            // The italic f's hook hangs past the text box, and the browser
            // clips it here (the lockup sits over animated layers)
            paddingRight: 4,
          }}
        >
          Riff
        </span>
      </div>

      {/* Controls, top right */}
      <div
        data-no-tap
        style={{
          position: "absolute",
          top: 28,
          right: 12,
          display: "flex",
          gap: 12,
          zIndex: 2,
        }}
      >
        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? "Turn sound on" : "Mute"}
          aria-pressed={muted}
          className="wr-glass"
          style={controlStyle}
        >
          <SpeakerIcon muted={muted} />
        </button>
        <button
          type="button"
          onClick={() => router.push(exitHref)}
          aria-label="Close"
          className="wr-glass"
          style={controlStyle}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M3 3l10 10M13 3L3 13"
              stroke="currentColor"
              strokeWidth="2"
            />
          </svg>
        </button>
      </div>

      {/* Backdrop: keyed by the photo, so it only fades and settles when
          the photo changes; the darkness eases between slides */}
      {slide.wall ? (
        <FullScreenWall key={`${round}-wall`} images={slide.wall} />
      ) : (
        backdrop && (
          <div
            key={backdrop}
            className="wr-fade"
            aria-hidden="true"
            style={{ position: "absolute", inset: 0, overflow: "hidden" }}
          >
            <div
              className="wr-settle"
              style={{ position: "absolute", inset: 0 }}
            >
              <Image
                src={backdrop}
                alt=""
                fill
                priority
                sizes="100vw"
                style={{ objectFit: "cover" }}
              />
            </div>
          </div>
        )
      )}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          background: `rgba(0,0,0,${dim})`,
          transition: "background-color 600ms ease",
        }}
      />

      {/* Slide */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          overflowY: "auto",
          overflowX: "hidden",
          display: "flex",
          justifyContent: "center",
        }}
      >
        <div
          key={`${round}-${slide.key}`}
          aria-live="polite"
          style={{
            width: "100%",
            maxWidth: 560,
            minHeight: "100%",
            boxSizing: "border-box",
            padding: "96px 24px 56px",
            display: "flex",
            flexDirection: "column",
          }}
        >
          {/* Auto margins centre short slides; tall ones start at the top
              and scroll, instead of being clipped above the fold */}
          <div style={{ margin: "auto 0" }}>{slide.content}</div>
        </div>
      </div>
    </div>
  );
}

function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path d="M2 6.5h3l4-3.5v12l-4-3.5H2z" fill="currentColor" />
      {muted ? (
        <path
          d="M12 6.5l4 5M16 6.5l-4 5"
          stroke="currentColor"
          strokeWidth="1.8"
        />
      ) : (
        <path
          d="M12 6a4 4 0 010 6M14 4a7 7 0 010 10"
          stroke="currentColor"
          strokeWidth="1.6"
          fill="none"
        />
      )}
    </svg>
  );
}

// Same frosted glass as HorizontalScrollRow's arrows (20% white, blur, white
// chevron), one of the round overlays the design system allows over imagery;
// the look lives in .wr-glass, shared with mute and close
function StoryArrow({
  direction,
  onClick,
}: {
  direction: "left" | "right";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={direction === "left" ? "Previous slide" : "Next slide"}
      className="wr-glass"
      style={{
        position: "absolute",
        top: "50%",
        [direction]: 24,
        transform: "translateY(-50%)",
        zIndex: 2,
        width: 48,
        height: 48,
      }}
    >
      <ChevronIcon direction={direction} color="#FFFFFF" size={24} />
    </button>
  );
}
