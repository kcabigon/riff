import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth-utils";
import { getPersonalWrapped } from "@/lib/wrapped";
import PersonalWrappedStory from "@/components/wrapped/PersonalWrappedStory";

export const metadata: Metadata = {
  title: "Wrapped",
  description: "Your year on Riff.",
};

// Always the signed-in person's own Wrapped: there's no way to open anyone
// else's. Outside the season, or with too little written, it goes to Home.
export default async function PersonalWrappedPage() {
  const session = await getSession();
  if (!session?.user) redirect("/login");

  const wrapped = await getPersonalWrapped(session.user.id);
  if (!wrapped) redirect("/home");

  return <PersonalWrappedStory wrapped={wrapped} />;
}
