import { NavBarSkeleton, SkeletonBlock } from "@/components/shared/Skeleton";

export default function HomeLoading() {
  return (
    <div
      role="status"
      aria-label="Loading home feed"
      style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }}
    >
      <NavBarSkeleton showCreate />

      <div
        style={{
          maxWidth: "680px",
          width: "100%",
          margin: "0 auto",
          padding: "32px 24px 64px",
          display: "flex",
          flexDirection: "column",
          gap: "40px",
          boxSizing: "border-box",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <SkeletonBlock width={112} height={24} />
          <SkeletonBlock width="100%" height={200} />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <SkeletonBlock width={96} height={24} />
          <div className="riff-sk-grid-2">
            <SkeletonBlock style={{ aspectRatio: "4 / 5" }} />
            <SkeletonBlock style={{ aspectRatio: "4 / 5" }} />
          </div>
        </div>
      </div>
    </div>
  );
}
