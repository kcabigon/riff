"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import type { ClubWrapped } from "@/lib/wrapped";
import { buildSlides, type SlideSound } from "./slides";
import { createWrappedAudio, type WrappedAudio } from "./wrapped-audio";
import { renderShareCard, shareCard } from "./share-card";
import "./wrapped.css";

const MUTE_KEY = "riff-wrapped-muted";
// How dark the banner sits behind a slide unless the slide says otherwise
const DEFAULT_DIM = 0.84;

// A full-screen story: tap the lower half to go forward, the upper half to go
// back (arrow keys and space work too). The score starts on the first tap,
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

  const onTap = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest("[data-no-tap], button, a, iframe")) return;
    go(e.clientY < window.innerHeight / 2 ? -1 : 1);
  };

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
