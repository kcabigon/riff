import type React from "react";
import Image from "next/image";
import Link from "next/link";
import styles from "./home-starters.module.css";

export default function HomeGuideBanner({
  onOpenGuide,
  onDismiss,
}: {
  onOpenGuide?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  onDismiss: () => void;
}) {
  return (
    <div className={styles.guide}>
      <Link
        className={styles.banner}
        href="/home?view=guide"
        onClick={onOpenGuide}
      >
        <Image
          src="/images/about/friendsgiving2023.jpg"
          alt=""
          fill
          sizes="(max-width: 680px) 100vw, 632px"
        />
        <strong>How Riff works</strong>
        <span>
          Writing, riffs, and clubs <span aria-hidden="true">→</span>
        </span>
      </Link>
      <button
        type="button"
        className={styles.bannerDismiss}
        aria-label="Dismiss How Riff works banner"
        onClick={onDismiss}
      >
        ×
      </button>
    </div>
  );
}
