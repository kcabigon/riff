"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ChevronIcon } from "@/components/shared/icons";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import type { ClubWrapped } from "@/lib/wrapped";
import { buildSlides, type SlideSound } from "./slides";
import { createWrappedAudio, type WrappedAudio } from "./wrapped-audio";
import { renderShareCard, shareCard } from "./share-card";
import "./wrapped.css";

const MUTE_KEY = "riff-wrapped-muted";
// Taps in this share of the width (from the left) go back
const BACK_ZONE = 0.3;
// How far a finger has to travel sideways to count as a swipe
const SWIPE_PX = 50;
// How dark the banner sits behind a slide unless the slide says otherwise
const DEFAULT_DIM = 0.84;

// A full-screen story: tap the right of the screen (or swipe left) to go
// forward, the left third (or swipe right) to go back; desktop also gets
// arrows, and the arrow keys and space work too. The score starts on the first tap,
// since browsers only allow sound after one.
export default function ClubWrappedStory({
  wrapped,
  viewerId,
}: {
  wrapped: ClubWrapped;
  viewerId: string;
}) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  // Bumped on replay so every slide's animations run again
  const [round, setRound] = useState(0);
  const [muted, setMuted] = useState(false);
  const [sharing, setSharing] = useState(false);
  const audioRef = useRef<WrappedAudio | null>(null);

  useEffect(() => {
    setMuted(window.localStorage.getItem(MUTE_KEY) === "1");
  }, []);

  const sound = useMemo<SlideSound>(
    () => ({
      countTick: (p) => audioRef.current?.countTick(p),
      land: () => audioRef.current?.land(),
    }),
    []
  );

  const clubHref = `/clubs/${wrapped.club.id}`;
  const replay = useCallback(() => {
    setIndex(0);
    setRound((r) => r + 1);
  }, []);

  const slides = useMemo(
    () =>
      buildSlides(wrapped, viewerId, sound, {
        replay,
        clubHref,
        nextRiffHref: wrapped.nextRiff
          ? `/riffs/${wrapped.nextRiff.id}`
          : clubHref,
      }),
    [wrapped, viewerId, sound, replay, clubHref]
  );
  const slide = slides[index];
  // The club banner sits behind every slide unless a slide brings its own
  // photo (a line over its piece's cover); with no banner it's plain black
  const backdrop =
    slide.backdrop === undefined ? wrapped.club.bannerImage : slide.backdrop;
  const dim = slide.dim ?? DEFAULT_DIM;

  // Start the score inside a tap (the only time browsers allow it)
  const ensureAudio = useCallback(() => {
    if (audioRef.current || muted) return;
    audioRef.current = createWrappedAudio();
  }, [muted]);

  useEffect(() => () => audioRef.current?.dispose(), []);

  // Each slide sets the music's energy
  useEffect(() => {
    audioRef.current?.setScene(slide.energy, slide.mood);
  }, [slide]);

  const go = useCallback(
    (delta: number) => {
      ensureAudio();
      setIndex((i) => {
        const next = Math.max(0, Math.min(slides.length - 1, i + delta));
        if (next !== i) audioRef.current?.slideChange();
        return next;
      });
    },
    [ensureAudio, slides.length]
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
        router.push(clubHref);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, router, clubHref]);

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

  // Arrows only where there's a mouse: touch screens tap and swipe
  const hasMouse = useMediaQuery("(hover: hover) and (pointer: fine)");

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    window.localStorage.setItem(MUTE_KEY, next ? "1" : "0");
    if (!next && !audioRef.current) {
      audioRef.current = createWrappedAudio();
      audioRef.current?.setScene(slide.energy, slide.mood);
    } else {
      audioRef.current?.setMuted(next);
    }
  };

  const onShare = async () => {
    if (!slide.share || sharing) return;
    setSharing(true);
    try {
      const blob = await renderShareCard(
        {
          ...slide.share,
          accent: slide.accent,
          backdrop: wrapped.club.bannerImage,
        },
        wrapped.club.name,
        wrapped.year
      );
      if (blob) {
        const slug = wrapped.club.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-");
        await shareCard(
          blob,
          `${slug}-${wrapped.year}-wrapped-${slide.key}.png`
        );
      }
    } finally {
      setSharing(false);
    }
  };

  const controlStyle: React.CSSProperties = {
    width: 40,
    height: 40,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "#FFFFFF",
    color: "#000000",
    border: "2px solid #000000",
    boxShadow: "2px 2px 0 0 #000000",
    cursor: "pointer",
  };

  return (
    <div
      role="region"
      aria-roledescription="story"
      aria-label={`${wrapped.club.name} ${wrapped.year} Wrapped`}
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

      {/* Controls */}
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
        {/* Share sits with the other controls so it never covers a slide */}
        {slide.share && (
          <button
            type="button"
            onClick={onShare}
            disabled={sharing}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              height: 40,
              padding: "0 16px",
              background: "#FFFFFF",
              color: "#000000",
              border: "2px solid #000000",
              boxShadow: `4px 4px 0 0 ${slide.accent}`,
              fontFamily: "var(--font-dm-sans)",
              fontWeight: 700,
              fontSize: "12px",
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              cursor: sharing ? "default" : "pointer",
              opacity: sharing ? 0.6 : 1,
            }}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
              <path
                d="M8 1v9M4 5l4-4 4 4M2 9v6h12V9"
                stroke="currentColor"
                strokeWidth="2"
                fill="none"
              />
            </svg>
            {sharing ? "Making image…" : "Share"}
          </button>
        )}
        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? "Turn sound on" : "Mute"}
          aria-pressed={muted}
          style={controlStyle}
        >
          <SpeakerIcon muted={muted} />
        </button>
        <button
          type="button"
          onClick={() => router.push(clubHref)}
          aria-label="Close"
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
      {backdrop && (
        <div
          key={backdrop}
          className="wr-fade"
          aria-hidden="true"
          style={{ position: "absolute", inset: 0, overflow: "hidden" }}
        >
          <div className="wr-settle" style={{ position: "absolute", inset: 0 }}>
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
// chevron), one of the round overlays the design system allows over imagery
function StoryArrow({
  direction,
  onClick,
}: {
  direction: "left" | "right";
  onClick: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      aria-label={direction === "left" ? "Previous slide" : "Next slide"}
      style={{
        position: "absolute",
        top: "50%",
        [direction]: 24,
        transform: "translateY(-50%)",
        zIndex: 2,
        width: 48,
        height: 48,
        borderRadius: "50%",
        padding: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: hovered
          ? "rgba(255, 255, 255, 0.4)"
          : "rgba(255, 255, 255, 0.2)",
        border: "1px solid rgba(255, 255, 255, 0.5)",
        backdropFilter: "blur(8px)",
        WebkitBackdropFilter: "blur(8px)",
        cursor: "pointer",
        transition: "background-color 0.15s ease",
      }}
    >
      <ChevronIcon direction={direction} color="#FFFFFF" size={24} />
    </button>
  );
}
