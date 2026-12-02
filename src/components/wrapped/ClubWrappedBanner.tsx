"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import Tagline from "@/components/Tagline";

// Home's way into a club's Wrapped (the only one): the club's own banner,
// darkened like the story itself, with a "Riff Wrapped" lockup up top and the
// year and club name below. The whole card is the link; its
// shadow goes from green to cyan on hover, like the app's CTAs.
export default function ClubWrappedBanner({
  clubId,
  clubName,
  bannerImage,
  year,
}: {
  clubId: string;
  clubName: string;
  bannerImage: string | null;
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
      {bannerImage && (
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
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 16,
        }}
      >
        {/* "Riff Wrapped": the Riff wordmark (its palette-stacked shadow,
            white-outlined for dark backgrounds) and the word Wrapped */}
        <div
          aria-label="Riff Wrapped"
          style={{ display: "flex", alignItems: "flex-end", gap: 10 }}
        >
          <Image
            src="/images/riff_wordmark_white_outline.svg"
            alt=""
            width={76}
            height={50}
          />
          <span
            aria-hidden="true"
            style={{
              fontFamily: "var(--font-dm-serif-text)",
              fontSize: "32px",
              lineHeight: 1,
              color: "#FFFFFF",
              paddingBottom: 14,
            }}
          >
            Wrapped
          </span>
        </div>
        <div style={{ minWidth: 0 }}>
          <Tagline
            text={`${year}`}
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
