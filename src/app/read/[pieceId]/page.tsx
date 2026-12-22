import { exposeThread } from "@/lib/comment-mentions";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { friendOfWhere, isFriendOf } from "@/lib/friends";
import ReadPageLayout from "@/components/read/ReadPageLayout";

// ── Immersive read experience (single piece) ─────────────────────────────────
// The default read view renders normally; for ONE opted-in piece we surface an
// "Experience in motion (Beta)" CTA under the author metadata that opens the
// bespoke immersive experience as an overlay. Flip EXPERIMENT_ENABLED to false to
// remove the CTA. No DB writes, no schema changes; no other piece is affected.
const EXPERIMENT_ENABLED = true;
const EXPERIMENT_PIECE_ID = "cmpbuo77j0001le04v4apbyyd";

// The page's piece lookup. The tab title keeps its own tiny query on purpose:
// sharing this one (e.g. through React cache()) lets the full piece ride along
// in dev-mode debug data on the redirect a reader without access receives.
function getPiece(pieceId: string) {
  return prisma.piece.findUnique({
    where: { id: pieceId },
    select: {
      id: true,
      title: true,
      subtitle: true,
      currentContent: true,
      coverImage: true,
      wordCount: true,
      readLengthMin: true,
      publishedAt: true,
      _count: { select: { riffs: true } },
      author: {
        select: {
          id: true,
          name: true,
          username: true,
          avatarUrl: true,
        },
      },
      newShares: {
        where: { shareType: "PUBLIC", isPublic: true, isVisible: true },
        select: { id: true },
        take: 1,
      },
    },
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ pieceId: string }>;
}): Promise<Metadata> {
  const { pieceId } = await params;
  const piece = await prisma.piece.findUnique({
    where: { id: pieceId },
    select: {
      riffs: {
        where: { submittedAt: { not: null } },
        select: { riff: { select: { club: { select: { name: true } } } } },
        take: 1,
      },
    },
  });
  return {
    title: piece?.riffs[0]?.riff?.club?.name ?? "Riff",
    description: "Read this piece on Riff.",
  };
}

export default async function ReadPage({
  params,
  searchParams,
}: {
  params: Promise<{ pieceId: string }>;
  searchParams: Promise<{
    riff?: string;
    notify?: string;
    comment?: string;
    from?: string;
    userId?: string;
  }>;
}) {
  const { pieceId } = await params;
  const {
    riff: riffId,
    notify,
    comment: commentId,
    from,
    userId: fromUserId,
  } = await searchParams;
  const session = await getSession();

  if (!session?.user) {
    redirect("/login");
  }

  const userId = session.user.id;

  // Round 1: the piece, every revealed riff it was submitted to that this
  // reader can see, and the reader's own info. None depend on each other. A
  // draft that was attached to a riff but never submitted isn't readable
  // through it, the same rule the riff page and reveal use.
  // POST /api/comments/create applies the same riff test before it accepts a
  // comment; change the two together.
  const [piece, readableRiffs, currentUser] = await Promise.all([
    getPiece(pieceId),
    prisma.pieceRiff.findMany({
      where: {
        pieceId,
        submittedAt: { not: null },
        riff: { status: "REVEALED" },
        OR: [
          { riff: { club: { members: { some: { userId } } } } },
          { riff: { participants: { some: { userId } } } },
          { piece: { authorId: userId } },
          { piece: { author: friendOfWhere(userId) } },
        ],
      },
      select: {
        riffId: true,
        submittedAt: true,
        riff: {
          select: {
            clubId: true,
            volumeNumber: true,
            club: { select: { name: true } },
          },
        },
      },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        username: true,
        avatarUrl: true,
      },
    }),
  ]);

  if (!piece) {
    redirect("/");
  }

  // Prefer the riff named in the link, otherwise any riff the reader can see.
  // A direct link to a standalone discussion must retain that thread even if
  // this reader can also see the piece through a revealed riff.
  const standaloneThread =
    notify === "1" && commentId && !riffId && piece.publishedAt;
  const pieceRiff = standaloneThread
    ? null
    : (riffId && readableRiffs.find((pr) => pr.riffId === riffId)) ||
      readableRiffs[0] ||
      null;
  const validRiffId: string | null = pieceRiff?.riffId ?? null;
  const clubId: string | null = pieceRiff?.riff.clubId ?? null;
  const submittedAt: string | null =
    pieceRiff?.submittedAt?.toISOString() ?? null;

  // A riff-less published piece is readable by its author or the author's
  // friends (same relation that gates the profile page). Anything else
  // without a readable riff goes home.
  const needsFriendCheck =
    !validRiffId && piece.publishedAt !== null && userId !== piece.author.id;
  if (!validRiffId && piece.publishedAt === null) {
    redirect("/");
  }

  // Round 2: comments, read state and prev/next siblings, plus the friend
  // check for a riff-less piece, all at once. Nothing is shown until the
  // friend check passes.
  const [isFriend, existingRead, rawComments, siblingPieces] =
    await Promise.all([
      needsFriendCheck
        ? isFriendOf(userId, piece.author.id)
        : Promise.resolve(true),
      // Skipped for riff-less pieces, there's no reveal progress to track against.
      validRiffId
        ? prisma.pieceRead.findUnique({
            where: {
              userId_pieceId_riffId: {
                userId,
                pieceId,
                riffId: validRiffId,
              },
            },
          })
        : Promise.resolve(null),
      // Top-level only; replies included nested
      prisma.comment.findMany({
        where: { pieceId, riffId: validRiffId, parentId: null },
        include: {
          author: {
            select: { id: true, name: true, username: true, avatarUrl: true },
          },
          replies: {
            include: {
              author: {
                select: {
                  id: true,
                  name: true,
                  username: true,
                  avatarUrl: true,
                },
              },
            },
            orderBy: { createdAt: "asc" },
          },
        },
        orderBy: { selectionStart: "asc" },
      }),
      // No siblings for a riff-less published piece, there's no riff to gather them from
      validRiffId
        ? prisma.pieceRiff.findMany({
            where: { riffId: validRiffId, submittedAt: { not: null } },
            select: {
              piece: {
                select: { id: true, title: true },
              },
            },
            orderBy: { submittedAt: "asc" },
          })
        : Promise.resolve([]),
    ]);

  if (!isFriend) {
    redirect("/");
  }

  // Serialize for client boundary
  const initialComments = rawComments.map(exposeThread).map((c) => ({
    id: c.id,
    content: c.content,
    mentions: c.mentions,
    selectionStart: c.selectionStart,
    selectionEnd: c.selectionEnd,
    selectedText: c.selectedText ?? "",
    authorId: c.authorId,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
    author: c.author,
    replies: c.replies.map((r) => ({
      id: r.id,
      content: r.content,
      mentions: r.mentions,
      authorId: r.authorId,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
      author: r.author,
    })),
  }));

  const orderedPieces = siblingPieces.map((pr) => pr.piece);
  const currentIndex = orderedPieces.findIndex((p) => p.id === pieceId);
  const previousPiece =
    currentIndex > 0 ? orderedPieces[currentIndex - 1] : null;
  const nextPiece =
    currentIndex < orderedPieces.length - 1
      ? orderedPieces[currentIndex + 1]
      : null;

  // The CTA shows only on the one opted-in piece, in every environment. That ID
  // lives in the production DB and never exists in the (separate) dev DB, so the
  // CTA simply doesn't appear locally — to test the experience, temporarily point
  // EXPERIMENT_PIECE_ID at a local piece, then revert before merging.
  const showMotion = EXPERIMENT_ENABLED && pieceId === EXPERIMENT_PIECE_ID;

  return (
    <ReadPageLayout
      key={JSON.stringify([pieceId, validRiffId, commentId])}
      piece={{
        id: piece.id,
        title: piece.title,
        subtitle: piece.subtitle,
        currentContent: piece.currentContent,
        coverImage: piece.coverImage,
        wordCount: piece.wordCount,
        readLengthMin: piece.readLengthMin,
        submittedAt,
        publishedAt: piece.publishedAt ? piece.publishedAt.toISOString() : null,
        author: piece.author,
      }}
      // Same rule as the PATCH route: only the author, and only a piece
      // published outside any riff (riff dates are the riff's history).
      canEditDate={
        userId === piece.author.id &&
        piece.publishedAt !== null &&
        piece._count.riffs === 0
      }
      riffId={validRiffId}
      clubId={clubId}
      clubName={pieceRiff?.riff.club?.name ?? null}
      volumeNumber={pieceRiff?.riff.volumeNumber ?? null}
      isPublic={piece.newShares.length > 0}
      disableReadTracking={validRiffId === null || userId === piece.author.id}
      currentUser={
        currentUser ?? {
          id: userId,
          name: null,
          username: null,
          avatarUrl: null,
        }
      }
      initialComments={initialComments}
      startInRiffMode={notify === "1"}
      targetCommentId={commentId}
      isAlreadyRead={!!existingRead}
      previousPiece={previousPiece}
      nextPiece={nextPiece}
      fromProfileUserId={from === "profile" ? fromUserId : undefined}
      backHref={
        !validRiffId
          ? userId === piece.author.id
            ? "/home"
            : `/profile/${piece.author.id}`
          : undefined
      }
      showMotion={showMotion}
    />
  );
}
