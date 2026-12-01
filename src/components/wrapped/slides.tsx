"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import Avatar from "@/components/shared/Avatar";
import type { ClubWrapped, WrappedPerson, WrappedPiece } from "@/lib/wrapped";
import type { ShareCardContent } from "./share-card";
import type { WrappedMood } from "./wrapped-audio";
import { CoverArt, ImageMosaic, LibraryWall } from "./walls";

// ── Themes: the palette's colors, one per slide ─────────────────────────────
export const THEMES = {
  black: { background: "#000000", ink: "#FFFFFF" },
  white: { background: "#FFFFFF", ink: "#000000" },
  green: { background: "#00FF66", ink: "#000000" },
  cyan: { background: "#01EFFC", ink: "#000000" },
  yellow: { background: "#EECF01", ink: "#000000" },
  orange: { background: "#FF6B35", ink: "#000000" },
  pink: { background: "#C01582", ink: "#FFFFFF" },
  purple: { background: "#955CB5", ink: "#FFFFFF" },
} as const;
export type ThemeName = keyof typeof THEMES;

export interface SlideDef {
  key: string;
  theme: ThemeName;
  energy: number; // how busy the music is, 0–1
  mood?: WrappedMood;
  // A full-bleed photo behind the slide, darkened so the text reads
  backdrop?: string;
  content: ReactNode;
  share?: Omit<ShareCardContent, "background" | "ink">;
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

function Eyebrow({ children, d = 0 }: { children: ReactNode; d?: number }) {
  return (
    <p
      className="wr-rise"
      style={{
        ...delay(d),
        fontFamily: "var(--font-dm-sans)",
        fontWeight: 300,
        fontSize: "20px",
        lineHeight: 1.4,
        margin: 0,
      }}
    >
      {children}
    </p>
  );
}

function Big({
  children,
  d = 150,
  size = "hero",
}: {
  children: ReactNode;
  d?: number;
  size?: "hero" | "large";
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
        margin: "8px 0 0",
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
      }}
    >
      {children}
    </p>
  );
}

// White Neo-Brutalist card: black border and a hard shadow that lands last
function Card({
  children,
  d = 0,
  style,
}: {
  children: ReactNode;
  d?: number;
  style?: CSSProperties;
}) {
  return (
    <div
      className="wr-drop"
      style={{
        ...delay(d),
        background: "#FFFFFF",
        color: "#000000",
        border: "2px solid #000000",
        boxShadow: "8px 8px 0 0 #000000",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function Small({ children, bold }: { children: ReactNode; bold?: boolean }) {
  return (
    <span
      style={{
        fontFamily: "var(--font-dm-sans)",
        fontWeight: bold ? 700 : 300,
        fontSize: "12px",
        lineHeight: 1.4,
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
  soundRef.current = sound;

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

function PersonChip({
  person,
  size = 32,
  ink,
}: {
  person: WrappedPerson;
  size?: 32 | 40 | 48 | 56 | 64;
  ink?: string;
}) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
      <Avatar
        user={{
          id: person.id,
          name: person.fullName ?? person.name,
          username: person.username,
          avatarUrl: person.avatarUrl,
        }}
        size={size}
      />
      <span
        style={{
          fontFamily: "var(--font-dm-sans)",
          fontWeight: 700,
          fontSize: "16px",
          color: ink,
        }}
      >
        {person.name}
      </span>
    </span>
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

const MONTH = new Intl.DateTimeFormat("en-US", {
  month: "short",
  timeZone: "America/Los_Angeles",
});

// ── The slides ──────────────────────────────────────────────────────────────
export function buildSlides(
  w: ClubWrapped,
  viewerId: string,
  sound: SlideSound,
  actions: { replay: () => void; nextRiffHref: string; clubHref: string }
): SlideDef[] {
  const person = (id: string) => w.people[id];
  const name = (id: string) => person(id)?.name ?? "Someone";
  const slides: SlideDef[] = [];

  // 1. Intro
  slides.push({
    key: "intro",
    theme: "black",
    backdrop: w.club.bannerImage ?? undefined,
    energy: 0.1,
    mood: "quiet",
    content: (
      <>
        <Eyebrow>{w.year} Wrapped</Eyebrow>
        <Big>{w.club.name}</Big>
        <Caption>
          The club&apos;s year of riffs, read back to all of you.
        </Caption>
        <p
          className="wr-fade"
          style={{
            ...delay(900),
            marginTop: 56,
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

  // 2. Members
  slides.push({
    key: "members",
    theme: "yellow",
    energy: 0.35,
    content: (
      <>
        <Eyebrow>This year, {w.club.name} was</Eyebrow>
        <Big>{plural(w.members.length, "writer")}</Big>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))",
            gap: 20,
            marginTop: 40,
          }}
        >
          {w.members.map((m, i) => (
            <div
              key={m.id}
              className="wr-pop"
              style={{
                ...delay(400 + i * 90),
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 8,
              }}
            >
              <Avatar
                user={{
                  id: m.id,
                  name: m.fullName ?? m.name,
                  username: m.username,
                  avatarUrl: m.avatarUrl,
                }}
                size={64}
              />
              <span
                style={{
                  fontFamily: "var(--font-dm-sans)",
                  fontWeight: 700,
                  fontSize: "16px",
                }}
              >
                {m.name}
              </span>
            </div>
          ))}
        </div>
      </>
    ),
  });

  // 3. The year in riffs
  const MAX_RIFF_ROWS = 10;
  const shownRiffs = w.riffs.slice(0, MAX_RIFF_ROWS);
  slides.push({
    key: "riffs",
    theme: "white",
    energy: 0.45,
    content: (
      <>
        <Eyebrow>Together, the club wrote its way through</Eyebrow>
        <Big>{plural(w.totals.riffs, "riff")}</Big>
        <ol style={{ listStyle: "none", padding: 0, margin: "32px 0 0" }}>
          {shownRiffs.map((r, i) => (
            <li
              key={r.id}
              className="wr-rise"
              style={{
                ...delay(350 + i * 70),
                display: "flex",
                alignItems: "baseline",
                gap: 12,
                padding: "8px 0",
                borderBottom: "1px solid #E6E6E6",
              }}
            >
              <span
                style={{
                  width: 40,
                  flexShrink: 0,
                  fontFamily: "var(--font-dm-sans)",
                  fontWeight: 700,
                  fontSize: "12px",
                  color: "#808080",
                  textTransform: "uppercase",
                }}
              >
                {r.deadline ? MONTH.format(new Date(r.deadline)) : ""}
              </span>
              <span
                style={{
                  flex: 1,
                  minWidth: 0,
                  fontFamily: "var(--font-dm-serif-text)",
                  fontSize: "20px",
                  lineHeight: 1.2,
                }}
              >
                {r.title}
              </span>
              <Small>{plural(r.pieceCount, "piece")}</Small>
            </li>
          ))}
          {w.riffs.length > MAX_RIFF_ROWS && (
            <li style={{ padding: "8px 0" }}>
              <Small bold>+ {w.riffs.length - MAX_RIFF_ROWS} more</Small>
            </li>
          )}
        </ol>
      </>
    ),
    share: {
      eyebrow: "This year we wrote our way through",
      big: plural(w.totals.riffs, "riff"),
    },
  });

  // 4. The library
  slides.push({
    key: "library",
    theme: "black",
    energy: 0.6,
    content: (
      <>
        <Eyebrow>All of that added up to</Eyebrow>
        <Big>{plural(w.totals.pieces, "piece")}</Big>
        <LibraryWall pieces={w.pieces} name={name} />
      </>
    ),
    share: {
      eyebrow: "This year we wrote",
      big: plural(w.totals.pieces, "piece"),
      caption: `across ${plural(w.totals.riffs, "riff")}`,
    },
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
    theme: "green",
    energy: 0.85,
    content: (
      <>
        <Eyebrow>All told, you all wrote</Eyebrow>
        <Big>
          <CountUp value={w.totals.words} sound={sound} />
        </Big>
        <Caption d={250}>words.</Caption>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 20,
            marginTop: 40,
          }}
        >
          {totalCards.map((t, i) => (
            <Card key={t.label} d={2100 + i * 120} style={{ padding: 16 }}>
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
    share: {
      eyebrow: "This year we wrote",
      big: fmt(w.totals.words),
      caption: "words",
    },
  });

  // 6. Who wrote the most
  const topWords = w.mostWords[0];
  const topPieces = w.mostPieces[0];
  if (topWords) {
    const piecesByTop = w.pieces.filter(
      (p) => p.authorId === topWords.personId
    ).length;
    slides.push({
      key: "most-words",
      theme: "cyan",
      energy: 0.7,
      content: (
        <>
          <Eyebrow>Most words written</Eyebrow>
          <Big>{name(topWords.personId)}</Big>
          <Caption>
            {plural(topWords.count, "word")} across{" "}
            {plural(piecesByTop, "piece")}
            {topPieces?.personId === topWords.personId
              ? ", the most pieces too."
              : "."}
          </Caption>
          <div
            style={{
              marginTop: 40,
              display: "flex",
              flexDirection: "column",
              gap: 20,
            }}
          >
            {w.mostWords.slice(1).map((entry, i) => (
              <Card
                key={entry.personId}
                d={600 + i * 150}
                style={{
                  padding: "12px 16px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <span
                  style={{ display: "flex", alignItems: "center", gap: 12 }}
                >
                  <Small bold>#{i + 2}</Small>
                  <PersonChip person={person(entry.personId)} size={32} />
                </span>
                <Small>{plural(entry.count, "word")}</Small>
              </Card>
            ))}
            {topPieces && topPieces.personId !== topWords.personId && (
              <Card
                d={600 + (w.mostWords.length - 1) * 150}
                style={{ padding: "12px 16px" }}
              >
                <Small bold>Most pieces</Small>
                <div
                  style={{
                    marginTop: 8,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <PersonChip person={person(topPieces.personId)} size={32} />
                  <Small>{plural(topPieces.count, "piece")}</Small>
                </div>
              </Card>
            )}
          </div>
        </>
      ),
      share: {
        eyebrow: `Most words written in ${w.club.name}`,
        big: name(topWords.personId),
        caption: plural(topWords.count, "word"),
      },
    });
  }

  // 7. Longest pieces
  if (w.longestPieces.length > 0) {
    slides.push({
      key: "longest",
      theme: "white",
      energy: 0.5,
      content: (
        <>
          <Eyebrow>The long reads</Eyebrow>
          <Big size="large">Longest pieces</Big>
          <TopPieces
            pieces={w.longestPieces}
            stat={(p) => plural(p.wordCount, "word")}
            person={person}
            ink={THEMES.white.ink}
          />
        </>
      ),
      share: {
        eyebrow: "Our longest piece this year",
        big: w.longestPieces[0].title,
        image: w.longestPieces[0].coverImage ?? undefined,
        caption: `by ${name(w.longestPieces[0].authorId)} · ${plural(
          w.longestPieces[0].wordCount,
          "word"
        )}`,
      },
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
      theme: "pink",
      energy: 0.75,
      content: (
        <>
          <Eyebrow>The pieces that got everyone talking</Eyebrow>
          <Big size="large">Most discussed</Big>
          <TopPieces
            pieces={w.mostDiscussed}
            stat={responses}
            person={person}
            ink={THEMES.pink.ink}
          />
        </>
      ),
      share: {
        eyebrow: "Our most discussed piece this year",
        big: w.mostDiscussed[0].title,
        image: w.mostDiscussed[0].coverImage ?? undefined,
        caption: `by ${name(w.mostDiscussed[0].authorId)} · ${responses(
          w.mostDiscussed[0]
        )}`,
      },
    });
  }

  // 9. Lines of the Year, one slide each
  w.lines.slice(0, 3).forEach((line, i) => {
    slides.push({
      key: `line-${i}`,
      theme: "black",
      energy: 0.15,
      mood: "quiet",
      content: (
        <>
          <Eyebrow>
            {i === 0 ? "Lines of the year" : "Another line that stuck"}
          </Eyebrow>
          <blockquote
            className="wr-fade"
            style={{
              ...delay(250),
              margin: "24px 0 0",
              fontFamily: "var(--font-dm-serif-text)",
              fontSize: line.text.length > 160 ? "24px" : "32px",
              lineHeight: 1.3,
            }}
          >
            “{line.text}”
          </blockquote>
          <div className="wr-rise" style={{ ...delay(900), marginTop: 32 }}>
            <PersonChip person={person(line.authorId)} size={40} />
            <p
              style={{
                margin: "8px 0 0",
                fontFamily: "var(--font-dm-sans)",
                fontWeight: 300,
                fontSize: "16px",
              }}
            >
              from <em>{line.pieceTitle}</em>
            </p>
            <p
              style={{
                margin: "16px 0 0",
                fontFamily: "var(--font-dm-sans)",
                fontWeight: 700,
                fontSize: "12px",
              }}
            >
              {plural(line.responses, "person", "people")} responded
              {line.reactions.length > 0 && ` ${line.reactions.join(" ")}`}
            </p>
          </div>
        </>
      ),
      // Only the writer can share their own line outside the club
      share:
        line.authorId === viewerId
          ? {
              eyebrow: "One of our lines of the year",
              big: line.text,
              caption: `from ${line.pieceTitle}`,
              quote: true,
            }
          : undefined,
    });
  });

  // 10. The prompt that hit hardest
  if (w.topPrompt && w.riffs.length > 1) {
    const r = w.topPrompt;
    slides.push({
      key: "prompt",
      theme: "orange",
      energy: 0.65,
      content: (
        <>
          <Eyebrow>The riff that hit hardest</Eyebrow>
          <Big size="large">{r.title}</Big>
          {r.prompt && (
            <Card d={400} style={{ padding: 24, marginTop: 32 }}>
              <p
                style={{
                  margin: 0,
                  fontFamily: "var(--font-dm-sans)",
                  fontWeight: 300,
                  fontSize: "16px",
                  lineHeight: 1.6,
                }}
              >
                {r.prompt.length > 280
                  ? `${r.prompt.slice(0, 280).trim()}…`
                  : r.prompt}
              </p>
            </Card>
          )}
          <Caption d={r.prompt ? 800 : 300}>
            {plural(r.pieceCount, "piece")} · {plural(r.wordCount, "word")} ·{" "}
            {plural(r.responseCount, "response")}
          </Caption>
        </>
      ),
      share: {
        eyebrow: "The riff that hit hardest",
        big: r.title,
        caption: `${plural(r.wordCount, "word")} · ${plural(
          r.responseCount,
          "response"
        )}`,
      },
    });
  }

  // 11. Reading
  if (w.totals.reads > 0) {
    const pct = Math.round(w.reading.rate * 100);
    const readers = w.reading.readEverything.map(name);
    slides.push({
      key: "reading",
      theme: "purple",
      energy: 0.7,
      content: (
        <>
          <Eyebrow>As a club, you all read</Eyebrow>
          <Big>
            <CountUp
              value={pct}
              sound={sound}
              duration={1200}
              format={(n) => `${n}%`}
            />
          </Big>
          <Caption d={250}>of each other&apos;s pieces.</Caption>
          {readers.length > 0 && (
            <Card d={1700} style={{ padding: 24, marginTop: 40 }}>
              <Small bold>Read every single piece</Small>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 16,
                  marginTop: 12,
                }}
              >
                {w.reading.readEverything.map((id) => (
                  <PersonChip key={id} person={person(id)} size={32} />
                ))}
              </div>
            </Card>
          )}
        </>
      ),
      share: {
        eyebrow: "This year we read",
        big: `${pct}%`,
        caption: "of each other's pieces",
      },
    });
  }

  // 12. Writing pairs
  if (w.pairs.length > 0) {
    const top = w.pairs[0];
    slides.push({
      key: "pairs",
      theme: "yellow",
      energy: 0.8,
      content: (
        <>
          <Eyebrow>Who read whom</Eyebrow>
          <Big size="large">
            {name(top.readerId)} → {name(top.authorId)}
          </Big>
          <Caption>
            {name(top.readerId)} left{" "}
            {plural(
              top.responses,
              "comment or reaction",
              "comments and reactions"
            )}{" "}
            on {name(top.authorId)}&apos;s pieces, more than anyone.
          </Caption>
          <div
            style={{
              marginTop: 40,
              display: "flex",
              flexDirection: "column",
              gap: 20,
            }}
          >
            {w.pairs.map((pair, i) => (
              <Card
                key={`${pair.readerId}-${pair.authorId}`}
                d={600 + i * 150}
                style={{
                  padding: "12px 16px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <PersonChip person={person(pair.readerId)} size={32} />
                  <span aria-label="responded to">→</span>
                  <PersonChip person={person(pair.authorId)} size={32} />
                </span>
                <Small>{fmt(pair.responses)}</Small>
              </Card>
            ))}
          </div>
        </>
      ),
      share: {
        eyebrow: "Who read whom",
        big: `${name(top.readerId)} → ${name(top.authorId)}`,
        caption: plural(
          top.responses,
          "comment or reaction",
          "comments and reactions"
        ),
      },
    });
  }

  // 13. Showing up
  const { neverMissed, closestCalls, late, lateTotal } = w.showingUp;
  if (neverMissed.length || closestCalls.length || lateTotal) {
    const closest = closestCalls[0];
    let d = 300;
    const next = () => (d += 250);
    slides.push({
      key: "showing-up",
      theme: "white",
      energy: 0.6,
      content: (
        <>
          <Eyebrow>Showing up</Eyebrow>
          <Big size="large">Every deadline, more or less</Big>
          <div
            style={{
              marginTop: 32,
              display: "flex",
              flexDirection: "column",
              gap: 24,
            }}
          >
            {neverMissed.length > 0 && (
              <Card d={next()} style={{ padding: 24 }}>
                <Small bold>Turned in a piece for every riff</Small>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 16,
                    marginTop: 12,
                  }}
                >
                  {neverMissed.map((id) => (
                    <PersonChip key={id} person={person(id)} size={32} />
                  ))}
                </div>
              </Card>
            )}
            {closest && (
              <Card d={next()} style={{ padding: 24 }}>
                <Small bold>Cutting it close</Small>
                <p style={bodyText}>
                  {name(closest.personId)} turned in{" "}
                  <em>{closest.pieceTitle}</em> with{" "}
                  {minutesLabel(closest.minutesToSpare)} to spare.
                </p>
              </Card>
            )}
            {lateTotal > 0 && (
              <Card d={next()} style={{ padding: 24 }}>
                <Small bold>After the deadline</Small>
                <p style={bodyText}>
                  {plural(lateTotal, "piece")} came in late, from{" "}
                  {listNames(late.map((l) => name(l.personId)))}. Still counts.
                </p>
              </Card>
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
      theme: "black",
      energy: 0.9,
      content: (
        <>
          <Eyebrow>And between you all, the club shared</Eyebrow>
          <Big>{plural(w.totals.images, "image")}</Big>
          <ImageMosaic images={w.images} />
        </>
      ),
      share: {
        eyebrow: "This year we shared",
        big: plural(w.totals.images, "image"),
      },
    });
  }

  // 15. Soundtrack: the music steps back so the tracks can play
  if (w.soundtrack.length > 0) {
    slides.push({
      key: "soundtrack",
      theme: "green",
      energy: 0.2,
      mood: "duck",
      content: (
        <>
          <Eyebrow>The songs in the club&apos;s pieces</Eyebrow>
          <Big size="large">The soundtrack</Big>
          <div
            data-no-tap
            style={{
              marginTop: 32,
              display: "flex",
              flexDirection: "column",
              gap: 12,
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
                  style={{ border: "2px solid #000000", display: "block" }}
                />
                <Small>
                  {name(track.authorId)}, in <em>{track.pieceTitle}</em>
                </Small>
              </div>
            ))}
          </div>
        </>
      ),
    });
  }

  // 16. Close
  slides.push({
    key: "close",
    theme: "black",
    energy: 0.85,
    content: (
      <>
        <Eyebrow>That was {w.year}.</Eyebrow>
        <Big size="large">
          {w.nextRiff?.title
            ? `On to ${w.nextRiff.title}.`
            : "On to the next one."}
        </Big>
        <div
          data-no-tap
          className="wr-rise"
          style={{
            ...delay(500),
            marginTop: 48,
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

// #1 gets its cover, big, with the writer and the number under the title;
// #2 and #3 follow as plain lines of title and data
function TopPieces<T extends WrappedPiece>({
  pieces,
  stat,
  person,
  ink,
}: {
  pieces: T[];
  stat: (p: T) => string;
  person: (id: string) => WrappedPerson;
  ink: string;
}) {
  const [first, ...rest] = pieces;
  const rule = ink === "#FFFFFF" ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.2)";
  return (
    <div style={{ marginTop: 32 }}>
      <div style={{ display: "flex", gap: 20, alignItems: "flex-end" }}>
        <div
          className="wr-drop"
          style={{
            ...delay(300),
            position: "relative",
            width: "46%",
            maxWidth: "min(240px, 28vh)",
            flexShrink: 0,
            aspectRatio: "4 / 5",
            border: "2px solid #000000",
            boxShadow: "8px 8px 0 0 #000000",
            background: "#FFFFFF",
            overflow: "hidden",
          }}
        >
          <CoverArt
            piece={first}
            authorName={person(first.authorId).name}
            sizes="240px"
            titleSize={24}
          />
          <span
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: 40,
              height: 40,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "#EECF01",
              color: "#000000",
              borderRight: "2px solid #000000",
              borderBottom: "2px solid #000000",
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
              fontFamily: "var(--font-dm-serif-text)",
              fontSize: "24px",
              lineHeight: 1.2,
              display: "-webkit-box",
              WebkitLineClamp: 4,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {first.title}
          </div>
          <div style={{ marginTop: 12 }}>
            <PersonChip person={person(first.authorId)} size={32} ink={ink} />
          </div>
          <div
            style={{
              marginTop: 8,
              fontFamily: "var(--font-dm-sans)",
              fontWeight: 700,
              fontSize: "16px",
            }}
          >
            {stat(first)}
          </div>
        </div>
      </div>
      {rest.length > 0 && (
        <ol style={{ listStyle: "none", padding: 0, margin: "32px 0 0" }}>
          {rest.map((p, i) => (
            <li
              key={p.id}
              className="wr-rise"
              style={{
                ...delay(1000 + i * 150),
                display: "flex",
                alignItems: "baseline",
                gap: 12,
                padding: "12px 0",
                borderTop: `1px solid ${rule}`,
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
              <div style={{ minWidth: 0 }}>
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
                <Small bold>{person(p.authorId).name}</Small>{" "}
                <Small>· {stat(p)}</Small>
              </div>
            </li>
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
          background: "#00FF66",
          boxShadow: "8px 8px 0 0 #FFFFFF",
        }}
      >
        {nextLabel}
      </a>
      <button
        type="button"
        onClick={replay}
        style={{
          ...base,
          background: "#FFFFFF",
          boxShadow: "8px 8px 0 0 #01EFFC",
        }}
      >
        Replay
      </button>
    </>
  );
}
