import type React from "react";
import Image from "next/image";

interface SkeletonBlockProps {
  width?: number | string;
  height?: number | string;
  /** Use on black surfaces (NavBar, club banner, profile hero). */
  surface?: "light" | "dark";
  /** Circular avatar placeholder (64px radius per DESIGN-SYSTEM.md). */
  round?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Neo-Brutalist skeleton placeholder block.
 * Sharp 0px corners everywhere except circular avatar placeholders (64px).
 * Uses palette colors (#E6E6E6 on light, #808080 on dark) with a gentle pulse
 * defined in globals.css that respects prefers-reduced-motion.
 */
export function SkeletonBlock({
  width,
  height,
  surface = "light",
  round = false,
  className,
  style,
}: SkeletonBlockProps) {
  const classes = [
    surface === "dark" ? "riff-sk-dark" : "riff-sk",
    round ? "riff-sk-round" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      aria-hidden="true"
      className={classes}
      style={{
        width,
        height,
        ...style,
      }}
    />
  );
}

interface NavBarSkeletonProps {
  showCreate?: boolean;
  showClubDropdown?: boolean;
}

/**
 * Anchored black top-bar shell matching NavBar's exact padding and logo lockup
 * so navigating between authenticated pages never jumps the header.
 */
export function NavBarSkeleton({
  showCreate = false,
  showClubDropdown = true,
}: NavBarSkeletonProps) {
  return (
    <nav
      aria-hidden="true"
      style={{
        position: "sticky",
        top: 0,
        zIndex: 50,
        backgroundColor: "#000000",
        display: "flex",
        alignItems: "center",
        padding: "16px 0",
      }}
    >
      <div
        style={{
          width: "100%",
          padding: "0 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "24px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <Image
              src="/images/landing/riff_logo.svg"
              alt="Riff"
              width={55}
              height={36}
              priority
            />
            <span className="riff-sk-nav-wordmark">Riff</span>
          </div>
          {showCreate && (
            <SkeletonBlock surface="dark" className="riff-sk-nav-pill" />
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          {showClubDropdown && (
            <SkeletonBlock surface="dark" className="riff-sk-nav-club" />
          )}
          <SkeletonBlock surface="dark" width={32} height={32} />
          <SkeletonBlock surface="dark" width={40} height={40} round />
        </div>
      </div>
    </nav>
  );
}
