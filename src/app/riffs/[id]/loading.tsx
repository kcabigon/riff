import { NavBarSkeleton, SkeletonBlock } from "@/components/shared/Skeleton";

export default function RiffLoading() {
  return (
    <div
      role="status"
      aria-label="Loading riff"
      style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }}
    >
      <NavBarSkeleton showCreate={false} showClubDropdown />

      <div
        style={{
          maxWidth: "1000px",
          margin: "0 auto",
          padding: "32px 24px 64px",
        }}
      >
        {/* Riff header matching RiffPageLayout */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: "40px",
            flexWrap: "wrap",
          }}
        >
          <div
            style={{
              flex: 1,
              minWidth: "220px",
              display: "flex",
              flexDirection: "column",
              gap: "24px",
            }}
          >
            <div
              style={{ display: "flex", flexDirection: "column", gap: "4px" }}
            >
              <SkeletonBlock width="60%" height={38} />
              <SkeletonBlock width="42%" height={22} />
            </div>
            <SkeletonBlock width="85%" height={20} />
            <div style={{ display: "flex", alignItems: "center" }}>
              {[0, 1, 2, 3].map((i) => (
                <SkeletonBlock
                  key={i}
                  width={32}
                  height={32}
                  round
                  style={{
                    border: "2px solid #000000",
                    marginLeft: i === 0 ? 0 : "-8px",
                  }}
                />
              ))}
            </div>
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

        {/* Piece / progress cards */}
        <div className="riff-sk-grid-3" style={{ marginTop: "48px" }}>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              style={{
                aspectRatio: "4 / 5",
                border: "1px solid #000000",
                padding: "24px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "20px",
                backgroundColor: "#FFFFFF",
              }}
            >
              <SkeletonBlock width="70%" height={24} />
              <SkeletonBlock
                width={32}
                height={32}
                round
                style={{ border: "2px solid #000000" }}
              />
            </div>
          ))}
        </div>

        {/* Activity divider + feed placeholders */}
        <div
          style={{
            marginTop: "48px",
            paddingTop: "32px",
            borderTop: "1px solid #E6E6E6",
            display: "flex",
            flexDirection: "column",
            gap: "16px",
          }}
        >
          <SkeletonBlock width={120} height={24} />
          <SkeletonBlock width="100%" height={56} />
          <SkeletonBlock width="100%" height={56} />
        </div>
      </div>
    </div>
  );
}
