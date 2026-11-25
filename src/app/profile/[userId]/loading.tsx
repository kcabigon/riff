import { NavBarSkeleton, SkeletonBlock } from "@/components/shared/Skeleton";

export default function ProfileLoading() {
  return (
    <div
      role="status"
      aria-label="Loading profile"
      style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }}
    >
      {/* Black header + hero matching ProfileHeader (desktop: 120px avatar + info; mobile: 64px avatar beside name, bio/stats below) */}
      <div style={{ backgroundColor: "#000000" }}>
        <NavBarSkeleton showCreate={false} showClubDropdown={false} />

        <div className="riff-sk-profile-hero">
          <div className="riff-sk-profile-row">
            <SkeletonBlock
              surface="dark"
              round
              className="riff-sk-profile-avatar"
              style={{ border: "2px solid #FFFFFF" }}
            />
            <div className="riff-sk-profile-mobile-name">
              <SkeletonBlock surface="dark" width={160} height={38} />
            </div>
          </div>

          {/* Desktop: name + bio + stats right of avatar */}
          <div className="riff-sk-profile-desktop-info">
            <SkeletonBlock surface="dark" width={200} height={38} />
            <SkeletonBlock surface="dark" width={320} height={22} />
            <SkeletonBlock surface="dark" width={140} height={16} />
          </div>

          {/* Mobile: bio + stats full width below avatar/name row */}
          <div className="riff-sk-profile-mobile-info">
            <SkeletonBlock surface="dark" width="85%" height={22} />
            <SkeletonBlock surface="dark" width={140} height={16} />
          </div>
        </div>
      </div>

      {/* Pieces grid matching PiecesGrid (padding 24px 0 wrapping 0 24px grid, 1px borders) */}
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
                border: "1px solid #000000",
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
