import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth-utils";
import { hasAdminAccess } from "@/lib/admin-access";
import { prisma } from "@/lib/prisma";
import RiffPageLayout from "@/components/riffs/RiffPageLayout";
import {
  getSubmittedPieces,
  getContentPreview,
  isAuthoredBy,
  type RiffContributor,
} from "@/lib/riff-utils";
import { isReaction, REACTION_CONTENTS } from "@/lib/reactions";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const riff = await prisma.riff.findUnique({
    where: { id },
    select: { club: { select: { name: true } } },
  });
  return {
    title: riff?.club?.name ?? "Riff",
    description: `Read the pieces from this riff on Riff.`,
  };
}

export default async function RiffPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getSession();

  if (!session?.user) {
    redirect("/login");
  }

  const userId = session.user.id;

  // Fetch user profile, all their clubs (for nav), and whether they have any
  // standalone draft (for the Attach Draft option) in parallel
  const [navUser, userClubs, standaloneDraftCount] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, username: true, avatarUrl: true },
    }),
    prisma.club.findMany({
      where: { members: { some: { userId } }, isArchived: false },
      select: { id: true, name: true },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.piece.count({
      where: { authorId: userId, riffs: { none: {} }, publishedAt: null },
    }),
  ]);
  const hasStandaloneDrafts = standaloneDraftCount > 0;

  // Fetch riff with full data
  const riff = await prisma.riff.findUnique({
    where: { id },
    include: {
      club: {
        select: {
          id: true,
          name: true,
          adminId: true,
          moderatorId: true,
          cadence: true,
          admin: { select: { firstName: true } },
          // Roster for the reveal modal and early-reveal check
          members: {
            select: {
              user: { select: { id: true, name: true, avatarUrl: true } },
            },
          },
        },
      },
      creator: {
        select: { id: true, name: true, username: true, avatarUrl: true },
      },
      participants: {
        include: {
          user: {
            select: { id: true, name: true, username: true, avatarUrl: true },
          },
        },
        orderBy: { joinedAt: "asc" },
      },
      pieces: {
        include: {
          piece: {
            select: {
              id: true,
              title: true,
              authorId: true,
              wordCount: true,
              coverImage: true,
              updatedAt: true,
              author: {
                select: { id: true, name: true, avatarUrl: true },
              },
              // Written comments only; reactions are counted apart
              _count: {
                select: {
                  comments: {
                    where: {
                      riffId: id,
                      content: { notIn: REACTION_CONTENTS },
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: { submittedAt: "desc" },
      },
    },
  });

  if (!riff) {
    redirect("/");
  }

  // Content (full Tiptap JSON) is deliberately not selected on the main
  // riff query above — it isn't used anywhere on this page except to build
  // the viewer's own preview text, and pulling every participant's full
  // essay content just to discard it (pre-reveal it's never even sent to
  // the client) was wasted DB I/O on every riff page load. Fetch it only
  // for the viewer's own piece, alongside the other per-request checks
  // below (none of these three depend on each other).
  const ownPieceId =
    riff.pieces.find((p) => p.piece.authorId === userId)?.piece.id ?? null;

  // Verify user is a club member OR a riff participant + predicted volume number
  // + the viewer's own piece content (for their preview), all in parallel
  // (clubless riffs have no members to check and no per-club volume sequence)
  const [member, predictedVolumeNumber, ownPieceContent] = await Promise.all([
    riff.clubId
      ? prisma.clubMember.findFirst({
          where: { clubId: riff.clubId, userId },
        })
      : Promise.resolve(null),
    riff.status === "ACTIVE" && riff.clubId
      ? prisma.riff
          .count({
            where: {
              clubId: riff.clubId,
              status: { in: ["REVEALED", "COMPLETED"] },
            },
          })
          .then((n) => n + 1)
      : Promise.resolve(undefined),
    ownPieceId
      ? prisma.piece.findUnique({
          where: { id: ownPieceId },
          select: { currentContent: true },
        })
      : Promise.resolve(null),
  ]);

  const isJoined = riff.participants.some((p) => p.user.id === userId);

  if (!member && !isJoined) {
    redirect("/");
  }
  const hasDraft = riff.pieces.some((p) => p.piece.authorId === userId);
  const hasSubmitted = riff.pieces.some(
    (p) => p.piece.authorId === userId && p.submittedAt !== null
  );
  // Clubless riffs have no admin — the creator holds host powers
  const isAdmin = riff.club
    ? riff.club.adminId === userId || riff.club.moderatorId === userId
    : riff.creatorId === userId;
  const canDeleteRiff =
    riff.club?.adminId === userId || riff.creatorId === userId;

  // ID of the user's unsubmitted piece — needed for late submission on revealed riffs
  const draftPieceId =
    riff.pieces.find(
      (p) => p.piece.authorId === userId && p.submittedAt === null
    )?.piece.id ?? null;

  // Computed once, reused for both the header's totalPieces prop and the
  // Read-by ring denominators below — same filter, one source of truth.
  const submittedPieces = getSubmittedPieces(riff.pieces);

  // Fetch read data and compute per-piece flags for REVEALED riffs
  let readPieceIds: string[] = [];
  let isFirstReveal = false;
  const hasNewCommentsMap: Record<string, boolean> = {};
  let contributionData: RiffContributor[] = [];
  const reactionCountByPiece: Record<string, number> = {};
  if (riff.status === "REVEALED") {
    // Reads, comments, and the contribution-strip membership list are three
    // independent queries — none depends on another — so they run as one
    // round trip instead of three sequential ones.
    const [allReads, allComments, clubMembers] = await Promise.all([
      // One PieceRead fetch for the whole riff — derives both the viewer's
      // own per-piece readAt map and every member's total read count, instead
      // of a separate findMany + groupBy round-trip for each.
      prisma.pieceRead.findMany({
        where: { riffId: id },
        select: { userId: true, pieceId: true, readAt: true },
      }),
      // One Comment fetch for the whole riff — derives both the "new since
      // you last read it" flags and every author's total comment count.
      prisma.comment.findMany({
        where: { riffId: id },
        select: {
          pieceId: true,
          createdAt: true,
          authorId: true,
          content: true,
          parentId: true,
        },
      }),
      // Contribution strip data — club members for club riffs, participants for clubless
      riff.clubId
        ? prisma.clubMember.findMany({
            where: { clubId: riff.clubId },
            select: {
              user: { select: { id: true, name: true, avatarUrl: true } },
            },
          })
        : Promise.resolve(
            riff.participants.map((p) => ({
              user: {
                id: p.user.id,
                name: p.user.name,
                avatarUrl: p.user.avatarUrl,
              },
            }))
          ),
    ]);
    const reads = allReads.filter((r) => r.userId === userId);

    // Exclude self-authored-piece reads before counting — navigating to your
    // own piece creates a PieceRead row too (upsert route no-ops on new ones,
    // but old rows may already exist), which would double-count against
    // piecesToRead below (that already subtracts the author's own piece).
    // Same pattern as home/page.tsx and clubs/[id]/page.tsx.
    const pieceAuthorMap: Record<string, string> = {};
    for (const p of riff.pieces) {
      pieceAuthorMap[p.piece.id] = p.piece.authorId;
    }
    const readCountMap: Record<string, number> = {};
    for (const r of allReads) {
      if (pieceAuthorMap[r.pieceId] === r.userId) continue;
      readCountMap[r.userId] = (readCountMap[r.userId] ?? 0) + 1;
    }

    // Own pieces always treated as read — no Unread badge on your own work
    const ownPieceIds = riff.pieces
      .filter((p) => isAuthoredBy(p.piece, userId))
      .map((p) => p.piece.id);
    readPieceIds = [
      ...new Set([...reads.map((r) => r.pieceId), ...ownPieceIds]),
    ];

    // First reveal: no reads yet AND user participated — non-participants (including
    // new members browsing past riffs) should not see the "moment you've been waiting for" modal
    isFirstReveal = !isAdmin && reads.length === 0 && isJoined;

    // Written comments and reactions (one-tap emoji) counted apart
    const commentCountMap: Record<string, number> = {};
    const reactionCountMap: Record<string, number> = {};
    for (const c of allComments) {
      if (c.parentId === null && isReaction(c.content)) {
        reactionCountMap[c.authorId] = (reactionCountMap[c.authorId] ?? 0) + 1;
        reactionCountByPiece[c.pieceId] =
          (reactionCountByPiece[c.pieceId] ?? 0) + 1;
      } else {
        commentCountMap[c.authorId] = (commentCountMap[c.authorId] ?? 0) + 1;
      }
    }

    // For each piece the user has read, check if any comment is newer than
    // readAt — excludes the viewer's own comments, since leaving one
    // shouldn't trigger a "New" badge on your own piece.
    for (const { pieceId: pid, readAt } of reads) {
      hasNewCommentsMap[pid] = allComments.some(
        (c) =>
          c.authorId !== userId && c.pieceId === pid && c.createdAt > readAt
      );
    }

    // Own pieces never get a PieceRead row from normal viewing, so a piece's
    // author can never reach a full ring against the riff-wide total. Shrink
    // their personal denominator by 1 instead of inflating the numerator —
    // "have you read everyone else's piece" rather than "did you read your
    // own too", which needs no synthetic read-row bookkeeping.
    const submittedPieceAuthorIds = new Set(
      submittedPieces.map((p) => p.piece.authorId)
    );

    contributionData = clubMembers
      .map((m) => ({
        user: m.user,
        readCount: readCountMap[m.user.id] ?? 0,
        commentCount: commentCountMap[m.user.id] ?? 0,
        reactionCount: reactionCountMap[m.user.id] ?? 0,
        piecesToRead: Math.max(
          submittedPieces.length -
            (submittedPieceAuthorIds.has(m.user.id) ? 1 : 0),
          0
        ),
      }))
      .filter((m) => m.readCount >= 1)
      .sort((a, b) =>
        b.readCount !== a.readCount
          ? b.readCount - a.readCount
          : b.commentCount - a.commentCount
      );
  }

  // Serialize dates to strings for client component boundary (Prisma returns Date objects)
  const isRevealed = riff.status === "REVEALED";

  const serializedRiff = {
    ...riff,
    createdAt: riff.createdAt.toISOString(),
    updatedAt: riff.updatedAt.toISOString(),
    deadline: riff.deadline ? riff.deadline.toISOString() : null,
    pieces: riff.pieces
      .filter((pr) => (isRevealed ? pr.submittedAt !== null : true))
      .map((pr) => ({
        ...pr,
        submittedAt: pr.submittedAt ? pr.submittedAt.toISOString() : null,
        piece: {
          ...pr.piece,
          updatedAt: pr.piece.updatedAt.toISOString(),
          commentCount: pr.piece._count?.comments ?? 0,
          reactionCount: reactionCountByPiece[pr.piece.id] ?? 0,
          _count: undefined,
          // Plain-text preview — only computed (and only sent) for the
          // viewer's own unsubmitted piece, same privacy rule as the club
          // page: other participants' previews are faked client-side from
          // wordCount alone (see ProgressCard's blurredPreviewFiller).
          preview:
            pr.piece.authorId === userId
              ? getContentPreview(ownPieceContent?.currentContent ?? "", 500)
              : "",
        },
      })),
  };

  return (
    <RiffPageLayout
      riff={serializedRiff}
      currentUserId={userId}
      isAdmin={isAdmin}
      // The magazine is being tested: only the team is shown the way in
      showMagazine={hasAdminAccess(session.user.email)}
      canDeleteRiff={canDeleteRiff}
      isJoined={isJoined}
      hasDraft={hasDraft}
      hasSubmitted={hasSubmitted}
      draftPieceId={draftPieceId}
      readPieceIds={readPieceIds}
      hasNewCommentsMap={hasNewCommentsMap}
      contributionData={contributionData}
      totalPieces={submittedPieces.length}
      navUser={
        navUser ?? { id: userId, name: null, username: null, avatarUrl: null }
      }
      userClubs={userClubs}
      hostFirstName={riff.club?.admin?.firstName ?? null}
      isFirstReveal={isFirstReveal}
      predictedVolumeNumber={predictedVolumeNumber}
      hasStandaloneDrafts={hasStandaloneDrafts}
      clubMembers={riff.club?.members ?? null}
    />
  );
}
