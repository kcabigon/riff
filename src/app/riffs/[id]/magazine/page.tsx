import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { getContentPreview, getRiffDisplayTitle } from "@/lib/riff-utils";
import { fullNameOf } from "@/lib/names";
import MagazineIssue from "@/components/magazine/MagazineIssue";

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
        },
      },
    },
  });

  return (
    <MagazineIssue
      issue={{
        riffId: riff.id,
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
