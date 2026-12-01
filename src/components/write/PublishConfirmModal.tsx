"use client";

import { useState } from "react";
import PieceConfirmModal from "./PieceConfirmModal";
import PrimaryButton from "@/components/PrimaryButton";
import FormErrorText from "@/components/shared/FormErrorText";
import { toPieceDateInputValue } from "@/lib/riff-utils";
import { formatSubmittedDate } from "@/lib/timeAgo";

interface PublishConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (publishDate: string) => Promise<void>;
  onUpdateDate?: (publishDate: string) => Promise<void>;
  onCoverAction: () => void;
  publishDisabled?: boolean;
  publishedAt?: string | null;
  piece: {
    id: string;
    title: string;
    coverImage: string | null;
  };
}

const dateInputStyle: React.CSSProperties = {
  fontFamily: "var(--font-dm-sans)",
  fontSize: "16px",
  fontWeight: 300,
  color: "#000000",
  backgroundColor: "#FFFFFF",
  border: "2px solid #000000",
  padding: "8px 12px",
  outline: "none",
  WebkitAppearance: "none",
  appearance: "none",
};

const editLinkStyle: React.CSSProperties = {
  fontFamily: "var(--font-dm-sans)",
  fontSize: "12px",
  fontWeight: 300,
  color: "#000000",
  textDecoration: "underline",
  background: "none",
  border: "none",
  padding: 0,
  cursor: "pointer",
};

// YYYY-MM-DD in the viewer's local timezone — matches what a <input type="date"> expects.
const todayLocalDate = () => new Date().toLocaleDateString("en-CA");

export default function PublishConfirmModal({
  publishDisabled = false,
  publishedAt = null,
  onConfirm,
  onUpdateDate,
  ...props
}: PublishConfirmModalProps) {
  // Computed fresh on every render (not seeded once at mount) so a
  // never-touched field always reflects "today" even if this modal has
  // been sitting mounted since before a day boundary.
  const today = todayLocalDate();
  const defaultDate = publishedAt ? toPieceDateInputValue(publishedAt) : today;
  const maxDate = defaultDate > today ? defaultDate : today;
  const [publishDateOverride, setPublishDateOverride] = useState<string | null>(
    null
  );
  const publishDate = publishDateOverride ?? defaultDate;
  const [isEditingDate, setIsEditingDate] = useState(false);
  const [isSavingDate, setIsSavingDate] = useState(false);
  const [dateError, setDateError] = useState<string | null>(null);

  const handleSaveDate = async () => {
    if (!onUpdateDate || isSavingDate) return;
    setIsSavingDate(true);
    setDateError(null);
    try {
      await onUpdateDate(publishDate);
      setIsEditingDate(false);
      setPublishDateOverride(null);
    } catch (err) {
      setDateError(
        err instanceof Error ? err.message : "Failed to update date."
      );
    } finally {
      setIsSavingDate(false);
    }
  };

  const canEditDate = !publishDisabled || Boolean(onUpdateDate);

  return (
    <PieceConfirmModal
      {...props}
      onConfirm={() => onConfirm(publishDate)}
      title="Finish your piece"
      actionLabel="Finish"
      doneLabel="Finished"
      disabled={publishDisabled}
      footerExtra={
        canEditDate && (
          <div style={{ marginTop: "24px", textAlign: "center" }}>
            {isEditingDate ? (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "8px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px",
                  }}
                >
                  <input
                    id="publish-date"
                    aria-label="Finished date"
                    type="date"
                    value={publishDate}
                    max={maxDate}
                    required
                    onChange={(e) => {
                      const value = e.target.value;
                      // Never let the field go empty or land in the future.
                      if (!value) return;
                      setPublishDateOverride(value > maxDate ? maxDate : value);
                      if (dateError) setDateError(null);
                    }}
                    style={dateInputStyle}
                  />
                  {publishDisabled && onUpdateDate && (
                    <PrimaryButton
                      size="sm"
                      onClick={handleSaveDate}
                      loading={isSavingDate}
                      disabled={isSavingDate}
                    >
                      Save
                    </PrimaryButton>
                  )}
                </div>
                <FormErrorText message={dateError} />
              </div>
            ) : (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                }}
              >
                {publishDisabled && publishedAt && (
                  <span
                    style={{
                      fontFamily: "var(--font-dm-sans)",
                      fontSize: "12px",
                      fontWeight: 300,
                      color: "#808080",
                    }}
                  >
                    {formatSubmittedDate(publishedAt)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setIsEditingDate(true)}
                  style={editLinkStyle}
                >
                  {publishDisabled ? "Edit date" : "Written earlier? Edit date"}
                </button>
              </div>
            )}
          </div>
        )
      }
      note={
        <p
          style={{
            fontFamily: "var(--font-dm-sans)",
            fontSize: "12px",
            fontWeight: 300,
            color: "#808080",
            margin: 0,
          }}
        >
          This piece will appear on your profile once finished. You can edit it
          anytime.
        </p>
      }
    />
  );
}
