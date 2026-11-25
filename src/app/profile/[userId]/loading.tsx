import { NavBarSkeleton, SkeletonBlock } from "@/components/shared/Skeleton";

export default function ProfileLoading() {
  return (
    <div
      role="status"
      aria-label="Loading profile"
      style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }}
    >
      {/* Black header + hero matching ProfileHeader */}
      <div style={{ backgroundColor: "#000000" }}>
        <NavBarSkeleton showCreate={false} showClubDropdown={false} />

        <div className="riff-sk-profile-hero">
          <SkeletonBlock
            surface="dark"
            round
            className="riff-sk-profile-avatar"
            style={{ border: "2px solid #FFFFFF" }}
          />
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "8px",
              width: "100%",
            }}
          >
            <SkeletonBlock surface="dark" width={200} height={32} />
            <SkeletonBlock surface="dark" width="70%" height={16} />
            <SkeletonBlock surface="dark" width={140} height={12} />
          </div>
        </div>
      </div>

      {/* Pieces grid */}
      <div
        style={{
          maxWidth: "1000px",
          margin: "0 auto",
          padding: "24px 24px 64px",
        }}
      >
        <div className="riff-sk-grid-3">
          {[0, 1, 2].map((i) => (
            <SkeletonBlock
              key={i}
              style={{
                aspectRatio: "4 / 5",
                border: "2px solid #000000",
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
