import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth-utils";
import { getZineSource, parseZineSource } from "@/lib/zine";
import ZineCreator from "@/components/zine/ZineCreator";

export const metadata = { title: "Make a zine" };

/** /zine/mine, /zine/riff/[id] or /zine/club/[id]: pick pieces, then edit. */
export default async function ZineSourcePage({
  params,
}: {
  params: Promise<{ source: string[] }>;
}) {
  const { source: parts } = await params;
  const session = await getSession();
  if (!session?.user) redirect("/login");

  const source = parseZineSource(parts);
  const info = source ? await getZineSource(source, session.user) : null;
  if (!source || !info) redirect("/zine");

  return <ZineCreator userId={session.user.id} source={source} info={info} />;
}
