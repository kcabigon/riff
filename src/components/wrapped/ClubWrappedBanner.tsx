"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import Tagline from "@/components/Tagline";

// Home's way into a club's Wrapped: the club's own banner, darkened like the
// story itself, with the club name over it. The whole card is the link; its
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
          <p
            style={{
              fontFamily: "var(--font-dm-sans)",
              fontWeight: 300,
              fontSize: "16px",
              color: "rgba(255,255,255,0.8)",
              margin: "4px 0 0",
            }}
          >
            The club&apos;s year of riffs, read back to all of you.
          </p>
        </div>
      </div>
    </Link>
  );
}
