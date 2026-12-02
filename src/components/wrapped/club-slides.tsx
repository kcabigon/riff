"use client";

import { type CSSProperties } from "react";
import Image from "next/image";
import AvatarStack from "@/components/shared/AvatarStack";
import RiffMark from "@/components/shared/RiffMark";
import type { ClubWrapped } from "@/lib/wrapped";
import { getRiffDisplayTitle } from "@/lib/riff-utils";
import {
  imagesSlide,
  librarySlide,
  lineSlides,
  longestSlide,
  soundtrackSlide,
  topWordsSlide,
  wordsSlide,
} from "./shared-slides";
import {
  ACCENTS,
  accentText,
  Big,
  Caption,
  CloseLinks,
  CountUp,
  fmt,
  HeroAvatar,
  HeroPerson,
  inSequence,
  lateLabel,
  listNames,
  MUTED,
  PairName,
  PersonAvatar,
  PersonChip,
  plural,
  Quote,
  RankRow,
  RULE,
  Section,
  type SlideDef,
  type SlideSound,
  Small,
  Tag,
  WHITE,
} from "./kit";

import { imageFileName } from "./save-image";
import SavableCard from "./SavableCard";
import {
  avatarUserOf,
  CoverFan,
  delay,
  RiffReel,
  WrappedPieceCard,
  WrappedRiffCard,
} from "./walls";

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
  const add = (slide: SlideDef | null) => {
    if (slide) slides.push(slide);
  };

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
  slides.push(librarySlide({ pieces: w.pieces, person }));

  // 5. Words written, opening the writing half (comments get their own
  // slide once the reading starts)
  slides.push(wordsSlide({ words: w.totals.words, sound }));

  // 6. The words you all used most: right after the word count, the words
  // themselves
  add(topWordsSlide({ words: w.topWords }));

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

  // 8. Longest pieces
  add(longestSlide({ pieces: w.longestPieces, person }));

  // 9. Images: every one
  add(imagesSlide({ images: w.images, count: w.totals.images }));

  // 10. Soundtrack
  add(
    soundtrackSlide({
      tracks: w.soundtrack,
      title: "The songs in the club's pieces",
      name,
    })
  );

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
  slides.push(...lineSlides({ lines: w.lines, person, name }));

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
function SummarySlide({ w }: { w: ClubWrapped }) {
  return (
    <SavableCard
      fileName={imageFileName(w.club.name, w.year)}
      renderCard={(forImage) => <SummaryCard w={w} forImage={forImage} />}
    />
  );
}

function SummaryCard({
  w,
  forImage = false,
}: {
  w: ClubWrapped;
  // The copy the saved image is made from (see SavableCard): gets a solid
  // background; on screen the frame's shows through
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
      style={
        {
          width: "100%",
          height: "100%",
          background: forImage ? "#000000" : undefined,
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
          <Tag text={`${w.year} Wrapped`} accent={ACCENTS.green} gap={10} />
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
