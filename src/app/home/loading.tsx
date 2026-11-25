import { NavBarSkeleton, SkeletonBlock } from "@/components/shared/Skeleton";

export default function HomeLoading() {
  return (
    <div
      role="status"
      aria-label="Loading home feed"
      style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }}
    >
      <NavBarSkeleton showCreate showClubDropdown />

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "48px",
          padding: "32px 0 64px",
        }}
      >
        {/* Friends row — SectionHeading (25px) + 16px gap + 64px avatars */}
        <div
          style={{
            maxWidth: "680px",
            width: "100%",
            margin: "0 auto",
            padding: "0 24px",
            boxSizing: "border-box",
          }}
        >
          <SkeletonBlock
            width={78}
            height={25}
            style={{ marginBottom: "16px" }}
          />
          <div style={{ display: "flex", gap: "8px", overflow: "hidden" }}>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "8px",
                  width: "74px",
                  flexShrink: 0,
                }}
              >
                <SkeletonBlock
                  width={64}
                  height={64}
                  round
                  style={{ border: "2px solid #000000" }}
                />
                <SkeletonBlock width={44} height={16} />
              </div>
            ))}
          </div>
        </div>

        {/* Current Riffs — SectionHeading (25px) + 16px gap + RiffEventCard */}
        <div
          style={{
            maxWidth: "680px",
            width: "100%",
            margin: "0 auto",
            padding: "0 24px",
            boxSizing: "border-box",
          }}
        >
          <SkeletonBlock
            width={121}
            height={25}
            style={{ marginBottom: "16px" }}
          />
          <div
            style={{
              minHeight: "240px",
              border: "2px solid #000000",
              boxShadow: "8px 8px 0px 0px #000000",
              padding: "20px 24px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: "16px",
              backgroundColor: "#FFFFFF",
            }}
          >
            <div
              style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}
            >
              <SkeletonBlock
                width={52}
                height={58}
                style={{ border: "2px solid #000000", flexShrink: 0 }}
              />
              <div
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  gap: "4px",
                }}
              >
                <SkeletonBlock width="60%" height={28} />
                <SkeletonBlock width="36%" height={18} />
              </div>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-end",
                gap: "16px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center" }}>
                {[0, 1, 2].map((i) => (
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
              <SkeletonBlock
                width={176}
                height={46}
                style={{ border: "2px solid #000000" }}
              />
            </div>
          </div>
        </div>

        {/* Drafts / Pieces — SectionHeading (25px) + 16px gap + card label + 2-col grid */}
        <div
          style={{
            maxWidth: "680px",
            width: "100%",
            margin: "0 auto",
            padding: "0 24px",
            boxSizing: "border-box",
          }}
        >
          <SkeletonBlock
            width={96}
            height={25}
            style={{ marginBottom: "16px" }}
          />
          <div className="riff-sk-grid-2">
            {[0, 1].map((i) => (
              <div key={i}>
                <SkeletonBlock
                  width={112}
                  height={16}
                  style={{ marginBottom: "8px" }}
                />
                <div
                  style={{
                    aspectRatio: "4 / 5",
                    border: "2px solid #000000",
                    padding: "20px",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    backgroundColor: "#FFFFFF",
                  }}
                >
                  <SkeletonBlock width="75%" height={24} />
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                    }}
                  >
                    <SkeletonBlock width="100%" height={16} />
                    <SkeletonBlock width="90%" height={16} />
                    <SkeletonBlock width="64%" height={16} />
                  </div>
                  <div
                    style={{ display: "flex", justifyContent: "space-between" }}
                  >
                    <SkeletonBlock width={72} height={14} />
                    <SkeletonBlock width={52} height={14} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
