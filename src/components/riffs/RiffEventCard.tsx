"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import AvatarStack from "@/components/shared/AvatarStack";
import { useProfileNavigation } from "@/hooks/useProfileNavigation";
import { useTapFeedback } from "@/hooks/useTapFeedback";
import {
  getRiffDisplayTitle,
  getSubmittedPieces,
  isPastDeadline,
  isReadyToReveal,
  type RevealRosterUser,
} from "@/lib/riff-utils";
import RiffCTAButton from "@/components/riffs/RiffCTAButton";
import RevealRiffButton, {
  shouldShowReveal,
} from "@/components/riffs/RevealRiffButton";
import CTAButton from "@/components/CTAButton";
import Modal from "@/components/shared/Modal";
import ShareLinkOptions from "@/components/shared/ShareLinkOptions";

interface RiffEventCardProps {
  riff: {
    id: string;
    title: string | null;
    volumeNumber?: number | null;
    status: string;
    deadline?: Date | null;
    participants: Array<{
      user: {
        id: string;
        username: string | null;
        name: string | null;
        avatarUrl: string | null;
      };
    }>;
    pieces: Array<{
      submittedAt: Date | string | null;
      piece: {
        id: string;
        authorId: string;
        title: string;
        wordCount: number;
      };
    }>;
    creator: {
      id: string;
      name: string | null;
      username: string | null;
      avatarUrl: string | null;
    };
  };
  club: {
    id: string | null;
    name: string;
    bannerImage: string | null;
  };
  isClubless?: boolean;
  isJoined: boolean;
  hasDraft: boolean;
  hasSubmitted: boolean;
  hasStandaloneDrafts: boolean;
  currentUserId: string;
  isAdmin: boolean;
  onJoin?: () => void;
  onReveal?: () => void;
  predictedVolumeNumber?: number;
  // Club roster for the early-reveal check; null for clubless riffs
  clubMembers: { user: RevealRosterUser }[] | null;
  // The club's cadence reveals this riff itself — hide the Reveal button
  autoReveals: boolean;
}

export default function RiffEventCard({
  riff,
  club,
  isClubless = false,
  isJoined,
  hasDraft,
  hasSubmitted,
  hasStandaloneDrafts,
  currentUserId,
  isAdmin,
  onReveal,
  predictedVolumeNumber,
  clubMembers,
  autoReveals,
}: RiffEventCardProps) {
  const [isCardHovered, setIsCardHovered] = useState(false);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  // Only ever rendered for ACTIVE (pre-reveal) riffs — a club riff's home
  // while it's being written is the club page, not the standalone one.
  const cardHref =
    !isClubless && club.id ? `/clubs/${club.id}` : `/riffs/${riff.id}`;
  const { isPressed, isPending, triggerPending, pointerHandlers } =
    useTapFeedback({ prefetchHref: cardHref });
  const showPressed = isPressed || isPending;
  const router = useRouter();
  const handleAvatarClick = useProfileNavigation();
  const deadlinePassed = isPastDeadline(riff.deadline ?? null);
  const piecesAllSubmitted = isReadyToReveal(
    riff.participants,
    riff.pieces,
    clubMembers
  );
  const submittedCount = getSubmittedPieces(riff.pieces).length;
  // Club riffs count the whole club — members only become participants once
  // they join, so participants alone reads "1/1" when the host submits first.
  // Max guards a submitter who has since left the club.
  const submittedTotal = clubMembers
    ? Math.max(clubMembers.length, submittedCount)
    : riff.participants.length;
  // Hosts see group progress the whole time — they're accountable for the
  // riff, not just their own piece. Members switch to it once they've
  // submitted, since their own word count stops being the useful number.
  const showSubmittedProgress = isAdmin || hasSubmitted;
  // Clubless riffs have no club name to show in the subtitle slot, so show
  // who's hosting instead — more useful there than a redundant countdown
  // (the date badge above already covers the deadline).
  const hostFirstName = riff.creator.name
    ? riff.creator.name.split(" ")[0]
    : riff.creator.username || "User with no name";
  const hostedByText = `Hosted by ${hostFirstName}`;
  const showInviteCta =
    isClubless &&
    isAdmin &&
    riff.status === "ACTIVE" &&
    riff.participants.length <= 1;

  const handleCardClick = () => {
    triggerPending();
    router.push(cardHref);
  };

  const handleInviteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsInviteModalOpen(true);
  };

  const MAX_AVATARS = 10;
  const overflowCount = Math.max(0, riff.participants.length - MAX_AVATARS);

  const myPiece =
    riff.pieces.find((p) => p.piece.authorId === currentUserId)?.piece ?? null;
  const existingPieceId = myPiece?.id ?? null;

  const handleRevealClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onReveal?.();
  };

  const deadlineDate = riff.deadline ? new Date(riff.deadline) : null;
  const badgeMonth = deadlineDate
    ?.toLocaleDateString("en-US", { month: "short" })
    .toUpperCase();
  const badgeDay = deadlineDate?.getDate();

  const hasBanner = !!club.bannerImage;
  const textColor = hasBanner ? "#FFFFFF" : "#000000";
  const mutedTextColor = hasBanner ? "rgba(255, 255, 255, 0.75)" : "#808080";
  const avatarBorderColor = hasBanner ? "#FFFFFF" : "#000000";

  return (
    <div
      onClick={handleCardClick}
      onMouseEnter={() => setIsCardHovered(true)}
      onMouseLeave={() => setIsCardHovered(false)}
      {...pointerHandlers}
      className="riff-event-card"
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        border: "2px solid #000000",
        cursor: "pointer",
        overflow: "hidden",
        minHeight: "240px",
        backgroundColor: "#FFFFFF",
        boxShadow: showPressed
          ? isCardHovered
            ? "4px 4px 0px 0px #01EFFC"
            : "4px 4px 0px 0px #000000"
          : isCardHovered
            ? "8px 8px 0px 0px #01EFFC"
            : "8px 8px 0px 0px #000000",
        transform: showPressed ? "translate(4px, 4px)" : "translate(0, 0)",
        opacity: isPending ? 0.7 : 1,
        transition:
          "box-shadow 0.08s ease, transform 0.08s ease, opacity 0.12s ease",
      }}
    >
      {/* Background — club banner, or the flat fallback showing through */}
      {club.bannerImage && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage: `url(${club.bannerImage})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            transform: isCardHovered ? "scale(1.05)" : "scale(1)",
            transition: "transform 0.2s ease",
          }}
        />
      )}

      {/* Dark scrim so overlaid content stays legible over the photo */}
      {hasBanner && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: "rgba(0, 0, 0, 0.5)",
          }}
        />
      )}

      {/* Content — overlaid directly on the image */}
      <div
        style={{
          position: "relative",
          zIndex: 1,
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: "16px",
          padding: "20px 24px",
        }}
      >
        {/* Top row — date badge + riff title/club name */}
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: "12px",
            minWidth: 0,
          }}
        >
          {deadlineDate && (
            <div
              style={{
                flexShrink: 0,
                backgroundColor: "#FFFFFF",
                border: "2px solid #000000",
                boxShadow: "2px 2px 0px 0px #000000",
                overflow: "hidden",
              }}
            >
              <div style={{ height: "8px", backgroundColor: "#DC2626" }} />
              <div
                style={{
                  padding: "8px 12px",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  lineHeight: 1,
                }}
              >
                <span
                  style={{
                    fontFamily: "var(--font-dm-sans)",
                    fontSize: "11px",
                    fontWeight: 700,
                    color: "#808080",
                    textTransform: "uppercase",
                    letterSpacing: "0.08em",
                  }}
                >
                  {badgeMonth}
                </span>
                <span
                  style={{
                    fontFamily: "var(--font-dm-serif-text)",
                    fontSize: "22px",
                    fontWeight: 400,
                    color: "#000000",
                  }}
                >
                  {badgeDay}
                </span>
              </div>
            </div>
          )}

          <div
            className="riff-event-card-title-col"
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "4px",
              minWidth: 0,
              marginTop: "-3px",
            }}
          >
            <h3
              style={{
                fontFamily: "var(--font-dm-serif-text)",
                fontSize: "24px",
                fontWeight: 400,
                lineHeight: "normal",
                color: textColor,
                margin: 0,
              }}
            >
              {getRiffDisplayTitle(riff, predictedVolumeNumber)}
            </h3>
            <p
              style={{
                fontFamily: "var(--font-dm-sans)",
                fontSize: "14px",
                fontWeight: 300,
                lineHeight: "normal",
                color: mutedTextColor,
                margin: 0,
              }}
            >
              {isClubless ? hostedByText : club.name}
            </p>
            {!riff.deadline && (
              <p
                style={{
                  fontFamily: "var(--font-dm-sans)",
                  fontSize: "14px",
                  fontWeight: 300,
                  color: mutedTextColor,
                  margin: 0,
                }}
              >
                No deadline
              </p>
            )}
          </div>
        </div>

        {/* Bottom row — joined by (left), progress + CTA (right) */}
        <div
          className="riff-event-card-footer"
          style={{
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: "16px",
          }}
        >
          {riff.participants.length > 0 ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
              }}
            >
              {riff.participants.length <= 5 && (
                <p
                  style={{
                    fontFamily: "var(--font-dm-sans)",
                    fontSize: "14px",
                    fontWeight: 300,
                    lineHeight: "normal",
                    color: textColor,
                    margin: 0,
                  }}
                >
                  Joined by
                </p>
              )}
              <div
                data-no-card-press
                style={{ display: "flex", alignItems: "center" }}
              >
                <AvatarStack
                  users={riff.participants
                    .slice(0, MAX_AVATARS)
                    .map((p) => p.user)}
                  size={32}
                  borderColor={avatarBorderColor}
                  onAvatarClick={handleAvatarClick}
                  style={overflowCount > 0 ? { paddingRight: 0 } : undefined}
                />
                {overflowCount > 0 && (
                  <div
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 64,
                      backgroundColor: "#E6E6E6",
                      border: `2px solid ${avatarBorderColor}`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      marginLeft: "-4px",
                      zIndex: MAX_AVATARS,
                      flexShrink: 0,
                    }}
                  >
                    <span
                      style={{
                        fontFamily: "var(--font-dm-sans)",
                        fontSize: "11px",
                        fontWeight: 700,
                        color: "#000000",
                        lineHeight: 1,
                      }}
                    >
                      +{overflowCount}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div />
          )}

          <div
            className="riff-event-card-right"
            style={{
              flexShrink: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
              gap: "8px",
            }}
          >
            {riff.status !== "REVEALED" && (
              <div
                className="riff-event-card-progress"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-end",
                  gap: "4px",
                }}
              >
                {showSubmittedProgress ? (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "flex-end",
                      gap: "2px",
                    }}
                  >
                    <p
                      style={{
                        fontFamily: "var(--font-dm-sans)",
                        fontSize: "28px",
                        fontWeight: 700,
                        lineHeight: 1,
                        color: textColor,
                        margin: 0,
                      }}
                    >
                      {submittedCount}/{submittedTotal}
                    </p>
                    <p
                      style={{
                        fontFamily: "var(--font-dm-sans)",
                        fontSize: "11px",
                        fontWeight: 700,
                        lineHeight: "normal",
                        color: mutedTextColor,
                        textTransform: "uppercase",
                        letterSpacing: "0.06em",
                        margin: 0,
                      }}
                    >
                      Submitted
                    </p>
                  </div>
                ) : myPiece ? (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "flex-end",
                      gap: "2px",
                    }}
                  >
                    <p
                      style={{
                        fontFamily: "var(--font-dm-sans)",
                        fontSize: "28px",
                        fontWeight: 700,
                        lineHeight: 1,
                        color: textColor,
                        margin: 0,
                      }}
                    >
                      {myPiece.wordCount}
                    </p>
                    <p
                      style={{
                        fontFamily: "var(--font-dm-sans)",
                        fontSize: "11px",
                        fontWeight: 700,
                        lineHeight: "normal",
                        color: mutedTextColor,
                        textTransform: "uppercase",
                        letterSpacing: "0.06em",
                        margin: 0,
                      }}
                    >
                      Words
                    </p>
                  </div>
                ) : (
                  <p
                    style={{
                      fontFamily: "var(--font-dm-sans)",
                      fontSize: "14px",
                      fontWeight: 300,
                      lineHeight: "normal",
                      color: mutedTextColor,
                      margin: 0,
                    }}
                  >
                    Not started
                  </p>
                )}
              </div>
            )}

            <div className="riff-event-card-cta" style={{ flexShrink: 0 }}>
              {shouldShowReveal({
                deadlinePassed,
                isJoined,
                hasSubmitted,
                piecesAllSubmitted,
                isAdmin,
                status: riff.status,
                autoReveals,
              }) ? (
                <RevealRiffButton onClick={handleRevealClick} />
              ) : showInviteCta ? (
                <CTAButton onClick={handleInviteClick}>
                  Invite friends
                </CTAButton>
              ) : riff.status !== "REVEALED" ? (
                <RiffCTAButton
                  riffId={riff.id}
                  hasDraft={hasDraft}
                  hasSubmitted={hasSubmitted}
                  hasStandaloneDrafts={hasStandaloneDrafts}
                  existingPieceId={existingPieceId}
                  stopPropagation
                />
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @media (min-width: 768px) {
          .riff-event-card-progress {
            position: absolute;
            top: 20px;
            right: 24px;
          }
          .riff-event-card-title-col {
            /* Reserves room for the absolutely-positioned progress badge
               above so long titles wrap instead of running under it. */
            padding-right: 120px;
          }
        }
        @media (max-width: 767px) {
          .riff-event-card-footer {
            flex-direction: column !important;
            align-items: stretch !important;
            gap: 20px !important;
          }
          .riff-event-card-right {
            align-items: center !important;
          }
          .riff-event-card-progress {
            display: none !important;
          }
          .riff-event-card-cta {
            width: 100% !important;
          }
          .riff-event-card-cta button {
            width: 100% !important;
          }
        }
      `}</style>

      {isInviteModalOpen && (
        <Modal
          isOpen={isInviteModalOpen}
          onClose={() => setIsInviteModalOpen(false)}
          title="Invite friends"
          size="sm"
        >
          <ShareLinkOptions
            url={`${typeof window !== "undefined" ? window.location.origin : ""}/riffs/${riff.id}/join`}
            shareText="Let's riff!"
          />
        </Modal>
      )}
    </div>
  );
}
