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
 * Minimal Neo-Brutalist skeleton placeholder block.
 * Flat, borderless #E6E6E6 (light) / #808080 (dark) shapes with 0px corners
 * (or 64px round for avatars) so loading states suggest page rhythm cleanly
 * without jarring border-to-border layout snaps when real content arrives.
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

/**
 * Anchored black top-bar shell matching NavBar's exact 80px height
 * (16px top/bottom padding + 48px inner row from NotificationBell's 40px icon
 * + 4px padding) so navigating between pages never shifts the header by even 1px.
 * Only renders guaranteed elements (logo + wordmark left; bell + avatar right).
 */
export function NavBarSkeleton() {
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
          minHeight: "48px",
          padding: "0 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px",
        }}
      >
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

        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              width: "48px",
              height: "48px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <SkeletonBlock surface="dark" width={28} height={28} />
          </div>
          <SkeletonBlock surface="dark" width={40} height={40} round />
        </div>
      </div>
    </nav>
  );
}
