// integration: antenna
//
// GET /api/antenna/piece — Antenna's server reads a piece for "Create
// Antenna" (src/integrations/antenna/handoff.ts has the contract). No Riff
// session: the request's signature is the permission, and only the piece's
// author's own verified email can be in it. Any failure is the same plain
// 404, never saying whether the piece exists.

import { NextResponse } from "next/server";
import {
  ANTENNA_ENABLED,
  exportPieceForAntenna,
  verifyExportRequest,
} from "@/integrations/antenna/server";

const notFound = () =>
  new NextResponse(null, {
    status: 404,
    headers: { "Cache-Control": "no-store" },
  });

export async function GET(req: Request) {
  if (!ANTENNA_ENABLED) return notFound();
  const request = verifyExportRequest(new URL(req.url).searchParams);
  if (!request) return notFound();
  try {
    const piece = await exportPieceForAntenna(request.pieceId, request.email);
    if (!piece) return notFound();
    return NextResponse.json(piece, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return notFound();
  }
}
