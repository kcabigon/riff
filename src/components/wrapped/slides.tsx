"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from "react";
import Image from "next/image";
import Avatar from "@/components/shared/Avatar";
import AvatarStack from "@/components/shared/AvatarStack";
import RiffMark from "@/components/shared/RiffMark";
import Tagline from "@/components/Tagline";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import type { ClubWrapped, WrappedPerson, WrappedPiece } from "@/lib/wrapped";
import { getRiffDisplayTitle } from "@/lib/riff-utils";
import type { WrappedMood } from "./wrapped-audio";
import { FittedPassage } from "./passage";
import { renderCardImage, saveImage } from "./save-image";
import {
  avatarUserOf,
  CoverFan,
  delay,
  ImageMosaic,
  LibraryWall,
  RiffReel,
  WrappedPieceCard,
  WrappedRiffCard,
} from "./walls";

// Every slide sits on the club's banner, darkened, so each club's Wrapped
// looks like its own. Each slide has one palette accent: its label, its
// highlights and its card shadows.
const ACCENTS = {
  green: "#00FF66",
  cyan: "#01EFFC",
  yellow: "#EECF01",
  orange: "#FF6B35",
  pink: "#C01582",
  purple: "#955CB5",
} as const;

// Pink and purple are too dark to read as text on black, so text that would
// be in the accent stays white on those slides
const DARK_ACCENTS = new Set<string>([ACCENTS.pink, ACCENTS.purple]);
const inkOn = (accent: string) =>
  DARK_ACCENTS.has(accent) ? "#FFFFFF" : "#000000";
const accentText = (accent: string) =>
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
const fmt = (n: number) => n.toLocaleString("en-US");
const plural = (n: number, one: string, many = `${one}s`) =>
  `${fmt(n)} ${n === 1 ? one : many}`;

const WHITE = "#FFFFFF";
const MUTED = "rgba(255,255,255,0.72)";
const RULE = "rgba(255,255,255,0.2)";

// The slide's label: the app's highlighter tag (as on "CURRENT RIFF")
function Tag({
  text,
  accent,
  d = 0,
}: {
  text: string;
  accent: string;
  d?: number;
}) {
  return (
    <div className="wr-rise" style={{ ...delay(d), marginBottom: 16 }}>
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
function PairName({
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

function Big({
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

function Caption({ children, d = 300 }: { children: ReactNode; d?: number }) {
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

function Small({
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
function CountUp({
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

function PersonAvatar({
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
function HeroAvatar({ person, ring }: { person: WrappedPerson; ring: string }) {
  const narrow = useMediaQuery("(max-width: 420px)");
  return <PersonAvatar person={person} size={narrow ? 64 : 120} ring={ring} />;
}

function PersonChip({ person }: { person: WrappedPerson }) {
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
function HeroPerson({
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
function Quote({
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
const COUNT_GAP_MS = 200;
const DEFAULT_COUNT_MS = 1600;
function inSequence<T extends object>(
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
function RankRow({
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
function Section({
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
function wordHash(word: string): number {
  let h = 7;
  for (let i = 0; i < word.length; i++)
    h = (h * 31 + word.charCodeAt(i)) % 9973;
  return h;
}

function listNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

// How late a piece came in: minutes, then hours, then days
function lateLabel(minutes: number): string {
  if (minutes < 60) return plural(Math.max(1, minutes), "minute");
  if (minutes < 48 * 60) return plural(Math.floor(minutes / 60), "hour");
  return plural(Math.floor(minutes / (24 * 60)), "day");
}

// ── The slides ──────────────────────────────────────────────────────────────
export function buildSlides(
  w: ClubWrapped,
  sound: SlideSound,
  actions: { replay: () => void; nextRiffHref: string }
): SlideDef[] {
  const person = (id: string) => w.people[id];
  const name = (id: string) => person(id)?.name ?? "Someone";
  const piecesBy = (id: string) => w.pieces.filter((p) => p.authorId === id);
  const pieceById = new Map(w.pieces.map((p) => [p.id, p]));
  const memberUsers = w.members.map(avatarUserOf);
  const slides: SlideDef[] = [];

  // The story follows the life of a riff: the prompts, the writing, the
  // deadline, the reading, the responses, then what stuck. Keep new slides in
  // the stage they belong to.

  // 1. Intro: the banner, barely dimmed
  slides.push({
    key: "intro",
    // The club's images tiled edge to edge (the banner if there are few)
    wall: w.images.length >= 8 ? w.images : undefined,
    energy: 0.1,
    mood: "quiet",
    dim: 0.62,
    content: (
      <>
        <Tag text={`${w.year} Wrapped`} accent={ACCENTS.green} />
        <Big>{w.club.name}</Big>
        <div className="wr-rise" style={{ ...delay(550), marginTop: 32 }}>
          <AvatarStack users={memberUsers} size={40} borderColor={WHITE} />
        </div>
        <p
          className="wr-fade"
          style={{
            ...delay(1000),
            marginTop: 48,
            fontFamily: "var(--font-dm-sans)",
            fontWeight: 700,
            fontSize: "12px",
            letterSpacing: "0.08em",
            textTransform: "uppercase",
          }}
        >
          <span className="wr-blink">Tap to begin · Sound on</span>
        </p>
      </>
    ),
  });

  // 2. The writers, each with what they wrote
  slides.push({
    key: "members",
    energy: 0.35,
    content: (
      <>
        <Tag text="The writers" accent={ACCENTS.yellow} />
        <Big>{plural(w.members.length, "writer")}</Big>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(104px, 1fr))",
            gap: 24,
            marginTop: 40,
          }}
        >
          {w.members.map((m, i) => {
            const theirs = piecesBy(m.id);
            return (
              <div
                key={m.id}
                className="wr-pop"
                style={{
                  ...delay(400 + i * 90),
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 8,
                  textAlign: "center",
                }}
              >
                <PersonAvatar person={m} size={64} ring={ACCENTS.yellow} />
                <span
                  style={{
                    fontFamily: "var(--font-dm-sans)",
                    fontWeight: 700,
                    fontSize: "16px",
                  }}
                >
                  {m.name}
                </span>
                <Small color={MUTED}>
                  {theirs.length > 0
                    ? plural(theirs.length, "piece")
                    : "Reading along"}
                </Small>
              </div>
            );
          })}
        </div>
      </>
    ),
  });

  // 3. The year's riffs, as their reveal cards
  slides.push({
    key: "riffs",
    energy: 0.45,
    content: (
      <>
        <Tag text="The riffs" accent={ACCENTS.cyan} />
        <Big>{plural(w.totals.riffs, "riff")}</Big>
        <RiffReel riffs={w.riffs} accent={ACCENTS.cyan} />
      </>
    ),
  });

  // 4. The library
  slides.push({
    key: "library",
    energy: 0.6,
    content: (
      <>
        <Tag text="The library" accent={ACCENTS.green} />
        <Big>{plural(w.totals.pieces, "piece")}</Big>
        <LibraryWall pieces={w.pieces} person={person} />
      </>
    ),
  });

  // 5. Words written, opening the writing half (comments get their own
  // slide once the reading starts)
  slides.push({
    key: "words",
    energy: 0.85,
    content: (
      <>
        <Tag text="By the numbers" accent={ACCENTS.yellow} />
        <Big color={accentText(ACCENTS.yellow)} d={150}>
          <CountUp value={w.totals.words} sound={sound} />
        </Big>
        <Caption d={300}>words written</Caption>
      </>
    ),
  });

  // 6. The words you all used most: right after the word count, the words
  // themselves. The top one big, the rest as a cloud sized by use.
  if (w.topWords.length >= 5) {
    const [lead, ...ranked] = w.topWords;
    // Mixed (the same way every time) so big and small words share lines,
    // like a cloud rather than a ranked list
    const cloud = [...ranked].sort(
      (a, b) => wordHash(a.word) - wordHash(b.word)
    );
    const most = ranked[0]?.count ?? 1;
    const least = ranked[ranked.length - 1]?.count ?? 1;
    slides.push({
      key: "top-words",
      energy: 0.7,
      content: (
        <>
          <Tag text="Most used words" accent={ACCENTS.pink} />
          <Big>{lead.word}</Big>
          <Caption d={250}>came up {plural(lead.count, "time")}.</Caption>
          <div
            style={{
              marginTop: 32,
              display: "flex",
              flexWrap: "wrap",
              alignItems: "baseline",
              gap: "4px 18px",
            }}
          >
            {cloud.map((entry, i) => {
              // 16px for the least used up to 40px for the most
              const weight =
                most === least ? 1 : (entry.count - least) / (most - least);
              return (
                <span
                  key={entry.word}
                  className="wr-pop"
                  title={plural(entry.count, "time")}
                  style={{
                    ...delay(500 + ((i * 7) % cloud.length) * 60),
                    fontFamily: "var(--font-dm-serif-text)",
                    fontSize: `${Math.round(16 + weight * 24)}px`,
                    lineHeight: 1.2,
                    color: `rgba(255,255,255,${0.55 + weight * 0.45})`,
                  }}
                >
                  {entry.word}
                </span>
              );
            })}
          </div>
        </>
      ),
    });
  }

  // 7. Who wrote the most: their face, their covers
  const topWords = w.mostWords[0];
  if (topWords) {
    const top = person(topWords.personId);
    const theirs = [...piecesBy(top.id)].sort(
      (a, b) => b.wordCount - a.wordCount
    );
    slides.push({
      key: "most-words",
      energy: 0.7,
      content: (
        <>
          <Tag text="Most words" accent={ACCENTS.cyan} />
          <HeroPerson
            person={top}
            accent={ACCENTS.cyan}
            figure={plural(topWords.count, "word")}
          />
          <Caption d={400}>across {plural(theirs.length, "piece")}.</Caption>
          <CoverFan pieces={theirs} author={top} />
          <ol style={{ listStyle: "none", padding: 0, margin: "32px 0 0" }}>
            {w.mostWords.slice(1).map((entry, i) => (
              <RankRow
                key={entry.personId}
                rank={i + 2}
                person={person(entry.personId)}
                figure={plural(entry.count, "word")}
                d={1000 + i * 150}
              />
            ))}
          </ol>
        </>
      ),
    });
  }

  // 8. Longest pieces: each one a bar cut from its own cover, as long as its
  // word count
  if (w.longestPieces.length > 0) {
    slides.push({
      key: "longest",
      energy: 0.5,
      content: (
        <>
          <Tag text="The long reads" accent={ACCENTS.orange} />
          <Big size="large">Longest pieces</Big>
          <LengthBars
            pieces={w.longestPieces}
            person={person}
            accent={ACCENTS.orange}
          />
        </>
      ),
    });
  }

  // 9. Images: every one
  if (w.images.length >= 4) {
    slides.push({
      key: "images",
      energy: 0.9,
      dim: 0.9,
      content: (
        <>
          <Tag text="The images" accent={ACCENTS.pink} />
          <Big>{plural(w.totals.images, "image")}</Big>
          <ImageMosaic images={w.images} />
        </>
      ),
    });
  }

  // 10. Soundtrack: the music steps back so the tracks can play
  if (w.soundtrack.length > 0) {
    slides.push({
      key: "soundtrack",
      energy: 0.2,
      mood: "duck",
      content: (
        <>
          <Tag text="The soundtrack" accent={ACCENTS.green} />
          <Big size="large">The songs in the club&apos;s pieces</Big>
          <div
            data-no-tap
            style={{
              marginTop: 32,
              display: "flex",
              flexDirection: "column",
              gap: 16,
            }}
          >
            {w.soundtrack.slice(0, 5).map((track, i) => (
              <div
                key={track.embedUrl}
                className="wr-rise"
                style={delay(300 + i * 120)}
              >
                <iframe
                  src={track.embedUrl}
                  title={`Song from ${track.pieceTitle}`}
                  width="100%"
                  height="80"
                  loading="lazy"
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  style={{ border: 0, display: "block" }}
                />
                <Small color={MUTED}>
                  {name(track.authorId)}, in <em>{track.pieceTitle}</em>
                </Small>
              </div>
            ))}
          </div>
        </>
      ),
    });
  }

  // 11. Better late than never: who turned pieces in after the deadline,
  // and the latest of those pieces
  if (w.late.people.length > 0) {
    const [first, ...others] = w.late.people;
    const procrastinator = person(first.personId);
    slides.push({
      key: "late",
      energy: 0.6,
      content: (
        <>
          <Tag text="Better late than never" accent={ACCENTS.green} />
          <HeroPerson
            person={procrastinator}
            accent={ACCENTS.green}
            figure={plural(first.count, "late piece")}
          />
          <ol style={{ listStyle: "none", padding: 0, margin: "32px 0 0" }}>
            {w.late.pieces.map((late, i) => {
              const piece = pieceById.get(late.pieceId);
              if (!piece) return null;
              return (
                <li
                  key={late.pieceId}
                  className="wr-rise"
                  style={{
                    ...delay(600 + i * 200),
                    display: "flex",
                    alignItems: "center",
                    gap: 16,
                    padding: "12px 0",
                    borderTop: `1px solid ${RULE}`,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontFamily: "var(--font-dm-serif-text)",
                        fontSize: "20px",
                        lineHeight: 1.2,
                      }}
                    >
                      {piece.title}
                    </div>
                    <Small bold>{name(late.personId)}</Small>{" "}
                    <Small color={MUTED}>
                      · {lateLabel(late.minutesLate)} after the deadline
                    </Small>
                  </div>
                </li>
              );
            })}
          </ol>
          {others.length > 0 && (
            <Caption d={1400}>
              Also turned pieces in late:{" "}
              {listNames(others.map((o) => `${name(o.personId)} (${o.count})`))}
              .
            </Caption>
          )}
        </>
      ),
    });
  }

  // 12. Reading
  if (w.totals.reads > 0) {
    const pct = Math.round(w.reading.rate * 100);
    slides.push({
      key: "reading",
      energy: 0.7,
      content: (
        <>
          <Tag text="Reading" accent={ACCENTS.purple} />
          <Big>
            <CountUp
              value={pct}
              sound={sound}
              duration={1200}
              format={(n) => `${n}%`}
            />
          </Big>
          <Caption d={250}>
            As a club, you all read that much of each other&apos;s pieces.
          </Caption>
          {/* A hard-edged bar that fills to the figure */}
          <div
            className="wr-rise"
            style={{
              ...delay(400),
              marginTop: 32,
              height: 24,
              border: `2px solid ${WHITE}`,
              position: "relative",
            }}
          >
            <div
              className="wr-fill"
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: 0,
                right: `${100 - pct}%`,
                background: ACCENTS.purple,
              }}
            />
          </div>
          {w.reading.readEverything.length > 0 && (
            <Section label="Read every single piece" d={1700}>
              {w.reading.readEverything.map((id) => (
                <PersonChip key={id} person={person(id)} />
              ))}
            </Section>
          )}
        </>
      ),
    });
  }

  // 13. Comments and reactions, opening the responses
  slides.push({
    key: "responses",
    energy: 0.85,
    content: (
      <>
        <Tag text="By the numbers" accent={ACCENTS.yellow} />
        <Big color={accentText(ACCENTS.yellow)} d={150}>
          <CountUp
            value={w.totals.comments + w.totals.reactions}
            sound={sound}
          />
        </Big>
        <Caption d={300}>comments and reactions</Caption>
      </>
    ),
  });

  // 14. Most comments dropped: one slide each for the top three, with a few
  // of their actual comments
  const COMMENT_TAGS = [
    "Most comments dropped",
    "2nd most comments dropped",
    "3rd most comments dropped",
  ];
  w.mostComments.forEach((entry, rank) => {
    const commenter = person(entry.personId);
    slides.push({
      key: `most-comments-${rank}`,
      energy: 0.75 - rank * 0.1,
      content: (
        <>
          <Tag text={COMMENT_TAGS[rank]} accent={ACCENTS.green} />
          <HeroPerson
            person={commenter}
            accent={ACCENTS.green}
            figure={plural(entry.count, "comment")}
          />
          {entry.samples.length > 0 && (
            <div
              style={{
                marginTop: 32,
                display: "flex",
                flexDirection: "column",
                gap: 20,
              }}
            >
              {entry.samples.map((sample, i) => (
                <Quote
                  key={sample.text}
                  text={sample.text}
                  accent={ACCENTS.green}
                  d={600 + i * 250}
                >
                  on {name(sample.pieceAuthorId)}&apos;s{" "}
                  <em>{sample.pieceTitle}</em>
                </Quote>
              ))}
            </div>
          )}
        </>
      ),
    });
  });

  // 15. Most discussed: the covers, the faces of everyone who responded, and
  // the comment that started the biggest conversation
  if (w.mostDiscussed.length > 0) {
    const [first, ...rest] = w.mostDiscussed;
    const responders = (ids: string[]) =>
      ids.map((id) => avatarUserOf(person(id)));
    const counts = (p: (typeof w.mostDiscussed)[0]) =>
      [
        p.comments ? plural(p.comments, "comment") : "",
        p.reactions ? plural(p.reactions, "reaction") : "",
      ]
        .filter(Boolean)
        .join(" · ");
    slides.push({
      key: "discussed",
      energy: 0.75,
      content: (
        <>
          <Tag text="Most discussed" accent={ACCENTS.pink} />
          <Big size="large">Talk of the club</Big>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 24,
              alignItems: "flex-end",
              marginTop: 32,
            }}
          >
            <div
              className="wr-drop"
              style={
                {
                  ...delay(300),
                  "--shadow": ACCENTS.pink,
                  width: "min(200px, 40%)",
                  minWidth: 140,
                  flexShrink: 0,
                  boxShadow: `8px 8px 0 0 ${ACCENTS.pink}`,
                } as CSSProperties
              }
            >
              <WrappedPieceCard
                piece={first}
                author={person(first.authorId)}
                size="medium"
              />
            </div>
            <div
              className="wr-rise"
              style={{ ...delay(650), flex: "1 1 160px", minWidth: 0 }}
            >
              <div
                style={{
                  fontFamily: "var(--font-dm-sans)",
                  fontWeight: 700,
                  fontSize: "28px",
                  lineHeight: 1.1,
                }}
              >
                {plural(first.responderIds.length, "person", "people")}
              </div>
              <Small color={MUTED}>responded · {counts(first)}</Small>
              <div style={{ marginTop: 12 }}>
                {/* Wraps to a second row on phones, where the column
                    beside the cover is too narrow for everyone */}
                <AvatarStack
                  users={responders(first.responderIds)}
                  size={32}
                  borderColor={WHITE}
                  style={{ flexWrap: "wrap", rowGap: 4 }}
                />
              </div>
            </div>
          </div>
          {first.topThread && (
            <Quote
              text={first.topThread.text}
              accent={ACCENTS.pink}
              d={1100}
              style={{ marginTop: 32 }}
            >
              {first.topThread.replies > 0
                ? `${name(first.topThread.authorId)}'s comment drew ${plural(first.topThread.replies, "reply", "replies")}`
                : name(first.topThread.authorId)}
            </Quote>
          )}
          {rest.length > 0 && (
            <ol style={{ listStyle: "none", padding: 0, margin: "32px 0 0" }}>
              {rest.map((p, i) => (
                <li
                  key={p.id}
                  className="wr-rise"
                  style={{
                    ...delay(1400 + i * 150),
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
                    {i + 2}
                  </span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontFamily: "var(--font-dm-serif-text)",
                        fontSize: "20px",
                        lineHeight: 1.2,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {p.title}
                    </div>
                    <Small color={MUTED}>
                      by {name(p.authorId)} ·{" "}
                      {plural(p.responderIds.length, "person", "people")}
                    </Small>
                  </div>
                  <AvatarStack
                    users={responders(p.responderIds)}
                    size={24}
                    borderColor={WHITE}
                  />
                </li>
              ))}
            </ol>
          )}
        </>
      ),
    });
  }

  // 16. Who read whom: two faces and the line between them
  if (w.pairs.length > 0) {
    const top = w.pairs[0];
    const longestName = Math.max(
      name(top.readerId).length,
      name(top.authorId).length
    );
    slides.push({
      key: "pairs",
      energy: 0.8,
      content: (
        <>
          <Tag text="Who read whom" accent={ACCENTS.yellow} />
          {/* Each name sits under its face; the arrow takes whatever room
              the names leave, so it grows and shrinks with them */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "auto minmax(48px, 1fr) auto",
              alignItems: "center",
              columnGap: 16,
              rowGap: 12,
              marginTop: 8,
            }}
          >
            <div
              className="wr-pop"
              style={{ ...delay(200), justifySelf: "center" }}
            >
              <HeroAvatar person={person(top.readerId)} ring={ACCENTS.yellow} />
            </div>
            <div
              className="wr-rise"
              style={{
                ...delay(450),
                textAlign: "center",
                fontFamily: "var(--font-dm-sans)",
              }}
            >
              <div
                style={{
                  fontWeight: 700,
                  fontSize: "28px",
                  lineHeight: 1,
                  color: accentText(ACCENTS.yellow),
                }}
              >
                {fmt(top.responses)}
              </div>
              <div
                aria-hidden="true"
                style={{
                  height: 2,
                  background: ACCENTS.yellow,
                  margin: "8px 0",
                  position: "relative",
                }}
              >
                <span
                  style={{
                    position: "absolute",
                    right: -2,
                    top: -5,
                    borderLeft: `10px solid ${ACCENTS.yellow}`,
                    borderTop: "6px solid transparent",
                    borderBottom: "6px solid transparent",
                  }}
                />
              </div>
              <Small color={MUTED}>comments and reactions</Small>
            </div>
            <div
              className="wr-pop"
              style={{ ...delay(700), justifySelf: "center" }}
            >
              <HeroAvatar person={person(top.authorId)} ring={WHITE} />
            </div>
            <PairName d={850} longest={longestName}>
              {name(top.readerId)}
            </PairName>
            <div />
            <PairName d={900} longest={longestName}>
              {name(top.authorId)}
            </PairName>
          </div>
          <Caption d={950}>
            Nobody responded to anyone more than {name(top.readerId)} did to{" "}
            {name(top.authorId)}&apos;s pieces.
          </Caption>
          <ol style={{ listStyle: "none", padding: 0, margin: "24px 0 0" }}>
            {w.pairs.slice(1).map((pair, i) => (
              <li
                key={`${pair.readerId}-${pair.authorId}`}
                className="wr-rise"
                style={{
                  ...delay(1200 + i * 150),
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  padding: "12px 0",
                  borderTop: `1px solid ${RULE}`,
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <PersonChip person={person(pair.readerId)} />
                  <span aria-label="responded to">→</span>
                  <PersonChip person={person(pair.authorId)} />
                </span>
                <Small color={MUTED}>{fmt(pair.responses)}</Small>
              </li>
            ))}
          </ol>
        </>
      ),
    });
  }

  // 17. Riff of the year: its reveal card and its numbers, counting up
  if (w.topPrompt && w.riffs.length > 1) {
    const r = w.topPrompt;
    slides.push({
      key: "prompt",
      energy: 0.65,
      content: (
        <>
          <Tag text="Riff of the year" accent={ACCENTS.orange} />
          <div className="wr-rise" style={{ ...delay(200), maxWidth: 360 }}>
            <WrappedRiffCard riff={r} accent={ACCENTS.orange} />
          </div>
          {r.prompt && (
            <p
              className="wr-rise"
              style={{
                ...delay(600),
                margin: "32px 0 0",
                fontFamily: "var(--font-dm-serif-text)",
                fontSize: "20px",
                lineHeight: 1.4,
              }}
            >
              “{r.prompt}”
            </p>
          )}
          {/* Hero figures that count up one after another */}
          <div
            style={{
              marginTop: 32,
              display: "flex",
              flexDirection: "column",
              gap: 24,
            }}
          >
            {inSequence(
              [
                { value: r.wordCount, label: "words", ms: 1400 },
                {
                  value: r.pieceCount,
                  label: r.pieceCount === 1 ? "piece" : "pieces",
                  ms: 600,
                },
                { value: r.responseCount, label: "responses", ms: 1100 },
              ],
              700
            ).map((figure, i) => (
              // Number and label on one baseline, so three stacked figures
              // still fit under the reveal card
              <div
                key={figure.label}
                style={{ display: "flex", alignItems: "baseline", gap: 12 }}
              >
                <Big
                  size="large"
                  color={accentText(ACCENTS.orange)}
                  d={500 + i * 150}
                >
                  <CountUp
                    value={figure.value}
                    sound={sound}
                    delayMs={figure.at}
                    duration={figure.ms}
                  />
                </Big>
                <span
                  className="wr-rise"
                  style={{
                    ...delay(650 + i * 150),
                    fontFamily: "var(--font-dm-sans)",
                    fontWeight: 300,
                    fontSize: "20px",
                    color: MUTED,
                  }}
                >
                  {figure.label}
                </span>
              </div>
            ))}
          </div>
        </>
      ),
    });
  }

  // 18. Lines of the Year: one for every writer, each over its own piece's cover
  w.lines.forEach((line) => {
    slides.push({
      key: `line-${line.pieceId}`,
      energy: 0.15,
      mood: "quiet",
      backdrop: line.coverImage,
      dim: 0.78,
      content: (
        <>
          <Tag text="Lines of the year" accent={ACCENTS.yellow} />
          <div className="wr-fade" style={{ ...delay(250), marginTop: 8 }}>
            <FittedPassage
              text={line.text}
              highlight={line.highlight}
              accent={ACCENTS.yellow}
            />
          </div>
          <div
            className="wr-rise"
            style={{
              ...delay(900),
              marginTop: 32,
              display: "flex",
              alignItems: "center",
              gap: 12,
            }}
          >
            <PersonAvatar person={person(line.authorId)} size={40} />
            <div>
              <div
                style={{
                  fontFamily: "var(--font-dm-sans)",
                  fontWeight: 700,
                  fontSize: "16px",
                }}
              >
                {name(line.authorId)}
              </div>
              <Small color={MUTED}>
                from <em>{line.pieceTitle}</em> ·{" "}
                {plural(line.responses, "person", "people")} responded to this
                passage
                {line.reactions.length > 0 && ` ${line.reactions.join(" ")}`}
              </Small>
            </div>
          </div>
        </>
      ),
    });
  });

  // 19. Summary: the whole year on one screen, framed like a card so a
  // screenshot of it looks finished. Club-wide figures only, nobody singled out
  slides.push({
    key: "summary",
    energy: 0.7,
    dim: 0.8,
    content: <SummarySlide w={w} />,
  });

  // 20. Close: back to the banner
  slides.push({
    key: "close",
    energy: 0.85,
    dim: 0.55,
    content: (
      <>
        <Tag text={`That was ${w.year}`} accent={ACCENTS.cyan} />
        <Big size="large">
          {w.nextRiff?.title
            ? `On to ${w.nextRiff.title}.`
            : "On to the next one."}
        </Big>
        <div className="wr-rise" style={{ ...delay(350), marginTop: 24 }}>
          <AvatarStack users={memberUsers} size={40} borderColor={WHITE} />
        </div>
        <div
          data-no-tap
          className="wr-rise"
          style={{
            ...delay(600),
            marginTop: 40,
            display: "flex",
            flexDirection: "column",
            gap: 24,
            alignItems: "flex-start",
          }}
        >
          <CloseLinks
            nextRiffHref={actions.nextRiffHref}
            nextLabel={
              w.nextRiff ? "Go to the current riff" : `Back to ${w.club.name}`
            }
            replay={actions.replay}
          />
        </div>
      </>
    ),
  });

  return slides;
}

// The summary slide's card: two rows of the year's images with the club and
// year over them, its top words beside its numbers, the riff of the year, and
// where it was made
const SUMMARY_COLUMNS = 6;
const SUMMARY_TILES = SUMMARY_COLUMNS * 2;
// Screen height the card leaves for the slide's padding and the Save button
const SUMMARY_RESERVED = 216;
// The saved image's layout size (drawn at 3x: 1080×1920)
const IMAGE_WIDTH = 360;
const IMAGE_HEIGHT = 640;

// The summary card with a Save button under it (outside the card, so it isn't
// in the picture). The image is made ahead, once the card has landed: phones
// only open the share sheet straight after a tap, with no time to draw then.
function SummarySlide({ w }: { w: ClubWrapped }) {
  const cardRef = useRef<HTMLDivElement>(null);
  const blobRef = useRef<Blob | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    const timer = window.setTimeout(() => {
      if (!cardRef.current) return;
      renderCardImage(cardRef.current)
        .then((blob) => {
          if (live) blobRef.current = blob;
        })
        // Made again on the tap instead
        .catch(() => {});
    }, 1500);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, []);

  const fileName = `${
    w.club.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "club"
  }-${w.year}-wrapped.png`;

  const onSave = async () => {
    if (!cardRef.current || saving) return;
    setSaving(true);
    setFailed(false);
    try {
      const blob = blobRef.current ?? (await renderCardImage(cardRef.current));
      blobRef.current = blob;
      await saveImage(blob, fileName);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <SummaryCard w={w} />
      {/* Off screen: the copy the image is made from, always laid out at the
          image's size whatever size the card is on screen */}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          top: 0,
          left: -10000,
          pointerEvents: "none",
        }}
      >
        <SummaryCard w={w} cardRef={cardRef} forImage />
      </div>
      <div
        data-no-tap
        className="wr-rise"
        style={{ ...delay(700), marginTop: 24, textAlign: "center" }}
      >
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          style={{
            border: "2px solid #000000",
            padding: "8px 32px",
            background: WHITE,
            boxShadow: `4px 4px 0 0 ${ACCENTS.green}`,
            fontFamily: "var(--font-dm-sans)",
            fontSize: "16px",
            fontWeight: 300,
            color: "#000000",
            cursor: saving ? "default" : "pointer",
          }}
        >
          {saving ? "Saving…" : "Save image"}
        </button>
        {failed && (
          <div style={{ marginTop: 16 }}>
            <Small color={MUTED}>
              Couldn&apos;t make the image. Try again.
            </Small>
          </div>
        )}
      </div>
    </>
  );
}
function SummaryCard({
  w,
  cardRef,
  forImage = false,
}: {
  w: ClubWrapped;
  cardRef?: Ref<HTMLDivElement>;
  // The copy the saved image is made from: laid out at exactly 360×640 (a
  // phone screen at a third of 1080×1920), with no frame, shadow or animation
  forImage?: boolean;
}) {
  // Covers first, then images from inside pieces (w.images is in that
  // order); a club with fewer than two rows' worth repeats them to fill
  const tiles =
    w.images.length >= SUMMARY_COLUMNS
      ? Array.from({ length: SUMMARY_TILES }, (_, i) => {
          const src = w.images[i % w.images.length];
          // An image repeated to fill the rows gets its own key
          return { src, key: `${src}#${Math.floor(i / w.images.length)}` };
        })
      : [];
  const words = w.topWords.slice(0, 5);
  const numbers = [
    { value: w.totals.riffs, one: "riff" },
    { value: w.totals.pieces, one: "piece" },
    { value: w.totals.words, one: "word" },
    { value: w.totals.comments + w.totals.reactions, one: "response" },
    { value: w.totals.images, one: "image" },
  ].filter((n) => n.value > 0);
  // Same rule as the Riff of the year slide
  const topRiff = w.riffs.length > 1 ? w.topPrompt : null;

  const label = (text: string, accent: string) => (
    <div style={{ marginBottom: 8 }}>
      <Small bold color={accentText(accent)}>
        {text.toUpperCase()}
      </Small>
    </div>
  );
  const rule = { borderTop: `1px solid ${RULE}`, paddingTop: 12 };

  return (
    <div
      ref={cardRef}
      className={forImage ? undefined : "wr-drop"}
      style={
        {
          ...(forImage
            ? {
                width: IMAGE_WIDTH,
                height: IMAGE_HEIGHT,
                background: "#000000",
                color: WHITE,
              }
            : {
                ...delay(150),
                "--shadow": ACCENTS.green,
                // A phone screen's shape, as large as fits above the Save
                // button
                width: `min(100%, calc((100dvh - ${SUMMARY_RESERVED}px) * 9 / 16))`,
                aspectRatio: "9 / 16",
                margin: "0 auto",
                border: `2px solid ${WHITE}`,
                boxShadow: `8px 8px 0 0 ${ACCENTS.green}`,
                background: "rgba(0,0,0,0.45)",
              }),
          boxSizing: "border-box",
          padding: 20,
          display: "flex",
          flexDirection: "column",
          gap: 16,
        } as CSSProperties
      }
    >
      {/* The tiles take whatever height the card has left; the title sits
          over their bottom edge on a fade */}
      <div
        style={{
          position: "relative",
          flex: "1 1 auto",
          minHeight: tiles.length > 0 ? 112 : undefined,
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
          padding: tiles.length > 0 ? 12 : 0,
        }}
      >
        {tiles.length > 0 && (
          <>
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                inset: 0,
                display: "grid",
                gridTemplateColumns: `repeat(${SUMMARY_COLUMNS}, 1fr)`,
                gridTemplateRows: "1fr 1fr",
                gap: 4,
              }}
            >
              {tiles.map((tile) => (
                <div key={tile.key} style={{ position: "relative" }}>
                  <Image
                    src={tile.src}
                    alt=""
                    fill
                    sizes="96px"
                    style={{ objectFit: "cover" }}
                  />
                </div>
              ))}
            </div>
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                inset: 0,
                background:
                  "linear-gradient(to bottom, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.8) 100%)",
              }}
            />
          </>
        )}
        <div style={{ position: "relative" }}>
          <Tag text={`${w.year} Wrapped`} accent={ACCENTS.green} />
          <div
            style={{
              fontFamily: "var(--font-dm-serif-text)",
              fontSize: "32px",
              lineHeight: 1,
              overflowWrap: "anywhere",
            }}
          >
            {w.club.name}
          </div>
        </div>
      </div>

      <div
        style={{
          ...rule,
          display: "grid",
          gridTemplateColumns: words.length > 0 ? "1fr 1fr" : "1fr",
          gap: 16,
        }}
      >
        {words.length > 0 && (
          <div style={{ minWidth: 0 }}>
            {label("Top words", ACCENTS.cyan)}
            <ol style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {words.map((entry, i) => (
                <li
                  key={entry.word}
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    gap: 8,
                    lineHeight: 1.4,
                  }}
                >
                  <Small color={MUTED}>{i + 1}</Small>
                  <span
                    style={{
                      fontFamily: "var(--font-dm-serif-text)",
                      fontSize: "20px",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {entry.word}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
        <div style={{ minWidth: 0 }}>
          {label("By the numbers", ACCENTS.yellow)}
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {numbers.map((n) => (
              <li
                key={n.one}
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "baseline",
                  columnGap: 6,
                  lineHeight: 1.4,
                  fontFamily: "var(--font-dm-sans)",
                }}
              >
                <span style={{ fontSize: "20px", fontWeight: 700 }}>
                  {fmt(n.value)}
                </span>
                <Small color={MUTED}>
                  {n.value === 1 ? n.one : `${n.one}s`}
                </Small>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {topRiff && (
        <div style={rule}>
          {label("Riff of the year", ACCENTS.orange)}
          <div
            style={{
              fontFamily: "var(--font-dm-serif-text)",
              fontSize: "24px",
              lineHeight: 1.2,
            }}
          >
            {getRiffDisplayTitle({
              volumeNumber: topRiff.volumeNumber,
              title: topRiff.rawTitle,
              status: "REVEALED",
            })}
          </div>
        </div>
      )}

      <div
        style={{
          ...rule,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <RiffMark width={24} />
          <span
            style={{
              fontFamily: "var(--font-playfair)",
              fontSize: "18px",
              fontWeight: 900,
              fontStyle: "italic",
              lineHeight: 1,
              paddingRight: 4,
            }}
          >
            Riff
          </span>
        </span>
        <Small color={MUTED}>letsriff.app</Small>
      </div>
    </div>
  );
}

// The longest pieces as bars cut from their own covers, each as long as its
// word count (relative to the longest), wiping in one after another; the
// title and writer sit under each bar so a short bar never cuts them off
function LengthBars({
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

function CloseLinks({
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
