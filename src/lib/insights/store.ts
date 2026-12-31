import { logFailure } from "@/lib/log-failure";
import { prisma } from "@/lib/prisma";
import { getEnvironment } from "@/lib/env";
import type { InsightEvent } from "./events";

// Optional during rollout. The app can serve existing records before the
// coordinated schema change and while the generated client is catching up.
type Row = InsightEvent & { key: string; environment: string };
type ExpiredEvents = { environment: string; at: { lt: Date } };
interface EventStore {
  count(args: { where: ExpiredEvents }): Promise<number>;
  deleteMany(args: { where: ExpiredEvents }): Promise<{ count: number }>;
  count(args: {
    where: {
      environment: string;
      userId: null;
      kind: { in: string[] };
      at: { gte: Date };
    };
  }): Promise<number>;
  createMany(args: { data: Row; skipDuplicates: true }): Promise<unknown>;
  findMany(args: {
    where: { environment: string; at: { gte: Date } };
    orderBy: { at: "asc" };
    take: number;
  }): Promise<InsightEvent[]>;
}

const store: EventStore | undefined = (
  prisma as typeof prisma & { insightEvent?: EventStore }
).insightEvent;
const environment = getEnvironment();
const start = Date.parse(process.env.RIFF_INSIGHTS_START ?? "");
export const insightsStart = Number.isFinite(start) ? new Date(start) : null;

export const trackingStart = store ? insightsStart : null;

const RETENTION_MS = 90 * 86_400_000;

export function reportStart(now: Date): Date | null {
  return insightsStart
    ? new Date(Math.max(start, now.getTime() - RETENTION_MS))
    : null;
}

// Keep expiring anonymous and signed-in events even after recording stops.
export async function runInsightRetention({
  dryRun,
  now = new Date(),
}: {
  dryRun: boolean;
  now?: Date;
}) {
  if (!store) return { skipped: "storage unavailable" };
  const where = {
    environment,
    at: { lt: new Date(now.getTime() - RETENTION_MS) },
  };
  if (dryRun)
    return { dryRun, expired: await store.count({ where }), deleted: 0 };
  const { count } = await store.deleteMany({ where });
  return { dryRun, expired: count, deleted: count };
}

export function collecting() {
  return Boolean(store && insightsStart && Date.now() >= start);
}

type EventInput = Pick<InsightEvent, "kind"> &
  Partial<Omit<InsightEvent, "kind" | "at">>;

const REPORT_LIMIT = 50_000;

// Share the anonymous browser budget across all app instances. Count and
// insert together so concurrent writers cannot both claim the last slot.
async function insertAnonymous(data: Row) {
  return prisma.$transaction(
    async (tx) => {
      const events = (tx as typeof tx & { insightEvent: EventStore })
        .insightEvent;
      const countSince = (ms: number) =>
        events.count({
          where: {
            environment,
            userId: null,
            kind: { in: ["visit", "sign_in_started"] },
            at: { gte: new Date(data.at.getTime() - ms) },
          },
        });
      if (
        (await countSince(60_000)) >= 60 ||
        (await countSince(86_400_000)) >= 1000
      ) {
        return "limited" as const;
      }
      await events.createMany({ data, skipDuplicates: true });
      return "ok" as const;
    },
    { isolationLevel: "Serializable" }
  );
}

export async function record(event: EventInput, uniqueKey?: string) {
  if (!store || !collecting()) return;
  try {
    const key = [
      environment,
      event.kind,
      uniqueKey ?? crypto.randomUUID(),
    ].join(":");
    const data: Row = {
      key,
      environment,
      at: new Date(),
      userId: null,
      flowId: null,
      source: null,
      referral: null,
      subjectId: null,
      ...event,
    };
    if (
      !data.userId &&
      (data.kind === "visit" || data.kind === "sign_in_started")
    ) {
      try {
        return await insertAnonymous(data);
      } catch (error) {
        // A concurrent insert can force a serializable transaction to retry.
        // Recheck both budgets, retaining the original event key.
        if (
          error &&
          typeof error === "object" &&
          "code" in error &&
          error.code === "P2034"
        ) {
          return await insertAnonymous(data);
        }
        throw error;
      }
    }
    await store.createMany({ data, skipDuplicates: true });
    return "ok" as const;
  } catch (error) {
    // Analytics failures must never turn a successful sign-in or save into an error.
    logFailure("Insight event unavailable", error);
    return "unavailable" as const;
  }
}

export async function readEvents(now = new Date()) {
  const from = reportStart(now);
  if (!store || !from || from > now) return null;
  try {
    const events = await store.findMany({
      where: { environment, at: { gte: from } },
      orderBy: { at: "asc" },
      take: REPORT_LIMIT + 1,
    });
    // A truncated journey would look like abandonment. Use the existing
    // records-only view rather than calculating rates on partial data.
    if (events.length > REPORT_LIMIT) {
      logFailure("Insight history exceeds report limit", null);
      return null;
    }
    return events;
  } catch (error) {
    logFailure("Insight history unavailable", error);
    return null;
  }
}
