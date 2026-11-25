import NoiseBackground from "@/components/NoiseBackground";
import { SkeletonBlock } from "@/components/shared/Skeleton";

export default function WriteLoading() {
  return (
    <div
      role="status"
      aria-label="Loading editor"
      style={{
        minHeight: "100vh",
        backgroundColor: "#FFFFFF",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        position: "relative",
      }}
    >
      {/* Desktop noise backdrop matching WritePage */}
      <NoiseBackground
        className="riff-sk-desktop-only"
        style={{ position: "fixed" }}
      />

      {/* Guaranteed 720px white writing sheet */}
      <div
        style={{
          width: "100%",
          maxWidth: "720px",
          minHeight: "100vh",
          backgroundColor: "#FFFFFF",
          position: "relative",
          zIndex: 1,
          padding: "0 24px",
          boxSizing: "border-box",
        }}
      >
        {/* Top bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            height: "62px",
            padding: "16px 0 8px",
            boxSizing: "border-box",
          }}
        >
          <SkeletonBlock width={32} height={32} />
        </div>

        {/* Exact 24px top spacer + centered title + calm body lines */}
        <div
          style={{
            paddingTop: "24px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <SkeletonBlock
            width="52%"
            height={38}
            style={{ marginBottom: "40px" }}
          />
          <div
            style={{
              width: "100%",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
            }}
          >
            <SkeletonBlock width="100%" height={18} />
            <SkeletonBlock width="94%" height={18} />
            <SkeletonBlock width="98%" height={18} />
            <SkeletonBlock width="68%" height={18} />
          </div>
        </div>
      </div>
    </div>
  );
}
