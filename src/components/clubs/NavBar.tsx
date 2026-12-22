"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import ClubDropdown from "./ClubDropdown";
import CreateDropdown from "./CreateDropdown";
import CreatePillButton from "./CreatePillButton";
import AvatarDropdown from "./AvatarDropdown";
import NotificationBell from "@/components/notifications/NotificationBell";

interface NavBarProps {
  user: {
    id: string;
    username: string | null;
    name: string | null;
    avatarUrl: string | null;
  };
  clubs: Array<{
    id: string;
    name: string;
  }>;
  currentClub?: {
    id: string;
    name: string;
  } | null;
  showClubDropdown?: boolean;
  showCreateDropdown?: boolean;
  beforeCreate?: () => void;
  // Single-action "Let's Riff" button for club pages — the club context is
  // implicit (this page's club), so unlike showCreateDropdown there's no
  // menu, just one button that opens the club's riff creation flow. Caller
  // is responsible for only passing this when there's no active riff.
  onNewRiff?: () => void;
}

export default function NavBar({
  user,
  clubs,
  currentClub,
  showClubDropdown = true,
  showCreateDropdown = false,
  beforeCreate,
  onNewRiff,
}: NavBarProps) {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  return (
    <nav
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
          // The black bar runs the full width, but its contents keep to one
          // centered 1000px width on every page, so the logo and avatar stay
          // put between pages and don't drift to the corners of a wide
          // screen. Page content below is narrower (Home's column is 680px;
          // the widest pages start 24px further in). NavBarSkeleton matches.
          maxWidth: "1048px",
          margin: "0 auto",
          boxSizing: "border-box",
          padding: "0 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          // Floor on the space between the left and right clusters — on
          // narrow viewports space-between alone can shrink this below the
          // 16px gap already used between the club carrot/bell/avatar,
          // making the carrot look crowded against Create on one side only.
          gap: "16px",
        }}
      >
        {/* Left Section: Logo + Create Dropdown / New Riff */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "24px",
          }}
        >
          {/* Logo — wordmark treatment matches LandingNavBar's icon +
              "Riff" lockup. */}
          <Link
            href="/home"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              textDecoration: "none",
            }}
          >
            <Image
              src="/images/landing/riff_logo.svg"
              alt="Riff"
              width={55}
              height={36}
              priority
            />
            <span
              className="navbar-wordmark"
              style={{
                fontFamily: "var(--font-playfair)",
                fontSize: "32px",
                fontWeight: 900,
                fontStyle: "italic",
                color: "#FFFFFF",
                lineHeight: 1,
              }}
            >
              Riff
            </span>
          </Link>

          {showCreateDropdown && <CreateDropdown beforeCreate={beforeCreate} />}
          {onNewRiff && (
            <CreatePillButton
              label="Let's Riff"
              icon="plus"
              iconLeading
              hideIconOnMobile
              onClick={onNewRiff}
            />
          )}
        </div>

        {/* Right Section: Club Dropdown + Bell + Avatar Dropdown */}
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          {showClubDropdown && currentClub && (
            <ClubDropdown
              clubs={clubs}
              isOpen={isDropdownOpen}
              onToggle={() => setIsDropdownOpen(!isDropdownOpen)}
              onClose={() => setIsDropdownOpen(false)}
            />
          )}
          <NotificationBell />
          <AvatarDropdown user={user} />
        </div>
      </div>

      <style>{`
        @media (max-width: 767px) {
          .navbar-wordmark { display: none; }
        }
      `}</style>
    </nav>
  );
}
