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
      {/* Top bar matching ReadPageLayout */}
      <div
        style={{
          maxWidth: "720px",
          width: "100%",
          margin: "0 auto",
          padding: "16px 24px 8px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          boxSizing: "border-box",
        }}
      >
        <SkeletonBlock width={32} height={32} />
        <SkeletonBlock
          width={116}
          height={32}
          style={{ border: "2px solid #000000" }}
        />
      </div>

      {/* Centered reading column */}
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
        <SkeletonBlock
          width="68%"
          height={36}
          style={{ marginBottom: "12px" }}
        />
        <SkeletonBlock
          width="48%"
          height={16}
          style={{ marginBottom: "12px" }}
        />
        <SkeletonBlock
          width={160}
          height={12}
          style={{ marginBottom: "20px" }}
        />

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            marginBottom: "40px",
          }}
        >
          <SkeletonBlock
            width={32}
            height={32}
            round
            style={{ border: "2px solid #000000" }}
          />
          <SkeletonBlock width={96} height={16} />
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
                <SkeletonBlock key={line.id} width={line.width} height={16} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
