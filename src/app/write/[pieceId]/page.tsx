import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { getFriends } from "@/lib/friends";
import WritePage from "@/components/write/WritePage";
import { attachAntennaStory } from "@/integrations/antenna/server"; // integration: antenna

export default async function WritePageRoute({
  params,
  searchParams,
}: {
  params: Promise<{ pieceId: string }>;
  searchParams: Promise<{
    antenna?: string | string[];
    sig?: string | string[];
  }>;
}) {
  const { pieceId } = await params;
  const session = await getSession();

  if (!session?.user) {
    redirect("/login");
  }

  const userId = session.user.id;

  // integration: antenna — back from Antenna with a published story: add it
  // (only when Antenna signed it) and show the piece as readers see it, or
  // open the editor with the link cleared (attach.ts)
  const { antenna, sig } = await searchParams;
  if (antenna !== undefined) {
    const attached =
      typeof antenna === "string" && typeof sig === "string"
        ? await attachAntennaStory(pieceId, userId, antenna, sig)
        : null;
    redirect(attached?.readable ? `/read/${pieceId}` : `/write/${pieceId}`);
  }

  const [piece, friends] = await Promise.all([
    prisma.piece.findUnique({
      where: { id: pieceId },
      select: {
        id: true,
        title: true,
        subtitle: true,
        currentContent: true,
        coverImage: true,
        authorId: true,
        publishedAt: true,
        riffs: {
          include: {
            riff: {
              select: {
                id: true,
                title: true,
                prompt: true,
                deadline: true,
                clubId: true,
                status: true,
                club: {
                  select: {
                    name: true,
                    adminId: true,
                    admin: { select: { firstName: true } },
                  },
                },
              },
            },
          },
        },
      },
    }),
    getFriends(userId),
  ]);

  if (!piece) {
    redirect("/");
  }

  if (piece.authorId !== userId) {
    redirect("/");
  }

  const serializedPiece = {
    id: piece.id,
    title: piece.title,
    subtitle: piece.subtitle,
    currentContent: piece.currentContent,
    coverImage: piece.coverImage,
    authorId: piece.authorId,
    publishedAt: piece.publishedAt ? piece.publishedAt.toISOString() : null,
    riffs: piece.riffs.map((pr) => ({
      id: pr.riff.id,
      title: pr.riff.title,
      prompt: pr.riff.prompt,
      deadline: pr.riff.deadline ? pr.riff.deadline.toISOString() : null,
      clubId: pr.riff.clubId,
      status: pr.riff.status,
      clubName: pr.riff.club?.name ?? pr.riff.title ?? "",
      submittedAt: pr.submittedAt ? pr.submittedAt.toISOString() : null,
    })),
  };

  return <WritePage piece={serializedPiece} hasFriends={friends.length > 0} />;
}
