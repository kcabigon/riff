const ADMIN_EMAILS = new Set([
  "kyle.cabigon@gmail.com",
  "cdpeders@gmail.com",
  "jarric22@gmail.com",
  "djorgensen316@gmail.com",
]);

export const adminEmails = Array.from(ADMIN_EMAILS);

export function hasAdminAccess(email: string | null | undefined): boolean {
  return typeof email === "string" && ADMIN_EMAILS.has(email.toLowerCase());
}
