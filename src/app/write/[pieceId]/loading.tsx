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

      {/* White 720px writing sheet */}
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
            justifyContent: "space-between",
            alignItems: "center",
            padding: "16px 0 8px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <SkeletonBlock width={32} height={32} />
            <SkeletonBlock width={56} height={12} />
          </div>
          <SkeletonBlock
            width={136}
            height={36}
            style={{ border: "2px solid #000000" }}
          />
        </div>

        {/* Mobile toolbar row */}
        <div
          className="riff-sk-write-mobile-toolbar"
          style={{
            borderBottom: "2px solid #000000",
            padding: "8px 0",
            gap: "12px",
            alignItems: "center",
          }}
        >
          <SkeletonBlock width={28} height={24} />
          <SkeletonBlock width={28} height={24} />
          <SkeletonBlock width={28} height={24} />
          <SkeletonBlock width={64} height={24} />
        </div>

        {/* Centered title + subtitle + editor lines */}
        <div
          style={{
            paddingTop: "32px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "12px",
          }}
        >
          <SkeletonBlock width="56%" height={36} />
          <SkeletonBlock
            width="38%"
            height={20}
            style={{ marginBottom: "24px" }}
          />
          <div
            style={{
              width: "100%",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
            }}
          >
            <SkeletonBlock width="100%" height={16} />
            <SkeletonBlock width="94%" height={16} />
            <SkeletonBlock width="98%" height={16} />
            <SkeletonBlock width="68%" height={16} />
          </div>
        </div>
      </div>
    </div>
  );
}
