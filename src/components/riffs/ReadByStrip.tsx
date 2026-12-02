"use client";

import Avatar from "@/components/shared/Avatar";
import { useIsMobile } from "@/hooks/useMediaQuery";
import type { RiffContributor } from "@/lib/riff-utils";
import { describeCounts } from "@/lib/reactions";

function ProgressRingAvatar({ member }: { member: RiffContributor }) {
  const firstName = member.user.name?.split(" ")[0] ?? "Someone";
  const reactionCount = member.reactionCount ?? 0;
  const tooltipText =
    member.commentCount === 0 && reactionCount === 0
      ? firstName
      : `${firstName} · ${describeCounts(member.commentCount, reactionCount)}`;
  const progress =
    member.piecesToRead === 0
      ? 1
      : Math.min(member.readCount / member.piecesToRead, 1);
  const deg = progress * 360;

  return (
    <div
      title={tooltipText}
      style={{
        width: "44px",
        height: "44px",
        borderRadius: "50%",
        background:
          progress === 1
            ? "#000000"
            : `conic-gradient(#00FF66 ${deg}deg, #E6E6E6 ${deg}deg)`,
        padding: "2px",
        flexShrink: 0,
      }}
    >
      <Avatar
        user={{ ...member.user, username: null }}
        size={40}
        borderColor="#FFFFFF"
        style={{ pointerEvents: "none" }}
      />
    </div>
  );
}

export default function ReadByStrip({
  members,
  totalPieces,
}: {
  members: RiffContributor[];
  totalPieces: number;
}) {
  const isMobile = useIsMobile();

  if (members.length === 0 || totalPieces === 0) return null;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: isMobile ? "column" : "row",
        alignItems: isMobile ? "flex-start" : "center",
        gap: "12px",
        marginTop: "40px",
      }}
    >
      <p
        style={{
          fontFamily: "var(--font-dm-sans)",
          fontSize: "16px",
          fontWeight: 300,
          color: "#000000",
          margin: 0,
          flexShrink: 0,
        }}
      >
        Read by
      </p>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "4px",
        }}
      >
        {members.map((member) => (
          <ProgressRingAvatar key={member.user.id} member={member} />
        ))}
      </div>
    </div>
  );
}
