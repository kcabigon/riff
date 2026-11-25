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
      { id: "p2-4", width: "88%" },
      { id: "p2-5", width: "60%" },
    ],
  },
  {
    id: "p3",
    lines: [
      { id: "p3-1", width: "100%" },
      { id: "p3-2", width: "92%" },
      { id: "p3-3", width: "97%" },
      { id: "p3-4", width: "80%" },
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
      {/* Top bar matching ReadPageLayout (padding 16px 0 8px inside 0 24px, ReadToggle 156x36) */}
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
          <SkeletonBlock width={32} height={32} />
          <SkeletonBlock
            width={156}
            height={36}
            style={{ border: "2px solid #000000" }}
          />
        </div>
      </div>

      {/* Centered reading column matching ReadPageLayout exact vertical rhythm */}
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
        {/* Title (32px * 1.2 = 38px) */}
        <SkeletonBlock width="68%" height={38} />
        {/* Subtitle (marginTop 8px, 22px tall) */}
        <SkeletonBlock width="48%" height={22} style={{ marginTop: "8px" }} />
        {/* Reading metadata (marginTop 12px, 20px tall) */}
        <SkeletonBlock width={160} height={20} style={{ marginTop: "12px" }} />

        {/* Author row (margin 16px 0 24px, 32px avatar + 10px gap) */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            margin: "16px 0 24px",
          }}
        >
          <SkeletonBlock
            width={32}
            height={32}
            round
            style={{ border: "2px solid #000000" }}
          />
          <SkeletonBlock width={96} height={20} />
        </div>

        {/* Body paragraphs */}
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
