import { NavBarSkeleton, SkeletonBlock } from "@/components/shared/Skeleton";

export default function RiffLoading() {
  return (
    <div
      role="status"
      aria-label="Loading riff"
      style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }}
    >
      <NavBarSkeleton />

      <div
        style={{
          maxWidth: "1000px",
          margin: "0 auto",
          padding: "32px 24px 64px",
          display: "flex",
          flexDirection: "column",
          gap: "32px",
          boxSizing: "border-box",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <SkeletonBlock width="45%" height={36} />
          <SkeletonBlock width="28%" height={20} />
        </div>

        <div className="riff-sk-grid-3">
          {[0, 1, 2].map((i) => (
            <SkeletonBlock key={i} style={{ aspectRatio: "4 / 5" }} />
          ))}
        </div>
      </div>
    </div>
  );
}
