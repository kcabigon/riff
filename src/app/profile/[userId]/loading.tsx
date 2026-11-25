import { NavBarSkeleton, SkeletonBlock } from "@/components/shared/Skeleton";

export default function ProfileLoading() {
  return (
    <div
      role="status"
      aria-label="Loading profile"
      style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }}
    >
      {/* Guaranteed black header + hero band (avatar + name only) */}
      <div style={{ backgroundColor: "#000000" }}>
        <NavBarSkeleton />

        <div className="riff-sk-profile-hero">
          <SkeletonBlock
            surface="dark"
            round
            className="riff-sk-profile-avatar"
          />
          <SkeletonBlock surface="dark" width={180} height={36} />
        </div>
      </div>

      {/* Flat piece grid below */}
      <div
        style={{
          maxWidth: "1000px",
          margin: "0 auto",
          padding: "24px 24px 64px",
          boxSizing: "border-box",
        }}
      >
        <div className="riff-sk-grid-3">
          {[0, 1, 2].map((i) => (
            <SkeletonBlock key={i} style={{ aspectRatio: "4 / 5" }} />
          ))}
        </div>
      </div>
    </div>
  );
}
