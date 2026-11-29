"use client";

import { useState, useEffect } from "react";
import Modal from "@/components/shared/Modal";
import FormErrorText from "@/components/shared/FormErrorText";
import DestructiveButton from "@/components/DestructiveButton";

interface LeaveClubConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLeft: () => void;
  clubId: string;
  clubName: string;
  userId: string;
}

export default function LeaveClubConfirmModal({
  isOpen,
  onClose,
  onLeft,
  clubId,
  clubName,
  userId,
}: LeaveClubConfirmModalProps) {
  const [isLeaving, setIsLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setError(null);
      setIsLeaving(false);
    }
  }, [isOpen]);

  const handleLeave = async () => {
    setIsLeaving(true);
    setError(null);

    try {
      const res = await fetch(`/api/clubs/${clubId}/members/${userId}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const data = await res.json();
        setError(data.error || "Failed to leave club");
        setIsLeaving(false);
        return;
      }

      onLeft();
    } catch {
      setError("Something went wrong. Please try again.");
      setIsLeaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Leave club?" size="sm">
      <div
        style={{
          backgroundColor: "#FFFFFF",
          border: "2px solid #DC2626",
          padding: "16px",
          marginBottom: "24px",
        }}
      >
        <p
          style={{
            fontFamily: "var(--font-dm-sans)",
            fontSize: "16px",
            fontWeight: 300,
            color: "#DC2626",
            margin: "0 0 4px",
            lineHeight: 1.6,
          }}
        >
          You&apos;ll lose access to {clubName} and its riffs.
        </p>
        <p
          style={{
            fontFamily: "var(--font-dm-sans)",
            fontSize: "16px",
            fontWeight: 300,
            color: "#808080",
            margin: 0,
            lineHeight: 1.6,
          }}
        >
          Nothing is deleted. Pieces in riffs that haven&apos;t been revealed
          yet go back to your drafts.
        </p>
      </div>

      <FormErrorText message={error} style={{ marginBottom: "16px" }} />

      <DestructiveButton
        size="lg"
        onClick={handleLeave}
        disabled={isLeaving}
        style={{ width: "100%" }}
      >
        {isLeaving ? "Leaving..." : "Leave club"}
      </DestructiveButton>
    </Modal>
  );
}
