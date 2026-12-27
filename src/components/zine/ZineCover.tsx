"use client";

import { useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import {
  darkNoiseTileStyle,
  noiseTileStyle,
} from "@/components/NoiseBackground";
import type { PrintedPiece } from "@/components/magazine/book/parts";
import { fitToWidth, fitUntil } from "@/components/magazine/fitText";
import {
  DARK_NOISE,
  MATCH_NAME,
  NOISE,
  PAPER_COLORS,
  backgroundOf,
  drips,
  edgeColorOf,
  edgeOf,
  fontsOf,
  inkOf,
  inkOn,
  inkOnLight,
  nameColorOf,
  takesNameColor,
} from "./covers";
import { randomFrom, shuffled } from "./chance";
import Collage, { CutOutLetters } from "./Collage";
import { drip } from "./drip";
import { fontVariables } from "./fonts";
import { FullPhoto } from "./FullPhoto";
import Scrapbook from "./Scrapbook";
import { useInked, useNameArea } from "./photoInk";
import type { BackPaper, CoverChoice, CoverStyle } from "./types";

// Pieces listed on a color cover; past that, just the writers' names
const MAX_LISTED = 12;
// A club banner taller than this (width over height) is cropped to it
const TALLEST_BANNER = 1.4;
// Characters in a name that still looks good on one line
const SHORT_NAME = 18;

/** Everyone in the zine once, in the order they appear. */
export const writerNames = (pieces: PrintedPiece[]) =>
  [...new Map(pieces.map((p) => [p.author.id, p.author.name])).values()].join(
    ", "
  );

/**
 * Changes each time fonts come in: some of a collage's letters are in ones
 * that only load once they're used, and its type is fitted again then.
 */
export function useFontsLoaded(): number {
  const [loads, setLoads] = useState(0);
  useEffect(() => {
    const count = () => setLoads((n) => n + 1);
    document.fonts?.addEventListener("loadingdone", count);
    return () => document.fonts?.removeEventListener("loadingdone", count);
  }, []);
  return loads;
}

/** Shrinks a cover's type, biggest first, until its words fit. */
export function fitCover(root: HTMLElement) {
  const boxes = [...root.querySelectorAll<HTMLElement>(".zn-cover-words")];
  const type = [...root.querySelectorAll<HTMLElement>("[data-fit]")].sort(
    (a, b) => Number(a.dataset.fit) - Number(b.dataset.fit)
  );
  type.forEach((el) => fitToWidth(el));
  // Each only so far at first; then again, as far as it takes
  for (const smallest of [0.45, 0.15]) {
    for (const el of type) {
      const box = boxes.find((b) => b.contains(el));
      if (!box) continue;
      fitUntil(el, () => box.scrollHeight > box.clientHeight + 1, smallest);
    }
  }
}

/** Photos in a row, or two rows when there are more than three. */
function Half({
  photos,
  draw,
}: {
  photos: string[];
  draw: (src: string) => ReactNode;
}) {
  const columns =
    photos.length > 3 ? Math.ceil(photos.length / 2) : photos.length;
  return (
    <div
      className="zn-cover-half"
      style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}
    >
      {photos.map(draw)}
    </div>
  );
}

/**
 * The front cover, on a sheet of its own size. Type marked data-fit is shrunk
 * by fitCover once it's drawn.
 */
export default function ZineCover({
  cover,
  style,
  photo,
  photos,
  banner,
  pieces,
  names,
  bannerSize,
}: {
  cover: CoverChoice;
  style: CoverStyle;
  photo: string | null;
  // For the templates with more than one
  photos: string[];
  banner: string | null;
  pieces: PrintedPiece[];
  names: string;
  bannerSize: { width: number; height: number } | null;
}) {
  const background = backgroundOf(cover, style) ?? "#FFFFFF";
  const dark = background === DARK_NOISE;
  const noisy = background === NOISE || dark;
  const focus = cover.focus[cover.photo ?? ""];
  const twoInks = style === "two-ink";
  const printed = useInked(
    twoInks ? photo : null,
    inkOf(cover),
    noisy ? "#FFFFFF" : background
  );
  const nameArea = useNameArea(style === "poster" ? photo : null, focus);
  const ink = noisy
    ? dark
      ? "#FFFFFF"
      : "#000000"
    : twoInks
      ? inkOf(cover)
      : style === "poster"
        ? inkOnLight(nameArea?.average ?? 1)
        : inkOn(background);
  const shaded = style === "photo" || style === "full-grid";
  const nameColor = takesNameColor(style)
    ? (nameColorOf(cover, style) ?? ink)
    : ink;
  const edge = edgeOf(cover, style);
  const edgeColor = edgeColorOf(cover);
  const { seed = 0, colorSeed = 0 } = cover;
  const draw = (src: string) => (
    <div key={src} className="zn-cover-photo">
      <FullPhoto src={src} focus={cover.focus[src]} />
    </div>
  );
  // (one from this computer has a new address every time)
  const one = photo && (
    <div className="zn-cover-photo">
      <FullPhoto src={photo} focus={focus} drawn={printed} />
    </div>
  );

  // Colored paper that isn't the color of what it's on
  const papers = shuffled(
    PAPER_COLORS.filter((color) => color !== background),
    randomFrom(colorSeed)
  );
  const namePaper = papers[0];
  // (a photo printed in black needs a light one)
  const accent = papers.find((color) => inkOn(color) === "#000000");
  const badgePaper = papers.find((color) => color !== accent) ?? papers[1];

  const name = (
    <h1
      data-fit="1"
      data-words="name"
      // A short name goes across the page on one line
      data-short={cover.name.length <= SHORT_NAME}
      style={{
        color: nameColor,
        textShadow: drips(style) ? drip(background) : undefined,
      }}
    >
      {style === "collage" ? (
        <CutOutLetters
          text={cover.name}
          seed={seed}
          colorSeed={colorSeed}
          background={background}
        />
      ) : style === "scrapbook" ? (
        <span style={{ background: namePaper, color: inkOn(namePaper) }}>
          {cover.name}
        </span>
      ) : (
        cover.name
      )}
    </h1>
  );
  const issue = (cover.issue || cover.date) && (
    <p className="zn-cover-issue">
      <span data-words="issue">{cover.issue}</span>
      <span data-words="date">{cover.date}</span>
    </p>
  );
  const title = cover.title && (
    <p className="zn-cover-title" data-fit="2" data-words="title">
      {cover.title}
    </p>
  );
  const writers = cover.writers && (
    <p className="zn-cover-names" data-fit="3" data-words="writers">
      {names}
    </p>
  );
  // The issue number, or the date without one
  const number = (
    <span data-words={cover.issue ? "issue" : "date"}>
      {cover.issue || cover.date}
    </span>
  );
  // The title and number on one line
  const line = (cover.title || cover.issue || cover.date) && (
    <p className="zn-cover-line" data-fit="2">
      <span data-words="title">{cover.title}</span>
      {number}
    </p>
  );
  // The black band of Riff's volume covers
  const band = (
    <div className="zn-cover-band">
      <p data-fit="0">
        <span data-words="name">{cover.name}</span>
        {number}
      </p>
    </div>
  );

  const body = () => {
    switch (style) {
      case "photo":
      case "full-grid":
        return (
          <>
            {style === "photo" ? (
              <div className="zn-cover-back">{one}</div>
            ) : (
              <div
                className="zn-cover-back zn-cover-mosaic"
                data-count={photos.length}
              >
                {photos.map(draw)}
              </div>
            )}
            <div className="zn-cover-words">
              {issue}
              {name}
              <div className="zn-cover-foot">
                {title}
                {writers}
              </div>
            </div>
          </>
        );
      // As on old travel magazines: the photo is the cover, left as it is
      case "poster":
        return (
          <>
            <div className="zn-cover-back">{one}</div>
            <div className="zn-cover-words">
              {name}
              {line}
            </div>
          </>
        );
      case "two-ink":
        return (
          <div className="zn-cover-stack">
            <div className="zn-cover-head">
              <div className="zn-cover-words">
                {name}
                {line}
              </div>
            </div>
            {one}
          </div>
        );
      // One small photo and a lot of empty page
      case "minimal":
        return (
          <div className="zn-cover-words">
            {name}
            {one}
            {line}
          </div>
        );
      case "collage":
        return (
          <>
            <Collage
              photos={photos}
              focus={cover.focus}
              seed={seed}
              accent={accent ?? "#FFFFFF"}
            >
              {(cover.issue || cover.date) && (
                <p
                  className="zn-collage-badge"
                  style={{ background: badgePaper, color: inkOn(badgePaper) }}
                >
                  {number}
                </p>
              )}
              <div className="zn-collage-words">
                {cover.title && (
                  <p data-words="title">
                    <span>{cover.title}</span>
                  </p>
                )}
                {cover.writers && <p data-words="writers">{names}</p>}
              </div>
            </Collage>
            <div className="zn-cover-words">{name}</div>
          </>
        );
      case "framed":
      case "framed-grid":
        return (
          <div className="zn-cover-words">
            {name}
            {issue}
            <div
              className="zn-cover-frame"
              data-count={style === "framed" ? 1 : photos.length}
            >
              {style === "framed" ? one : photos.map(draw)}
            </div>
            {title}
            {writers}
          </div>
        );
      case "grid": {
        const half = Math.floor(photos.length / 2);
        return (
          <div className="zn-cover-stack">
            <Half photos={photos.slice(0, half)} draw={draw} />
            {band}
            <Half photos={photos.slice(half)} draw={draw} />
          </div>
        );
      }
      case "scrapbook":
        return (
          <Scrapbook
            photos={photos}
            focus={cover.focus}
            // (the piece a photo comes from)
            captions={Object.fromEntries(
              photos.map((src) => [
                src,
                pieces.find(
                  (p) => p.coverImage === src || p.content.includes(src)
                )?.title ?? "",
              ])
            )}
            seed={seed}
            colorSeed={colorSeed}
            background={background}
          >
            <div className="zn-cover-words">
              {name}
              {title}
            </div>
            {(cover.issue || cover.date) && (
              <p
                className="zn-sticker"
                style={{ background: papers[1], color: inkOn(papers[1]) }}
              >
                {number}
              </p>
            )}
            {cover.writers && (
              <p className="zn-signed" data-words="writers">
                {names}
              </p>
            )}
          </Scrapbook>
        );
      // The club's own name, dripping like Riff's
      case "riff":
      case "riff-small":
        return (
          <div className="zn-cover-words">
            {issue}
            {name}
          </div>
        );
      // Riff's logo in the band, and the words in the corners
      case "riff-band": {
        const light = ink === "#FFFFFF";
        const corners = [
          { at: "top-left", words: "name", text: cover.name },
          {
            at: "top-right",
            words: cover.issue ? "issue" : "date",
            text: cover.issue || cover.date,
          },
          { at: "bottom-left", words: "title", text: cover.title },
          cover.writers
            ? { at: "bottom-right", words: "writers", text: names }
            : { at: "bottom-right", words: "date", text: cover.date },
        ];
        return (
          <>
            {corners.map(
              ({ at, words, text }) =>
                text && (
                  <div key={at} className="zn-cover-words" data-corner={at}>
                    <p
                      data-fit="1"
                      data-words={words}
                      // Clears the noise from around the letters
                      style={
                        noisy
                          ? {
                              WebkitTextStrokeColor: light
                                ? "#000000"
                                : "#FFFFFF",
                            }
                          : { WebkitTextStrokeWidth: 0 }
                      }
                    >
                      {text}
                    </p>
                  </div>
                )
            )}
            <div className="zn-logo-band" data-light={light}>
              <Image
                src={`/images/riff_wordmark_${light ? "black" : "white"}_outline.svg`}
                alt="Riff"
                width={334}
                height={220}
                unoptimized
                loading="eager"
              />
            </div>
          </>
        );
      }
      case "banner": {
        const picture = banner && (
          <div
            className="zn-cover-banner"
            style={{
              aspectRatio: bannerSize
                ? Math.max(TALLEST_BANNER, bannerSize.width / bannerSize.height)
                : 2.4,
            }}
          >
            {draw(banner)}
          </div>
        );
        if (noisy) {
          return (
            <div className="zn-cover-middle">
              {picture}
              {band}
            </div>
          );
        }
        return (
          <div className="zn-cover-stack">
            {picture}
            {band}
            <div className="zn-cover-under">
              <div className="zn-cover-words">
                {title}
                <div className="zn-cover-foot">{writers}</div>
              </div>
            </div>
          </div>
        );
      }
      default:
        return (
          <div className="zn-cover-words">
            {issue}
            {name}
            {title}
            {cover.writers && pieces.length <= MAX_LISTED ? (
              <ol className="zn-cover-list" data-fit="3" data-words="writers">
                {pieces.map((piece) => (
                  <li key={piece.id}>
                    <b>{piece.title || "Untitled"}</b>
                    <span>{piece.author.name}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="zn-cover-foot">{writers}</div>
            )}
          </div>
        );
    }
  };

  return (
    <div
      className={`zn-cover ${fontVariables}`}
      data-style={style}
      data-fonts={fontsOf(cover, style)}
      data-edge={edge}
      style={
        edge === "none"
          ? undefined
          : { background: edgeColor === MATCH_NAME ? nameColor : edgeColor }
      }
    >
      <div
        className="zn-cover-face"
        style={{
          ...(!noisy
            ? { background }
            : dark
              ? darkNoiseTileStyle
              : noiseTileStyle),
          color: shaded ? "#FFFFFF" : ink,
        }}
      >
        {body()}
      </div>
    </div>
  );
}

/** The back cover: the Riff logo and nothing else. */
export function ZineBack({ paper }: { paper: BackPaper }) {
  const dark = paper === "dark-noise";
  return (
    <div
      className="zn-back"
      style={
        paper === "white" ? {} : dark ? darkNoiseTileStyle : noiseTileStyle
      }
    >
      <Image
        src={`/images/riff_logo_drip_${dark ? "white" : "black"}_outline.svg`}
        alt="Riff"
        width={158}
        height={318}
        unoptimized
        loading="eager"
      />
    </div>
  );
}
