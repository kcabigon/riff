import { NavBarSkeleton, SkeletonBlock } from "@/components/shared/Skeleton";
import styles from "@/components/home/home-starters.module.css";

export default function HomeLoading() {
  return (
    <div
      role="status"
      aria-label="Loading home feed"
      style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }}
    >
      <NavBarSkeleton showCreate />

      {/* Same shape as the loaded page: one column, or feed + rail from
          1120px (home-starters.module.css). */}
      <div className={styles.home}>
        <div className={styles.main}>
          <div
            className={styles.section}
            style={{
              ["--section-max" as string]: "680px",
              order: 2,
              display: "flex",
              flexDirection: "column",
              gap: "16px",
            }}
          >
            <SkeletonBlock width={112} height={24} />
            <SkeletonBlock width="100%" height={200} />
          </div>

          <div
            className={styles.section}
            style={{
              ["--section-max" as string]: "680px",
              order: 3,
              display: "flex",
              flexDirection: "column",
              gap: "16px",
            }}
          >
            <SkeletonBlock width={96} height={24} />
            <div className="riff-sk-grid-2">
              <SkeletonBlock style={{ aspectRatio: "4 / 5" }} />
              <SkeletonBlock style={{ aspectRatio: "4 / 5" }} />
            </div>
          </div>
        </div>

        <div className={`${styles.rail} ${styles.hiddenUntilWide}`}>
          <div className={styles.section} style={{ order: 1 }}>
            <SkeletonBlock width="100%" height={120} />
          </div>
          <div
            className={styles.section}
            style={{ display: "flex", flexDirection: "column", gap: "16px" }}
          >
            <SkeletonBlock width={78} height={24} />
            <SkeletonBlock width="100%" height={88} />
          </div>
          {/* Activity */}
          <div
            className={styles.section}
            style={{ display: "flex", flexDirection: "column", gap: "16px" }}
          >
            <SkeletonBlock width={84} height={24} />
            <SkeletonBlock width="100%" height={56} />
            <SkeletonBlock width="100%" height={56} />
            <SkeletonBlock width="100%" height={56} />
          </div>
        </div>
      </div>
    </div>
  );
}
