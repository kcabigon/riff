import Link from "next/link";
import Avatar from "@/components/shared/Avatar";
import SectionHeading from "@/components/shared/SectionHeading";
import { relativeTime } from "@/lib/timeAgo";
import { firstNameOf } from "@/lib/names";
import { isDateOnlyUtc } from "@/lib/riff-utils";
import type { HomeActivityItem } from "@/lib/home-activity";
import styles from "./home-starters.module.css";

function whatHappened(item: HomeActivityItem): string {
  if (item.kind === "piece") return "published";
  const where = item.isYourPiece ? " your piece" : "";
  if (item.comments > 1) return `left ${item.comments} comments on${where}`;
  if (item.comments === 1) return `commented on${where}`;
  if (item.reactions > 1) return `left ${item.reactions} reactions on${where}`;
  return `reacted to${where}`;
}

// A piece's publish date is a calendar day, not a moment (it's saved as noon
// UTC of the day the author chose), so it reads as that day: "Dec 3". Read in
// UTC on both the server and the browser, so the two always agree.
function publishedDay(iso: string): string {
  const date = new Date(iso);
  if (!isDateOnlyUtc(date)) return relativeTime(iso);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
    ...(date.getUTCFullYear() === new Date().getUTCFullYear()
      ? {}
      : { year: "numeric" }),
  });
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
                  <strong>{firstNameOf(item.actor)}</strong>{" "}
                  {whatHappened(item)} <em>{item.pieceTitle}</em>
                </p>
                {item.text && <blockquote>{item.text}</blockquote>}
                <small suppressHydrationWarning>
                  {item.kind === "piece"
                    ? publishedDay(item.at)
                    : relativeTime(item.at)}
                </small>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
