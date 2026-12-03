"use client";

// Personal Wrapped's slides, in story order: the life of a riff told from one
// writer's side. The building blocks are in kit.tsx and slides other
// Wrappeds share are in shared-slides.tsx.

import { type CSSProperties } from "react";
import type { DeadlineStyle, PersonalWrapped } from "@/lib/wrapped";
import {
  ACCENTS,
  accentText,
  Big,
  Caption,
  CloseLinks,
  CountUp,
  HeroPerson,
  MUTED,
  inkOn,
  PersonAvatar,
  plural,
  RULE,
  Quote,
  RankRow,
  Small,
  Tag,
  WHITE,
  type SlideDef,
  type SlideSound,
} from "./kit";
import {
  imagesSlide,
  librarySlide,
  lineSlides,
  longestSlide,
  soundtrackSlide,
  summarySlide,
  topWordsSlide,
  wordsSlide,
} from "./shared-slides";
import { imageFileName } from "./save-image";
import { avatarUserOf, delay, RiffReel, WrappedPieceCard } from "./walls";
import AvatarStack from "@/components/shared/AvatarStack";

// The name each way of meeting deadlines gets, and its color
const DEADLINE_STYLES: Record<
  DeadlineStyle,
  { name: string; accent: string; side: string; range: string }
> = {
  early: {
    name: "Early Bird",
    accent: ACCENTS.green,
    side: "before",
    range: "7+ days early",
  },
  ontime: {
    name: "Right on Time",
    accent: ACCENTS.cyan,
    side: "before",
    range: "2–7 days early",
  },
  close: {
    name: "Buzzer Beater",
    accent: ACCENTS.yellow,
    side: "before",
    range: "Under 2 days early",
  },
  late: {
    name: "Fashionably Late",
    accent: ACCENTS.orange,
    side: "after",
    range: "After the deadline",
  },
};
// The names you didn't land on, on the deadline slide
const DIMMED = "rgba(255,255,255,0.4)";
// Earliest to latest, as the slide lists them
const DEADLINE_ORDER: DeadlineStyle[] = ["early", "ontime", "close", "late"];

// A gap to the deadline in words: days (to one decimal) from a day up, hours
// under that
function gapLabel(minutes: number): string {
  const abs = Math.abs(minutes);
  if (abs >= 24 * 60) {
    const days = Number((abs / (24 * 60)).toFixed(1));
    return `${days} ${days === 1 ? "day" : "days"}`;
  }
  return plural(Math.max(1, Math.round(abs / 60)), "hour");
}

// How long a piece took, in words: under an hour, hours under two days,
// then days
function durationLabel(minutes: number): string {
  if (minutes < 60) return "under an hour";
  if (minutes < 48 * 60) return plural(Math.round(minutes / 60), "hour");
  return plural(Math.round(minutes / (24 * 60)), "day");
}

// The most drafts the started-vs-finished slide draws a square for
const MAX_DRAFT_SQUARES = 120;

// Below these, a slide's figure is too thin to mean anything, so it's left
// out rather than shown with a shrug
const MIN_DEADLINE_RIFFS = 2; // an average of one deadline isn't a habit
const MIN_READABLE = 3; // pieces they could have read
const MIN_TOP_READER = 2; // responses from the person who read them most
const MIN_DISCUSSED_PEOPLE = 2; // people on their most discussed piece

export function buildPersonalSlides(
  w: PersonalWrapped,
  sound: SlideSound,
  actions: { replay: () => void; profileHref: string }
): SlideDef[] {
  const person = (id: string) => w.people[id];
  const name = (id: string) => person(id)?.name ?? "Someone";
  const slides: SlideDef[] = [];
  const add = (slide: SlideDef | null) => {
    if (slide) slides.push(slide);
  };
  const deadline = w.deadline && {
    ...w.deadline,
    ...DEADLINE_STYLES[w.deadline.style],
  };

  // The story follows the life of a riff from your side: your prompts, your
  // writing, your deadlines, your reading, your responses, then what stuck.

  // 1. Intro: your images tiled edge to edge
  slides.push({
    key: "intro",
    wall: w.images.length >= 8 ? w.images : undefined,
    energy: 0.1,
    mood: "quiet",
    dim: 0.62,
    content: (
      <>
        <Tag text={`${w.year} Wrapped`} accent={ACCENTS.green} />
        <Big>{w.me.name}</Big>
        <div className="wr-pop" style={{ ...delay(550), marginTop: 32 }}>
          <PersonAvatar person={w.me} size={64} ring={ACCENTS.green} />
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

  // 2. Your riffs, as their reveal cards
  if (w.riffs.length > 0) {
    slides.push({
      key: "riffs",
      energy: 0.45,
      content: (
        <>
          <Tag text="Your riffs" accent={ACCENTS.cyan} />
          <Big>{plural(w.totals.riffs, "riff")}</Big>
          <RiffReel riffs={w.riffs} accent={ACCENTS.cyan} />
        </>
      ),
    });
  }

  // 3–10. Your writing
  slides.push(librarySlide({ pieces: w.pieces, person }));

  // Started vs finished: a square for every draft begun that year, filled
  // for the ones turned in or published
  if (w.drafts.started >= 3) {
    const { started, finished } = w.drafts;
    const squares = Math.min(started, MAX_DRAFT_SQUARES);
    const filled = Math.round((finished / started) * squares);
    slides.push({
      key: "drafts",
      energy: 0.55,
      content: (
        <>
          <Tag text="Drafts" accent={ACCENTS.green} />
          <Big>
            {finished} of {started}
          </Big>
          <Caption d={250}>
            You started {plural(started, "draft")} this year and finished{" "}
            {finished === started ? "every one" : finished}.
          </Caption>
          <div
            aria-hidden="true"
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 6,
              marginTop: 32,
            }}
          >
            {Array.from({ length: squares }, (_, i) => (
              <span
                // A fixed row of squares that never reorders
                key={i}
                className="wr-pop"
                style={{
                  ...delay(450 + i * 25),
                  width: 18,
                  height: 18,
                  boxSizing: "border-box",
                  background: i < filled ? ACCENTS.green : "transparent",
                  border: `2px solid ${i < filled ? ACCENTS.green : RULE}`,
                }}
              />
            ))}
          </div>
        </>
      ),
    });
  }

  // How long a piece takes, from first word to finished
  if (w.process) {
    const { typicalMinutes, quickest, slowest } = w.process;
    const row = (label: string, p: typeof quickest, d: number) => (
      <li
        className="wr-rise"
        style={{
          ...delay(d),
          display: "flex",
          alignItems: "baseline",
          gap: 12,
          padding: "12px 0",
          borderTop: `1px solid ${RULE}`,
        }}
      >
        <span style={{ width: 72, flexShrink: 0 }}>
          <Small bold color={MUTED}>
            {label.toUpperCase()}
          </Small>
        </span>
        <span
          style={{
            flex: 1,
            minWidth: 0,
            fontFamily: "var(--font-dm-serif-text)",
            fontSize: "20px",
            lineHeight: 1.2,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {p.title}
        </span>
        <Small color={MUTED}>{durationLabel(p.minutes)}</Small>
      </li>
    );
    slides.push({
      key: "process",
      energy: 0.6,
      content: (
        <>
          <Tag text="First word to finished" accent={ACCENTS.orange} />
          <Big>{durationLabel(typicalMinutes)}</Big>
          <Caption d={250}>
            That&apos;s how long a piece usually took you, from starting the
            draft to turning it in.
          </Caption>
          <ol style={{ listStyle: "none", padding: 0, margin: "32px 0 0" }}>
            {row("Quickest", quickest, 600)}
            {row("Slowest", slowest, 750)}
          </ol>
        </>
      ),
    });
  }

  slides.push(wordsSlide({ words: w.totals.words, pieces: w.pieces, sound }));
  add(topWordsSlide({ words: w.topWords }));
  add(longestSlide({ pieces: w.longestPieces, person }));
  add(imagesSlide({ images: w.images, count: w.totals.images }));
  add(
    soundtrackSlide({
      tracks: w.soundtrack,
      title: "The songs in your pieces",
      name,
    })
  );

  // 9. Deadlines: your average gap to them, and what that makes you
  if (deadline && deadline.count >= MIN_DEADLINE_RIFFS) {
    const sign = deadline.averageMinutes > 0 ? "+" : "−";
    slides.push({
      key: "deadlines",
      energy: 0.75,
      content: (
        <>
          <Tag text="Deadlines" accent={deadline.accent} />
          <Big size="large">When did you hit submit?</Big>
          {/* All four, earliest to latest, so you can see where you land:
              yours filled in its color like a highlighter, the rest as
              thin outlines */}
          <ol
            style={{
              listStyle: "none",
              padding: 0,
              margin: "32px 0 0",
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            {DEADLINE_ORDER.map((style, i) => {
              const s = DEADLINE_STYLES[style];
              const mine = style === deadline.style;
              return (
                <li
                  key={style}
                  className={mine ? "wr-pop" : "wr-rise"}
                  style={{
                    ...delay(mine ? 900 : 300 + i * 100),
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    padding: mine ? "14px 16px" : "10px 16px",
                    background: mine ? s.accent : "transparent",
                    border: `2px solid ${mine ? s.accent : RULE}`,
                    boxShadow: mine ? `4px 4px 0 0 ${WHITE}` : undefined,
                  }}
                >
                  <span
                    style={{
                      fontFamily: "var(--font-dm-serif-text)",
                      fontSize: mine ? "28px" : "18px",
                      lineHeight: 1.1,
                      // Dimmed by color: the entrance animation owns opacity
                      color: mine ? inkOn(s.accent) : DIMMED,
                    }}
                  >
                    {s.name}
                  </span>
                  {mine && (
                    <span
                      style={{
                        fontFamily: "var(--font-dm-sans)",
                        fontWeight: 700,
                        fontSize: "16px",
                        color: inkOn(s.accent),
                        whiteSpace: "nowrap",
                      }}
                    >
                      {sign}
                      {gapLabel(deadline.averageMinutes)}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
          <Caption d={1150}>
            On average, you turned pieces in {gapLabel(deadline.averageMinutes)}{" "}
            {deadline.side} the deadline, across{" "}
            {plural(deadline.count, "riff")}.
          </Caption>
        </>
      ),
    });
  }

  // 10. Reading: how much of what you could read, you did
  if (w.reading.possible >= MIN_READABLE) {
    const pct = Math.round((w.reading.read / w.reading.possible) * 100);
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
            You read {w.reading.read} of the{" "}
            {plural(w.reading.possible, "piece")} you could.
          </Caption>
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
        </>
      ),
    });
  }

  // 11. Who you showed up for: how many comments, on how many pieces, and
  // the faces of everyone whose pieces they were on
  const r = w.responded;
  if (r.comments + r.reactions > 0) {
    // Reactions count as comments here (in Riff a reaction is a comment
    // that's an emoji), so it's one number
    const lead = r.comments + r.reactions;
    slides.push({
      key: "showed-up",
      energy: 0.85,
      content: (
        <>
          <Tag text="You showed up for" accent={ACCENTS.yellow} />
          <Big color={accentText(ACCENTS.yellow)} d={150}>
            <CountUp value={lead} sound={sound} />
          </Big>
          <Caption d={300}>
            {lead === 1 ? "comment" : "comments"} on {plural(r.pieces, "piece")}{" "}
            by {plural(r.writers.length, "writer")}.
          </Caption>
          <div className="wr-rise" style={{ ...delay(550), marginTop: 24 }}>
            <AvatarStack
              users={r.writers.map((x) => avatarUserOf(person(x.personId)))}
              size={40}
              borderColor={WHITE}
              style={{ flexWrap: "wrap", rowGap: 6 }}
            />
          </div>
          {r.topReaction && (
            <p
              className="wr-fade"
              style={{ ...delay(1300), margin: "32px 0 0" }}
            >
              <Small color={MUTED}>Your go-to reaction: {r.topReaction}</Small>
            </p>
          )}
        </>
      ),
    });
  }

  // 12. The pieces you showed up for most: the top one as its cover, the
  // next two as rows
  if (r.topPieces.length > 0) {
    const [first, ...rest] = r.topPieces;
    slides.push({
      key: "showed-up-pieces",
      energy: 0.75,
      content: (
        <>
          <Tag text="You showed up for" accent={ACCENTS.yellow} />
          <Big size="large">The pieces you kept coming back to</Big>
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
                  "--shadow": ACCENTS.yellow,
                  width: "min(200px, 40%)",
                  minWidth: 140,
                  flexShrink: 0,
                  boxShadow: `8px 8px 0 0 ${ACCENTS.yellow}`,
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
                  color: accentText(ACCENTS.yellow),
                }}
              >
                {plural(first.count, "comment")}
              </div>
              <Small color={MUTED}>
                from you on {name(first.authorId)}&apos;s piece
              </Small>
            </div>
          </div>
          {rest.length > 0 && (
            <ol style={{ listStyle: "none", padding: 0, margin: "32px 0 0" }}>
              {rest.map((p, i) => (
                <li
                  key={p.id}
                  className="wr-rise"
                  style={{
                    ...delay(1100 + i * 150),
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
                    <Small color={MUTED}>by {name(p.authorId)}</Small>
                  </div>
                  <Small color={MUTED}>{plural(p.count, "comment")}</Small>
                </li>
              ))}
            </ol>
          )}
        </>
      ),
    });
  }

  // 13. In your words: a few of the comments you left
  if (r.samples.length > 0) {
    slides.push({
      key: "your-words",
      energy: 0.5,
      mood: "quiet",
      content: (
        <>
          <Tag text="In your words" accent={ACCENTS.pink} />
          {r.samples.map((c, i) => (
            <Quote
              key={c.text}
              text={c.text}
              accent={ACCENTS.pink}
              d={300 + i * 450}
              style={{ marginTop: i === 0 ? 8 : 28 }}
            >
              on {c.pieceTitle} by {name(c.pieceAuthorId)}
              {c.replies > 0 &&
                ` · drew ${plural(c.replies, "reply", "replies")}`}
            </Quote>
          ))}
        </>
      ),
    });
  }

  // 14. Who read you: the people who responded to your writing most
  if (w.readers.length > 0 && w.readers[0].count >= MIN_TOP_READER) {
    const [first, ...rest] = w.readers;
    slides.push({
      key: "readers",
      energy: 0.8,
      content: (
        <>
          <Tag text="Who read you" accent={ACCENTS.cyan} />
          <HeroPerson
            person={person(first.personId)}
            accent={ACCENTS.cyan}
            figure={plural(first.count, "response")}
          />
          <Caption d={500}>Nobody responded to your writing more.</Caption>
          {rest.length > 0 && (
            <ol style={{ listStyle: "none", padding: 0, margin: "32px 0 0" }}>
              {rest.map((r, i) => (
                <RankRow
                  key={r.personId}
                  rank={i + 2}
                  person={person(r.personId)}
                  figure={plural(r.count, "response")}
                  d={900 + i * 150}
                />
              ))}
            </ol>
          )}
        </>
      ),
    });
  }

  // 15. Your most discussed piece: its cover, everyone who responded, and
  // the comment that started the biggest conversation
  if (
    w.mostDiscussed &&
    w.mostDiscussed.responderIds.length >= MIN_DISCUSSED_PEOPLE
  ) {
    const p = w.mostDiscussed;
    const counts = [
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
          <Big size="large">Your most talked-about piece</Big>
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
              <WrappedPieceCard piece={p} author={w.me} size="medium" />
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
                {plural(p.responderIds.length, "person", "people")}
              </div>
              <Small color={MUTED}>responded · {counts}</Small>
              <div style={{ marginTop: 12 }}>
                <AvatarStack
                  users={p.responderIds.map((id) => avatarUserOf(person(id)))}
                  size={32}
                  borderColor={WHITE}
                  style={{ flexWrap: "wrap", rowGap: 4 }}
                />
              </div>
            </div>
          </div>
          {p.topThread && (
            <Quote
              text={p.topThread.text}
              accent={ACCENTS.pink}
              d={1100}
              style={{ marginTop: 32 }}
            >
              {p.topThread.replies > 0
                ? `${name(p.topThread.authorId)}'s comment drew ${plural(p.topThread.replies, "reply", "replies")}`
                : name(p.topThread.authorId)}
            </Quote>
          )}
        </>
      ),
    });
  }

  // 16. Lines of the Year: your three most responded-to passages
  slides.push(...lineSlides({ lines: w.lines, person, name }));

  // 17. Summary: your year on one card, saveable as an image
  slides.push(
    summarySlide({
      fileName: imageFileName(w.me.name, w.year),
      images: w.images,
      title: w.me.name,
      year: w.year,
      topWords: w.topWords,
      numbers: [
        { value: w.totals.riffs, one: "riff" },
        { value: w.totals.pieces, one: "piece" },
        { value: w.totals.words, one: "word" },
        { value: w.totals.images, one: "image" },
        { value: w.reading.read, one: "piece read", many: "pieces read" },
        {
          value: w.responded.comments + w.responded.reactions,
          one: "comment given",
          many: "comments given",
        },
        {
          value: w.responsesReceived,
          one: "response received",
          many: "responses received",
        },
      ],
      feature: null,
    })
  );

  // 18. Close
  slides.push({
    key: "close",
    energy: 0.85,
    dim: 0.55,
    content: (
      <>
        <Tag text={`That was ${w.year}`} accent={ACCENTS.cyan} />
        <Big size="large">On to the next one.</Big>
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
            nextRiffHref={actions.profileHref}
            nextLabel="Go to your profile"
            replay={actions.replay}
          />
        </div>
      </>
    ),
  });

  return slides;
}
