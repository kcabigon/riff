export type HomePreference = "visited-feed" | "hide-banner";

// Cookie names are scoped per signed-in user so switching accounts in the same
// browser keeps each writer's Home preferences separate.
export function homePreferenceCookieName(
  userId: string,
  preference: HomePreference
): string {
  const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, "");
  return `riff_home_${safeUserId}_${preference}`;
}
