import { prisma } from "@/lib/prisma";
import { verifyUnsubscribeToken } from "@/lib/email-unsubscribe";
import UnsubscribeClient from "./UnsubscribeClient";

export const dynamic = "force-dynamic";

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const verified = verifyUnsubscribeToken(token);

  if (!verified || !token) {
    return (
      <UnsubscribeClient
        valid={false}
        token=""
        scope="reminders"
        initialSubscribed={false}
        initialOtherSubscribed={false}
      />
    );
  }

  const user = await prisma.user.findFirst({
    where: { email: { equals: verified.email, mode: "insensitive" } },
    select: { emailNotifications: true, emailMarketing: true },
  });

  const initialSubscribed = user
    ? verified.scope === "reminders"
      ? user.emailMarketing
      : user.emailNotifications
    : false;
  const initialOtherSubscribed = user
    ? verified.scope === "reminders"
      ? user.emailNotifications
      : user.emailMarketing
    : false;

  return (
    <UnsubscribeClient
      valid
      token={token}
      scope={verified.scope}
      initialSubscribed={initialSubscribed}
      initialOtherSubscribed={initialOtherSubscribed}
    />
  );
}
