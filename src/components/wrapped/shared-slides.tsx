"use client";

// Slides every Wrapped can show (club and personal), each made from plain data
// so it doesn't care whose year it is. A maker returns null (or no slides)
// when there's too little to show. Each Wrapped decides its own order.

import type { CSSProperties, ReactNode } from "react";
import type {
  WrappedLine,
  WrappedPerson,
  WrappedPiece,
  WrappedTrack,
} from "@/lib/wrapped";
import Image from "next/image";
import RiffMark from "@/components/shared/RiffMark";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { FittedPassage } from "./passage";
import SavableCard from "./SavableCard";
import {
  ACCENTS,
  accentText,
  Big,
  Caption,
  fmt,
  CountUp,
  LengthBars,
  MUTED,
  PersonAvatar,
  plural,
  RULE,
  Small,
  Tag,
  WHITE,
  wordHash,
  type SlideDef,
  type SlideSound,
} from "./kit";
import { delay, ImageMosaic, LibraryWall } from "./walls";

type PersonOf = (id: string) => WrappedPerson;

// The library: every piece of the year, as a wall of covers
export function librarySlide({
  pieces,
  person,
}: {
  pieces: WrappedPiece[];
  person: PersonOf;
}): SlideDef {
  return {
    key: "library",
    energy: 0.6,
    content: (
      <>
        <Tag text="The library" accent={ACCENTS.green} />
        <Big>{plural(pieces.length, "piece")}</Big>
        <LibraryWall pieces={pieces} person={person} />
      </>
    ),
  };
}

// Words written, counting up
export function wordsSlide({
  words,
  pieces,
  sound,
}: {
  words: number;
  pieces: WrappedPiece[]; // every piece, for the average and the longest
  sound: SlideSound;
}): SlideDef {
  // The main count lands first (350ms + 1600ms), then these two
  const average = pieces.length ? Math.round(words / pieces.length) : 0;
  const longest = pieces.reduce<WrappedPiece | null>(
    (best, p) => (!best || p.wordCount > best.wordCount ? p : best),
    null
  );
  const figure = (
    value: number,
    label: ReactNode,
    delayMs: number,
    d: number
  ) => (
    <div className="wr-rise" style={{ ...delay(d), minWidth: 0 }}>
      <div
        style={{
          fontFamily: "var(--font-dm-sans)",
          fontWeight: 700,
          fontSize: "28px",
          lineHeight: 1.1,
        }}
      >
        <CountUp value={value} sound={sound} delayMs={delayMs} duration={900} />
      </div>
      <Small color={MUTED}>{label}</Small>
    </div>
  );
  return {
    key: "words",
    energy: 0.85,
    content: (
      <>
        <Tag text="By the numbers" accent={ACCENTS.yellow} />
        <Big color={accentText(ACCENTS.yellow)} d={150}>
          <CountUp value={words} sound={sound} />
        </Big>
        <Caption d={300}>words written</Caption>
        {pieces.length >= 2 && longest && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 24,
              marginTop: 32,
              paddingTop: 20,
              borderTop: `1px solid ${RULE}`,
            }}
          >
            {figure(average, "words per piece, on average", 2100, 1800)}
            {figure(
              longest.wordCount,
              <>
                in the longest, <em>{longest.title}</em>
              </>,
              2400,
              2100
            )}
          </div>
        )}
      </>
    ),
  };
}

// The words used most: the top one big, the rest as a cloud sized by use.
// Needs five to make a cloud.
export function topWordsSlide({
  words,
}: {
  words: { word: string; count: number }[];
}): SlideDef | null {
  if (words.length < 5) return null;
  const [lead, ...ranked] = words;
  // Mixed (the same way every time) so big and small words share lines,
  // like a cloud rather than a ranked list
  const cloud = [...ranked].sort((a, b) => wordHash(a.word) - wordHash(b.word));
  const most = ranked[0]?.count ?? 1;
  const least = ranked[ranked.length - 1]?.count ?? 1;
  return {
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
  };
}

// Longest pieces: each one a bar cut from its own cover, as long as its word
// count
export function longestSlide({
  pieces,
  person,
}: {
  pieces: WrappedPiece[];
  person: PersonOf;
}): SlideDef | null {
  if (pieces.length === 0) return null;
  return {
    key: "longest",
    energy: 0.5,
    content: (
      <>
        <Tag text="The long reads" accent={ACCENTS.orange} />
        <Big size="large">Longest pieces</Big>
        <LengthBars pieces={pieces} person={person} accent={ACCENTS.orange} />
      </>
    ),
  };
}

// Images: every one, as a mosaic. Needs four to make one.
export function imagesSlide({
  images,
  count,
}: {
  images: string[]; // what the mosaic shows (may be capped)
  count: number; // how many there were in all
}): SlideDef | null {
  if (images.length < 4) return null;
  return {
    key: "images",
    energy: 0.9,
    dim: 0.9,
    content: (
      <>
        <Tag text="The images" accent={ACCENTS.pink} />
        <Big>{plural(count, "image")}</Big>
        <ImageMosaic images={images} />
      </>
    ),
  };
}

// Soundtrack: the songs in the pieces, each as its cover and name with the
// piece it came from. Nothing to play or tap, so the score keeps going.
export function soundtrackSlide({
  tracks,
  title,
  name,
}: {
  tracks: WrappedTrack[];
  title: string; // short enough for one line on a phone: "Your songs"
  // Who wrote each piece, for club Wrapped; left out for your own
  name?: (id: string) => string;
}): SlideDef | null {
  if (tracks.length === 0) return null;
  return {
    key: "soundtrack",
    energy: 0.6,
    content: (
      <>
        <Tag text="The soundtrack" accent={ACCENTS.green} />
        <Big size="large">{title}</Big>
        <SoundtrackGrid tracks={tracks} name={name} />
      </>
    ),
  };
}

// Screen height the Soundtrack slide keeps for everything but the covers:
// the story's padding (152px) and the tag and one-line heading (~150px)
const SOUNDTRACK_RESERVED = 300;
// Each song's text under its cover: a gap, up to two lines of title and the
// "from" line
const SOUNDTRACK_TEXT = 72;
const SOUNDTRACK_ROW_GAP = 16;
const SOUNDTRACK_COLUMN_GAP = 20;
const SOUNDTRACK_MAX_COVER = 200;

// The covers as a grid sized to fit the screen: as big as the width allows,
// shrinking when there are more rows to fit in the height. Phones show two
// across for up to four songs and three across for five or six (bigger
// covers than three rows of two); wider screens always three across.
function SoundtrackGrid({
  tracks,
  name,
}: {
  tracks: WrappedTrack[];
  name?: (id: string) => string;
}) {
  const phone = useMediaQuery("(max-width: 480px)");
  // Never more columns than songs, so one or two songs get bigger covers
  const columns = Math.min(phone && tracks.length <= 4 ? 2 : 3, tracks.length);
  const rows = Math.ceil(tracks.length / columns);
  const byWidth = `calc((100% - ${(columns - 1) * SOUNDTRACK_COLUMN_GAP}px) / ${columns})`;
  const byHeight = `calc((100dvh - ${SOUNDTRACK_RESERVED + rows * SOUNDTRACK_TEXT + (rows - 1) * SOUNDTRACK_ROW_GAP}px) / ${rows})`;
  const cover = `min(${byWidth}, ${byHeight}, ${SOUNDTRACK_MAX_COVER}px)`;
  return (
    <ol
      style={{
        listStyle: "none",
        padding: 0,
        margin: "32px 0 0",
        display: "grid",
        gridTemplateColumns: `repeat(${columns}, ${cover})`,
        gap: `${SOUNDTRACK_ROW_GAP}px ${SOUNDTRACK_COLUMN_GAP}px`,
      }}
    >
      {tracks.map((track, i) => (
        <li
          key={track.id}
          className="wr-rise"
          style={{ ...delay(300 + i * 120), minWidth: 0 }}
        >
          <div
            style={{
              position: "relative",
              aspectRatio: "1 / 1",
              border: `2px solid ${WHITE}`,
              boxShadow: `6px 6px 0 0 ${ACCENTS.green}`,
              background: "#000000",
            }}
          >
            {track.coverUrl && (
              <Image
                src={track.coverUrl}
                alt=""
                fill
                sizes="200px"
                style={{ objectFit: "cover" }}
              />
            )}
          </div>
          <div
            style={{
              marginTop: 10,
              fontFamily: "var(--font-dm-serif-text)",
              fontSize: "18px",
              lineHeight: 1.2,
              // Up to two lines, then an ellipsis
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {track.title}
          </div>
          <div
            style={{
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            <Small color={MUTED}>
              from <em>{track.pieceTitle}</em>
              {name && ` by ${name(track.authorId)}`}
            </Small>
          </div>
        </li>
      ))}
    </ol>
  );
}

// Lines of the Year: one slide per line, each over its own piece's cover
export function lineSlides({
  lines,
  person,
  name,
}: {
  lines: WrappedLine[];
  person: PersonOf;
  name: (id: string) => string;
}): SlideDef[] {
  return lines.map((line) => ({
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
  }));
}

// ── Summary card ────────────────────────────────────────────────────────────
// The summary slide: the whole year on one 9:16 card, saveable as an image
// (see SavableCard). Two rows of the year's images with the title and year
// over them, the top words beside the numbers, one featured line, and where
// it was made.
export interface SummaryContent {
  images: string[]; // covers first, then images from inside pieces
  title: string; // the club's name, or the person's
  year: number;
  topWords: { word: string; count: number }[];
  // Zeros are left out. many is the plural when it isn't one + "s"
  numbers: { value: number; one: string; many?: string }[];
  // One highlighted line under the numbers (riff of the year, deadlines)
  feature: { label: string; accent: string; text: string } | null;
}

const SUMMARY_COLUMNS = 6;
const SUMMARY_TILES = SUMMARY_COLUMNS * 2;

export function summarySlide(
  content: SummaryContent & { fileName: string }
): SlideDef {
  return {
    key: "summary",
    energy: 0.7,
    dim: 0.8,
    content: (
      <SavableCard
        fileName={content.fileName}
        renderCard={(forImage) => (
          <SummaryCard {...content} forImage={forImage} />
        )}
      />
    ),
  };
}

function SummaryCard({
  images,
  title,
  year,
  topWords,
  numbers: allNumbers,
  feature,
  forImage = false,
}: SummaryContent & {
  // The copy the saved image is made from (see SavableCard): gets a solid
  // background; on screen the frame's shows through
  forImage?: boolean;
}) {
  // Covers first, then images from inside pieces (the order images come in).
  // Two rows of six from six images up (repeating to fill twelve); with
  // fewer, one row of each image, so the card never has an empty gap
  const twoRows = images.length >= SUMMARY_COLUMNS;
  const columns = twoRows ? SUMMARY_COLUMNS : images.length;
  const tiles = twoRows
    ? Array.from({ length: SUMMARY_TILES }, (_, i) => {
        const src = images[i % images.length];
        // An image repeated to fill the rows gets its own key
        return { src, key: `${src}#${Math.floor(i / images.length)}` };
      })
    : images.map((src) => ({ src, key: src }));
  const numbers = allNumbers.filter((n) => n.value > 0);
  // As many words as numbers, so the two columns end together
  const words = topWords.slice(0, numbers.length);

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
                gridTemplateColumns: `repeat(${columns}, 1fr)`,
                gridTemplateRows: twoRows ? "1fr 1fr" : "1fr",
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
          <Tag text={`${year} Wrapped`} accent={ACCENTS.green} gap={10} />
          <div
            style={{
              fontFamily: "var(--font-dm-serif-text)",
              fontSize: "32px",
              lineHeight: 1,
              overflowWrap: "anywhere",
            }}
          >
            {title}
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
                  {n.value === 1 ? n.one : (n.many ?? `${n.one}s`)}
                </Small>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {feature && (
        <div style={rule}>
          {label(feature.label, feature.accent)}
          <div
            style={{
              fontFamily: "var(--font-dm-serif-text)",
              fontSize: "24px",
              lineHeight: 1.2,
            }}
          >
            {feature.text}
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
