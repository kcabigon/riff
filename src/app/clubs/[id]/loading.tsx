import { NavBarSkeleton, SkeletonBlock } from "@/components/shared/Skeleton";

export default function ClubLoading() {
  return (
    <div
      role="status"
      aria-label="Loading club"
      style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }}
    >
      <NavBarSkeleton showCreate={false} showClubDropdown />

      {/* Banner — centered 396px column on desktop (48px avatars), full-width left on mobile (40px avatars) */}
      <div className="riff-sk-club-banner">
        <div className="riff-sk-club-banner-inner">
          <SkeletonBlock surface="dark" width={240} height={38} />
          <SkeletonBlock surface="dark" width={140} height={16} />
          <div style={{ display: "flex", alignItems: "center" }}>
            {[0, 1, 2, 3].map((i) => (
              <SkeletonBlock
                key={i}
                surface="dark"
                round
                className="riff-sk-club-avatar"
                style={{
                  border: "2px solid #FFFFFF",
                  marginLeft: i === 0 ? 0 : "-8px",
                }}
              />
            ))}
          </div>
          <SkeletonBlock surface="dark" width="90%" height={22} />
          <SkeletonBlock surface="dark" width={180} height={16} />
        </div>
      </div>

      {/* Main club column — SectionHeading (25px) + 16px marginTop + title/meta/prompt + cards */}
      <div
        style={{
          maxWidth: "1000px",
          margin: "0 auto",
          padding: "32px 24px 64px",
          display: "flex",
          flexDirection: "column",
          gap: "56px",
        }}
      >
        <div>
          <SkeletonBlock width={121} height={25} />
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: "24px",
              flexWrap: "wrap",
              marginTop: "16px",
              marginBottom: "24px",
            }}
          >
            <div
              style={{
                flex: 1,
                minWidth: "220px",
                display: "flex",
                flexDirection: "column",
                gap: "4px",
              }}
            >
              <SkeletonBlock width="55%" height={38} />
              <SkeletonBlock width="38%" height={22} />
              <SkeletonBlock
                width="80%"
                height={20}
                style={{ marginTop: "20px" }}
              />
            </div>
            <SkeletonBlock
              width={180}
              height={46}
              style={{
                border: "2px solid #000000",
                boxShadow: "8px 8px 0px 0px #000000",
              }}
            />
          </div>

          <div className="riff-sk-grid-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                style={{
                  aspectRatio: "4 / 5",
                  border: "2px solid #000000",
                  padding: "24px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  backgroundColor: "#FFFFFF",
                }}
              >
                <div
                  style={{ display: "flex", alignItems: "center", gap: "12px" }}
                >
                  <SkeletonBlock
                    width={32}
                    height={32}
                    round
                    style={{ border: "2px solid #000000" }}
                  />
                  <SkeletonBlock width={96} height={16} />
                </div>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                  }}
                >
                  <SkeletonBlock width="100%" height={16} />
                  <SkeletonBlock width="88%" height={16} />
                  <SkeletonBlock width="60%" height={16} />
                </div>
                <SkeletonBlock width={72} height={14} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
