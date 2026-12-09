"use client";

import { useState } from "react";
import Modal from "@/components/shared/Modal";
import FormErrorText from "@/components/shared/FormErrorText";
import PrimaryButton from "@/components/PrimaryButton";
import { toPieceDateInputValue } from "@/lib/riff-utils";

interface EditPieceDateModalProps {
  pieceId: string;
  pieceTitle: string | null;
  currentDate: string | null;
  onClose: () => void;
  onSaved: (newIsoDate: string) => void;
}

const todayLocalDate = () => new Date().toLocaleDateString("en-CA");

export default function EditPieceDateModal({
  pieceId,
  pieceTitle,
  currentDate,
  onClose,
  onSaved,
}: EditPieceDateModalProps) {
  const today = todayLocalDate();
  const initialDate = currentDate ? toPieceDateInputValue(currentDate) : today;
  const maxDate = initialDate > today ? initialDate : today;
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [isFocused, setIsFocused] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    if (!selectedDate || isSaving) return;
    setIsSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/pieces/${pieceId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayDate: selectedDate }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.displayDate) {
        setError(data.error ?? "Failed to update date.");
        return;
      }
      onSaved(data.displayDate);
      onClose();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const footer = (
    <PrimaryButton
      onClick={handleSave}
      loading={isSaving}
      disabled={isSaving || !selectedDate}
      style={{ width: "100%" }}
    >
      Save
    </PrimaryButton>
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Change date written"
      size="sm"
      footer={footer}
    >
      <p
        style={{
          fontFamily: "var(--font-dm-sans)",
          fontSize: "16px",
          fontWeight: 300,
          color: "#000000",
          margin: "0 0 16px 0",
          lineHeight: 1.6,
        }}
      >
        Set when{" "}
        <strong style={{ fontWeight: 700 }}>
          {pieceTitle || "this piece"}
        </strong>{" "}
        was originally written.
      </p>

      <label
        htmlFor="edit-piece-date"
        style={{
          display: "block",
          fontFamily: "var(--font-dm-sans)",
          fontSize: "12px",
          fontWeight: 700,
          color: "#000000",
          marginBottom: "8px",
        }}
      >
        Date written
      </label>

      <input
        id="edit-piece-date"
        type="date"
        value={selectedDate}
        max={maxDate}
        required
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onChange={(e) => {
          const value = e.target.value;
          if (!value) return;
          setSelectedDate(value > maxDate ? maxDate : value);
          if (error) setError(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            handleSave();
          }
        }}
        style={{
          width: "100%",
          boxSizing: "border-box",
          fontFamily: "var(--font-dm-sans)",
          fontSize: "16px",
          fontWeight: 300,
          color: "#000000",
          backgroundColor: "#FFFFFF",
          border: `2px solid ${isFocused ? "#00FF66" : "#000000"}`,
          padding: "12px",
          outline: "none",
          WebkitAppearance: "none",
          appearance: "none",
        }}
      />

      <p
        style={{
          fontFamily: "var(--font-dm-sans)",
          fontSize: "12px",
          fontWeight: 300,
          color: "#808080",
          margin: "8px 0 0 0",
          lineHeight: 1.4,
        }}
      >
        Updates the date on your profile, home feed, and piece page.
      </p>

      <FormErrorText message={error} style={{ marginTop: "12px" }} />
    </Modal>
  );
}
