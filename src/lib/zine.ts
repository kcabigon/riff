import type { Prisma } from "@prisma/client";
import type { AuthUser } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { fullNameOf } from "@/lib/names";
import {
  getContentPreview,
  getPieceDisplayDate,
  getRiffDisplayTitle,
} from "@/lib/riff-utils";
import type {
  ZinePieceContent,
  ZinePieceInfo,
  ZineSource,
  ZineSourceInfo,
} from "@/components/zine/types";

// Where a zine's pieces come from, and who may use them:
//   mine  everything you wrote, drafts included
//   riff  a revealed riff you were in, or whose club you belong to
//   club  every piece revealed in a club you host or co-host
// Someone else's piece is only ever offered once its riff is revealed.

const OUT: Prisma.EnumRiffStatusFilter = { in: ["REVEALED", "COMPLETED"] };

const AUTHOR = {
  select: {
    id: true,
    name: true,
    firstName: true,
    username: true,
    avatarUrl: true,
  },
} as const;

const NOT_EMPTY: Prisma.PieceWhereInput = {
  NOT: { currentContent: { in: ["", "<p></p>"] } },
};

export function parseZineSource(parts: string[]): ZineSource | null {
  const [kind, id] = parts;
  if (kind === "mine" && parts.length === 1) return { kind };
  if ((kind === "riff" || kind === "club") && id && parts.length === 2) {
    return { kind, id };
  }
  return null;
}

const riffsOpenTo = (userId: string): Prisma.RiffWhereInput => ({
  status: OUT,
  OR: [
    { participants: { some: { userId } } },
    { club: { members: { some: { userId } } } },
  ],
});

const clubsHostedBy = (userId: string): Prisma.ClubWhereInput => ({
  OR: [{ adminId: userId }, { moderatorId: userId }],
});

/** The pieces this person may print from a source; null if it isn't theirs. */
async function piecesOf(
  source: ZineSource,
  userId: string
): Promise<Prisma.PieceWhereInput | null> {
  if (source.kind === "mine") return { authorId: userId, ...NOT_EMPTY };
  if (source.kind === "riff") {
    const riff = await prisma.riff.findFirst({
      where: { id: source.id, ...riffsOpenTo(userId) },
      select: { id: true },
    });
    if (!riff) return null;
    return {
      ...NOT_EMPTY,
      riffs: { some: { riffId: riff.id, submittedAt: { not: null } } },
    };
  }
  const club = await prisma.club.findFirst({
    where: { id: source.id, ...clubsHostedBy(userId) },
    select: { id: true },
  });
  if (!club) return null;
  return {
    ...NOT_EMPTY,
    riffs: {
      some: {
        submittedAt: { not: null },
        riff: { clubId: club.id, status: OUT },
      },
    },
  };
}

/** What the first screen lists: the riffs and clubs a zine can be made from. */
export async function getZineSources(userId: string) {
  const [mine, riffs, clubs] = await Promise.all([
    prisma.piece.count({ where: { authorId: userId, ...NOT_EMPTY } }),
    prisma.riff.findMany({
      where: {
        ...riffsOpenTo(userId),
        pieces: { some: { submittedAt: { not: null } } },
      },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        status: true,
        volumeNumber: true,
        club: { select: { name: true } },
        _count: {
          select: { pieces: { where: { submittedAt: { not: null } } } },
        },
      },
    }),
    prisma.club.findMany({
      where: {
        ...clubsHostedBy(userId),
        riffs: {
          some: {
            status: OUT,
            pieces: { some: { submittedAt: { not: null } } },
          },
        },
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true, _count: { select: { members: true } } },
    }),
  ]);
  return {
    mine,
    riffs: riffs.map((riff) => ({
      id: riff.id,
      title: getRiffDisplayTitle(riff),
      clubName: riff.club?.name ?? null,
      pieces: riff._count.pieces,
    })),
    clubs: clubs.map((club) => ({
      id: club.id,
      name: club.name,
      members: club._count.members,
    })),
  };
}

/** One source: what goes on its cover to start with, and its pieces. */
export async function getZineSource(
  source: ZineSource,
  user: AuthUser
): Promise<ZineSourceInfo | null> {
  const where = await piecesOf(source, user.id);
  if (!where) return null;

  const [pieces, riff, club] = await Promise.all([
    prisma.piece.findMany({
      where,
      select: {
        id: true,
        title: true,
        subtitle: true,
        coverImage: true,
        wordCount: true,
        readLengthMin: true,
        publishedAt: true,
        createdAt: true,
        author: AUTHOR,
        riffs: {
          where: {
            submittedAt: { not: null },
            // Only the riffs this zine is about
            ...(source.kind === "riff" ? { riffId: source.id } : {}),
            ...(source.kind === "club"
              ? { riff: { clubId: source.id, status: OUT } }
              : {}),
          },
          select: {
            submittedAt: true,
            riff: { select: { title: true, volumeNumber: true, status: true } },
          },
          orderBy: { submittedAt: "desc" },
        },
      },
    }),
    source.kind === "riff"
      ? prisma.riff.findUnique({
          where: { id: source.id },
          select: {
            title: true,
            volumeNumber: true,
            status: true,
            prompt: true,
            club: { select: { name: true, bannerImage: true } },
          },
        })
      : null,
    source.kind === "club"
      ? prisma.club.findUnique({
          where: { id: source.id },
          select: { name: true, bannerImage: true },
        })
      : null,
  ]);

  const listed: ZinePieceInfo[] = pieces.map((piece) => {
    const date = getPieceDisplayDate(
      piece.publishedAt,
      piece.riffs.map((r) => r.submittedAt)
    );
    return {
      id: piece.id,
      title: piece.title,
      subtitle: piece.subtitle,
      coverImage: piece.coverImage,
      wordCount: piece.wordCount,
      readLengthMin: piece.readLengthMin,
      riffTitle: piece.riffs[0]
        ? getRiffDisplayTitle(piece.riffs[0].riff)
        : null,
      date: date ?? piece.createdAt.toISOString(),
      draft: date === null,
      author: {
        id: piece.author.id,
        name: fullNameOf(piece.author),
        avatarUrl: piece.author.avatarUrl,
      },
    };
  });
  // A riff reads in the order people handed in, like its magazine; anything
  // else starts with the newest
  const direction = source.kind === "riff" ? 1 : -1;
  listed.sort((a, b) => direction * a.date.localeCompare(b.date));

  const today = new Date().toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "America/Los_Angeles",
  });
  if (riff) {
    return {
      name: riff.club?.name ?? "Riff",
      title: riff.title || getRiffDisplayTitle(riff),
      issue: riff.volumeNumber ? `Issue No. ${riff.volumeNumber}` : "",
      date: today,
      banner: riff.club?.bannerImage ?? null,
      note: getContentPreview(riff.prompt ?? "", 600),
      pieces: listed,
    };
  }
  return {
    name: club?.name ?? fullNameOf(user),
    title: "Selected writing",
    // (nothing counts a club's zines, so its host types the number)
    issue: "",
    date: today,
    banner: club?.bannerImage ?? null,
    note: "",
    pieces: listed,
  };
}

/** The writing itself, for the pieces chosen. Pieces out of reach are left out. */
export async function getZineContent(
  source: ZineSource,
  ids: string[],
  userId: string
): Promise<ZinePieceContent[] | null> {
  const where = await piecesOf(source, userId);
  if (!where) return null;
  return prisma.piece.findMany({
    where: { AND: [where, { id: { in: ids } }] },
    select: { id: true, currentContent: true },
  });
}
