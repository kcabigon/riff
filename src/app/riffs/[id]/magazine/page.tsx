import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { getContentPreview, getRiffDisplayTitle } from "@/lib/riff-utils";
import { fullNameOf } from "@/lib/names";
import { exposeThread } from "@/lib/comment-mentions";
import MagazineIssue, {
  type MagazineComment,
} from "@/components/magazine/MagazineIssue";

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
  return { title: riff?.club?.name ?? "Riff" };
}

/**
 * A revealed riff as a magazine issue: cover, contents, then every piece as
 * a feature article. Same audience as the riff page (club members and riff
 * participants), and only once the riff is revealed.
 */
export default async function RiffMagazinePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getSession();
  if (!session?.user) redirect("/login");
  const userId = session.user.id;

  const riff = await prisma.riff.findUnique({
    where: { id },
    select: {
      id: true,
      clubId: true,
      title: true,
      prompt: true,
      status: true,
      volumeNumber: true,
      updatedAt: true,
      club: { select: { name: true } },
      participants: { where: { userId }, select: { id: true } },
    },
  });
  if (!riff) redirect("/");

  const member = riff.clubId
    ? await prisma.clubMember.findFirst({
        where: { clubId: riff.clubId, userId },
        select: { id: true },
      })
    : null;
  if (!member && riff.participants.length === 0) redirect("/");

  // Pieces stay private until the reveal
  if (riff.status !== "REVEALED") redirect(`/riffs/${id}`);

  const pieceRiffs = await prisma.pieceRiff.findMany({
    where: { riffId: id, submittedAt: { not: null } },
    orderBy: { submittedAt: "asc" },
    select: {
      piece: {
        select: {
          id: true,
          title: true,
          subtitle: true,
          authorId: true,
          currentContent: true,
          coverImage: true,
          readLengthMin: true,
          author: {
            select: {
              id: true,
              name: true,
              firstName: true,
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
      },
    },
  });

  // Comments on every piece (top-level, replies nested) and the reader's own
  // details, as the read page loads them for one piece
  const commentAuthor = {
    select: { id: true, name: true, username: true, avatarUrl: true },
  } as const;
  const [rawComments, currentUser] = await Promise.all([
    prisma.comment.findMany({
      where: {
        riffId: id,
        parentId: null,
        pieceId: { in: pieceRiffs.map((pr) => pr.piece.id) },
      },
      include: {
        author: commentAuthor,
        replies: {
          include: { author: commentAuthor },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { selectionStart: "asc" },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, username: true, avatarUrl: true },
    }),
  ]);

  const commentsByPiece = new Map<string, MagazineComment[]>();
  for (const c of rawComments.map(exposeThread)) {
    const list = commentsByPiece.get(c.pieceId) ?? [];
    list.push({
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
    });
    commentsByPiece.set(c.pieceId, list);
  }

  return (
    <MagazineIssue
      currentUser={
        currentUser ?? {
          id: userId,
          name: null,
          username: null,
          avatarUrl: null,
        }
      }
      issue={{
        riffId: riff.id,
        clubId: riff.clubId,
        clubName: riff.club?.name ?? null,
        title: getRiffDisplayTitle(riff),
        volumeNumber: riff.volumeNumber,
        riffTitle: riff.title,
        prompt: getContentPreview(riff.prompt ?? "", 280),
        // The reveal is the riff's last status change. Formatted here so the
        // server and the browser can't disagree across a month boundary.
        issueDate: riff.updatedAt.toLocaleDateString("en-US", {
          month: "long",
          year: "numeric",
          timeZone: "America/Los_Angeles",
        }),
        pieces: pieceRiffs.map(({ piece }) => ({
          id: piece.id,
          title: piece.title,
          subtitle: piece.subtitle,
          content: piece.currentContent,
          coverImage: piece.coverImage,
          readLengthMin: piece.readLengthMin,
          isPublic: piece.newShares.length > 0,
          comments: commentsByPiece.get(piece.id) ?? [],
          author: {
            id: piece.author.id,
            name: fullNameOf(piece.author),
            avatarUrl: piece.author.avatarUrl,
          },
        })),
      }}
    />
  );
}
