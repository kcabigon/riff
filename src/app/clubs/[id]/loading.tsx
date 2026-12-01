import { NavBarSkeleton, SkeletonBlock } from "@/components/shared/Skeleton";

export default function ClubLoading() {
  return (
    <div
      role="status"
      aria-label="Loading club"
      style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }}
    >
      <NavBarSkeleton />

      {/* Guaranteed full-width black banner zone — minimal interior so
          varying club sizes (396px vs 1000px banner width) never snap. */}
      <div className="riff-sk-club-banner">
        <SkeletonBlock surface="dark" width={220} height={36} />
      </div>

      {/* Simple flat card rhythm below */}
      <div
        style={{
          maxWidth: "1000px",
          margin: "0 auto",
          padding: "32px 24px 64px",
          display: "flex",
          flexDirection: "column",
          gap: "24px",
          boxSizing: "border-box",
        }}
      >
        <SkeletonBlock width={160} height={28} />
        <div className="riff-sk-grid-3">
          {[0, 1, 2].map((i) => (
            <SkeletonBlock key={i} style={{ aspectRatio: "4 / 5" }} />
          ))}
        </div>
      </div>
    </div>
  );
}
