import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import SectionHeading from "@/components/shared/SectionHeading";
import styles from "./home-starters.module.css";

export interface HomeClub {
  id: string;
  name: string;
  bannerImage?: string | null;
  _count?: { members: number };
}

const CLUBS_CAP = 2;

// A club with no banner photo gets a block of one of the bright accents
// (the ones black type reads well on), always the same one for that club.
const CLUB_COLORS = ["#00FF66", "#01EFFC", "#EECF01", "#FF6B35"];
function clubColor(clubId: string): string {
  let hash = 0;
  for (const char of clubId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return CLUB_COLORS[hash % CLUB_COLORS.length];
}

export default function HomeClubs({ clubs }: { clubs: HomeClub[] }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <>
      <div className={styles.sectionHeader}>
        <SectionHeading text="CLUBS" color="#955CB5" width={66} />
        {clubs.length > CLUBS_CAP && (
          <button
            className={styles.viewAll}
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "View less" : "View all"}
          </button>
        )}
      </div>
      <div className={styles.clubLinks}>
        {(expanded ? clubs : clubs.slice(0, CLUBS_CAP)).map((club) => (
          <Link
            key={club.id}
            href={`/clubs/${club.id}`}
            className={club.bannerImage ? styles.hasBanner : undefined}
            style={
              club.bannerImage
                ? undefined
                : { backgroundColor: clubColor(club.id) }
            }
          >
            {club.bannerImage && (
              <Image src={club.bannerImage} alt="" fill sizes="320px" />
            )}
            <strong>{club.name}</strong>
            {club._count && (
              <span>
                {club._count.members}{" "}
                {club._count.members === 1 ? "member" : "members"}
              </span>
            )}
          </Link>
        ))}
      </div>
    </>
  );
}
