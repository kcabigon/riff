"use client";

import { useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import {
  darkNoiseTileStyle,
  noiseTileStyle,
} from "@/components/NoiseBackground";
import { fitToWidth, fitUntil } from "@/components/magazine/fitText";
import {
  DARK_NOISE,
  MATCH_NAME,
  NOISE,
  PAPER_COLORS,
  TEMPLATES,
  backgroundOf,
  edgeColorOf,
  edgeOf,
  fontsOf,
  inkOf,
  inkOn,
  inkOnLight,
  nameColorOf,
} from "./covers";
import { randomFrom, shuffled } from "./chance";
import Collage, { CutOutLetters } from "./Collage";
import { drip } from "./drip";
import { fontVariables } from "./fonts";
import { FullPhoto } from "./FullPhoto";
import Scrapbook from "./Scrapbook";
import { useInked, useNameArea } from "./photoInk";
import type {
  BackPaper,
  CoverChoice,
  CoverStyle,
  ZineShelfPiece,
} from "./types";

// (the first screen has the pieces without their writing)
type CoverPiece = ZineShelfPiece & { content?: string };

// Pieces listed on a color cover; past that, just the writers' names
const MAX_LISTED = 12;
// A club banner taller than this (width over height) is cropped to it
const TALLEST_BANNER = 1.4;
// Characters in a name that still looks good on one line
const SHORT_NAME = 18;

/** Everyone in the zine once, in the order they appear. */
export const writerNames = (pieces: CoverPiece[]) =>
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

// When words don't fit, what shrinks first and how far: type by its data-fit
// (1 is the name, 2 a title, 3 what's under them) and the size it stops at
const SHRINK_TO = [
  [1, 96],
  [3, 22],
  [1, 72],
  [2, 32],
  [3, 18],
  [1, 32],
  [2, 18],
  [1, 18],
  [3, 10],
];

/**
 * Whether what's in a box of words goes past its bottom. It's measured by the
 * lines, not scrollHeight: that counts letters reaching past their own line,
 * which they do at any size, so the type would shrink to nothing.
 */
const isOverfull = (box: HTMLElement) =>
  [...box.children].some(
    (el) =>
      el instanceof HTMLElement &&
      el.offsetTop + el.offsetHeight > box.clientHeight + 1
  );

/** Shrinks a cover's type, biggest first, until its words fit. */
export function fitCover(root: HTMLElement) {
  const boxes = [...root.querySelectorAll<HTMLElement>(".zn-cover-words")];
  const type = [...root.querySelectorAll<HTMLElement>("[data-fit]")].sort(
    (a, b) => Number(a.dataset.fit) - Number(b.dataset.fit)
  );
  type.forEach((el) => fitToWidth(el));
  for (const [level, size] of SHRINK_TO) {
    for (const el of type.filter((t) => Number(t.dataset.fit) === level)) {
      const box = boxes.find((b) => b.contains(el));
      if (!box) continue;
      const full =
        parseFloat(getComputedStyle(el).fontSize) /
        Number(el.style.getPropertyValue("--fit") || 1);
      fitUntil(el, () => isOverfull(box), size / full);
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
  small = false,
}: {
  cover: CoverChoice;
  style: CoverStyle;
  photo: string | null;
  // For the templates with more than one
  photos: string[];
  banner: string | null;
  pieces: CoverPiece[];
  names: string;
  bannerSize: { width: number; height: number } | null;
  // Drawn as a small preview
  small?: boolean;
}) {
  const background = backgroundOf(cover, style) ?? "#FFFFFF";
  const { drips, name: startColor } = TEMPLATES[style];
  const dark = background === DARK_NOISE;
  const noisy = background === NOISE || dark;
  const focus = cover.focus[cover.photo ?? photo ?? ""];
  const twoInks = style === "two-ink";
  const printed = useInked(
    twoInks ? photo : null,
    inkOf(cover),
    noisy ? "#FFFFFF" : background,
    { small }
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
  const nameColor = startColor
    ? (nameColorOf(cover, style) ?? (noisy && drips ? "#FFFFFF" : ink))
    : ink;
  // White letters that drip have a black border, and so does any on noise
  const outlined = !!drips && (noisy || nameColor.toUpperCase() === "#FFFFFF");
  const severalWriters = pieces.some(
    (piece) => piece.author.id !== pieces[0].author.id
  );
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
      data-text={cover.name}
      // A short name goes across the page on one line
      data-short={cover.name.length <= SHORT_NAME}
      style={{
        color: nameColor,
        textShadow: drips ? drip(background, drips === "diagonal") : undefined,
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
  // The black band of Riff's volume covers, with the name (or on Riff 2, the
  // title)
  const titled = style === "riff-band" && !!cover.title;
  const band = (
    <div
      className="zn-cover-band"
      data-light={style === "riff-band" && ink === "#FFFFFF"}
    >
      <p data-fit="0">
        <span data-words={titled ? "title" : "name"}>
          {titled ? cover.title : cover.name}
        </span>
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
              small={small}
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
                  (p) => p.coverImage === src || p.content?.includes(src)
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
      case "riff-diagonal":
        return (
          <div className="zn-cover-words">
            {issue}
            {name}
          </div>
        );
      // The title in Riff's band, and its logo small at the bottom
      case "riff-band":
        return (
          <>
            <div className="zn-cover-words">
              {titled && name}
              {cover.issue && <p data-words="date">{cover.date}</p>}
            </div>
            {band}
            <Image
              className="zn-cover-logo"
              src={`/images/riff_wordmark_${ink === "#FFFFFF" ? "white" : "black"}_outline.svg`}
              alt="Riff"
              width={140}
              height={92}
              unoptimized
              loading="eager"
            />
          </>
        );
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
                    {severalWriters && <span>{piece.author.name}</span>}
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
      data-outlined={outlined}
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
