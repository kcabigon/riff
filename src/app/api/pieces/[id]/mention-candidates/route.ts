import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { mentionAudience } from "@/lib/mention-readers";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await params;
    const paramsInUrl = new URL(req.url).searchParams;
    const query = paramsInUrl.get("q")?.trim() ?? "";
    if (query.length > 64) return NextResponse.json({ candidates: [] });
    const audience = await mentionAudience(
      id,
      paramsInUrl.get("riff") || null,
      user.id
    );
    if (!audience)
      return NextResponse.json({ error: "Unavailable" }, { status: 404 });
    const contains = { contains: query, mode: "insensitive" as const };
    const candidates = await prisma.user.findMany({
      where: {
        AND: [
          audience.candidates,
          {
            OR: [
              { firstName: contains },
              { lastName: contains },
              { name: contains },
              { username: contains },
            ],
          },
        ],
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        name: true,
        username: true,
        avatarUrl: true,
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take: 8,
    });
    return NextResponse.json({ candidates });
  } catch (err) {
    const unauthorized = err instanceof Error && err.message === "Unauthorized";
    return NextResponse.json(
      { error: unauthorized ? "Unauthorized" : "Could not load people" },
      { status: unauthorized ? 401 : 500 }
    );
  }
}
