// Creating a draft, riff or club leaves the page it started on. Home's data is
// cached, so whoever creates something marks it stale, and Home refreshes when
// they come back to it. Keyed by user in case the account changes in between.
let pendingRefreshOwner: string | null = null;

export function markHomeStale(userId: string) {
  pendingRefreshOwner = userId;
}

export function isHomeStale(userId: string) {
  return pendingRefreshOwner === userId;
}

export function clearHomeStale() {
  pendingRefreshOwner = null;
}
