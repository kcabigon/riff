import Image from "next/image";
import { SkeletonBlock } from "@/components/shared/Skeleton";

const PARAGRAPHS = [
  {
    id: "p1",
    lines: [
      { id: "p1-1", width: "100%" },
      { id: "p1-2", width: "96%" },
      { id: "p1-3", width: "98%" },
      { id: "p1-4", width: "72%" },
    ],
  },
  {
    id: "p2",
    lines: [
      { id: "p2-1", width: "100%" },
      { id: "p2-2", width: "94%" },
      { id: "p2-3", width: "100%" },
      { id: "p2-4", width: "64%" },
    ],
  },
];

export default function ReadLoading() {
  return (
    <div
      role="status"
      aria-label="Loading piece"
      style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }}
    >
      {/* Guaranteed 60px white top bar matching ReadPageLayout with real back arrow */}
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
            alignItems: "center",
            height: "60px",
            padding: "16px 0 8px",
            boxSizing: "border-box",
          }}
        >
          <Image
            src="/icons/back_arrow.svg"
            alt=""
            width={32}
            height={32}
            style={{ display: "block" }}
          />
        </div>
      </div>

      {/* Centered reading column — matches ReadPageLayout's guaranteed rows:
          title, reading metadata (12px top margin), and author row (16px/24px margin) */}
      <div
        style={{
          maxWidth: "720px",
          width: "100%",
          margin: "0 auto",
          padding: "32px 24px 96px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          boxSizing: "border-box",
        }}
      >
        <SkeletonBlock width="60%" height={38} />

        <SkeletonBlock
          width={120}
          height={14}
          style={{ marginTop: "12px", marginBottom: "4px" }}
        />

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "10px",
            margin: "16px 0 24px",
          }}
        >
          <div
            aria-hidden="true"
            style={{
              width: "32px",
              height: "32px",
              borderRadius: "64px",
              border: "1px solid #000000",
              backgroundColor: "#E6E6E6",
              flexShrink: 0,
              boxSizing: "border-box",
            }}
          />
          <SkeletonBlock width={100} height={16} />
        </div>

        <div
          style={{
            width: "100%",
            display: "flex",
            flexDirection: "column",
            gap: "24px",
          }}
        >
          {PARAGRAPHS.map((paragraph) => (
            <div
              key={paragraph.id}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "12px",
              }}
            >
              {paragraph.lines.map((line) => (
                <SkeletonBlock key={line.id} width={line.width} height={18} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
