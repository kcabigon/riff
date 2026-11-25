import { NavBarSkeleton, SkeletonBlock } from "@/components/shared/Skeleton";

export default function AccountLoading() {
  return (
    <div
      role="status"
      aria-label="Loading account settings"
      style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }}
    >
      <NavBarSkeleton />

      <div
        style={{
          maxWidth: "600px",
          margin: "0 auto",
          padding: "48px 24px 64px",
          display: "flex",
          flexDirection: "column",
          gap: "24px",
          boxSizing: "border-box",
        }}
      >
        <SkeletonBlock width={160} height={38} />
        <SkeletonBlock width={72} height={72} round />
        <SkeletonBlock width="100%" height={48} />
        <div style={{ display: "flex", gap: "16px" }}>
          <SkeletonBlock width="50%" height={48} />
          <SkeletonBlock width="50%" height={48} />
        </div>
        <SkeletonBlock width="100%" height={96} />
      </div>
    </div>
  );
}
