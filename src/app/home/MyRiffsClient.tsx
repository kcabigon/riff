"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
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
import HomeLoading from "./loading";
import MyRiffsEmptyState from "@/components/home/MyRiffsEmptyState";
import HomeGuideBanner from "@/components/home/HomeGuideBanner";
import { useHomePreference } from "@/hooks/useHomePreference";
import HomeActivity from "@/components/home/HomeActivity";
import HomeStarterList, {
  type HomeStarter,
} from "@/components/home/HomeStarterList";
import type { HomeActivityItem } from "@/lib/home-activity";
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
// integration: antenna
import { AntennaMark, useCreateAntenna } from "@/integrations/antenna";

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
  // integration: antenna
  canCreateAntenna: boolean;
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
  userClubs: Array<{ id: string; name: string }>;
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
  // Recent comments and pieces from friends (the rail on wide screens).
  // Null when it wasn't loaded: the section is left out.
  activity: HomeActivityItem[] | null;
  // Server-read browser preferences so first paint matches saved state
  initialVisitedFeed?: boolean;
  initialHideBanner?: boolean;
  // True when /home?view=guide loaded via the lightweight server path (no feed
  // queries yet), so "Go to Home" must perform a real navigation to fetch data.
  isGuideOnly?: boolean;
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

// Creating a draft, riff or club leaves Home. Refresh its cached data on
// return, after that navigation has finished, so Back includes what was made.
let pendingRefreshOwner: string | null = null;

function SectionColumn({
  maxWidth = FEED_WIDTH,
  narrowOnly = false,
  children,
}: {
  maxWidth?: number;
  /** The single-column copy of a section that lives in the rail on wide
   * screens (guideSection, friendsSection and clubsSection below). */
  narrowOnly?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`${styles.section} ${narrowOnly ? styles.narrowOnly : ""}`}
      style={{ ["--section-max" as string]: `${maxWidth}px` }}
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
  activity,
  initialVisitedFeed = false,
  initialHideBanner = false,
  isGuideOnly = false,
}: MyRiffsClientProps) {
  const router = useRouter();
  // integration: antenna
  const antenna = useCreateAntenna();
  const view = useSearchParams().get("view");
  const clubOverlay = useCreationOverlay(clubCreatedPath);
  const riffOverlay = useCreationOverlay(riffCreatedPath);
  const [allPieces, setAllPieces] = useState(pieces);
  // Which lists "View all" has asked for in full. Set when the request
  // starts, so a refresh that lands mid-request knows to load the rest again.
  const wantsRest = useRef({ draft: false, submitted: false });
  // Bumped on every refresh so a slower, older fetch can't write stale items.
  const piecesGeneration = useRef(0);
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
        pendingRefreshOwner === currentUserId &&
        window.location.pathname === "/home"
      ) {
        pendingRefreshOwner = null;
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

  // Fetches everything past the first page in one request (generous limit —
  // in practice this covers "the rest" for virtually every user) and appends
  // into allPieces, so the drafts/submittedPieces filters below pick the new
  // items up with no other changes.
  const loadRestOfPieces = useCallback(
    async (kind: "draft" | "submitted", cursor: string | null) => {
      const generation = piecesGeneration.current;
      wantsRest.current[kind] = true;
      const params = new URLSearchParams({ kind, limit: "100" });
      if (cursor) params.set("cursor", cursor);
      const res = await fetch(`/api/home/pieces?${params}`);
      if (!res.ok) throw new Error(await res.text());
      const data: {
        pieces: WritingPiece[];
        nextCursor: string | null;
        hasMore: boolean;
      } = await res.json();
      // Superseded by a refresh, which has already asked again.
      if (generation !== piecesGeneration.current) return;
      setAllPieces((prev) => {
        const have = new Set(prev.map((p) => p.id));
        return [...prev, ...data.pieces.filter((p) => !have.has(p.id))];
      });
      const setMore = kind === "draft" ? setDraftsMore : setSubmittedMore;
      setMore({ hasMore: data.hasMore, cursor: data.nextCursor });
    },
    []
  );

  // router.refresh() (back from the editor, join, reveal) delivers a fresh
  // `pieces` prop: the first page of drafts and of finished pieces. Rebuild
  // from it, and load the rest again for any list "View all" had already
  // loaded, so an expanded section stays complete and holds nothing stale.
  useEffect(() => {
    piecesGeneration.current += 1;
    const generation = piecesGeneration.current;
    setAllPieces(pieces);
    setDraftsMore({ hasMore: hasMoreDrafts, cursor: draftsCursor });
    setSubmittedMore({ hasMore: hasMoreSubmitted, cursor: submittedCursor });
    // If the rest can't be loaded, collapse the section so it never sits
    // expanded with only its first page. View all will try again.
    const giveUp = (kind: "draft" | "submitted") => (err: unknown) => {
      console.error("Error reloading pieces after refresh:", err);
      if (generation !== piecesGeneration.current) return;
      wantsRest.current[kind] = false;
      if (kind === "draft") setDraftsExpanded(false);
      else setPiecesExpanded(false);
    };
    if (wantsRest.current.draft && hasMoreDrafts) {
      loadRestOfPieces("draft", draftsCursor).catch(giveUp("draft"));
    }
    if (wantsRest.current.submitted && hasMoreSubmitted) {
      loadRestOfPieces("submitted", submittedCursor).catch(giveUp("submitted"));
    }
  }, [
    pieces,
    hasMoreDrafts,
    draftsCursor,
    hasMoreSubmitted,
    submittedCursor,
    loadRestOfPieces,
  ]);

  const fetchMorePieces = async (kind: "draft" | "submitted") => {
    const more = kind === "draft" ? draftsMore : submittedMore;
    if (!more.hasMore) return true;
    setLoadingSection(kind === "draft" ? "drafts" : "pieces");
    try {
      await loadRestOfPieces(kind, more.cursor);
      // False if a refresh took over this request and its own load failed.
      return wantsRest.current[kind];
    } catch (err) {
      console.error(`Error fetching more ${kind} pieces:`, err);
      wantsRest.current[kind] = false;
      return false;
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
    if (await fetchMorePieces("draft")) setDraftsExpanded(true);
  };
  const handleExpandPieces = async () => {
    if (piecesExpanded) return setPiecesExpanded(false);
    if (await fetchMorePieces("submitted")) setPiecesExpanded(true);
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
  const [friendsExpanded, setFriendsExpanded] = useState(false);
  // Lets the rail's CSS work out where to stick when it's taller than the window
  const railRef = useCallback((rail: HTMLElement | null) => {
    if (!rail) return;
    const observer = new ResizeObserver(() =>
      rail.style.setProperty("--rail-height", `${rail.offsetHeight}px`)
    );
    observer.observe(rail);
    return () => observer.disconnect();
  }, []);
  const [bannerDismissed, setBannerDismissed] = useHomePreference(
    currentUserId,
    "hide-banner",
    initialHideBanner
  );
  // Set when the writer leaves the guide for something they just created, so
  // the guide stays up until that page loads and the feed never flashes.
  const [leavingGuide, setLeavingGuide] = useState(false);
  const showGuide =
    leavingGuide ||
    view === "guide" ||
    (isEmpty && view !== "feed" && !visitedFeed);
  // Graduate the "Get started" banner off Home once the writer has joined a
  // club, participated in a riff, or finished a piece (still reachable anytime
  // via the avatar menu).
  const isNewWriter =
    !hasAnyRevealedPiece &&
    submittedPieces.length === 0 &&
    userClubs.length === 0 &&
    readingRiffs.length === 0 &&
    currentRiffs.length === 0 &&
    pastRiffs.length === 0;
  const showGuideBanner = isNewWriter && !bannerDismissed;
  // Placeholder cards are for people still finding their way in. Anyone who
  // has been in a riff through its reveal sees Home as it was: an empty
  // section is simply left out. Publishing a piece on its own doesn't count,
  // so a solo writer still gets pointed at riffs and clubs.
  const isEstablished = allRiffs.some(
    (r) => r.status === "REVEALED" || r.status === "COMPLETED"
  );
  const showStarters = !isEstablished;
  // With nothing on their Home yet, the placeholders are the page, each in
  // its section's place. Once there is a draft, a piece or a current riff
  // (their own, or one open to join in a club), that leads and the
  // invitations shrink to a short list after it (startSection below).
  // Unread and past riffs need a reveal, and starters stop at the first one.
  const hasOwnWork =
    drafts.length > 0 || submittedPieces.length > 0 || currentRiffs.length > 0;
  const loudStarters = showStarters && !hasOwnWork;

  const isPlainLeftClick = (e: React.MouseEvent<HTMLAnchorElement>) =>
    e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

  // Pass null, not window.history.state: Next only updates useSearchParams
  // for a pushState whose state is not its own router state.
  const handleOpenGuide = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!isGuideOnly && isPlainLeftClick(e)) {
      e.preventDefault();
      window.history.pushState(null, "", "/home?view=guide");
      window.scrollTo(0, 0);
    }
  };

  const handleGoToFeed = (e: React.MouseEvent<HTMLAnchorElement>) => {
    setVisitedFeed(true);
    if (!isGuideOnly && isPlainLeftClick(e)) {
      e.preventDefault();
      window.history.pushState(null, "", "/home?view=feed");
      window.scrollTo(0, 0);
    }
  };

  // The guide-only page holds no feed data. If it is ever asked to show the
  // feed (Back after starting a draft from it), fetch the real Home and show
  // the loading skeleton meanwhile, never an empty feed.
  const needsFeedData = isGuideOnly && !showGuide;
  useEffect(() => {
    if (needsFeedData) router.refresh();
  }, [needsFeedData, router]);

  function beforeLeavingToCreate() {
    if (showGuide) {
      window.history.replaceState(window.history.state, "", "/home?view=feed");
      setLeavingGuide(true);
      setVisitedFeed(true);
    }
    pendingRefreshOwner = currentUserId;
  }
  const { createDraft, isCreating: isCreatingDraft } = useDraftCreation(
    beforeLeavingToCreate
  );
  const quietStarters: HomeStarter[] = [];
  if (showStarters && hasOwnWork) {
    if (currentRiffs.length === 0)
      quietStarters.push({
        label: "Start a riff",
        description: "Write with friends on a prompt and a deadline.",
        onClick: riffOverlay.open,
      });
    if (userClubs.length === 0)
      quietStarters.push({
        label: "Start a club",
        description: "The same friends, a new riff every week or month.",
        onClick: clubOverlay.open,
      });
    if (drafts.length === 0)
      quietStarters.push({
        label: "Start writing",
        description: "A piece of your own, in your own time.",
        onClick: () => createDraft(),
        loading: isCreatingDraft,
      });
  }
  const handleClubCreated = (id: string) => {
    beforeLeavingToCreate();
    clubOverlay.onCreated(id);
  };
  const handleRiffCreated = (id: string) => {
    beforeLeavingToCreate();
    riffOverlay.onCreated(id);
  };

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
          // integration: antenna (finished pieces with enough photos)
          ...(variant === "piece" && antenna.enabled && piece.canCreateAntenna
            ? [
                {
                  type: "action" as const,
                  label: "Antenna",
                  trailingIcon: <AntennaMark />,
                  onClick: () => antenna.createAntenna(piece.id),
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

  if (needsFeedData) return <HomeLoading />;

  // Get started, Friends and the starters sit in the feed in one
  // column and in the rail in two. Each is in the page twice, once per place,
  // and CSS shows one copy at a time (home-starters.module.css). A hidden
  // copy is out of tab and reading order too, so at every width the order
  // you see is the order a keyboard or screen reader follows.
  const guideSection = (inFeed: boolean) =>
    showGuideBanner && (
      <SectionColumn narrowOnly={inFeed}>
        <HomeGuideBanner
          onOpenGuide={handleOpenGuide}
          onDismiss={() => setBannerDismissed(true)}
        />
      </SectionColumn>
    );
  const friendsSection = (inFeed: boolean) => (
    <SectionColumn narrowOnly={inFeed}>
      <div className={styles.sectionHeader}>
        <SectionHeading text="FRIENDS" color="#01EFFC" width={78} />
        {!inFeed && friends.length > RAIL_FRIENDS_CAP && (
          <button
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
          inviteFirst={!inFeed}
        />
      </div>
    </SectionColumn>
  );
  // Only the invitation to start one. People with clubs reach them from My
  // Clubs in the nav bar.
  const clubsSection = (inFeed: boolean) =>
    loudStarters &&
    userClubs.length === 0 && (
      <SectionColumn narrowOnly={inFeed}>
        <SectionHeading text="CLUBS" color="#955CB5" width={66} />
        <HomeStarterCard
          title="Riffs on repeat."
          description="Bring the same friends together for a new riff every week or month."
          action="Start a club"
          onClick={clubOverlay.open}
        />
      </SectionColumn>
    );
  // The quiet invitations: after everything of the writer's own in one
  // column, under Friends in the rail.
  const startSection = (inFeed: boolean) =>
    quietStarters.length > 0 && (
      <SectionColumn narrowOnly={inFeed}>
        <HomeStarterList starters={quietStarters} />
      </SectionColumn>
    );

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }}>
      {/* integration: antenna */}
      {antenna.toast}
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
          onStartRiff={() => {
            setShowInviteModal(false);
            riffOverlay.open();
          }}
          onStartClub={() => {
            setShowInviteModal(false);
            clubOverlay.open();
          }}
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
        beforeCreate={beforeLeavingToCreate}
      />

      {showGuide ? (
        <MyRiffsEmptyState
          onGoToFeed={handleGoToFeed}
          onStartWriting={() => createDraft()}
          beforeCreate={beforeLeavingToCreate}
          isCreatingDraft={isCreatingDraft}
        />
      ) : (
        <div className={styles.home}>
          <div className={styles.main}>
            {guideSection(true)}
            {(wrapped || personalWrapped) && (
              <SectionColumn>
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

            {friendsSection(true)}

            {/* Unread — revealed riffs with pieces you haven't read yet. Full width
            of the page column (flexes with it — 602px on desktop, whatever's
            available on mobile) instead of a fixed grid-cell width, so the
            mosaic covers always fill the card regardless of piece count. */}
            {readingRiffs.length > 0 && (
              <SectionColumn>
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

            {clubsSection(true)}

            {/* Riffs — active riffs you're writing for, plus ones you can join */}
            {(currentRiffs.length > 0 || loudStarters) && (
              <SectionColumn>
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
                            !!riff.club &&
                            revealsAutomatically(riff.club.cadence)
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
            )}

            {/* Drafts — starts at feed width capped to 2, "View all" widens the
            section to the 1000px 3-column grid. */}
            {drafts.length === 0 ? (
              loudStarters && (
                <SectionColumn>
                  <SectionHeading text="DRAFTS" color="#EECF01" width={74} />
                  <HomeStarterCard
                    title="Write something."
                    description="Start a piece of your own. Come back here to keep writing."
                    action="Start writing"
                    onClick={() => createDraft()}
                    loading={isCreatingDraft}
                  />
                </SectionColumn>
              )
            ) : (
              <SectionColumn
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
            {startSection(true)}
          </div>

          {/* The rail: who you write with and where, on wide screens. One
              column shows its own copies of these, in place in the feed. */}
          <aside className={styles.rail} ref={railRef}>
            {guideSection(false)}
            {friendsSection(false)}
            {clubsSection(false)}
            {startSection(false)}
            {/* What friends have been up to. Wide screens only: one column
                has no spare room for it. */}
            {activity && (
              <SectionColumn>
                <HomeActivity items={activity} />
              </SectionColumn>
            )}
          </aside>
        </div>
      )}
      <CreateClubOverlay
        isOpen={clubOverlay.isOpen}
        onClose={clubOverlay.close}
        onCreated={handleClubCreated}
      />
      <CreateRiffOverlay
        isOpen={riffOverlay.isOpen}
        onClose={riffOverlay.close}
        onCreated={handleRiffCreated}
      />
    </div>
  );
}
