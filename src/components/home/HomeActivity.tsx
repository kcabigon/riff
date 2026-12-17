import Link from "next/link";
import Avatar from "@/components/shared/Avatar";
import SectionHeading from "@/components/shared/SectionHeading";
import { relativeTime } from "@/lib/timeAgo";
import type { HomeActivityItem } from "@/lib/home-activity";
import styles from "./home-starters.module.css";

function whatHappened(item: HomeActivityItem): string {
  if (item.kind === "piece") return "published";
  const where = item.isYourPiece ? " your piece" : "";
  if (item.count > 1) return `left ${item.count} comments on${where}`;
  return item.kind === "reaction"
    ? `reacted to${where}`
    : `commented on${where}`;
}

export default function HomeActivity({ items }: { items: HomeActivityItem[] }) {
  return (
    <>
      <SectionHeading text="ACTIVITY" color="#FF6B35" width={84} />
      {items.length === 0 ? (
        <p className={styles.activityEmpty}>
          New comments and pieces from your friends show up here.
        </p>
      ) : (
        <div className={styles.activity}>
          {items.map((item) => (
            <Link key={`${item.kind}-${item.id}`} href={item.href}>
              <Avatar user={item.actor} size={32} />
              <div>
                <p>
                  <strong>
                    {item.actor.name?.split(" ")[0] ||
                      item.actor.username ||
                      "Someone"}
                  </strong>{" "}
                  {whatHappened(item)} <em>{item.pieceTitle}</em>
                </p>
                {item.text && <blockquote>{item.text}</blockquote>}
                <small suppressHydrationWarning>{relativeTime(item.at)}</small>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
