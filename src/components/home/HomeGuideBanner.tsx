import Image from "next/image";
import Link from "next/link";
import { useHomePreference } from "@/hooks/useHomePreference";
import styles from "./home-starters.module.css";

export default function HomeGuideBanner({
  userId,
  initialCollapsed = false,
}: {
  userId: string;
  initialCollapsed?: boolean;
}) {
  const [collapsed, setCollapsed] = useHomePreference(
    userId,
    "hide-banner",
    initialCollapsed
  );
  return (
    <div className={collapsed ? styles.compactGuide : styles.guide}>
      <Link
        className={collapsed ? styles.guideLink : styles.banner}
        href="/home?view=guide"
      >
        {!collapsed && (
          <Image
            src="/images/about/friendsgiving2023.jpg"
            alt=""
            fill
            sizes="(max-width: 680px) 100vw, 632px"
          />
        )}
        <strong>How Riff works</strong>
        {!collapsed && (
          <>
            <span>Writing, riffs, and clubs</span>
            <span className={styles.arrow} aria-hidden="true">
              →
            </span>
          </>
        )}
      </Link>
      <button
        className={styles.bannerToggle}
        aria-expanded={!collapsed}
        onClick={() => setCollapsed(!collapsed)}
      >
        {collapsed ? "Show banner" : "Hide banner"}
      </button>
    </div>
  );
}
