import { NavBarSkeleton, SkeletonBlock } from "@/components/shared/Skeleton";

export default function AccountLoading() {
  return (
    <div
      role="status"
      aria-label="Loading account settings"
      style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }}
    >
      <NavBarSkeleton showCreate={false} showClubDropdown={false} />

      <div
        style={{
          maxWidth: "600px",
          margin: "0 auto",
          padding: "48px 24px 64px",
          display: "flex",
          flexDirection: "column",
          gap: "48px",
          boxSizing: "border-box",
        }}
      >
        {/* Your info */}
        <section>
          <SkeletonBlock
            width={160}
            height={32}
            style={{ marginBottom: "24px" }}
          />
          <div
            style={{ display: "flex", flexDirection: "column", gap: "20px" }}
          >
            {/* Avatar */}
            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              <SkeletonBlock
                width={64}
                height={64}
                round
                style={{ border: "2px solid #000000", flexShrink: 0 }}
              />
              <SkeletonBlock
                width={128}
                height={36}
                style={{ border: "2px solid #000000" }}
              />
            </div>

            {/* Name fields */}
            <div className="riff-sk-grid-2">
              <div
                style={{ display: "flex", flexDirection: "column", gap: "8px" }}
              >
                <SkeletonBlock width={72} height={12} />
                <SkeletonBlock
                  width="100%"
                  height={44}
                  style={{ border: "2px solid #000000" }}
                />
              </div>
              <div
                style={{ display: "flex", flexDirection: "column", gap: "8px" }}
              >
                <SkeletonBlock width={72} height={12} />
                <SkeletonBlock
                  width="100%"
                  height={44}
                  style={{ border: "2px solid #000000" }}
                />
              </div>
            </div>

            {/* Bio */}
            <div
              style={{ display: "flex", flexDirection: "column", gap: "8px" }}
            >
              <SkeletonBlock width={40} height={12} />
              <SkeletonBlock
                width="100%"
                height={96}
                style={{ border: "2px solid #000000" }}
              />
            </div>

            {/* Save button */}
            <SkeletonBlock
              width="100%"
              height={44}
              style={{
                border: "2px solid #000000",
                boxShadow: "8px 8px 0px 0px #000000",
              }}
            />
          </div>
        </section>

        {/* Email preferences */}
        <section>
          <SkeletonBlock
            width={200}
            height={32}
            style={{ marginBottom: "24px" }}
          />
          <div
            style={{ display: "flex", flexDirection: "column", gap: "20px" }}
          >
            {["notifications", "reminders"].map((row) => (
              <div
                key={row}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "16px",
                }}
              >
                <div
                  style={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                  }}
                >
                  <SkeletonBlock width="45%" height={16} />
                  <SkeletonBlock width="75%" height={12} />
                </div>
                <SkeletonBlock
                  width={96}
                  height={36}
                  style={{ border: "2px solid #000000", flexShrink: 0 }}
                />
              </div>
            ))}
          </div>
        </section>

        {/* Your data */}
        <section>
          <SkeletonBlock
            width={140}
            height={32}
            style={{ marginBottom: "24px" }}
          />
          <div
            style={{ display: "flex", flexDirection: "column", gap: "16px" }}
          >
            {["export", "delete"].map((row) => (
              <div
                key={row}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "16px",
                }}
              >
                <div
                  style={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                  }}
                >
                  <SkeletonBlock width="42%" height={16} />
                  <SkeletonBlock width="68%" height={12} />
                </div>
                <SkeletonBlock
                  width={104}
                  height={44}
                  style={{ border: "2px solid #000000", flexShrink: 0 }}
                />
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
