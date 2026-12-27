import ExplorePage from "@/components/explore/ExplorePage";
import type { Friend } from "@/components/explore/content";
import { getSession } from "@/lib/auth-utils";
import { logFailure } from "@/lib/log-failure";
import { prisma } from "@/lib/prisma";

export const metadata = {
  title: "Explore Riff",
  description:
    "Share a piece, start a riff, or start a write club. See how writing with friends works.",
};

// Rendered per visit, since it depends on who is signed in. Said outright
// because the catch below would swallow the signal Next.js relies on.
export const dynamic = "force-dynamic";

// Public on purpose, so a member can send it to a friend who asks what Riff is
export default async function Explore() {
  let viewer: Friend | null = null;
  let userId: string | undefined;
  try {
    userId = (await getSession())?.user?.id;
    const user =
      userId &&
      (await prisma.user.findUnique({
        where: { id: userId },
        select: { name: true, avatarUrl: true },
      }));
    if (user) {
      viewer = {
        id: "you",
        name: user.name ?? "You",
        avatarUrl: user.avatarUrl,
      };
    }
  } catch (error) {
    // Show the signed-out page rather than an error
    logFailure("Explore: loading the viewer failed", error);
  }

  return <ExplorePage viewer={viewer} userId={userId} />;
}
