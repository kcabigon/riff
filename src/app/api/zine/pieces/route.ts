import { logFailure } from "@/lib/log-failure";
import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-utils";
import { getZineContent, parseZineSource } from "@/lib/zine";
import { PIECES_AT_ONCE } from "@/components/zine/types";

// POST /api/zine/pieces { source: ["club", id], ids: [...] } — the writing of
// pieces chosen for a zine, PIECES_AT_ONCE at most. A POST only because the
// list can be long.
export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json().catch(() => null);
    const strings = (value: unknown): value is string[] =>
      Array.isArray(value) && value.every((v) => typeof v === "string");
    const source = strings(body?.source) ? parseZineSource(body.source) : null;
    if (!source || !strings(body?.ids) || body.ids.length > PIECES_AT_ONCE) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
    const pieces = await getZineContent(source, body.ids, user.id);
    if (!pieces) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({ pieces });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    logFailure("Error fetching zine pieces:", error);
    return NextResponse.json(
      { error: "Failed to fetch pieces" },
      { status: 500 }
    );
  }
}
