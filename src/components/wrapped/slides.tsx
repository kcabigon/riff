"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import Avatar from "@/components/shared/Avatar";
import AvatarStack from "@/components/shared/AvatarStack";
import CompletedRiffCard from "@/components/riffs/CompletedRiffCard";
import Tagline from "@/components/Tagline";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import type { ClubWrapped, WrappedPerson, WrappedPiece } from "@/lib/wrapped";
import type { WrappedMood } from "./wrapped-audio";
import {
  CoverFan,
  ImageMosaic,
  LibraryWall,
  RiffReel,
  WrappedPieceCard,
} from "./walls";

// Every slide sits on the club's banner, darkened, so each club's Wrapped
// looks like its own. Each slide has one palette accent: its label, its
// highlights and its card shadows.
export const ACCENTS = {
  green: "#00FF66",
  cyan: "#01EFFC",
  yellow: "#EECF01",
  orange: "#FF6B35",
  pink: "#C01582",
  purple: "#955CB5",
} as const;
export type AccentName = keyof typeof ACCENTS;

// Pink and purple are too dark to read as text on black, so text that would
// be in the accent stays white on those slides
const DARK_ACCENTS = new Set<string>([ACCENTS.pink, ACCENTS.purple]);
export const inkOn = (accent: string) =>
  DARK_ACCENTS.has(accent) ? "#FFFFFF" : "#000000";
const accentText = (accent: string) =>
  DARK_ACCENTS.has(accent) ? "#FFFFFF" : accent;

export interface SlideDef {
  key: string;
  accent: string;
  energy: number; // how busy the music is, 0–1
  mood?: WrappedMood;
  // Photo behind the slide (defaults to the club banner) and how dark it is
  backdrop?: string | null;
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

function delay(ms: number): CSSProperties {
  return { "--d": `${ms}ms` } as CSSProperties;
}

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

// White Neo-Brutalist card whose hard shadow (in the accent) lands last
function Card({
  children,
  accent,
  d = 0,
  style,
}: {
  children: ReactNode;
  accent: string;
  d?: number;
  style?: CSSProperties;
}) {
  return (
    <div
      className="wr-drop"
      style={
        {
          ...delay(d),
          "--shadow": accent,
          background: "#FFFFFF",
          color: "#000000",
          border: "2px solid #000000",
          boxShadow: `8px 8px 0 0 ${accent}`,
          ...style,
        } as CSSProperties
      }
    >
      {children}
    </div>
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
      user={{
        id: person.id,
        name: person.fullName ?? person.name,
        username: person.username,
        avatarUrl: person.avatarUrl,
      }}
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

function PersonChip({
  person,
  size = 32,
  color = WHITE,
}: {
  person: WrappedPerson;
  size?: 24 | 32 | 40;
  color?: string;
}) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
      <PersonAvatar person={person} size={size} />
      <span
        style={{
          fontFamily: "var(--font-dm-sans)",
          fontWeight: 700,
          fontSize: "16px",
          color,
        }}
      >
        {person.name}
      </span>
    </span>
  );
}

// A ranked line under a #1: number, avatar, name and the figure
function RankRow({
  rank,
  person,
  title,
  figure,
  d,
}: {
  rank: number;
  person: WrappedPerson;
  title?: string;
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
        {title && (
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
            {title}
          </div>
        )}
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

function listNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function minutesLabel(minutes: number): string {
  if (minutes < 1) return "seconds";
  if (minutes < 60) return plural(minutes, "minute");
  return plural(Math.floor(minutes / 60), "hour");
}

// ── The slides ──────────────────────────────────────────────────────────────
export function buildSlides(
  w: ClubWrapped,
  sound: SlideSound,
  actions: { replay: () => void; nextRiffHref: string; clubHref: string }
): SlideDef[] {
  const person = (id: string) => w.people[id];
  const name = (id: string) => person(id)?.name ?? "Someone";
  const piecesBy = (id: string) => w.pieces.filter((p) => p.authorId === id);
  const pieceById = new Map(w.pieces.map((p) => [p.id, p]));
  const memberUsers = w.members.map((m) => ({
    id: m.id,
    name: m.fullName ?? m.name,
    username: m.username,
    avatarUrl: m.avatarUrl,
  }));
  const slides: SlideDef[] = [];

  // 1. Intro: the banner, barely dimmed
  slides.push({
    key: "intro",
    accent: ACCENTS.green,
    energy: 0.1,
    mood: "quiet",
    dim: 0.5,
    content: (
      <>
        <Tag text={`${w.year} Wrapped`} accent={ACCENTS.green} />
        <Big>{w.club.name}</Big>
        <Caption>
          The club&apos;s year of riffs, read back to all of you.
        </Caption>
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
    accent: ACCENTS.yellow,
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
    accent: ACCENTS.cyan,
    energy: 0.45,
    content: (
      <>
        <Tag text="The riffs" accent={ACCENTS.cyan} />
        <Big>{plural(w.totals.riffs, "riff")}</Big>
        <Caption>Together, the club wrote its way through all of them.</Caption>
        <RiffReel riffs={w.riffs} accent={ACCENTS.cyan} />
      </>
    ),
  });

  // 4. The library
  slides.push({
    key: "library",
    accent: ACCENTS.green,
    energy: 0.6,
    content: (
      <>
        <Tag text="The library" accent={ACCENTS.green} />
        <Big>{plural(w.totals.pieces, "piece")}</Big>
        <LibraryWall pieces={w.pieces} person={person} />
      </>
    ),
  });

  // 5. The totals
  const totalCards = [
    { label: "comments", value: w.totals.comments },
    { label: "reactions", value: w.totals.reactions },
    { label: "images", value: w.totals.images },
    { label: "reads", value: w.totals.reads },
  ].filter((t) => t.value > 0);
  slides.push({
    key: "totals",
    accent: ACCENTS.yellow,
    energy: 0.85,
    content: (
      <>
        <Tag text="By the numbers" accent={ACCENTS.yellow} />
        <Big color={accentText(ACCENTS.yellow)}>
          <CountUp value={w.totals.words} sound={sound} />
        </Big>
        <Caption d={250}>words, written by all of you.</Caption>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 20,
            marginTop: 40,
          }}
        >
          {totalCards.map((t, i) => (
            <Card
              key={t.label}
              accent={ACCENTS.yellow}
              d={2100 + i * 120}
              style={{ padding: 16 }}
            >
              <div
                style={{
                  fontFamily: "var(--font-dm-sans)",
                  fontWeight: 700,
                  fontSize: "28px",
                  lineHeight: 1,
                }}
              >
                {fmt(t.value)}
              </div>
              <Small>{t.label}</Small>
            </Card>
          ))}
        </div>
      </>
    ),
  });

  // 6. Who wrote the most: their face, their covers
  const topWords = w.mostWords[0];
  const topPieces = w.mostPieces[0];
  if (topWords) {
    const top = person(topWords.personId);
    const theirs = [...piecesBy(top.id)].sort(
      (a, b) => b.wordCount - a.wordCount
    );
    slides.push({
      key: "most-words",
      accent: ACCENTS.cyan,
      energy: 0.7,
      content: (
        <>
          <Tag text="Most words" accent={ACCENTS.cyan} />
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: 20,
            }}
          >
            <div className="wr-pop" style={delay(150)}>
              <HeroAvatar person={top} ring={ACCENTS.cyan} />
            </div>
            <div style={{ flex: "1 1 160px", minWidth: 0 }}>
              <Big size="large">{top.name}</Big>
              <p
                className="wr-rise"
                style={{
                  ...delay(300),
                  margin: "8px 0 0",
                  fontFamily: "var(--font-dm-sans)",
                  fontWeight: 700,
                  fontSize: "28px",
                  color: accentText(ACCENTS.cyan),
                }}
              >
                {plural(topWords.count, "word")}
              </p>
            </div>
          </div>
          <Caption d={400}>
            across {plural(theirs.length, "piece")}
            {topPieces?.personId === top.id ? ", the most pieces too." : "."}
          </Caption>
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
          {topPieces && topPieces.personId !== top.id && (
            <Caption d={1400}>
              Most pieces: {name(topPieces.personId)}, with {topPieces.count}.
            </Caption>
          )}
        </>
      ),
    });
  }

  // 6b. Most comments dropped: the club's total, and who left the most
  const topCommenter = w.mostComments[0];
  if (topCommenter && w.totals.comments > 0) {
    const top = person(topCommenter.personId);
    slides.push({
      key: "most-comments",
      accent: ACCENTS.green,
      energy: 0.75,
      content: (
        <>
          <Tag text="Most comments dropped" accent={ACCENTS.green} />
          <Big color={accentText(ACCENTS.green)}>
            <CountUp value={w.totals.comments} sound={sound} duration={1300} />
          </Big>
          <Caption d={250}>comments left across the club this year.</Caption>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: 20,
              marginTop: 40,
            }}
          >
            <div className="wr-pop" style={delay(1500)}>
              <HeroAvatar person={top} ring={ACCENTS.green} />
            </div>
            <div
              className="wr-rise"
              style={{ ...delay(1650), flex: "1 1 160px", minWidth: 0 }}
            >
              <Big size="large" d={1650}>
                {top.name}
              </Big>
              <p
                style={{
                  margin: "8px 0 0",
                  fontFamily: "var(--font-dm-sans)",
                  fontWeight: 700,
                  fontSize: "28px",
                  color: accentText(ACCENTS.green),
                }}
              >
                {plural(topCommenter.count, "comment")}
              </p>
            </div>
          </div>
          {w.topCommentSamples.length > 0 && (
            <div
              style={{
                marginTop: 24,
                display: "flex",
                flexDirection: "column",
                gap: 12,
              }}
            >
              {w.topCommentSamples.map((sample, i) => (
                <p
                  key={sample.text}
                  className="wr-rise"
                  style={{
                    ...delay(1900 + i * 150),
                    margin: 0,
                    paddingLeft: 12,
                    borderLeft: `2px solid ${ACCENTS.green}`,
                    fontFamily: "var(--font-dm-sans)",
                    fontWeight: 300,
                    fontSize: "16px",
                    lineHeight: 1.5,
                  }}
                >
                  “{sample.text}”{" "}
                  <Small color={MUTED}>
                    on {name(sample.pieceAuthorId)}&apos;s{" "}
                    <em>{sample.pieceTitle}</em>
                  </Small>
                </p>
              ))}
            </div>
          )}
          <ol style={{ listStyle: "none", padding: 0, margin: "24px 0 0" }}>
            {w.mostComments.slice(1).map((entry, i) => (
              <RankRow
                key={entry.personId}
                rank={i + 2}
                person={person(entry.personId)}
                figure={plural(entry.count, "comment")}
                d={2300 + i * 150}
              />
            ))}
          </ol>
        </>
      ),
    });
  }

  // 7. Longest pieces
  if (w.longestPieces.length > 0) {
    slides.push({
      key: "longest",
      accent: ACCENTS.orange,
      energy: 0.5,
      content: (
        <>
          <Tag text="The long reads" accent={ACCENTS.orange} />
          <Big size="large">Longest pieces</Big>
          <TopPieces
            pieces={w.longestPieces}
            stat={(p) => plural(p.wordCount, "word")}
            person={person}
            accent={ACCENTS.orange}
          />
        </>
      ),
    });
  }

  // 8. Most discussed
  if (w.mostDiscussed.length > 0) {
    const responses = (p: (typeof w.mostDiscussed)[0]) =>
      [
        p.comments ? plural(p.comments, "comment") : "",
        p.reactions ? plural(p.reactions, "reaction") : "",
      ]
        .filter(Boolean)
        .join(" · ");
    slides.push({
      key: "discussed",
      accent: ACCENTS.pink,
      energy: 0.75,
      content: (
        <>
          <Tag text="Most discussed" accent={ACCENTS.pink} />
          <Big size="large">Everyone had something to say</Big>
          <TopPieces
            pieces={w.mostDiscussed}
            stat={responses}
            person={person}
            accent={ACCENTS.pink}
          />
        </>
      ),
    });
  }

  // 9. Lines of the Year, each over its own piece's cover
  w.lines.slice(0, 3).forEach((line, i) => {
    slides.push({
      key: `line-${i}`,
      accent: ACCENTS.yellow,
      energy: 0.15,
      mood: "quiet",
      backdrop: line.coverImage,
      dim: 0.78,
      content: (
        <>
          <Tag text="Lines of the year" accent={ACCENTS.yellow} />
          <blockquote
            className="wr-fade"
            style={{
              ...delay(250),
              margin: "8px 0 0",
              fontFamily: "var(--font-dm-serif-text)",
              fontSize: line.text.length > 160 ? "28px" : "36px",
              lineHeight: 1.3,
            }}
          >
            “{line.text}”
          </blockquote>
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
                {plural(line.responses, "person", "people")} responded
                {line.reactions.length > 0 && ` ${line.reactions.join(" ")}`}
              </Small>
            </div>
          </div>
        </>
      ),
    });
  });

  // 10. The riff that hit hardest, as its reveal card
  if (w.topPrompt && w.riffs.length > 1) {
    const r = w.topPrompt;
    slides.push({
      key: "prompt",
      accent: ACCENTS.orange,
      energy: 0.65,
      content: (
        <>
          <Tag text="The riff that hit hardest" accent={ACCENTS.orange} />
          <div
            className="wr-drop-plain"
            style={{ ...delay(200), maxWidth: 360 }}
          >
            <CompletedRiffCard
              riff={{
                id: r.id,
                title: r.rawTitle,
                volumeNumber: r.volumeNumber,
                status: "REVEALED",
                createdAt: new Date(r.deadline ?? 0),
              }}
              pieces={r.covers}
              interactive={false}
              shadowColor={ACCENTS.orange}
            />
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
              “
              {r.prompt.length > 240
                ? `${r.prompt.slice(0, 240).trim()}…`
                : r.prompt}
              ”
            </p>
          )}
          <div
            className="wr-rise"
            style={{
              ...delay(r.prompt ? 900 : 600),
              marginTop: 32,
              display: "flex",
              gap: 32,
              flexWrap: "wrap",
            }}
          >
            {[
              [fmt(r.pieceCount), r.pieceCount === 1 ? "piece" : "pieces"],
              [fmt(r.wordCount), "words"],
              [fmt(r.responseCount), "responses"],
            ].map(([value, label]) => (
              <div key={label}>
                <div
                  style={{
                    fontFamily: "var(--font-dm-sans)",
                    fontWeight: 700,
                    fontSize: "28px",
                    lineHeight: 1,
                    color: accentText(ACCENTS.orange),
                  }}
                >
                  {value}
                </div>
                <Small color={MUTED}>{label}</Small>
              </div>
            ))}
          </div>
        </>
      ),
    });
  }

  // 11. Reading
  if (w.totals.reads > 0) {
    const pct = Math.round(w.reading.rate * 100);
    slides.push({
      key: "reading",
      accent: ACCENTS.purple,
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
              style={
                {
                  "--fill": `${pct}%`,
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  left: 0,
                  right: `calc(100% - ${pct}%)`,
                  background: ACCENTS.purple,
                } as CSSProperties
              }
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

  // 12. Who read whom: two faces and the line between them
  if (w.pairs.length > 0) {
    const top = w.pairs[0];
    slides.push({
      key: "pairs",
      accent: ACCENTS.yellow,
      energy: 0.8,
      content: (
        <>
          <Tag text="Who read whom" accent={ACCENTS.yellow} />
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 16,
              marginTop: 8,
            }}
          >
            <div className="wr-pop" style={delay(200)}>
              <HeroAvatar person={person(top.readerId)} ring={ACCENTS.yellow} />
            </div>
            <div
              className="wr-rise"
              style={{
                ...delay(450),
                flex: 1,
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
            <div className="wr-pop" style={delay(700)}>
              <HeroAvatar person={person(top.authorId)} ring={WHITE} />
            </div>
          </div>
          <Big size="large" d={850}>
            {name(top.readerId)} → {name(top.authorId)}
          </Big>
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

  // 13. Showing up
  const { neverMissed, closestCalls, late, lateTotal } = w.showingUp;
  if (neverMissed.length || closestCalls.length || lateTotal) {
    const closest = closestCalls[0];
    const closestPiece = closest ? pieceById.get(closest.pieceId) : undefined;
    let d = 300;
    const next = () => (d += 250);
    slides.push({
      key: "showing-up",
      accent: ACCENTS.green,
      energy: 0.6,
      content: (
        <>
          <Tag text="Showing up" accent={ACCENTS.green} />
          <Big size="large">Every deadline, more or less</Big>
          <div
            style={{
              marginTop: 32,
              display: "flex",
              flexDirection: "column",
              gap: 0,
            }}
          >
            {neverMissed.length > 0 && (
              <Section label="Turned in a piece for every riff" d={next()}>
                {neverMissed.map((id) => (
                  <PersonChip key={id} person={person(id)} />
                ))}
              </Section>
            )}
            {closest && (
              <Section label="Cutting it close" d={next()}>
                {closestPiece && (
                  <div style={{ width: 72, flexShrink: 0 }}>
                    <WrappedPieceCard
                      piece={closestPiece}
                      author={person(closest.personId)}
                      size="small"
                    />
                  </div>
                )}
                <p style={{ ...bodyText, margin: 0, flex: 1, minWidth: 160 }}>
                  {name(closest.personId)} turned in{" "}
                  <em>{closest.pieceTitle}</em> with{" "}
                  {minutesLabel(closest.minutesToSpare)} to spare.
                </p>
              </Section>
            )}
            {lateTotal > 0 && (
              <Section label="After the deadline" d={next()}>
                <p style={{ ...bodyText, margin: 0 }}>
                  {plural(lateTotal, "piece")} came in late, from{" "}
                  {listNames(late.map((l) => name(l.personId)))}. Still counts.
                </p>
              </Section>
            )}
          </div>
        </>
      ),
    });
  }

  // 14. Images
  if (w.images.length >= 4) {
    slides.push({
      key: "images",
      accent: ACCENTS.pink,
      energy: 0.9,
      dim: 0.9,
      content: (
        <>
          <Tag text="The images" accent={ACCENTS.pink} />
          <Big>{plural(w.totals.images, "image")}</Big>
          <Caption>Shared between all of you, all year.</Caption>
          <ImageMosaic images={w.images} />
        </>
      ),
    });
  }

  // 15. Soundtrack: the music steps back so the tracks can play
  if (w.soundtrack.length > 0) {
    slides.push({
      key: "soundtrack",
      accent: ACCENTS.green,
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

  // 16. Close: back to the banner
  slides.push({
    key: "close",
    accent: ACCENTS.cyan,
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

const bodyText: CSSProperties = {
  margin: "8px 0 0",
  fontFamily: "var(--font-dm-sans)",
  fontWeight: 300,
  fontSize: "16px",
  lineHeight: 1.6,
};

// #1 gets the app's cover card, big, with the figure beside it; #2 and #3
// follow as lines of title, writer and figure
function TopPieces<T extends WrappedPiece>({
  pieces,
  stat,
  person,
  accent,
}: {
  pieces: T[];
  stat: (p: T) => string;
  person: (id: string) => WrappedPerson;
  accent: string;
}) {
  const [first, ...rest] = pieces;
  return (
    <div style={{ marginTop: 32 }}>
      <div style={{ display: "flex", gap: 24, alignItems: "flex-end" }}>
        <div
          className="wr-drop"
          style={
            {
              ...delay(300),
              "--shadow": accent,
              position: "relative",
              width: "46%",
              maxWidth: "min(240px, 28vh)",
              flexShrink: 0,
              boxShadow: `8px 8px 0 0 ${accent}`,
            } as CSSProperties
          }
        >
          <WrappedPieceCard
            piece={first}
            author={person(first.authorId)}
            size="medium"
          />
          <span
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              zIndex: 3,
              width: 40,
              height: 40,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: accent,
              color: inkOn(accent),
              border: "1px solid #000000",
              fontFamily: "var(--font-dm-serif-text)",
              fontSize: "24px",
            }}
          >
            1
          </span>
        </div>
        <div className="wr-rise" style={{ ...delay(650), minWidth: 0 }}>
          <div
            style={{
              fontFamily: "var(--font-dm-sans)",
              fontWeight: 700,
              fontSize: "28px",
              lineHeight: 1.1,
              color: accentText(accent),
            }}
          >
            {stat(first)}
          </div>
          <div style={{ marginTop: 12 }}>
            <PersonChip person={person(first.authorId)} />
          </div>
        </div>
      </div>
      {rest.length > 0 && (
        <ol style={{ listStyle: "none", padding: 0, margin: "32px 0 0" }}>
          {rest.map((p, i) => (
            <RankRow
              key={p.id}
              rank={i + 2}
              person={person(p.authorId)}
              title={p.title}
              figure={stat(p)}
              d={1000 + i * 150}
            />
          ))}
        </ol>
      )}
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
