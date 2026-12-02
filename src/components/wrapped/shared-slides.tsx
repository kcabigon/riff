"use client";

// Slides every Wrapped can show (club and personal), each made from plain data
// so it doesn't care whose year it is. A maker returns null (or no slides)
// when there's too little to show. Each Wrapped decides its own order.

import type { WrappedLine, WrappedPerson, WrappedPiece } from "@/lib/wrapped";
import { FittedPassage } from "./passage";
import {
  ACCENTS,
  accentText,
  Big,
  Caption,
  CountUp,
  LengthBars,
  MUTED,
  PersonAvatar,
  plural,
  Small,
  Tag,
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
  sound,
}: {
  words: number;
  sound: SlideSound;
}): SlideDef {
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

// Soundtrack: the songs in the pieces, as players; the music steps back so
// they can play
export function soundtrackSlide({
  tracks,
  title,
  name,
}: {
  tracks: { embedUrl: string; pieceTitle: string; authorId: string }[];
  title: string; // e.g. "The songs in the club's pieces"
  name: (id: string) => string;
}): SlideDef | null {
  if (tracks.length === 0) return null;
  return {
    key: "soundtrack",
    energy: 0.2,
    mood: "duck",
    content: (
      <>
        <Tag text="The soundtrack" accent={ACCENTS.green} />
        <Big size="large">{title}</Big>
        <div
          data-no-tap
          style={{
            marginTop: 32,
            display: "flex",
            flexDirection: "column",
            gap: 16,
          }}
        >
          {tracks.slice(0, 5).map((track, i) => (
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
  };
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
