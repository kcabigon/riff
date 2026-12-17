// integration: antenna
//
// The two settings (both read at build time, so a change needs a redeploy,
// not a code change):
//
// - NEXT_PUBLIC_ANTENNA_URL: which Antenna Riff talks to. Defaults to
//   Antenna's dev server locally and antenna.page in production; staging
//   sets it to Antenna's develop preview. Antenna only lets Riff's own
//   addresses frame it (letsriff.app; staging.letsriff.app and localhost).
// - NEXT_PUBLIC_ANTENNA_ENABLED: "false" turns Antenna off. See index.ts for
//   what that does.

export const ANTENNA_URL = (
  process.env.NEXT_PUBLIC_ANTENNA_URL ||
  (process.env.NODE_ENV === "production"
    ? "https://antenna.page"
    : "http://localhost:3001")
).replace(/\/+$/, "");

export const ANTENNA_ENABLED =
  process.env.NEXT_PUBLIC_ANTENNA_ENABLED !== "false";
