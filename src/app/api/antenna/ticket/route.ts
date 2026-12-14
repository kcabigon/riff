// integration: antenna
//
// POST /api/antenna/ticket { pieceId } — "Create Antenna": where to send the
// author, with a 10-minute signed ticket for their piece
// (src/integrations/antenna/handoff.ts). Only the piece's author, only with a
// verified email, and only for a piece with enough photos (eligibility.ts).

import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import {
  ANTENNA_ENABLED,
  ANTENNA_NOT_READY_MESSAGE,
  canCreateAntenna,
  createAntennaTicketUrl,
} from "@/integrations/antenna/server";

export async function POST(req: Request) {
  try {
    if (!ANTENNA_ENABLED) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const user = await requireAuth();
    const body = await req.json().catch(() => ({}));
    const pieceId = typeof body?.pieceId === "string" ? body.pieceId : null;
    if (!pieceId) {
      return NextResponse.json(
        { error: "pieceId is required" },
        { status: 400 }
      );
    }

    const piece = await prisma.piece.findUnique({
      where: { id: pieceId },
      select: {
        authorId: true,
        currentContent: true,
        wordCount: true,
        author: { select: { email: true, emailVerified: true } },
      },
    });
    if (!piece) {
      return NextResponse.json({ error: "Piece not found" }, { status: 404 });
    }
    if (piece.authorId !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (!canCreateAntenna(piece.currentContent, piece.wordCount)) {
      return NextResponse.json(
        { error: ANTENNA_NOT_READY_MESSAGE },
        { status: 422 }
      );
    }
    if (!piece.author.emailVerified) {
      return NextResponse.json(
        { error: "Sign in with your email link first, then try again." },
        { status: 403 }
      );
    }

    const url = createAntennaTicketUrl(pieceId, piece.author.email);
    if (!url) {
      return NextResponse.json(
        { error: "Antenna isn't set up here yet." },
        { status: 503 }
      );
    }
    return NextResponse.json({ url });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: "Something went wrong" },
      { status: 500 }
    );
  }
}
