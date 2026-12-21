import FoundersNotePage from "@/components/about/FoundersNotePage";
import { getSession } from "@/lib/auth-utils";

export const metadata = {
  title: "About",
  description:
    "Why we are building Riff, a club-driven writing platform for creative friends.",
};

export default async function About() {
  // Signed-in members get a way back into the app; everyone else sees the
  // page as before.
  let signedIn = false;
  try {
    signedIn = Boolean((await getSession())?.user);
  } catch {
    // Session lookup failed: show the signed-out page rather than an error
  }

  return <FoundersNotePage signedIn={signedIn} />;
}
