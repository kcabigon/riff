"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { revealsAutomatically, type CadenceValue } from "@/lib/cadence";
import NavBar from "@/components/clubs/NavBar";
import RiffEventCard from "@/components/riffs/RiffEventCard";
import ReadyToRevealCard from "@/components/riffs/ReadyToRevealCard";
import CompletedRiffCard from "@/components/riffs/CompletedRiffCard";
import RevealConfirmModal from "@/components/riffs/RevealConfirmModal";
import FriendsRow from "@/components/riffs/FriendsRow";
import InviteFriendModal from "@/components/riffs/InviteFriendModal";
import PieceCard from "@/components/riffs/PieceCard";
import PublicShareIndicator from "@/components/riffs/PublicShareIndicator";
import DraftCard from "@/components/write/DraftCard";
import ThreeDotButton from "@/components/shared/ThreeDotButton";
import SectionHeading from "@/components/shared/SectionHeading";
import { EyeOffIcon } from "@/components/shared/icons";
import type { DropdownItem } from "@/components/shared/Dropdown";
import DeletePieceModal from "@/components/profile/DeletePieceModal";
import ShareModal, { PublicShare } from "@/components/profile/ShareModal";
import { useRevealRiff } from "@/hooks/useRevealRiff";
import { useDraftCreation } from "@/hooks/useDraftCreation";
import MyRiffsEmptyState from "@/components/home/MyRiffsEmptyState";
import HomeGuideBanner from "@/components/home/HomeGuideBanner";
import { useHomePreference } from "@/hooks/useHomePreference";
import HomeStarterCard from "@/components/home/HomeStarterCard";
import styles from "@/components/home/home-starters.module.css";
import CreateClubOverlay from "@/components/clubs/CreateClubOverlay";
import CreateRiffOverlay from "@/components/riffs/CreateRiffOverlay";
import {
  useCreationOverlay,
  clubCreatedPath,
  riffCreatedPath,
} from "@/hooks/useCreationOverlay";
import WrappedBanner from "@/components/wrapped/WrappedBanner";
import type { WrappedCard } from "@/lib/wrapped";
import {
  getSubmittedPieces,
  hasUnreadPieces,
  getRiffDisplayTitle,
  getPieceDisplayDate,
  formatDateShort,
  getRevealRoster,
} from "@/lib/riff-utils";
import { formatSubmittedDate } from "@/lib/timeAgo";
import type { FriendSummary } from "@/lib/friends";

interface RiffPiece {
  submittedAt: string | null;
  piece: {
    id: string;
    title: string;
    authorId: string;
    coverImage?: string | null;
    wordCount: number;
  };
}

interface Riff {
  id: string;
  title: string | null;
  volumeNumber?: number | null;
  status: string;
  prompt?: string | null;
  deadline: string | null;
  createdAt: string;
  creatorId: string;
  creator: {
    id: string;
    name: string | null;
    username: string | null;
    avatarUrl: string | null;
  };
  club: {
    id: string;
    name: string;
    bannerImage: string | null;
    adminId: string;
    moderatorId: string | null;
    cadence: CadenceValue;
    members: Array<{
      user: { id: string; name: string | null; avatarUrl: string | null };
    }>;
  } | null; // null = clubless (open) riff
  participants: Array<{
    user: {
      id: string;
      name: string | null;
      username: string | null;
      avatarUrl: string | null;
    };
  }>;
  pieces: RiffPiece[];
}

interface PieceRiffSummary {
  submittedAt: string | null;
  riff: {
    id: string;
    title: string | null;
    volumeNumber: number | null;
    status: string;
    deadline: string | null;
    club: { id: string; name: string } | null;
  };
}

interface WritingPiece {
  id: string;
  title: string;
  coverImage: string | null;
  preview: string;
  wordCount: number;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  riffs: PieceRiffSummary[];
  isPublic: boolean;
  publicShareId: string | null;
  hiddenFromProfile: boolean;
}

// Marker only (not a button) — the ⋯ menu is where you unhide. Padding and
// border mirror IconButton so it lines up with the public-link buttons.
function HiddenFromProfileIcon() {
  return (
    <div
      role="img"
      aria-label="Hidden from profile"
      title="Hidden from profile"
      style={{
        display: "flex",
        padding: "4px 6px",
        border: "2px solid transparent",
        opacity: 0.7,
      }}
    >
      <EyeOffIcon color="#FFFFFF" />
    </div>
  );
}

interface MyRiffsClientProps {
  user: {
    id: string;
    name: string | null;
    username: string | null;
    avatarUrl: string | null;
  };
  userClubs: Array<{
    id: string;
    name: string;
    bannerImage: string | null;
    _count: { members: number };
  }>;
  currentClub: { id: string; name: string } | null;
  riffs: Riff[];
  currentUserId: string;
  readCounts: Record<string, number>;
  predictedVolumeByClub: Record<string, number>;
  friends: FriendSummary[];
  pieces: WritingPiece[];
  joinableRiffs: Riff[];
  hasStandaloneDrafts: boolean;
  // Server-side check across all pieces, not just the capped page
  hasAnyRevealedPiece: boolean;
  // Drafts/Pieces/Past Riffs all arrive capped (see DRAFTS_CAP etc. below) —
  // these say whether more exist server-side and where to resume from, so
  // "View all" can fetch the rest instead of it all having shipped already.
  hasMoreDrafts: boolean;
  draftsCursor: string | null;
  hasMoreSubmitted: boolean;
  submittedCursor: string | null;
  hasMorePastRiffs: boolean;
  pastRiffsCursor: string | null;
  // Clubs with a Wrapped to show right now (December 1 to January 1)
  wrapped: { year: number; clubs: WrappedCard[] } | null;
  // Your own Wrapped, when you wrote enough this year
  personalWrapped: {
    year: number;
    firstName: string;
    openings: { text: string; cover: string | null }[];
  } | null;
  // Server-read browser preferences so first paint matches saved state
  initialVisitedFeed?: boolean;
  initialHideBanner?: boolean;
}

function isFinished(piece: WritingPiece): boolean {
  return (
    piece.riffs.some((r) => r.submittedAt !== null) ||
    piece.publishedAt !== null
  );
}

// Mirrors the profile page's isRevealed check (ProfilePage's viewer-access
// clause is skipped — every piece here already belongs to the current user).
function isPieceRevealed(piece: WritingPiece): boolean {
  return (
    piece.publishedAt !== null ||
    piece.riffs.some(
      (r) => r.riff.status === "REVEALED" || r.riff.status === "COMPLETED"
    )
  );
}

function pieceLabel(
  piece: WritingPiece,
  predictedVolumeByClub: Record<string, number>
): string | undefined {
  if (piece.riffs.length === 0) return undefined;
  const { riff } = piece.riffs[0];
  const displayTitle = getRiffDisplayTitle(
    riff,
    riff.club ? predictedVolumeByClub[riff.club.id] : undefined
  );
  if (!riff.club) return displayTitle;
  return displayTitle ? `${riff.club.name} · ${displayTitle}` : riff.club.name;
}

function pieceDueDate(piece: WritingPiece): string | null {
  if (piece.riffs.length === 0) return null;
  return piece.riffs[0].riff.deadline;
}

// Fixed height + single-line truncation so the label row above every card
// (Drafts, Pieces, Past Riffs) takes up identical space whether it's a real
// club/riff name or a hidden placeholder — keeps club and non-club items in
// the same grid row aligned instead of the card shifting up/down.
const cardLabelStyle: React.CSSProperties = {
  fontFamily: "var(--font-dm-sans)",
  fontSize: "12px",
  fontWeight: 300,
  lineHeight: "16px",
  height: "16px",
  color: "#808080",
  margin: "0 0 8px 0",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

const viewAllButtonStyle: React.CSSProperties = {
  fontFamily: "var(--font-dm-sans)",
  fontSize: "14px",
  fontWeight: 300,
  color: "#000000",
  background: "none",
  border: "none",
  padding: 0,
  cursor: "pointer",
};

const DRAFTS_CAP = 2;
const PIECES_CAP = 2;
const PAST_RIFFS_CAP = 2;

// In one column, every section starts pinned to the 680px feed width.
// Drafts/Pieces/Past Riffs cap at 2 there; "View all" widens just that
// section to 1000px and switches its grid to 3 columns. On wide screens
// (the two-column layout in home-starters.module.css) the feed column is
// 632px, so "View all" shows everything in the same two-across grid.
const FEED_WIDTH = 680;
const EXPANDED_WIDTH = 1000;

// The rail shows two rows of friends (invite tile + 7) before "View all".
const RAIL_FRIENDS_CAP = 7;

// A club with no banner photo gets a block of one of the bright accents
// (the ones black type reads well on), always the same one for that club.
const CLUB_COLORS = ["#00FF66", "#01EFFC", "#EECF01", "#FF6B35"];
function clubColor(clubId: string): string {
  let hash = 0;
  for (const char of clubId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return CLUB_COLORS[hash % CLUB_COLORS.length];
}

// The editor unmounts Home. Refresh its cached data on return, after the
// editor navigation has finished, so Back includes the newly created draft.
let pendingDraftOwner: string | null = null;

// `order` is the section's place in the single-column feed. The DOM groups
// sections into the feed and the rail, so on narrow screens (where those two
// groups dissolve) this is what puts them back in reading order.
function SectionColumn({
  maxWidth = FEED_WIDTH,
  order,
  children,
}: {
  maxWidth?: number;
  order: number;
  children: React.ReactNode;
}) {
  return (
    <div
      className={styles.section}
      style={{ ["--section-max" as string]: `${maxWidth}px`, order }}
    >
      {children}
    </div>
  );
}

export default function MyRiffsClient({
  user,
  userClubs,
  currentClub,
  riffs,
  currentUserId,
  readCounts,
  predictedVolumeByClub,
  friends,
  pieces,
  joinableRiffs,
  hasStandaloneDrafts,
  hasAnyRevealedPiece,
  hasMoreDrafts,
  draftsCursor,
  hasMoreSubmitted,
  submittedCursor,
  hasMorePastRiffs,
  pastRiffsCursor,
  wrapped,
  personalWrapped,
  initialVisitedFeed = false,
  initialHideBanner = false,
}: MyRiffsClientProps) {
  const router = useRouter();
  const view = useSearchParams().get("view");
  const clubOverlay = useCreationOverlay(clubCreatedPath);
  const riffOverlay = useCreationOverlay(riffCreatedPath);
  const [allPieces, setAllPieces] = useState(pieces);
  const [allRiffs, setAllRiffs] = useState(riffs);
  // router.refresh() (join, reveal) delivers a fresh `riffs` prop — resync
  // local state to it so those flows still update Current/Unread/Past Riffs,
  // not just the optimistic detach/delete edits below.
  useEffect(() => setAllRiffs(riffs), [riffs]);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [shareTarget, setShareTarget] = useState<string | null>(null);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [draftsExpanded, setDraftsExpanded] = useState(false);
  const [piecesExpanded, setPiecesExpanded] = useState(false);
  const [pastRiffsExpanded, setPastRiffsExpanded] = useState(false);
  const [revealRiffId, setRevealRiffId] = useState<string | null>(null);
  const { revealRiff, isRevealing } = useRevealRiff();
  useEffect(() => {
    function refreshAfterCreation() {
      if (
        pendingDraftOwner === currentUserId &&
        window.location.pathname === "/home"
      ) {
        pendingDraftOwner = null;
        router.refresh();
      }
    }
    refreshAfterCreation();
    window.addEventListener("pageshow", refreshAfterCreation);
    return () => window.removeEventListener("pageshow", refreshAfterCreation);
  }, [router, currentUserId]);

  // Pagination state for the three "View all" sections — each starts from
  // whatever the initial (capped) server fetch reported, and updates once
  // after the one follow-up fetch each section ever makes (see
  // fetchMorePieces/fetchMorePastRiffs below).
  const [draftsMore, setDraftsMore] = useState({
    hasMore: hasMoreDrafts,
    cursor: draftsCursor,
  });
  const [submittedMore, setSubmittedMore] = useState({
    hasMore: hasMoreSubmitted,
    cursor: submittedCursor,
  });
  const [pastRiffsMore, setPastRiffsMore] = useState({
    hasMore: hasMorePastRiffs,
    cursor: pastRiffsCursor,
  });
  const [loadingSection, setLoadingSection] = useState<
    "drafts" | "pieces" | "pastRiffs" | null
  >(null);

  // Fetches everything past the initial cap in one page (generous limit —
  // in practice this covers "the rest" for virtually every user) and
  // appends into allPieces, so the existing drafts/submittedPieces filters
  // below pick the new items up with no other changes.
  const fetchMorePieces = async (kind: "draft" | "submitted") => {
    const more = kind === "draft" ? draftsMore : submittedMore;
    if (!more.hasMore) return;
    setLoadingSection(kind === "draft" ? "drafts" : "pieces");
    try {
      const params = new URLSearchParams({ kind, limit: "100" });
      if (more.cursor) params.set("cursor", more.cursor);
      const res = await fetch(`/api/home/pieces?${params}`);
      if (!res.ok) throw new Error(await res.text());
      const data: {
        pieces: WritingPiece[];
        nextCursor: string | null;
        hasMore: boolean;
      } = await res.json();
      setAllPieces((prev) => [...prev, ...data.pieces]);
      const setMore = kind === "draft" ? setDraftsMore : setSubmittedMore;
      setMore({ hasMore: data.hasMore, cursor: data.nextCursor });
    } catch (err) {
      console.error(`Error fetching more ${kind} pieces:`, err);
    } finally {
      setLoadingSection(null);
    }
  };

  const fetchMorePastRiffs = async () => {
    if (!pastRiffsMore.hasMore) return;
    setLoadingSection("pastRiffs");
    try {
      const params = new URLSearchParams({ limit: "100" });
      if (pastRiffsMore.cursor) params.set("cursor", pastRiffsMore.cursor);
      const res = await fetch(`/api/home/past-riffs?${params}`);
      if (!res.ok) throw new Error(await res.text());
      const data: {
        riffs: Riff[];
        nextCursor: string | null;
        hasMore: boolean;
      } = await res.json();
      setAllRiffs((prev) => [...prev, ...data.riffs]);
      setPastRiffsMore({ hasMore: data.hasMore, cursor: data.nextCursor });
    } catch (err) {
      console.error("Error fetching more past riffs:", err);
    } finally {
      setLoadingSection(null);
    }
  };

  const handleExpandDrafts = async () => {
    if (draftsExpanded) return setDraftsExpanded(false);
    if (draftsMore.hasMore) await fetchMorePieces("draft");
    setDraftsExpanded(true);
  };
  const handleExpandPieces = async () => {
    if (piecesExpanded) return setPiecesExpanded(false);
    if (submittedMore.hasMore) await fetchMorePieces("submitted");
    setPiecesExpanded(true);
  };
  const handleExpandPastRiffs = async () => {
    if (pastRiffsExpanded) return setPastRiffsExpanded(false);
    if (pastRiffsMore.hasMore) await fetchMorePastRiffs();
    setPastRiffsExpanded(true);
  };

  const otherSubmittedCount = (riff: Riff) =>
    getSubmittedPieces(riff.pieces).filter(
      (p) => p.piece.authorId !== currentUserId
    ).length;

  const hasUnreadForUser = (riff: Riff) =>
    hasUnreadPieces(riff.id, readCounts, otherSubmittedCount(riff));

  // After joining a riff, refresh so it flips from "joinable" to "writing".
  const handleJoinRiff = () => {
    router.refresh();
  };

  const handleRevealConfirm = async () => {
    if (!revealRiffId) return;
    const ok = await revealRiff(revealRiffId);
    if (ok) {
      setRevealRiffId(null);
      router.refresh();
    }
  };

  // Club riffs: admin/co-host holds host powers. Clubless: the creator does.
  const isRiffAdmin = (riff: Riff) =>
    riff.club !== null
      ? riff.club.adminId === currentUserId ||
        riff.club.moderatorId === currentUserId
      : riff.creatorId === currentUserId;

  const currentRiffs = [
    ...allRiffs
      .filter((r) => r.status === "ACTIVE")
      .map((riff) => ({ riff, isJoined: true })),
    ...joinableRiffs.map((riff) => ({ riff, isJoined: false })),
  ];

  const revealTarget = currentRiffs.find(
    ({ riff }) => riff.id === revealRiffId
  )?.riff;
  const readingRiffs = allRiffs.filter(
    (r) => r.status === "REVEALED" && hasUnreadForUser(r)
  );
  const pastRiffs = allRiffs
    .filter(
      (r) =>
        getSubmittedPieces(r.pieces).length > 0 &&
        (r.status === "COMPLETED" ||
          (r.status === "REVEALED" && !hasUnreadForUser(r)))
    )
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

  // Once someone has been in a riff through its reveal they've seen the whole
  // loop (write, reveal, read), so the "How Riff works" banner retires for
  // good. The guide stays reachable from the avatar menu. This comes straight
  // from server data, so the banner never flashes in for them.
  const seenAReveal = allRiffs.some(
    (r) => r.status === "REVEALED" || r.status === "COMPLETED"
  );

  const drafts = allPieces.filter((p) => !isFinished(p));
  const submittedPieces = allPieces.filter(isFinished);
  const visibleDrafts = draftsExpanded ? drafts : drafts.slice(0, DRAFTS_CAP);
  const visiblePieces = piecesExpanded
    ? submittedPieces
    : submittedPieces.slice(0, PIECES_CAP);
  const visiblePastRiffs = pastRiffsExpanded
    ? pastRiffs
    : pastRiffs.slice(0, PAST_RIFFS_CAP);

  const isEmpty =
    userClubs.length === 0 &&
    friends.length === 0 &&
    readingRiffs.length === 0 &&
    currentRiffs.length === 0 &&
    drafts.length === 0 &&
    submittedPieces.length === 0 &&
    pastRiffs.length === 0;

  const [visitedFeed, setVisitedFeed] = useHomePreference(
    currentUserId,
    "visited-feed",
    initialVisitedFeed
  );
  const [clubsExpanded, setClubsExpanded] = useState(false);
  const [friendsExpanded, setFriendsExpanded] = useState(false);
  const showGuide =
    view === "guide" || (isEmpty && view !== "feed" && !visitedFeed);

  function beforeOpenDraft() {
    if (showGuide) {
      window.history.replaceState(window.history.state, "", "/home?view=feed");
      setVisitedFeed(true);
    }
    pendingDraftOwner = currentUserId;
  }
  const { createDraft, isCreating: isCreatingDraft } =
    useDraftCreation(beforeOpenDraft);

  const handleDeleted = (pieceId: string) => {
    setAllPieces((prev) => prev.filter((p) => p.id !== pieceId));
    setAllRiffs((prev) =>
      prev.map((r) => ({
        ...r,
        pieces: r.pieces.filter((p) => p.piece.id !== pieceId),
      }))
    );
  };

  const handleDetach = async (pieceId: string, riffId: string) => {
    try {
      const res = await fetch(`/api/riffs/${riffId}/pieces/${pieceId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        console.error("Error detaching draft:", await res.text());
        return;
      }

      setAllPieces((prev) =>
        prev.map((p) =>
          p.id === pieceId
            ? { ...p, riffs: p.riffs.filter((r) => r.riff.id !== riffId) }
            : p
        )
      );
      setAllRiffs((prev) =>
        prev.map((r) =>
          r.id === riffId
            ? { ...r, pieces: r.pieces.filter((p) => p.piece.id !== pieceId) }
            : r
        )
      );
    } catch (err) {
      console.error("Error detaching draft:", err);
    }
  };

  const handleProfileVisibility = async (pieceId: string, hidden: boolean) => {
    try {
      const res = await fetch(`/api/pieces/${pieceId}/profile-visibility`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hidden }),
      });
      if (!res.ok) {
        console.error("Error updating profile visibility:", await res.text());
        return;
      }
      setAllPieces((prev) =>
        prev.map((p) =>
          p.id === pieceId ? { ...p, hiddenFromProfile: hidden } : p
        )
      );
    } catch (err) {
      console.error("Error updating profile visibility:", err);
    }
  };

  const handleShareCreated = (pieceId: string, share: PublicShare) => {
    setAllPieces((prev) =>
      prev.map((p) =>
        p.id === pieceId ? { ...p, isPublic: true, publicShareId: share.id } : p
      )
    );
  };

  const handleShareRevoked = (pieceId: string) => {
    setAllPieces((prev) =>
      prev.map((p) =>
        p.id === pieceId ? { ...p, isPublic: false, publicShareId: null } : p
      )
    );
  };

  const singleDraft =
    drafts.length === 1 && !draftsMore.hasMore ? drafts[0] : null;
  const renderPieceGrid = (
    list: WritingPiece[],
    variant: "draft" | "piece",
    expanded: boolean
  ) => (
    <div
      className={
        variant === "draft" && singleDraft
          ? undefined
          : expanded
            ? "card-grid-expanded"
            : "card-grid-collapsed"
      }
    >
      {list.map((piece) => {
        const label = pieceLabel(piece, predictedVolumeByClub);
        const dueDate = pieceDueDate(piece);
        const dateLabel = getPieceDisplayDate(
          piece.publishedAt,
          piece.riffs.map((r) => r.submittedAt)
        );
        const pieceHref = isPieceRevealed(piece)
          ? `/read/${piece.id}`
          : `/write/${piece.id}`;

        const menuItems: DropdownItem[] = [
          ...(isPieceRevealed(piece)
            ? [
                {
                  type: "action" as const,
                  label: "Share",
                  onClick: () => setShareTarget(piece.id),
                },
              ]
            : []),
          {
            type: "action",
            label: "Edit",
            onClick: () => router.push(`/write/${piece.id}`),
          },
          ...(piece.riffs.length > 0 && !isPieceRevealed(piece)
            ? [
                {
                  type: "action" as const,
                  label: "Detach",
                  onClick: () => handleDetach(piece.id, piece.riffs[0].riff.id),
                },
              ]
            : []),
          // Drafts never appear on the profile, so only finished pieces get this
          ...(variant === "piece"
            ? [
                {
                  type: "action" as const,
                  label: piece.hiddenFromProfile ? "Unhide" : "Hide",
                  onClick: () =>
                    handleProfileVisibility(piece.id, !piece.hiddenFromProfile),
                },
              ]
            : []),
          { type: "divider" },
          {
            type: "action",
            label: "Delete",
            color: "#DC2626",
            onClick: () =>
              setDeleteTarget({ id: piece.id, title: piece.title }),
          },
        ];

        return (
          <div key={piece.id} style={{ minWidth: 0 }}>
            <p
              style={{
                ...cardLabelStyle,
                display: !label && piece === singleDraft ? "none" : undefined,
                visibility: label ? "visible" : "hidden",
              }}
            >
              {label || " "}
            </p>
            <div style={{ position: "relative" }}>
              <div
                style={{
                  position: "absolute",
                  top: "8px",
                  right: "8px",
                  zIndex: 3,
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <ThreeDotButton
                  variant={variant === "draft" ? "light" : "dark"}
                  align="right"
                  items={menuItems}
                />
              </div>
              {variant === "piece" && piece.isPublic && (
                <PublicShareIndicator
                  pieceId={piece.id}
                  trailing={
                    piece.hiddenFromProfile && <HiddenFromProfileIcon />
                  }
                />
              )}
              {variant === "piece" &&
                !piece.isPublic &&
                piece.hiddenFromProfile && (
                  <div
                    style={{
                      position: "absolute",
                      top: "8px",
                      left: "8px",
                      zIndex: 3,
                    }}
                  >
                    <HiddenFromProfileIcon />
                  </div>
                )}
              {piece === singleDraft ? (
                <Link
                  href={`/write/${piece.id}`}
                  className={`${styles.card} ${styles.singleDraft}`}
                >
                  <div className={styles.copy}>
                    <h3>{piece.title || "Untitled"}</h3>
                    {piece.preview && <p>{piece.preview}</p>}
                    <small>
                      <span className={dueDate ? styles.dueDate : undefined}>
                        {dueDate
                          ? `Due by ${formatDateShort(dueDate)}`
                          : `Created on ${formatDateShort(piece.createdAt)}`}
                      </span>
                      {" · "}
                      {piece.wordCount.toLocaleString()}{" "}
                      {piece.wordCount === 1 ? "word" : "words"}
                    </small>
                  </div>
                  <span className={styles.continueWriting}>
                    Continue writing
                  </span>
                </Link>
              ) : variant === "draft" ? (
                <DraftCard
                  piece={{
                    id: piece.id,
                    title: piece.title,
                    preview: piece.preview,
                    wordCount: piece.wordCount,
                    createdAt: piece.createdAt,
                    dueDate,
                  }}
                  onClick={() => router.push(`/write/${piece.id}`)}
                />
              ) : (
                <PieceCard
                  piece={{
                    id: piece.id,
                    title: piece.title || "Untitled",
                    coverImage: piece.coverImage,
                  }}
                  isRead={true}
                  label={dateLabel ? formatSubmittedDate(dateLabel) : undefined}
                  onClick={() => router.push(pieceHref)}
                  prefetchHref={pieceHref}
                />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }}>
      <style>{`
        .card-grid-collapsed {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 20px;
        }
        @media (max-width: 639px) {
          .card-grid-collapsed { grid-template-columns: 1fr; }
        }
        .card-grid-expanded {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 24px;
        }
        @media (max-width: 1023px) {
          .card-grid-expanded { grid-template-columns: repeat(2, 1fr); }
        }
        @media (max-width: 639px) {
          .card-grid-expanded { grid-template-columns: 1fr; }
        }
        @media (min-width: 1120px) {
          .card-grid-expanded { grid-template-columns: repeat(2, 1fr); gap: 20px; }
        }
      `}</style>

      {revealTarget && (
        <RevealConfirmModal
          isOpen={revealRiffId !== null}
          onClose={() => setRevealRiffId(null)}
          onConfirm={handleRevealConfirm}
          isRevealing={isRevealing}
          {...getRevealRoster(
            revealTarget.participants,
            revealTarget.pieces,
            revealTarget.club?.members ?? null
          )}
        />
      )}

      {showInviteModal && (
        <InviteFriendModal
          hasEligiblePiece={
            hasAnyRevealedPiece || allPieces.some(isPieceRevealed)
          }
          onClose={() => setShowInviteModal(false)}
        />
      )}

      {deleteTarget && (
        <DeletePieceModal
          pieceId={deleteTarget.id}
          pieceTitle={deleteTarget.title}
          onClose={() => setDeleteTarget(null)}
          onDeleted={() => handleDeleted(deleteTarget.id)}
        />
      )}

      {shareTarget &&
        (() => {
          const piece = allPieces.find((p) => p.id === shareTarget);
          if (!piece) return null;
          return (
            <ShareModal
              pieceId={piece.id}
              pieceTitle={piece.title}
              isRevealed={isPieceRevealed(piece)}
              hasFriends={friends.length > 0}
              existingShare={
                piece.publicShareId
                  ? {
                      id: piece.publicShareId,
                      shareType: "PUBLIC",
                      isPublic: true,
                    }
                  : null
              }
              onClose={() => setShareTarget(null)}
              onShareCreated={(share) => handleShareCreated(piece.id, share)}
              onShareRevoked={() => handleShareRevoked(piece.id)}
            />
          );
        })()}

      <NavBar
        user={user}
        clubs={userClubs}
        currentClub={currentClub}
        showCreateDropdown
        beforeOpenDraft={beforeOpenDraft}
      />

      {showGuide ? (
        <MyRiffsEmptyState
          onGoToFeed={() => setVisitedFeed(true)}
          onStartWriting={() => createDraft()}
          isCreatingDraft={isCreatingDraft}
        />
      ) : (
        <div
          className={styles.home}
          data-expanded={friendsExpanded || clubsExpanded}
        >
          <div className={styles.main}>
            {(wrapped || personalWrapped) && (
              <SectionColumn order={2}>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "20px",
                  }}
                >
                  {personalWrapped && (
                    <WrappedBanner
                      href="/wrapped"
                      title={`By ${personalWrapped.firstName}`}
                      bannerImage={null}
                      covers={[]}
                      year={personalWrapped.year}
                      openings={personalWrapped.openings}
                    />
                  )}
                  {wrapped?.clubs.map((club) => (
                    <WrappedBanner
                      key={club.id}
                      href={`/clubs/${club.id}/wrapped`}
                      title={club.name}
                      bannerImage={club.bannerImage}
                      covers={club.covers}
                      year={wrapped.year}
                    />
                  ))}
                </div>
              </SectionColumn>
            )}

            {/* Unread — revealed riffs with pieces you haven't read yet. Full width
            of the page column (flexes with it — 602px on desktop, whatever's
            available on mobile) instead of a fixed grid-cell width, so the
            mosaic covers always fill the card regardless of piece count. */}
            {readingRiffs.length > 0 && (
              <SectionColumn order={4}>
                <SectionHeading
                  text="UNREAD RIFFS"
                  color="#FF6B35"
                  width={121}
                />
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "20px",
                    marginTop: "16px",
                  }}
                >
                  {readingRiffs.map((riff) => (
                    <div key={riff.id}>
                      <p
                        style={{
                          ...cardLabelStyle,
                          visibility: riff.club ? "visible" : "hidden",
                        }}
                      >
                        {riff.club?.name || " "}
                      </p>
                      <ReadyToRevealCard
                        riff={riff}
                        readCount={readCounts[riff.id] || 0}
                        totalPieces={otherSubmittedCount(riff)}
                      />
                    </div>
                  ))}
                </div>
              </SectionColumn>
            )}

            {/* Riffs — active riffs you're writing for, plus ones you can join */}
            <SectionColumn order={6}>
              <SectionHeading
                text="CURRENT RIFFS"
                color="#00FF66"
                width={129}
              />
              {currentRiffs.length === 0 ? (
                <HomeStarterCard
                  title="Write with friends."
                  description="Pick a prompt and a deadline. Everyone writes, then you read each other’s pieces."
                  action="Start a riff"
                  onClick={riffOverlay.open}
                />
              ) : (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "20px",
                    marginTop: "16px",
                  }}
                >
                  {currentRiffs.map(({ riff, isJoined }) => {
                    const hasSubmitted = riff.pieces.some(
                      (p) =>
                        p.piece.authorId === currentUserId &&
                        p.submittedAt !== null
                    );
                    const hasDraft = riff.pieces.some(
                      (p) => p.piece.authorId === currentUserId
                    );
                    return (
                      <RiffEventCard
                        key={riff.id}
                        riff={{
                          id: riff.id,
                          title: riff.title,
                          volumeNumber: riff.volumeNumber,
                          status: riff.status,
                          deadline: riff.deadline
                            ? new Date(riff.deadline)
                            : null,
                          creator: riff.creator,
                          participants: riff.participants,
                          pieces: riff.pieces,
                        }}
                        club={{
                          id: riff.club?.id ?? null,
                          name: riff.club?.name ?? "",
                          bannerImage: riff.club?.bannerImage ?? null,
                        }}
                        isClubless={!riff.club}
                        clubMembers={riff.club?.members ?? null}
                        autoReveals={
                          !!riff.club && revealsAutomatically(riff.club.cadence)
                        }
                        isJoined={isJoined}
                        hasDraft={hasDraft}
                        hasSubmitted={hasSubmitted}
                        hasStandaloneDrafts={hasStandaloneDrafts}
                        currentUserId={currentUserId}
                        isAdmin={isRiffAdmin(riff)}
                        onJoin={handleJoinRiff}
                        onReveal={() => setRevealRiffId(riff.id)}
                        predictedVolumeNumber={
                          riff.club
                            ? predictedVolumeByClub[riff.club.id]
                            : undefined
                        }
                      />
                    );
                  })}
                </div>
              )}
            </SectionColumn>

            {/* Drafts — starts at feed width capped to 2, "View all" widens the
            section to the 1000px 3-column grid. */}
            {drafts.length === 0 ? (
              <SectionColumn order={7}>
                <SectionHeading text="DRAFTS" color="#EECF01" width={74} />
                <HomeStarterCard
                  title="Write something."
                  description="Start a piece of your own. Come back here to keep writing."
                  action="Start writing"
                  onClick={() => createDraft()}
                  loading={isCreatingDraft}
                />
              </SectionColumn>
            ) : (
              <SectionColumn
                order={7}
                maxWidth={draftsExpanded ? EXPANDED_WIDTH : FEED_WIDTH}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    justifyContent: "space-between",
                    marginBottom: "16px",
                  }}
                >
                  <SectionHeading text="DRAFTS" color="#EECF01" width={74} />
                  {(drafts.length > DRAFTS_CAP || draftsMore.hasMore) && (
                    <button
                      onClick={handleExpandDrafts}
                      disabled={loadingSection === "drafts"}
                      style={viewAllButtonStyle}
                    >
                      {loadingSection === "drafts"
                        ? "Loading…"
                        : draftsExpanded
                          ? "View less"
                          : "View all"}
                    </button>
                  )}
                </div>
                {renderPieceGrid(visibleDrafts, "draft", draftsExpanded)}
              </SectionColumn>
            )}

            {/* Pieces — same expand pattern as Drafts. */}
            {submittedPieces.length > 0 && (
              <SectionColumn
                order={8}
                maxWidth={piecesExpanded ? EXPANDED_WIDTH : FEED_WIDTH}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    justifyContent: "space-between",
                    marginBottom: "16px",
                  }}
                >
                  <SectionHeading text="PIECES" color="#C01582" width={68} />
                  {(submittedPieces.length > PIECES_CAP ||
                    submittedMore.hasMore) && (
                    <button
                      onClick={handleExpandPieces}
                      disabled={loadingSection === "pieces"}
                      style={viewAllButtonStyle}
                    >
                      {loadingSection === "pieces"
                        ? "Loading…"
                        : piecesExpanded
                          ? "View less"
                          : "View all"}
                    </button>
                  )}
                </div>
                {renderPieceGrid(visiblePieces, "piece", piecesExpanded)}
              </SectionColumn>
            )}

            {/* Past Riffs — completed, or revealed and fully read. Same expand
            pattern as Drafts/Pieces. */}
            {pastRiffs.length > 0 && (
              <SectionColumn
                order={9}
                maxWidth={pastRiffsExpanded ? EXPANDED_WIDTH : FEED_WIDTH}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    justifyContent: "space-between",
                    marginBottom: "16px",
                  }}
                >
                  <SectionHeading
                    text="PAST RIFFS"
                    color="#955CB5"
                    width={96}
                  />
                  {(pastRiffs.length > PAST_RIFFS_CAP ||
                    pastRiffsMore.hasMore) && (
                    <button
                      onClick={handleExpandPastRiffs}
                      disabled={loadingSection === "pastRiffs"}
                      style={viewAllButtonStyle}
                    >
                      {loadingSection === "pastRiffs"
                        ? "Loading…"
                        : pastRiffsExpanded
                          ? "View less"
                          : "View all"}
                    </button>
                  )}
                </div>
                <div
                  className={
                    pastRiffsExpanded
                      ? "card-grid-expanded"
                      : "card-grid-collapsed"
                  }
                >
                  {visiblePastRiffs.map((riff) => (
                    <div key={riff.id} style={{ minWidth: 0 }}>
                      <p
                        style={{
                          ...cardLabelStyle,
                          visibility: riff.club ? "visible" : "hidden",
                        }}
                      >
                        {riff.club?.name || " "}
                      </p>
                      <CompletedRiffCard
                        riff={{
                          id: riff.id,
                          title: riff.title,
                          volumeNumber: riff.volumeNumber,
                          status: riff.status,
                          createdAt: new Date(riff.createdAt),
                          deadline: riff.deadline
                            ? new Date(riff.deadline)
                            : null,
                        }}
                        pieces={getSubmittedPieces(riff.pieces).map((p) => ({
                          id: p.piece.id,
                          title: p.piece.title,
                          coverImage: p.piece.coverImage,
                          wordCount: p.piece.wordCount,
                        }))}
                      />
                    </div>
                  ))}
                </div>
              </SectionColumn>
            )}
          </div>

          {/* The rail: who you write with and where. Beside the feed on wide
              screens; folded into it by `order` on narrow ones. */}
          <aside className={styles.rail}>
            {!seenAReveal && (
              <SectionColumn order={1}>
                <HomeGuideBanner
                  userId={currentUserId}
                  initialCollapsed={initialHideBanner}
                />
              </SectionColumn>
            )}
            <SectionColumn order={3}>
              <div className={styles.sectionHeader}>
                <SectionHeading text="FRIENDS" color="#01EFFC" width={78} />
                {friends.length > RAIL_FRIENDS_CAP && (
                  <button
                    className={styles.desktopOnly}
                    style={viewAllButtonStyle}
                    aria-expanded={friendsExpanded}
                    onClick={() => setFriendsExpanded(!friendsExpanded)}
                  >
                    {friendsExpanded ? "View less" : "View all"}
                  </button>
                )}
              </div>
              <div style={{ marginTop: 16 }}>
                <FriendsRow
                  friends={friends}
                  onInvite={() => setShowInviteModal(true)}
                  expanded={friendsExpanded}
                />
              </div>
            </SectionColumn>
            <SectionColumn order={5}>
              <div className={styles.sectionHeader}>
                <SectionHeading text="CLUBS" color="#955CB5" width={66} />
                {userClubs.length > 2 && (
                  <button
                    style={viewAllButtonStyle}
                    aria-expanded={clubsExpanded}
                    onClick={() => setClubsExpanded(!clubsExpanded)}
                  >
                    {clubsExpanded ? "View less" : "View all"}
                  </button>
                )}
              </div>
              {userClubs.length ? (
                <div className={styles.clubLinks}>
                  {(clubsExpanded ? userClubs : userClubs.slice(0, 2)).map(
                    (club) => (
                      <Link
                        key={club.id}
                        href={`/clubs/${club.id}`}
                        className={club.bannerImage ? styles.hasBanner : ""}
                        style={
                          club.bannerImage
                            ? undefined
                            : { backgroundColor: clubColor(club.id) }
                        }
                      >
                        {club.bannerImage && (
                          <Image
                            src={club.bannerImage}
                            alt=""
                            fill
                            sizes="(max-width: 680px) 100vw, 632px"
                          />
                        )}
                        <strong>{club.name}</strong>
                        <span>
                          {club._count.members}{" "}
                          {club._count.members === 1 ? "member" : "members"}
                        </span>
                      </Link>
                    )
                  )}
                </div>
              ) : (
                <HomeStarterCard
                  title="Riffs on repeat."
                  description="Bring the same friends together for a new riff every week or month."
                  action="Start a club"
                  onClick={clubOverlay.open}
                />
              )}
            </SectionColumn>
          </aside>
        </div>
      )}
      <CreateClubOverlay
        isOpen={clubOverlay.isOpen}
        onClose={clubOverlay.close}
        onCreated={clubOverlay.onCreated}
      />
      <CreateRiffOverlay
        isOpen={riffOverlay.isOpen}
        onClose={riffOverlay.close}
        onCreated={riffOverlay.onCreated}
      />
    </div>
  );
}
