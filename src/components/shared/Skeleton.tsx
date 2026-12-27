import type React from "react";
import Image from "next/image";
import CreatePillButton from "@/components/clubs/CreatePillButton";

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

interface NavBarSkeletonProps {
  /** Matches NavBar's Create pill on /home so it doesn't pop in late. */
  showCreate?: boolean;
}

/**
 * Anchored black top-bar shell matching NavBar's exact 80px height
 * (16px top/bottom padding + 48px NotificationBell row) and static chrome:
 * real Riff logo + wordmark, optional Create pill, real yellow notification
 * bell icon, and light-gray white-bordered 40px avatar circle (matching
 * <Avatar size={40} borderColor="#FFFFFF" /> with no dark-to-light flash).
 */
export function NavBarSkeleton({ showCreate = false }: NavBarSkeletonProps) {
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
          // Same 1000px content width as NavBar, so nothing shifts on load.
          maxWidth: "1048px",
          margin: "0 auto",
          boxSizing: "border-box",
          minHeight: "48px",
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
            <div inert style={{ pointerEvents: "none" }}>
              <CreatePillButton label="Create" icon="plus" iconLeading />
            </div>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              width: "48px",
              height: "48px",
              padding: "4px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxSizing: "border-box",
            }}
          >
            <Image
              src="/icons/notification.svg"
              alt=""
              width={40}
              height={40}
            />
          </div>
          <div
            style={{
              width: "40px",
              height: "40px",
              borderRadius: "64px",
              border: "2px solid #FFFFFF",
              backgroundColor: "#E6E6E6",
              flexShrink: 0,
              boxSizing: "border-box",
            }}
          />
        </div>
      </div>
    </nav>
  );
}
