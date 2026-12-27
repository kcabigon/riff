import type { Prisma } from "@prisma/client";
import type { AuthUser } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { FINISHED_PIECE_WHERE } from "@/lib/home-data";
import { fullNameOf } from "@/lib/names";
import {
  getContentPreview,
  getPieceDisplayDate,
  getRiffDisplayTitle,
} from "@/lib/riff-utils";
import type {
  ZineCoverWords,
  ZinePieceContent,
  ZinePieceInfo,
  ZineShelf,
  ZineSource,
  ZineSourceInfo,
} from "@/components/zine/types";

// Where a zine's pieces come from, and who may use them:
//   mine  everything you finished: handed in to a riff or published, no drafts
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

const finishedBy = (userId: string): Prisma.PieceWhereInput => ({
  authorId: userId,
  ...NOT_EMPTY,
  ...FINISHED_PIECE_WHERE,
});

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
  if (source.kind === "mine") return finishedBy(userId);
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

// ── What a zine's cover says to start with ───────────────────────────────

const today = () =>
  new Date().toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "America/Los_Angeles",
  });

type RiffOnCover = Parameters<typeof getRiffDisplayTitle>[0] & {
  club: { name: string; bannerImage: string | null } | null;
};
const riffWords = (riff: RiffOnCover): ZineCoverWords => ({
  name: riff.club?.name ?? "Riff",
  title: riff.title || getRiffDisplayTitle(riff),
  issue: riff.volumeNumber ? `Issue No. ${riff.volumeNumber}` : "",
  date: today(),
  banner: riff.club?.bannerImage ?? null,
});
const otherWords = (
  name: string,
  banner: string | null = null
): ZineCoverWords => ({
  name,
  title: "Selected writing",
  // (nothing counts a club's zines, so its host types the number)
  issue: "",
  date: today(),
  banner,
});

const ON_SHELF = {
  id: true,
  title: true,
  coverImage: true,
  author: AUTHOR,
} satisfies Prisma.PieceSelect;
const HANDED_IN = {
  where: { submittedAt: { not: null }, piece: NOT_EMPTY },
  orderBy: { submittedAt: "asc" },
  select: { submittedAt: true, piece: { select: ON_SHELF } },
} satisfies Prisma.Riff$piecesArgs;

/**
 * What the first screen shows: everything a zine can be made from, with enough
 * of its pieces to draw covers. Clubs you host first, then riffs (yours to
 * host before others), then your own, the most recent of each first.
 */
export async function getZineShelf(user: AuthUser): Promise<ZineShelf> {
  const [mine, riffs, clubs] = await Promise.all([
    prisma.piece.findMany({
      where: finishedBy(user.id),
      orderBy: { createdAt: "desc" },
      select: ON_SHELF,
    }),
    prisma.riff.findMany({
      where: { ...riffsOpenTo(user.id), pieces: { some: HANDED_IN.where } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        status: true,
        volumeNumber: true,
        creatorId: true,
        clubId: true,
        club: { select: { name: true, bannerImage: true } },
        pieces: HANDED_IN,
      },
    }),
    prisma.club.findMany({
      where: {
        ...clubsHostedBy(user.id),
        riffs: { some: { status: OUT, pieces: { some: HANDED_IN.where } } },
      },
      select: {
        id: true,
        name: true,
        bannerImage: true,
        riffs: { where: { status: OUT }, select: { pieces: HANDED_IN } },
      },
    }),
  ]);

  // (a piece can be in a riff, its club and your own writing)
  const pieces: ZineShelf["pieces"] = {};
  const list = (found: typeof mine) =>
    [...new Map(found.map((piece) => [piece.id, piece])).values()].map(
      ({ id, title, coverImage, author }) => {
        pieces[id] = {
          id,
          title,
          coverImage,
          author: {
            id: author.id,
            name: fullNameOf(author),
            avatarUrl: author.avatarUrl,
          },
        };
        return id;
      }
    );
  return {
    sources: [
      // (the club handed in to last comes first)
      ...clubs
        .map((club) => ({
          ...club,
          handedIn: club.riffs
            .flatMap((riff) => riff.pieces)
            .sort((a, b) => Number(b.submittedAt) - Number(a.submittedAt)),
        }))
        .sort(
          (a, b) =>
            Number(b.handedIn[0]?.submittedAt) -
            Number(a.handedIn[0]?.submittedAt)
        )
        .map((club) => ({
          source: { kind: "club" as const, id: club.id },
          hosted: true,
          words: otherWords(club.name, club.bannerImage),
          // (newest first, as its pieces are listed)
          pieceIds: list(club.handedIn.map((p) => p.piece)),
        })),
      ...riffs
        .map((riff) => ({
          source: { kind: "riff" as const, id: riff.id },
          hosted:
            riff.creatorId === user.id ||
            clubs.some((club) => club.id === riff.clubId),
          words: riffWords(riff),
          pieceIds: list(riff.pieces.map((p) => p.piece)),
        }))
        .sort((a, b) => Number(b.hosted) - Number(a.hosted)),
      ...(mine.length
        ? [
            {
              source: { kind: "mine" as const },
              hosted: false,
              words: otherWords(fullNameOf(user)),
              pieceIds: list(mine),
            },
          ]
        : []),
    ],
    pieces,
    // For someone with nothing to print yet
    sample: otherWords(fullNameOf(user)),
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

  if (riff) {
    return {
      ...riffWords(riff),
      note: getContentPreview(riff.prompt ?? "", 600),
      pieces: listed,
    };
  }
  return {
    ...(club
      ? otherWords(club.name, club.bannerImage)
      : otherWords(fullNameOf(user))),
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
