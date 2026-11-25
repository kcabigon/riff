import { NavBarSkeleton, SkeletonBlock } from "@/components/shared/Skeleton";

export default function ClubLoading() {
  return (
    <div
      role="status"
      aria-label="Loading club"
      style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }}
    >
      <NavBarSkeleton showCreate={false} showClubDropdown />

      {/* Black banner matching ClubPageLayout */}
      <div className="riff-sk-club-banner">
        <div
          style={{
            maxWidth: "1000px",
            width: "100%",
            margin: "0 auto",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
          }}
        >
          <SkeletonBlock surface="dark" width="45%" height={36} />
          <SkeletonBlock surface="dark" width={140} height={16} />
          <div style={{ display: "flex", alignItems: "center" }}>
            {[0, 1, 2, 3].map((i) => (
              <SkeletonBlock
                key={i}
                surface="dark"
                width={40}
                height={40}
                round
                style={{
                  border: "2px solid #FFFFFF",
                  marginLeft: i === 0 ? 0 : "-8px",
                }}
              />
            ))}
          </div>
          <SkeletonBlock surface="dark" width="60%" height={16} />
          <SkeletonBlock surface="dark" width={180} height={12} />
        </div>
      </div>

      {/* Main club column — open Current Riff header + progress card grid */}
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
          <SkeletonBlock
            width={120}
            height={16}
            style={{ marginBottom: "16px" }}
          />
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: "24px",
              flexWrap: "wrap",
              marginBottom: "24px",
            }}
          >
            <div
              style={{
                flex: 1,
                minWidth: "220px",
                display: "flex",
                flexDirection: "column",
                gap: "8px",
              }}
            >
              <SkeletonBlock width="55%" height={32} />
              <SkeletonBlock width="38%" height={16} />
              <SkeletonBlock
                width="80%"
                height={16}
                style={{ marginTop: "8px" }}
              />
            </div>
            <SkeletonBlock
              width={180}
              height={48}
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
                <SkeletonBlock width={72} height={12} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
