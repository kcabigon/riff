import { logFailure } from "@/lib/log-failure";
import { NextResponse } from "next/server";
import { firstNameOf } from "@/lib/names";
import { record } from "@/lib/insights/store";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-utils";
import { notifyUsers } from "@/lib/notifications";
import {
  batchNotificationsEnabled,
  buildPieceSubmittedEmail,
  deliverMany,
} from "@/lib/resend";
import { NotificationType } from "@prisma/client";
import { predictVolumeNumber } from "@/lib/club-riff";
import { getRiffDisplayTitle } from "@/lib/riff-utils";
import { getBaseUrl } from "@/lib/env";

// PATCH /api/riffs/[id]/pieces/[pieceId] - Submit piece to riff (set submittedAt)
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string; pieceId: string }> }
) {
  try {
    const user = await requireAuth();
    const { id: riffId, pieceId } = await params;

    const submission = await prisma.pieceRiff.findFirst({
      where: { riffId, pieceId },
      include: {
        piece: { select: { authorId: true, title: true } },
        riff: {
          select: {
            id: true,
            title: true,
            clubId: true,
            deadline: true,
            club: { select: { name: true } },
          },
        },
      },
    });

    if (!submission) {
      return NextResponse.json(
        { error: "Piece submission not found" },
        { status: 404 }
      );
    }

    if (submission.piece.authorId !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const updated = await prisma.pieceRiff.update({
      where: { id: submission.id },
      data: { submittedAt: new Date() },
    });

    await record(
      { kind: "submitted", userId: user.id, subjectId: pieceId },
      submission.id
    );
    // Fire notifications — isolated so failures don't affect the submission response
    const riff = submission.riff;
    const actorName = firstNameOf(user);

    try {
      // Counted after the update, so it includes the piece just submitted.
      const submittedCount = await prisma.pieceRiff.count({
        where: { riffId, submittedAt: { not: null } },
      });

      if (riff.clubId) {
        // A club riff lives on the club page until it's revealed — the
        // standalone riff page is for open riffs.
        const riffUrl = `${getBaseUrl()}/clubs/${riff.clubId}`;
        const riffName = getRiffDisplayTitle(
          { title: riff.title, status: "ACTIVE" },
          await predictVolumeNumber(riff.clubId)
        );
        // Fetched once for both the in-app rows and the emails; the submitter
        // is excluded here, so notifyUsers has nothing left to filter.
        const pieceMembers = await prisma.clubMember.findMany({
          where: { clubId: riff.clubId, userId: { not: user.id } },
          select: { userId: true, user: { select: { email: true } } },
        });

        await notifyUsers(
          pieceMembers.map((m) => m.userId),
          NotificationType.PIECE_SUBMITTED_TO_RIFF,
          user.id,
          { clubId: riff.clubId, riffId }
        ).catch((err) =>
          logFailure("[notification error] piece submitted:", err)
        );
        const pieceEnabled = await batchNotificationsEnabled(
          pieceMembers.map((m) => m.user.email)
        );
        const eligiblePieceMembers = pieceMembers.filter((m) =>
          pieceEnabled.has(m.user.email)
        );
        console.info(
          `[notify] piece submitted ${riffId}: ${pieceMembers.length} members, ${eligiblePieceMembers.length} email-enabled`
        );
        const email = buildPieceSubmittedEmail({
          actorName,
          riffName,
          clubName: riff.club?.name ?? "your club",
          riffUrl,
          submittedCount,
          // Everyone else, plus the submitter.
          writerCount: pieceMembers.length + 1,
          pieceTitle: submission.piece.title,
          deadline: riff.deadline,
        });
        const delivered = await deliverMany(
          eligiblePieceMembers.map((m) => ({ to: m.user.email, email })),
          "pieceSubmitted"
        );
        const sent = delivered.filter(Boolean).length;
        console.info(
          `[notify] piece submitted ${riffId}: ${sent} sent, ${delivered.length - sent} failed`
        );
      } else {
        // Clubless riff — same pipeline, scoped to riff participants
        const riffUrl = `${getBaseUrl()}/riffs/${riffId}`;
        const pieceParticipants = await prisma.riffParticipant.findMany({
          where: { riffId, userId: { not: user.id } },
          select: { userId: true, user: { select: { email: true } } },
        });

        await notifyUsers(
          pieceParticipants.map((p) => p.userId),
          NotificationType.PIECE_SUBMITTED_TO_RIFF,
          user.id,
          { riffId }
        ).catch((err) =>
          logFailure("[notification error] piece submitted:", err)
        );
        const pieceEnabled = await batchNotificationsEnabled(
          pieceParticipants.map((p) => p.user.email)
        );
        const eligiblePieceParticipants = pieceParticipants.filter((p) =>
          pieceEnabled.has(p.user.email)
        );
        console.info(
          `[notify] piece submitted ${riffId}: ${pieceParticipants.length} participants, ${eligiblePieceParticipants.length} email-enabled`
        );
        const email = buildPieceSubmittedEmail({
          actorName,
          riffName: riff.title || "Your riff",
          clubName: null,
          riffUrl,
          submittedCount,
          writerCount: pieceParticipants.length + 1,
          pieceTitle: submission.piece.title,
          deadline: riff.deadline,
        });
        const delivered = await deliverMany(
          eligiblePieceParticipants.map((p) => ({ to: p.user.email, email })),
          "pieceSubmitted"
        );
        const sent = delivered.filter(Boolean).length;
        console.info(
          `[notify] piece submitted ${riffId}: ${sent} sent, ${delivered.length - sent} failed`
        );
      }
    } catch (err) {
      logFailure("[notification error] piece submitted pipeline failed:", err);
    }

    return NextResponse.json({ success: true, submission: updated });
  } catch (error: any) {
    if (error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    logFailure("Error submitting piece to riff:", error);
    return NextResponse.json({ error: "An error occurred" }, { status: 500 });
  }
}

// DELETE /api/riffs/[id]/pieces/[pieceId] - Remove piece from riff
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string; pieceId: string }> }
) {
  try {
    const user = await requireAuth();
    const { id: riffId, pieceId } = await params;

    // Find the submission
    const submission = await prisma.pieceRiff.findFirst({
      where: {
        riffId,
        pieceId,
      },
      include: {
        piece: true,
        riff: true,
      },
    });

    if (!submission) {
      return NextResponse.json(
        { error: "Piece submission not found" },
        { status: 404 }
      );
    }

    // Only the piece author or riff creator can remove the submission
    const canDelete =
      submission.piece.authorId === user.id ||
      submission.riff.creatorId === user.id;

    if (!canDelete) {
      return NextResponse.json(
        { error: "You don't have permission to remove this piece" },
        { status: 403 }
      );
    }

    if (
      submission.riff.status === "REVEALED" ||
      submission.riff.status === "COMPLETED"
    ) {
      return NextResponse.json(
        { error: "Can't detach a piece from a riff that's already revealed" },
        { status: 400 }
      );
    }

    // Delete submission
    await prisma.pieceRiff.delete({
      where: { id: submission.id },
    });

    return NextResponse.json({
      success: true,
      message: "Piece removed from riff successfully",
    });
  } catch (error: any) {
    if (error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    logFailure("Error removing piece from riff:", error);
    return NextResponse.json(
      { error: "An error occurred while removing the piece" },
      { status: 500 }
    );
  }
}
