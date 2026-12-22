import { logFailure } from "@/lib/log-failure";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-utils";

// POST /api/clubs/[id]/riffs - Create a new riff in a club
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id: clubId } = await params;
    const { title, prompt, deadline } = await req.json();

    // Validate input
    if (!deadline) {
      return NextResponse.json(
        { error: "Deadline is required" },
        { status: 400 }
      );
    }

    if (title && title.length > 200) {
      return NextResponse.json(
        { error: "Riff title must be 200 characters or less" },
        { status: 400 }
      );
    }

    // Check if user is the club admin
    const club = await prisma.club.findUnique({
      where: { id: clubId },
      select: { adminId: true, moderatorId: true },
    });

    if (!club || (club.adminId !== user.id && club.moderatorId !== user.id)) {
      return NextResponse.json(
        { error: "Only the club admin or co-host can create a riff" },
        { status: 403 }
      );
    }

    // Create riff
    const riff = await prisma.riff.create({
      data: {
        clubId,
        creatorId: user.id,
        title: title?.trim() || null,
        prompt: prompt?.trim() || null,
        deadline: deadline ? new Date(deadline) : null,
        status: "DRAFT", // Starts in DRAFT status
      },
      include: {
        creator: {
          select: {
            id: true,
            name: true,
            username: true,
            avatarUrl: true,
          },
        },
        club: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return NextResponse.json(
      {
        success: true,
        riff,
      },
      { status: 201 }
    );
  } catch (error: any) {
    if (error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    logFailure("Riff creation error:", error);
    return NextResponse.json(
      { error: "An error occurred while creating the riff" },
      { status: 500 }
    );
  }
}
