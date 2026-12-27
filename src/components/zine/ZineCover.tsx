"use client";

import type { CSSProperties, ReactNode } from "react";
import Image from "next/image";
import {
  darkNoiseTileStyle,
  noiseTileStyle,
} from "@/components/NoiseBackground";
import type { PrintedPiece } from "@/components/magazine/book/parts";
import { fitToWidth, fitUntil } from "@/components/magazine/fitText";
import {
  NOISE,
  backgroundOf,
  inkOf,
  inkOn,
  inkOnLight,
  stripOf,
} from "./covers";
import { useNameArea, useTwoInks } from "./photoInk";
import type { BackPaper, CoverChoice, CoverStyle } from "./types";

// Pieces listed on a color cover; past that, just the writers' names
const MAX_LISTED = 12;
// A club banner taller than this (width over height) is cropped to it
const TALLEST_BANNER = 1.4;
// Characters in a name that still looks good on one line
const SHORT_NAME = 18;

/** A photo at its full resolution: next/image would shrink it for screens. */
export function FullPhoto({
  src,
  focus,
  drawn,
}: {
  src: string;
  focus?: [number, number];
  // Address of a recolored copy to show in its place
  drawn?: string | null;
}) {
  return (
    <Image
      src={drawn ?? src}
      data-photo={src}
      alt=""
      fill
      unoptimized
      loading="eager"
      style={{
        objectFit: "cover",
        objectPosition: focus ? `${focus[0]}% ${focus[1]}%` : undefined,
      }}
    />
  );
}

/** Everyone in the zine once, in the order they appear. */
export const writerNames = (pieces: PrintedPiece[]) =>
  [...new Map(pieces.map((p) => [p.author.id, p.author.name])).values()].join(
    ", "
  );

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
  const strip = stripOf(cover, style);
  const background = backgroundOf(cover, style) ?? "#FFFFFF";
  const noisy = background === NOISE;
  const focus = cover.focus[cover.photo ?? ""];
  const twoInks = style === "two-ink";
  const printed = useTwoInks(
    twoInks ? photo : null,
    inkOf(cover),
    noisy ? "#FFFFFF" : background
  );
  const nameArea = useNameArea(style === "poster" ? photo : null, focus);
  const ink = noisy
    ? "#000000"
    : twoInks
      ? inkOf(cover)
      : style === "poster"
        ? inkOnLight(nameArea?.average ?? 1)
        : inkOn(background);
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

  const name = (
    <h1
      data-fit="1"
      data-words="name"
      // A short name goes across the page on one line
      data-short={cover.name.length <= SHORT_NAME}
      style={
        style === "poster" ? { color: cover.inks?.poster ?? ink } : undefined
      }
    >
      {cover.name}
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
        return (
          <>
            <div className="zn-cover-back">{one}</div>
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
      case "bordered":
        return (
          <div className="zn-cover-border">
            {one}
            <div className="zn-cover-words">
              <div className="zn-cover-plate">{name}</div>
            </div>
            {line && (
              <div className="zn-cover-plate zn-cover-caption">{line}</div>
            )}
          </div>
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
      case "blocks":
        return (
          <div className="zn-cover-blocks" data-count={photos.length}>
            <div className="zn-cover-block">
              <div className="zn-cover-words">{name}</div>
            </div>
            {photos.map(draw)}
            <div className="zn-cover-block">
              <div className="zn-cover-words">
                {issue}
                {title}
                {writers}
              </div>
            </div>
          </div>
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
        // On noise, words need something solid behind them
        if (noisy) {
          return (
            <>
              <div className="zn-cover-middle">{band}</div>
              {(title || writers) && (
                <div className="zn-cover-words">
                  <div className="zn-cover-box">
                    {title}
                    {writers}
                  </div>
                </div>
              )}
            </>
          );
        }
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
      className="zn-cover"
      data-style={style}
      style={
        {
          // (blocks color only the one with the name; a photo has none)
          ...(noisy
            ? noiseTileStyle
            : style === "blocks" || style === "photo"
              ? {}
              : style === "poster"
                ? { color: ink }
                : { background, color: ink }),
          "--zn-cover-color": background,
          "--zn-cover-ink": ink,
        } as CSSProperties
      }
    >
      {strip && (
        <div className="zn-cover-strip" style={{ background: strip }} />
      )}
      <div className="zn-cover-face">{body()}</div>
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
