"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import Tagline from "@/components/Tagline";

// Home's way into a club's Wrapped: a mosaic of the covers the club wrote
// that year (or its banner, if it has too few), darkened like the story
// itself, with the club name over it. The whole card is the link; its
// shadow goes from green to cyan on hover, like the app's CTAs.
// A club needs this many covers for the mosaic; with fewer, its banner
const MIN_COVERS = 6;
// Enough tiles to cover the widest card (two rows of about ten)
const TILES = 24;

export default function ClubWrappedBanner({
  clubId,
  clubName,
  bannerImage,
  covers,
  year,
}: {
  clubId: string;
  clubName: string;
  bannerImage: string | null;
  covers: string[];
  year: number;
}) {
  const [hovered, setHovered] = useState(false);
  const accent = hovered ? "#01EFFC" : "#00FF66";

  return (
    <Link
      href={`/clubs/${clubId}/wrapped`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        position: "relative",
        display: "block",
        aspectRatio: "3 / 1",
        minHeight: 160,
        overflow: "hidden",
        background: "#000000",
        border: "2px solid #000000",
        boxShadow: `8px 8px 0 0 ${accent}`,
        textDecoration: "none",
        transition: "box-shadow 150ms ease",
      }}
    >
      {covers.length >= MIN_COVERS ? (
        // The club's year of covers, tiled at their 4:5 shape (repeated
        // to fill wide cards), zooming slightly on hover
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(72px, 1fr))",
            gap: 2,
            background: "#000000",
            transform: hovered ? "scale(1.04)" : "none",
            transition: "transform 400ms ease",
          }}
        >
          {Array.from(
            { length: TILES },
            (_, i) => covers[i % covers.length]
          ).map((src, i) => (
            <div
              // the same cover can repeat, so the position is the key
              // eslint-disable-next-line react/no-array-index-key
              key={i}
              style={{ position: "relative", aspectRatio: "4 / 5" }}
            >
              <Image
                src={src}
                alt=""
                fill
                sizes="96px"
                style={{ objectFit: "cover" }}
              />
            </div>
          ))}
        </div>
      ) : (
        bannerImage && (
          <Image
            src={bannerImage}
            alt=""
            fill
            sizes="(max-width: 767px) 100vw, 680px"
            style={{
              objectFit: "cover",
              transform: hovered ? "scale(1.04)" : "none",
              transition: "transform 400ms ease",
            }}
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
      <div
        style={{
          position: "absolute",
          inset: 0,
          padding: 24,
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 16,
        }}
      >
        <div style={{ minWidth: 0 }}>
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
            {clubName}
          </h2>
        </div>
      </div>
    </Link>
  );
}
