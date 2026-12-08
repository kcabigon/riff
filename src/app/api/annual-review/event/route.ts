import { NextResponse } from "next/server";
import { REVIEW_EVENTS } from "@/components/annual-review/tracking";

// STOPGAP counting for the Annual Review prototype: one log line per event.
// Open to signed-out visitors on purpose (the review starts before sign-up),
// so it accepts only a known event name and a year, and stores nothing.
export async function POST(req: Request) {
  try {
    const { event, year } = (await req.json()) as {
      event?: string;
      year?: number;
    };
    if (
      !(REVIEW_EVENTS as readonly string[]).includes(event ?? "") ||
      !Number.isInteger(year)
    ) {
      return NextResponse.json({ error: "Unknown event" }, { status: 400 });
    }
    // The count itself: search the server log for "annual_review_event"
    console.info(
      JSON.stringify({ annual_review_event: event, year, at: new Date() })
    );
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
}
