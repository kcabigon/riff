import { logFailure } from "@/lib/log-failure";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-utils";
import { deleteImagesIfUnused } from "@/lib/delete-unused-images";

// GET /api/users/me - Get current user info
export async function GET() {
  try {
    const user = await requireAuth();

    const currentUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        lastActiveClubId: true,
        onboardingCompleted: true,
        onboardingStep: true,
      },
    });

    if (!currentUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json({ user: currentUser });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    logFailure("Error fetching current user:", error);
    return NextResponse.json(
      { error: "An error occurred while fetching user data" },
      { status: 500 }
    );
  }
}

// PATCH /api/users/me - Update current user's lastActiveClubId
export async function PATCH(req: Request) {
  try {
    const user = await requireAuth();
    const { lastActiveClubId } = await req.json();

    if (!lastActiveClubId) {
      return NextResponse.json(
        { error: "lastActiveClubId is required" },
        { status: 400 }
      );
    }

    // Verify user is a member of the club they're setting as active
    const member = await prisma.clubMember.findFirst({
      where: {
        clubId: lastActiveClubId,
        userId: user.id,
      },
    });

    if (!member) {
      return NextResponse.json(
        { error: "You are not a member of this club" },
        { status: 403 }
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastActiveClubId },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    logFailure("Error updating user:", error);
    return NextResponse.json(
      { error: "An error occurred while updating user data" },
      { status: 500 }
    );
  }
}

// DELETE /api/users/me - Delete current user's account
export async function DELETE() {
  try {
    const user = await requireAuth();
    const userId = user.id;

    const adminClubs = await prisma.club.findMany({
      where: { adminId: userId },
      select: { id: true, name: true, _count: { select: { members: true } } },
    });

    const blockingClubs = adminClubs.filter((c) => c._count.members > 1);
    if (blockingClubs.length > 0) {
      return NextResponse.json(
        {
          error: "Cannot delete account while hosting clubs with other members",
          blockingClubs: blockingClubs.map((c) => ({ id: c.id, name: c.name })),
        },
        { status: 409 }
      );
    }

    // Every image this account links to, gathered before the rows (and the
    // clubs, riffs, versions and comments that cascade with them) are gone.
    const [account, pieces, versions, comments, clubs, riffs] =
      await Promise.all([
        prisma.user.findUnique({
          where: { id: userId },
          select: { avatarUrl: true, email: true },
        }),
        prisma.piece.findMany({
          where: { authorId: userId },
          select: { coverImage: true, currentContent: true },
        }),
        prisma.pieceVersion.findMany({
          where: { piece: { authorId: userId } },
          select: { content: true },
        }),
        prisma.comment.findMany({
          where: {
            OR: [
              { authorId: userId },
              { piece: { authorId: userId } },
              { parent: { authorId: userId } },
              { riff: { creatorId: userId } },
              { club: { adminId: userId } },
              { riff: { club: { adminId: userId } } },
            ],
          },
          select: { content: true },
        }),
        prisma.club.findMany({
          where: { adminId: userId },
          select: { bannerImage: true },
        }),
        prisma.riff.findMany({
          where: { OR: [{ creatorId: userId }, { club: { adminId: userId } }] },
          select: { prompt: true },
        }),
      ]);

    if (!account) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Sign-in tokens use the email as their identifier, without a User
    // relation. Remove them in the same transaction as the account.
    await prisma.$transaction([
      prisma.verificationToken.deleteMany({
        where: { identifier: { equals: account.email, mode: "insensitive" } },
      }),
      prisma.notification.deleteMany({ where: { recipientId: userId } }),
      prisma.notification.deleteMany({ where: { actorId: userId } }),
      prisma.comment.deleteMany({ where: { authorId: userId } }),
      prisma.pieceRead.deleteMany({ where: { userId } }),
      prisma.riffParticipant.deleteMany({ where: { userId } }),
      prisma.clubMember.deleteMany({ where: { userId } }),
      prisma.piece.deleteMany({ where: { authorId: userId } }),
      prisma.user.delete({ where: { id: userId } }),
    ]);

    deleteImagesIfUnused(
      account.avatarUrl,
      ...pieces.flatMap((p) => [p.coverImage, p.currentContent]),
      ...versions.map((v) => v.content),
      ...comments.map((c) => c.content),
      ...clubs.map((c) => c.bannerImage),
      ...riffs.map((r) => r.prompt)
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    logFailure("Error deleting account:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
