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
        {/* Your info — matches ProfileSection exact field order & sizes */}
        <section>
          <SkeletonBlock
            width={160}
            height={38}
            style={{ marginBottom: "24px" }}
          />
          <div
            style={{ display: "flex", flexDirection: "column", gap: "20px" }}
          >
            {/* Photo (label + 72px round avatar + Edit text link) */}
            <div
              style={{ display: "flex", flexDirection: "column", gap: "8px" }}
            >
              <SkeletonBlock width={36} height={16} />
              <div
                style={{ display: "flex", alignItems: "center", gap: "16px" }}
              >
                <SkeletonBlock
                  width={72}
                  height={72}
                  round
                  style={{ border: "2px solid #000000", flexShrink: 0 }}
                />
                <SkeletonBlock width={28} height={14} />
              </div>
            </div>

            {/* Email (read-only disabled input) */}
            <div
              style={{ display: "flex", flexDirection: "column", gap: "8px" }}
            >
              <SkeletonBlock width={36} height={16} />
              <SkeletonBlock
                width="100%"
                height={48}
                style={{ border: "2px solid #9C9C9C" }}
              />
            </div>

            {/* First name / Last name side-by-side flex row (gap 16px) */}
            <div style={{ display: "flex", gap: "16px" }}>
              <div
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                <SkeletonBlock width={64} height={16} />
                <SkeletonBlock
                  width="100%"
                  height={48}
                  style={{ border: "2px solid #000000" }}
                />
              </div>
              <div
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                <SkeletonBlock width={64} height={16} />
                <SkeletonBlock
                  width="100%"
                  height={48}
                  style={{ border: "2px solid #000000" }}
                />
              </div>
            </div>

            {/* Profile bio */}
            <div
              style={{ display: "flex", flexDirection: "column", gap: "8px" }}
            >
              <SkeletonBlock width={64} height={16} />
              <SkeletonBlock
                width="100%"
                height={96}
                style={{ border: "2px solid #000000" }}
              />
            </div>

            {/* Save changes PrimaryButton (45px height) */}
            <SkeletonBlock
              width="100%"
              height={45}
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
            height={38}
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
                    gap: "6px",
                  }}
                >
                  <SkeletonBlock width="45%" height={20} />
                  <SkeletonBlock width="75%" height={14} />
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
            height={38}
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
                    gap: "6px",
                  }}
                >
                  <SkeletonBlock width="42%" height={20} />
                  <SkeletonBlock width="68%" height={14} />
                </div>
                <SkeletonBlock
                  width={104}
                  height={48}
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
