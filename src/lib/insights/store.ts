import { prisma } from "@/lib/prisma";
import { getEnvironment } from "@/lib/env";
import type { InsightEvent } from "./events";

// Optional during rollout. The app can serve existing records before the
// coordinated schema change and while the generated client is catching up.
interface EventStore {
  createMany(args: {
    data: InsightEvent & { key: string; environment: string };
    skipDuplicates: true;
  }): Promise<unknown>;
  findMany(args: {
    where: { environment: string; at: { gte: Date } };
    orderBy: { at: "asc" };
  }): Promise<InsightEvent[]>;
}

const store: EventStore | undefined = (
  prisma as typeof prisma & { insightEvent?: EventStore }
).insightEvent;
const environment = getEnvironment();
const start = Date.parse(process.env.RIFF_INSIGHTS_START ?? "");
export const insightsStart = Number.isFinite(start) ? new Date(start) : null;

export const trackingStart = store ? insightsStart : null;

export function collecting() {
  return Boolean(store && insightsStart && Date.now() >= start);
}

type EventInput = Pick<InsightEvent, "kind"> &
  Partial<Omit<InsightEvent, "kind" | "at">>;

export async function record(event: EventInput, uniqueKey?: string) {
  if (!store || !collecting()) return;
  try {
    const key = [
      environment,
      event.kind,
      uniqueKey ?? crypto.randomUUID(),
    ].join(":");
    await store.createMany({
      data: {
        key,
        environment,
        at: new Date(),
        userId: null,
        flowId: null,
        source: null,
        referral: null,
        subjectId: null,
        ...event,
      },
      skipDuplicates: true,
    });
  } catch {
    // Never turn a successful write or sign-in into an error for the user.
    console.error("[insights] Event unavailable", event.kind);
  }
}

export async function readEvents() {
  if (!store || !insightsStart || !collecting()) return null;
  try {
    return await store.findMany({
      where: { environment, at: { gte: insightsStart } },
      orderBy: { at: "asc" },
    });
  } catch {
    console.error("[insights] Could not read event history");
    return null;
  }
}
