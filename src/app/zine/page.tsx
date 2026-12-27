import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth-utils";
import { getZineSources } from "@/lib/zine";
import ZineStart from "@/components/zine/ZineStart";

export const metadata = { title: "Make a zine" };

/**
 * The zine creator's first screen: what to print from. Open to anyone signed
 * in, but nothing links here yet.
 */
export default async function ZinePage() {
  const session = await getSession();
  if (!session?.user) redirect("/login");

  return <ZineStart sources={await getZineSources(session.user.id)} />;
}
