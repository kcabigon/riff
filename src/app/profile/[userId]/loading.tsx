import { NavBarSkeleton, SkeletonBlock } from "@/components/shared/Skeleton";

export default function ProfileLoading() {
  return (
    <div
      role="status"
      aria-label="Loading profile"
      style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }}
    >
      {/* Guaranteed black header + hero band (light-gray white-bordered avatar
          matching real ProfileHeader Avatar so it never flashes dark → light) */}
      <div style={{ backgroundColor: "#000000" }}>
        <NavBarSkeleton />

        <div className="riff-sk-profile-hero">
          <div
            aria-hidden="true"
            className="riff-sk-profile-avatar riff-sk-round"
            style={{
              backgroundColor: "#E6E6E6",
              border: "2px solid #FFFFFF",
              boxSizing: "border-box",
            }}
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
