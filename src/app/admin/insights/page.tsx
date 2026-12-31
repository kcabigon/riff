import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth-utils";
import { adminEmails, hasAdminAccess } from "@/lib/admin-access";
import { prisma } from "@/lib/prisma";
import { reportStart, readEvents } from "@/lib/insights/store";
import { buildReport } from "@/lib/insights/report";
import InsightsDashboard from "./InsightsDashboard";

export const metadata = { title: "Riff Insights" };

export default async function InsightsPage() {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  if (!hasAdminAccess(session.user.email)) redirect("/");

  const now = new Date();
  const start = reportStart(now);
  const [accounts, events] = await Promise.all([
    prisma.user.findMany({
      where: {
        email: { notIn: adminEmails, mode: "insensitive" },
        ...(start && { createdAt: { gte: start } }),
      },
      orderBy: [{ createdAt: start ? "asc" : "desc" }, { id: "asc" }],
      select: {
        id: true,
        name: true,
        createdAt: true,
        onboardingCompleted: true,
        pieces: {
          select: {
            id: true,
            createdAt: true,
            updatedAt: true,
            wordCount: true,
            publishedAt: true,
            riffs: { select: { submittedAt: true } },
          },
        },
        createdClubs: {
          select: {
            id: true,
            createdAt: true,
            members: { select: { userId: true, joinedAt: true } },
          },
        },
        clubMemberships: { select: { clubId: true, joinedAt: true } },
        riffParticipations: { select: { joinedAt: true } },
        pieceReads: { select: { readAt: true } },
        comments: { select: { createdAt: true } },
      },
    }),
    readEvents(now),
  ]);
  const report = buildReport(accounts, events, now.getTime());
  const referrerIds = [
    ...new Set(
      report.accounts.flatMap((account) =>
        account.referrer ? [account.referrer] : []
      )
    ),
  ];
  const referrers = referrerIds.length
    ? await prisma.user.findMany({
        where: { id: { in: referrerIds } },
        select: { id: true, name: true },
      })
    : [];

  return (
    <InsightsDashboard
      report={report}
      start={start}
      referrers={Object.fromEntries(
        referrers.map((user) => [user.id, user.name ?? "Unnamed account"])
      )}
    />
  );
}
