"use client";

// Personal Wrapped's slides, in story order: the life of a riff told from one
// writer's side. The building blocks are in kit.tsx and slides other
// Wrappeds share are in shared-slides.tsx.

import type { DeadlineStyle, PersonalWrapped } from "@/lib/wrapped";
import {
  ACCENTS,
  accentText,
  Big,
  Caption,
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
  closeSlide,
  discussedSlide,
  FeaturedPiece,
  imagesSlide,
  introSlide,
  PieceRows,
  readingSlide,
  riffsSlide,
  librarySlide,
  lineSlides,
  soundtrackSlide,
  summarySlide,
  topWordsSlide,
  wordsSlide,
} from "./shared-slides";
import { imageFileName } from "./save-image";
import { avatarUserOf, delay } from "./walls";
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

// A gap to the deadline in words: days (to one decimal) from a day up,
// hours under that, and "under an hour" for the last hour
function gapLabel(minutes: number): string {
  const abs = Math.abs(minutes);
  if (abs >= 24 * 60) {
    const days = Number((abs / (24 * 60)).toFixed(1));
    return `${days} ${days === 1 ? "day" : "days"}`;
  }
  if (abs < 60) return "under an hour";
  return plural(Math.round(abs / 60), "hour");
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

  // 1. Intro: your images tiled edge to edge, your name and face
  slides.push(
    introSlide({
      year: w.year,
      title: w.me.name,
      images: w.images,
      children: (
        <div className="wr-pop" style={{ ...delay(550), marginTop: 32 }}>
          <PersonAvatar person={w.me} size={64} ring={ACCENTS.green} />
        </div>
      ),
    })
  );

  // 2. Your riffs, as their reveal cards
  add(riffsSlide({ riffs: w.riffs, tag: "Your riffs" }));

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
  add(imagesSlide({ images: w.images, count: w.totals.images }));
  add(
    soundtrackSlide({
      tracks: w.soundtrack,
      title: "Your songs",
    })
  );

  // 9. Deadlines: your average gap to them, and what that makes you
  if (deadline && deadline.count >= MIN_DEADLINE_RIFFS) {
    // No sign for a gap under an hour: it's about on time either way
    const sign =
      Math.abs(deadline.averageMinutes) < 60
        ? ""
        : deadline.averageMinutes > 0
          ? "+"
          : "−";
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
    slides.push(
      readingSlide({
        pct: Math.round((w.reading.read / w.reading.possible) * 100),
        sound,
        caption: `You read ${w.reading.read} of the ${plural(w.reading.possible, "piece")} you could.`,
      })
    );
  }

  // 11. Your comments: how many, on how many pieces, and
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
          <Tag text="Your comments" accent={ACCENTS.yellow} />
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
        </>
      ),
    });
  }

  // 12. The pieces you loved: the ones you commented on most, the top one as
  // its cover, the next two as rows
  if (r.topPieces.length > 0) {
    const [first, ...rest] = r.topPieces;
    slides.push({
      key: "showed-up-pieces",
      energy: 0.75,
      content: (
        <>
          <Tag text="Your comments" accent={ACCENTS.yellow} />
          <Big size="large">The pieces you loved</Big>
          <FeaturedPiece
            piece={first}
            author={person(first.authorId)}
            accent={ACCENTS.yellow}
            figure={plural(first.count, "comment")}
            figureColor={accentText(ACCENTS.yellow)}
            detail={`from you on ${name(first.authorId)}'s piece`}
          />
          <PieceRows
            d={1100}
            rows={rest.map((p) => ({
              id: p.id,
              title: p.title,
              detail: `by ${name(p.authorId)}`,
              side: <Small color={MUTED}>{plural(p.count, "comment")}</Small>,
            }))}
          />
        </>
      ),
    });
  }

  // 13. Comments, in your words: a few of the comments you left
  if (r.samples.length > 0) {
    slides.push({
      key: "your-words",
      energy: 0.5,
      mood: "quiet",
      content: (
        <>
          <Tag text="Comments, in your words" accent={ACCENTS.pink} />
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

  // 14. Your readers: the people who responded to your writing most
  if (w.readers.length > 0 && w.readers[0].count >= MIN_TOP_READER) {
    const [first, ...rest] = w.readers;
    slides.push({
      key: "readers",
      energy: 0.8,
      content: (
        <>
          <Tag text="Your readers" accent={ACCENTS.cyan} />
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

  // 15. You sparked conversations: your piece that reached the most people
  if (
    w.mostDiscussed &&
    w.mostDiscussed.responderIds.length >= MIN_DISCUSSED_PEOPLE
  ) {
    add(
      discussedSlide({
        pieces: [w.mostDiscussed],
        heading: "You sparked conversations",
        person,
        name,
      })
    );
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
  slides.push(
    closeSlide({
      year: w.year,
      heading: "On to the next one.",
      next: { href: actions.profileHref, label: "Go to your profile" },
      replay: actions.replay,
    })
  );

  return slides;
}
