import { NextResponse } from "next/server";
import { runCommentNotifications } from "@/lib/comment-notifications";
import { runEngagementReminders } from "@/lib/engagement-reminders";
import { runClubCadence } from "@/lib/club-cadence";
import { runReadingReminders } from "@/lib/reading-reminders";
import { runLifecycleEmails } from "@/lib/lifecycle-emails";

// Interim stopgap merge to stay within Vercel Hobby's 2-cron-job cap and free
// a slot for upcoming crons (stale-riff cleanup). This is NOT the unified
// digest/registry engine described in NOTIFICATIONS-PRD.md — that's a separate,
// not-started rewrite. This route just runs each job's logic under one
// invocation.
export const maxDuration = 60;

type JobName = "comments" | "engagement" | "reading" | "cadence" | "lifecycle";
const ALL_JOBS: JobName[] = [
  "comments",
  "engagement",
  "reading",
  "cadence",
  "lifecycle",
];

function settled<T>(r: PromiseSettledResult<T>) {
  return r.status === "fulfilled" ? r.value : { error: "Job failed" };
}

export async function GET(req: Request) {
  const authHeader = req.headers.get("authorization");
  const secret = process.env.CRON_SECRET;
  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);

  // ?only=cadence runs a single job. Local development shares the team's
  // database, so triggering this route by hand would otherwise send the comment
  // digest and engagement reminders to real people — this makes it possible to
  // exercise one job without mailing anyone.
  // An unrecognised value is rejected rather than falling back to every job — a
  // typo'd ?only= would otherwise run the comment digest live.
  if (url.searchParams.getAll("only").length > 1) {
    return NextResponse.json(
      { error: "Specify only one job" },
      { status: 400 }
    );
  }
  const only = url.searchParams.get("only");
  if (only !== null && !ALL_JOBS.includes(only as JobName)) {
    return NextResponse.json(
      {
        error: `Unknown job "${only}". Expected one of: ${ALL_JOBS.join(", ")}`,
      },
      { status: 400 }
    );
  }
  // Reject ambiguous manual runs before any job can write or send mail.
  const flags = url.searchParams.getAll("dryRun");
  if (flags.length > 1 || flags.some((flag) => flag !== "1" && flag !== "0")) {
    return NextResponse.json(
      { error: "Use dryRun=1 or dryRun=0" },
      { status: 400 }
    );
  }
  const jobs: JobName[] = only ? [only as JobName] : ALL_JOBS;

  // Every job decides without acting while dryRun is on, so the whole route
  // can be run against real data to inspect its reasoning without writing or
  // mailing. Scheduled runs act.
  const dryRun = url.searchParams.get("dryRun") === "1";

  const results = await Promise.allSettled(
    jobs.map((job) =>
      job === "comments"
        ? runCommentNotifications({ dryRun })
        : job === "engagement"
          ? runEngagementReminders({ dryRun })
          : job === "reading"
            ? runReadingReminders({ dryRun })
            : job === "cadence"
              ? runClubCadence({ dryRun })
              : runLifecycleEmails({ dryRun })
    )
  );

  const body: Record<string, unknown> = {};
  jobs.forEach((job, i) => {
    body[job] = settled(results[i]);
  });

  // Plans can contain private titles. Log job names only.
  const failures = jobs.filter((_, i) => results[i].status === "rejected");
  const failed = failures.length > 0;
  if (failed) {
    console.error("[cron/daily-notifications] partial failure", failures);
  }

  return NextResponse.json(body, {
    status: failed ? 500 : 200,
    headers: { "Cache-Control": "private, no-store" },
  });
}
