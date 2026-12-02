"use client";

// The shared kit every Wrapped is built from (club and personal): the palette,
// the slide's type and pieces (label, big figure, captions, count-ups, people,
// quotes, ranked rows), the length bars and the closing buttons. Slides that
// several Wrappeds show live in shared-slides.tsx; each Wrapped's own slides
// and order live in its own file (club-slides.tsx).

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import Image from "next/image";
import Avatar from "@/components/shared/Avatar";
import Tagline from "@/components/Tagline";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import type { WrappedPerson, WrappedPiece } from "@/lib/wrapped";
import type { WrappedMood } from "./wrapped-audio";
import { avatarUserOf, delay } from "./walls";

// Every slide sits on its story's backdrop, darkened (a club's banner, or
// plain black with none), unless the slide brings its own photo. Each slide
// has one palette accent: its label, its highlights and its card shadows.
export const ACCENTS = {
  green: "#00FF66",
  cyan: "#01EFFC",
  yellow: "#EECF01",
  orange: "#FF6B35",
  pink: "#C01582",
  purple: "#955CB5",
} as const;

// Pink and purple are too dark to read as text on black, so text that would
// be in the accent stays white on those slides
export const DARK_ACCENTS = new Set<string>([ACCENTS.pink, ACCENTS.purple]);
export const inkOn = (accent: string) =>
  DARK_ACCENTS.has(accent) ? "#FFFFFF" : "#000000";
export const accentText = (accent: string) =>
  DARK_ACCENTS.has(accent) ? "#FFFFFF" : accent;

export interface SlideDef {
  key: string;
  energy: number; // how busy the music is, 0–1
  mood?: WrappedMood;
  // Photo behind the slide (defaults to the club banner) and how dark it is
  backdrop?: string | null;
  // Or a full-screen wall of swapping images in its place
  wall?: string[];
  dim?: number;
  content: ReactNode;
}

// Audio hooks the slides call (count-ups climb and land)
export interface SlideSound {
  countTick: (progress: number) => void;
  land: () => void;
}

// ── Shared pieces ───────────────────────────────────────────────────────────
export const fmt = (n: number) => n.toLocaleString("en-US");
export const plural = (n: number, one: string, many = `${one}s`) =>
  `${fmt(n)} ${n === 1 ? one : many}`;

export const WHITE = "#FFFFFF";
export const MUTED = "rgba(255,255,255,0.72)";
export const RULE = "rgba(255,255,255,0.2)";

// The slide's label: the app's highlighter tag (as on "CURRENT RIFF")
export function Tag({
  text,
  accent,
  d = 0,
  gap = 16,
}: {
  text: string;
  accent: string;
  d?: number;
  gap?: number; // space below the tag
}) {
  return (
    <div className="wr-rise" style={{ ...delay(d), marginBottom: gap }}>
      <Tagline
        text={text.toUpperCase()}
        color={accent}
        textColor={inkOn(accent)}
        width="fit"
        fontSize={16}
        fontWeight={700}
        align="left"
        heightPadding={9}
      />
    </div>
  );
}

// A name under its face on the Who read whom slide. Longer names get smaller
// (sized by the longer of the pair, so both match) to leave the arrow room.
export function PairName({
  children,
  d,
  longest,
}: {
  children: ReactNode;
  d: number;
  longest: number;
}) {
  const vw = Math.min(8, 56 / Math.max(1, longest)).toFixed(2);
  return (
    <div
      className="wr-rise"
      style={{
        ...delay(d),
        justifySelf: "center",
        textAlign: "center",
        fontFamily: "var(--font-dm-serif-text)",
        fontSize: `clamp(22px, ${vw}vw, 48px)`,
        lineHeight: 1,
        overflowWrap: "anywhere",
      }}
    >
      {children}
    </div>
  );
}

export function Big({
  children,
  d = 150,
  size = "hero",
  color = WHITE,
}: {
  children: ReactNode;
  d?: number;
  size?: "hero" | "large";
  color?: string;
}) {
  return (
    <h1
      className="wr-rise"
      style={{
        ...delay(d),
        fontFamily: "var(--font-dm-serif-text)",
        fontWeight: 400,
        fontSize:
          size === "hero"
            ? "clamp(56px, 16vw, 96px)"
            : "clamp(40px, 11vw, 64px)",
        lineHeight: 1,
        margin: 0,
        color,
        overflowWrap: "anywhere",
      }}
    >
      {children}
    </h1>
  );
}

export function Caption({
  children,
  d = 300,
}: {
  children: ReactNode;
  d?: number;
}) {
  return (
    <p
      className="wr-rise"
      style={{
        ...delay(d),
        fontFamily: "var(--font-dm-sans)",
        fontWeight: 300,
        fontSize: "20px",
        lineHeight: 1.4,
        margin: "16px 0 0",
        color: MUTED,
      }}
    >
      {children}
    </p>
  );
}

export function Small({
  children,
  bold,
  color,
}: {
  children: ReactNode;
  bold?: boolean;
  color?: string;
}) {
  return (
    <span
      style={{
        fontFamily: "var(--font-dm-sans)",
        fontWeight: bold ? 700 : 300,
        fontSize: "12px",
        lineHeight: 1.4,
        color,
      }}
    >
      {children}
    </span>
  );
}

// Counts up from zero when its slide appears, ticking the music as it climbs
export function CountUp({
  value,
  sound,
  duration = 1600,
  delayMs = 350,
  format = fmt,
}: {
  value: number;
  sound: SlideSound;
  duration?: number;
  delayMs?: number;
  format?: (n: number) => string;
}) {
  const [shown, setShown] = useState(0);
  const soundRef = useRef(sound);
  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);

  useEffect(() => {
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reduced || value === 0) {
      setShown(value);
      return;
    }
    let frame = 0;
    let start = 0;
    const timer = window.setTimeout(() => {
      const step = (t: number) => {
        if (!start) start = t;
        const p = Math.min(1, (t - start) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        setShown(Math.round(value * eased));
        soundRef.current.countTick(eased);
        if (p < 1) frame = requestAnimationFrame(step);
        else soundRef.current.land();
      };
      frame = requestAnimationFrame(step);
    }, delayMs);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [value, duration, delayMs]);

  return (
    <span style={{ fontVariantNumeric: "tabular-nums" }}>{format(shown)}</span>
  );
}

export function PersonAvatar({
  person,
  size,
  ring,
}: {
  person: WrappedPerson;
  size: 24 | 32 | 40 | 48 | 56 | 64 | 120;
  ring?: string;
}) {
  return (
    <Avatar
      user={avatarUserOf(person)}
      size={size}
      borderColor={ring ?? WHITE}
    />
  );
}

// The big portrait on the people slides: 120px, or 64px on narrow phones so
// the name beside it (or two of them, on Who read whom) still fits
export function HeroAvatar({
  person,
  ring,
}: {
  person: WrappedPerson;
  ring: string;
}) {
  const narrow = useMediaQuery("(max-width: 420px)");
  return <PersonAvatar person={person} size={narrow ? 64 : 120} ring={ring} />;
}

export function PersonChip({ person }: { person: WrappedPerson }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
      <PersonAvatar person={person} size={32} />
      <span
        style={{
          fontFamily: "var(--font-dm-sans)",
          fontWeight: 700,
          fontSize: "16px",
        }}
      >
        {person.name}
      </span>
    </span>
  );
}

// The people slides' lead: a big portrait, the name, and their figure in the
// slide's accent
export function HeroPerson({
  person,
  accent,
  figure,
}: {
  person: WrappedPerson;
  accent: string;
  figure: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 20,
      }}
    >
      <div className="wr-pop" style={delay(150)}>
        <HeroAvatar person={person} ring={accent} />
      </div>
      <div style={{ flex: "1 1 160px", minWidth: 0 }}>
        <Big size="large">{person.name}</Big>
        <p
          className="wr-rise"
          style={{
            ...delay(300),
            margin: "8px 0 0",
            fontFamily: "var(--font-dm-sans)",
            fontWeight: 700,
            fontSize: "28px",
            color: accentText(accent),
          }}
        >
          {figure}
        </p>
      </div>
    </div>
  );
}

// Something someone wrote, quoted: an accent rule down the left, the words
// in serif, and who or where it's from underneath
export function Quote({
  text,
  accent,
  d,
  style,
  children,
}: {
  text: string;
  accent: string;
  d: number;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <div
      className="wr-rise"
      style={{
        ...delay(d),
        paddingLeft: 16,
        borderLeft: `2px solid ${accent}`,
        ...style,
      }}
    >
      <p
        style={{
          margin: 0,
          fontFamily: "var(--font-dm-serif-text)",
          fontSize: "20px",
          lineHeight: 1.4,
        }}
      >
        “{text}”
      </p>
      <div style={{ marginTop: 6 }}>
        <Small color={MUTED}>{children}</Small>
      </div>
    </div>
  );
}

// Count-ups run one after another so their climbing sounds never overlap:
// each starts a beat after the one before it lands
export const COUNT_GAP_MS = 200;
export const DEFAULT_COUNT_MS = 1600;
export function inSequence<T extends object>(
  figures: (T & { ms?: number })[],
  firstAt: number
) {
  let at = firstAt;
  return figures.map((figure) => {
    const ms = figure.ms ?? DEFAULT_COUNT_MS;
    const timed = { ...figure, at, ms };
    at += ms + COUNT_GAP_MS;
    return timed;
  });
}

// A ranked line under a #1: number, avatar, name and the figure
export function RankRow({
  rank,
  person,
  figure,
  d,
}: {
  rank: number;
  person: WrappedPerson;
  figure: string;
  d: number;
}) {
  return (
    <li
      className="wr-rise"
      style={{
        ...delay(d),
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "12px 0",
        borderTop: `1px solid ${RULE}`,
      }}
    >
      <span
        style={{
          width: 24,
          flexShrink: 0,
          fontFamily: "var(--font-dm-serif-text)",
          fontSize: "24px",
          lineHeight: 1,
        }}
      >
        {rank}
      </span>
      <PersonAvatar person={person} size={32} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <Small bold>{person.name}</Small>
      </div>
      <Small color={MUTED}>{figure}</Small>
    </li>
  );
}

// A labelled block on the dark slide (no card): small bold label, then its
// content in a row, divided from the next by a hairline
export function Section({
  label,
  d,
  children,
}: {
  label: string;
  d: number;
  children: ReactNode;
}) {
  return (
    <div
      className="wr-rise"
      style={{
        ...delay(d),
        padding: "20px 0",
        borderTop: `1px solid ${RULE}`,
      }}
    >
      <Small bold color={MUTED}>
        {label.toUpperCase()}
      </Small>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 16,
          marginTop: 12,
        }}
      >
        {children}
      </div>
    </div>
  );
}

// A small stable number per word, for mixing the cloud's order
export function wordHash(word: string): number {
  let h = 7;
  for (let i = 0; i < word.length; i++)
    h = (h * 31 + word.charCodeAt(i)) % 9973;
  return h;
}

export function listNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

// How late a piece came in: minutes, then hours, then days
export function lateLabel(minutes: number): string {
  if (minutes < 60) return plural(Math.max(1, minutes), "minute");
  if (minutes < 48 * 60) return plural(Math.floor(minutes / 60), "hour");
  return plural(Math.floor(minutes / (24 * 60)), "day");
}

// The longest pieces as bars cut from their own covers, each as long as its
// word count (relative to the longest), wiping in one after another; the
// title and writer sit under each bar so a short bar never cuts them off
export function LengthBars({
  pieces,
  person,
  accent,
}: {
  pieces: WrappedPiece[];
  person: (id: string) => WrappedPerson;
  accent: string;
}) {
  const longest = Math.max(...pieces.map((p) => p.wordCount), 1);
  return (
    <div
      style={{
        marginTop: 32,
        display: "flex",
        flexDirection: "column",
        gap: 24,
      }}
    >
      {pieces.map((p, i) => {
        const writer = person(p.authorId);
        return (
          <div key={p.id}>
            <div
              className="wr-grow"
              style={
                {
                  "--d": `${300 + i * 250}ms`,
                  position: "relative",
                  width: `${Math.max(38, (p.wordCount / longest) * 100)}%`,
                  height: i === 0 ? 120 : 96,
                  border: "2px solid #000000",
                  boxShadow: `6px 6px 0 0 ${accent}`,
                  background: "#808080",
                  overflow: "hidden",
                } as CSSProperties
              }
            >
              {p.coverImage && (
                <Image
                  src={p.coverImage}
                  alt=""
                  fill
                  sizes="560px"
                  style={{ objectFit: "cover" }}
                />
              )}
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: "rgba(0,0,0,0.5)",
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "0 16px",
                }}
              >
                <span
                  style={{
                    fontFamily: "var(--font-dm-serif-text)",
                    fontSize: i === 0 ? "24px" : "20px",
                    lineHeight: 1,
                    color: accentText(accent),
                    flexShrink: 0,
                  }}
                >
                  {i + 1}
                </span>
              </div>
            </div>
            <div
              className="wr-rise"
              style={{
                ...delay(600 + i * 250),
                marginTop: 12,
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <PersonAvatar person={writer} size={32} />
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontFamily: "var(--font-dm-serif-text)",
                    fontSize: i === 0 ? "20px" : "16px",
                    lineHeight: 1.2,
                  }}
                >
                  {p.title}
                </div>
                <Small bold>{writer.name}</Small>{" "}
                <Small color={MUTED}>
                  · {plural(p.wordCount, "word")} · {p.readMinutes} min read
                </Small>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function CloseLinks({
  nextRiffHref,
  nextLabel,
  replay,
}: {
  nextRiffHref: string;
  nextLabel: string;
  replay: () => void;
}) {
  const base: CSSProperties = {
    display: "inline-block",
    border: "2px solid #000000",
    padding: "12px 48px",
    fontFamily: "var(--font-dm-sans)",
    fontSize: "16px",
    fontWeight: 300,
    color: "#000000",
    textDecoration: "none",
    cursor: "pointer",
  };
  return (
    <>
      <a
        href={nextRiffHref}
        style={{
          ...base,
          background: ACCENTS.green,
          boxShadow: `8px 8px 0 0 ${WHITE}`,
        }}
      >
        {nextLabel}
      </a>
      <button
        type="button"
        onClick={replay}
        style={{
          ...base,
          background: WHITE,
          boxShadow: `8px 8px 0 0 ${ACCENTS.cyan}`,
        }}
      >
        Replay
      </button>
    </>
  );
}
