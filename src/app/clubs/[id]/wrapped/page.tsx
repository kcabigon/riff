import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth-utils";
import { getClubWrapped } from "@/lib/wrapped";
import ClubWrappedStory from "@/components/wrapped/ClubWrappedStory";

export const metadata: Metadata = {
  title: "Wrapped",
  description: "Your club's year on Riff.",
};

// Members only. Anyone else, or any club without a Wrapped this year, goes
// back to the club page (which sends non-members on to /home).
export default async function ClubWrappedPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getSession();
  if (!session?.user) redirect("/login");

  const wrapped = await getClubWrapped(id, session.user.id);
  if (!wrapped) redirect(`/clubs/${id}`);

  return <ClubWrappedStory wrapped={wrapped} viewerId={session.user.id} />;
}
