"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import Tagline from "@/components/Tagline";
import { useIsMobile } from "@/hooks/useMediaQuery";
import TypedLines from "./TypedLines";
import { SwapTile, useTileSwap } from "./walls";
import "./wrapped.css";

// Home's way into a Wrapped (a club's, or your own): a mosaic of the year's
// covers (or a banner, if there are too few), darkened like the story
// itself, with its name over it. The whole card is the link; its shadow
// goes from green to cyan on hover, like the app's CTAs (.wr-card).

// Your own card's opening lines are up to 125 characters; phones show this
// many, so they fit in three lines above the name
const PHONE_OPENING_MAX = 90;

// Shortens to about max characters at a word boundary, with an ellipsis
function clipLine(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text
    .slice(0, max)
    .replace(/\s+\S*$/, "")
    .replace(/[\s.,;:…]+$/, "")}…`;
}

// The mosaic needs this many covers; with fewer, the banner (or plain black)
const MIN_COVERS = 6;
const NO_COVERS: string[] = [];

export default function WrappedBanner({
  href,
  title,
  bannerImage,
  covers,
  year,
  openings,
}: {
  href: string; // the story's page
  title: string; // the club's name, or "By Jarric"
  bannerImage: string | null;
  covers: string[];
  year: number;
  // Your own card: the opening lines of your pieces writing themselves out
  // under the title, each over its piece's cover
  openings?: { text: string; cover: string | null }[];
}) {
  const personal = openings !== undefined;
  const mobile = useIsMobile();
  const columns = mobile ? 4 : 8;
  // Your own card shows one cover at a time instead of the mosaic
  const useMosaic = !personal && covers.length >= MIN_COVERS;
  const [line, setLine] = useState(0);
  const lineCover = openings?.[line]?.cover ?? null;
  const openingTexts = useMemo(
    () =>
      (openings ?? []).map((o) =>
        mobile ? clipLine(o.text, PHONE_OPENING_MAX) : o.text
      ),
    [openings, mobile]
  );
  // Two rows: 16 tiles on desktop, 8 on phones
  const slots = useTileSwap(useMosaic ? covers : NO_COVERS, columns * 2, 1500);

  return (
    <Link
      href={href}
      className="wr-card"
      style={{
        position: "relative",
        display: "block",
        // The mosaic sets its own height, and your own card copies it (below);
        // a club with too few covers shows its banner at 3:1
        aspectRatio: useMosaic || personal ? undefined : "3 / 1",
        minHeight: useMosaic || personal ? undefined : 160,
        overflow: "hidden",
        background: "#000000",
        border: "2px solid #000000",
        textDecoration: "none",
      }}
    >
      {useMosaic ? (
        // The club's year of covers at their 4:5 shape, two rows; the grid
        // sets the card's height. Tiles swap to the rest of the covers like
        // the Images slide.
        <div
          aria-hidden="true"
          className="wr-card-media"
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${columns}, 1fr)`,
            gap: 2,
            background: "#000000",
          }}
        >
          {slots.map((slot, i) => (
            <SwapTile
              // The slot stays; only the cover inside it changes
              // eslint-disable-next-line react/no-array-index-key
              key={i}
              slot={slot}
              sizes="96px"
              style={{ aspectRatio: "4 / 5" }}
            />
          ))}
        </div>
      ) : personal ? (
        <>
          {/* An empty copy of the club cards' mosaic grid, so this card is
              always exactly their height */}
          <div
            aria-hidden="true"
            style={{
              display: "grid",
              gridTemplateColumns: `repeat(${columns}, 1fr)`,
              gap: 2,
            }}
          >
            {Array.from({ length: columns * 2 }, (_, i) => (
              // Empty sizing cells that never change
              <div key={i} style={{ aspectRatio: "4 / 5" }} />
            ))}
          </div>
          {/* The cover of the piece whose opening is being written; each new
              one fades in over the last */}
          {lineCover && (
            <Image
              key={lineCover}
              src={lineCover}
              alt=""
              fill
              sizes="(max-width: 767px) 100vw, 680px"
              className="wr-card-media wr-fade"
              style={{
                objectFit: "cover",
                // A 4:5 cover in a 3:1 card shows a thin band of it: take it a
                // touch above the middle, where faces and subjects usually sit, with
                // the center still in view
                objectPosition: "50% 40%",
                animationDuration: "900ms",
              }}
            />
          )}
        </>
      ) : (
        bannerImage && (
          <Image
            src={bannerImage}
            alt=""
            fill
            sizes="(max-width: 767px) 100vw, 680px"
            className="wr-card-media"
            style={{ objectFit: "cover" }}
          />
        )
      )}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "rgba(0,0,0,0.6)",
        }}
      />
      {/* Your own card: the opening lines type from the top-left, like a
          blank page, clear of the name below */}
      {personal && openings.length > 0 && (
        <TypedLines
          lines={openingTexts}
          onLine={setLine}
          style={{
            position: "absolute",
            top: 24,
            left: 24,
            right: 24,
            maxWidth: 520,
            fontFamily: "var(--font-dm-serif-text)",
            fontSize: "18px",
            lineHeight: 1.3,
            color: "rgba(255,255,255,0.85)",
          }}
        />
      )}
      <div style={{ position: "absolute", left: 24, right: 24, bottom: 24 }}>
        <Tagline
          text={`${year} WRAPPED`}
          color="#00FF66"
          textColor="#000000"
          width="fit"
          fontSize={16}
          fontWeight={700}
          align="left"
          heightPadding={9}
        />
        <h2
          style={{
            fontFamily: "var(--font-dm-serif-text)",
            fontWeight: 400,
            fontSize: "32px",
            lineHeight: 1.2,
            color: "#FFFFFF",
            margin: "8px 0 0",
          }}
        >
          {title}
        </h2>
      </div>
    </Link>
  );
}
