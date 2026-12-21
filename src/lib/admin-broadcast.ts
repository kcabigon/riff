import { prisma } from "@/lib/prisma";
import { getBaseUrl } from "@/lib/env";
import { fetchUserActivityMaps, latestActivityFor } from "@/lib/user-activity";

// Shared segment resolution and input validation for on-demand founder
// broadcasts sent from /admin.

export type BroadcastSegment =
  | "all"
  | "quiet14"
  | "quiet30"
  | "no_pieces"
  | "no_clubs"
  | "custom";

export const VALID_SEGMENTS = new Set<BroadcastSegment>([
  "all",
  "quiet14",
  "quiet30",
  "no_pieces",
  "no_clubs",
  "custom",
]);

const DAY_MS = 24 * 60 * 60 * 1000;

export interface BroadcastRecipient {
  id: string;
  email: string;
  firstName: string | null;
  name: string;
}

// Resolves a relative path ("/home") or safe https URL for an optional CTA
// button. Returns null when blank; throws an error message for unsafe schemes.
export function resolveBroadcastCtaUrl(rawUrl: string | null | undefined): {
  url: string | null;
  error?: string;
} {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return { url: null };
  if (trimmed.startsWith("/")) {
    return { url: `${getBaseUrl()}${trimmed}` };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return { url: parsed.toString() };
    }
    return { url: null, error: "Button link must start with / or https://" };
  } catch {
    return { url: null, error: "Button link must start with / or https://" };
  }
}

// Authoritative server-side recipient query. Always enforces:
//   - onboardingCompleted: true
//   - emailMarketing: true (Reminders toggle)
export async function resolveBroadcastRecipients({
  segment,
  userIds,
  now = new Date(),
}: {
  segment: BroadcastSegment;
  userIds?: string[];
  now?: Date;
}): Promise<BroadcastRecipient[]> {
  if (segment === "custom" && (!userIds || userIds.length === 0)) {
    return [];
  }

  const needsActivity = segment === "quiet14" || segment === "quiet30";

  const [users, activityMaps] = await Promise.all([
    prisma.user.findMany({
      where: {
        onboardingCompleted: true,
        emailMarketing: true,
        ...(segment === "custom" && userIds ? { id: { in: userIds } } : {}),
        ...(segment === "no_pieces" ? { pieces: { none: {} } } : {}),
        ...(segment === "no_clubs" ? { clubMemberships: { none: {} } } : {}),
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        name: true,
        emailVerified: true,
      },
    }),
    needsActivity ? fetchUserActivityMaps() : Promise.resolve(null),
  ]);

  const nowMs = now.getTime();
  const filtered = users.filter((u) => {
    if (!needsActivity || !activityMaps) return true;
    const latest = latestActivityFor(u, activityMaps);
    const lastMs = (latest?.at ?? u.emailVerified)?.getTime() ?? 0;
    const thresholdDays = segment === "quiet30" ? 30 : 14;
    return lastMs === 0 || nowMs - lastMs >= thresholdDays * DAY_MS;
  });

  return filtered.map((u) => ({
    id: u.id,
    email: u.email,
    firstName: u.firstName?.trim() || u.name?.trim().split(/\s+/)[0] || null,
    name:
      [u.firstName, u.lastName].filter(Boolean).join(" ") || u.name || u.email,
  }));
}
