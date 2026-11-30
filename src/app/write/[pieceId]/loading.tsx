import Image from "next/image";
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

      {/* Top bar — fixed on mobile (with mobile toolbar row), sticky 720px on desktop */}
      <div className="riff-sk-write-topbar">
        <div
          style={{
            maxWidth: "720px",
            width: "100%",
            margin: "0 auto",
            padding: "0 24px",
            boxSizing: "border-box",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "16px 0 8px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <Image
                src="/icons/back_arrow.svg"
                alt=""
                width={32}
                height={32}
                style={{ display: "block" }}
              />
              <SkeletonBlock width={48} height={14} />
            </div>

            {/* Mirrors PieceActionCTA (padding 10px 32px, 12px text, 2px black border, 4px green shadow) */}
            <div
              aria-hidden="true"
              style={{
                padding: "10px 32px",
                border: "2px solid #000000",
                backgroundColor: "#FFFFFF",
                boxShadow: "4px 4px 0px 0px #00FF66",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxSizing: "border-box",
              }}
            >
              <SkeletonBlock width={80} height={15} />
            </div>
          </div>

          {/* Mobile toolbar divider matching WritePage */}
          <div
            className="riff-sk-write-mobile-toolbar"
            style={{
              borderBottom: "2px solid #000000",
              paddingTop: "8px",
              paddingBottom: "8px",
              gap: "12px",
              alignItems: "center",
            }}
          >
            <SkeletonBlock width={28} height={24} />
            <SkeletonBlock width={28} height={24} />
            <SkeletonBlock width={28} height={24} />
            <SkeletonBlock width={64} height={24} />
          </div>
        </div>
      </div>

      {/* Guaranteed 720px white writing sheet matching WritePage spacer & vertical rhythm */}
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
        {/* Exact WritePage spacer: 24px desktop / 140px mobile */}
        <div className="riff-sk-write-spacer" />

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <SkeletonBlock width="52%" height={38} />
          <SkeletonBlock width="38%" height={24} style={{ marginTop: "8px" }} />
          <SkeletonBlock
            width={136}
            height={20}
            style={{ marginTop: "12px" }}
          />
          <div style={{ height: "32px" }} />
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
