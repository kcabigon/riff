import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { getZineShelf } from "@/lib/zine";
import ZineStart from "@/components/zine/ZineStart";

export const metadata = { title: "Make a zine" };

/**
 * The zine creator's first screen: covers made from what this person can
 * print. Open to anyone signed in, but nothing links here yet.
 */
export default async function ZinePage() {
  const session = await getSession();
  if (!session?.user) redirect("/login");
  const { user } = session;

  const [shelf, profile, clubs] = await Promise.all([
    getZineShelf(user),
    prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, name: true, username: true, avatarUrl: true },
    }),
    prisma.club.findMany({
      where: { members: { some: { userId: user.id } }, isArchived: false },
      select: { id: true, name: true },
      orderBy: { updatedAt: "desc" },
    }),
  ]);
  if (!profile) redirect("/login");

  return <ZineStart user={profile} clubs={clubs} shelf={shelf} />;
}
