"use client";

import { useState, useEffect, useRef } from "react";
import Modal from "@/components/shared/Modal";
import PrimaryButton from "@/components/PrimaryButton";
import TextInput from "@/components/TextInput";
import FormErrorText from "@/components/shared/FormErrorText";
import type { ReactNode } from "react";
// integration: antenna
import { antennaEmbedConfig } from "@/integrations/antenna";

interface MediaEmbedModalProps {
  isOpen: boolean;
  onClose: () => void;
  type: MediaEmbedType;
  /** If provided, shows paste-confirm UI instead of URL input */
  prefilledUrl?: string;
  onEmbed: (url: string) => void;
}

// integration: antenna ("antenna")
export type MediaEmbedType = "youtube" | "spotify" | "antenna";

/** One kind of embed's pop-up: its titles, field and check. */
export interface MediaEmbedConfig {
  manualTitle: string;
  confirmTitle: string;
  // Shown in place of the titles above, which stay the dialog's name
  manualHeading?: ReactNode;
  confirmHeading?: ReactNode;
  // The button, when not the usual "Add" (typed) / "Embed" (pasted)
  actionLabel?: string;
  placeholder: string;
  validate: (url: string) => boolean;
  errorMessage: string;
}

const CONFIG: Record<MediaEmbedType, MediaEmbedConfig> = {
  youtube: {
    manualTitle: "Add YouTube video",
    confirmTitle: "Embed this video?",
    placeholder: "https://youtube.com/watch?v=...",
    validate: (url) =>
      /(youtube\.com\/watch|youtu\.be\/|youtube\.com\/shorts\/)/.test(url),
    errorMessage: "Please enter a valid YouTube URL",
  },
  spotify: {
    manualTitle: "Add Spotify track",
    confirmTitle: "Embed this Spotify track?",
    placeholder: "https://open.spotify.com/track/...",
    validate: (url) =>
      /open\.spotify\.com\/(track|album|playlist|episode|show)\//.test(url),
    errorMessage: "Please enter a valid Spotify URL",
  },
  // integration: antenna
  antenna: antennaEmbedConfig,
};

export default function MediaEmbedModal({
  isOpen,
  onClose,
  type,
  prefilledUrl,
  onEmbed,
}: MediaEmbedModalProps) {
  const [url, setUrl] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);
  const urlRef = useRef<HTMLInputElement>(null);
  const config = CONFIG[type];
  const isPasteConfirm = !!prefilledUrl;

  useEffect(() => {
    if (isOpen && !isPasteConfirm) {
      setUrl("");
      setUrlError(null);
      setTimeout(() => urlRef.current?.focus(), 100);
    }
  }, [isOpen, isPasteConfirm]);

  const validate = (value: string): boolean => {
    const normalized = /^https?:\/\//i.test(value) ? value : `https://${value}`;
    return config.validate(normalized);
  };

  const handleEmbed = () => {
    const target = isPasteConfirm ? prefilledUrl! : url.trim();
    if (!target) return;
    if (!isPasteConfirm && !validate(target)) {
      setUrlError(config.errorMessage);
      return;
    }
    let finalUrl = target;
    if (!/^https?:\/\//i.test(finalUrl)) finalUrl = `https://${finalUrl}`;
    onEmbed(finalUrl);
    onClose();
  };

  if (isPasteConfirm) {
    const footer = (
      <PrimaryButton onClick={handleEmbed}>
        {config.actionLabel ?? "Embed"}
      </PrimaryButton>
    );

    return (
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={config.confirmHeading ?? config.confirmTitle}
        ariaLabel={config.confirmTitle}
        size="sm"
        footer={footer}
      >
        {null}
      </Modal>
    );
  }

  const footer = (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "12px",
      }}
    >
      <PrimaryButton onClick={handleEmbed} disabled={!url.trim() || !!urlError}>
        {config.actionLabel ?? "Add"}
      </PrimaryButton>
      {type === "youtube" && (
        <p
          style={{
            fontFamily: "var(--font-dm-sans)",
            fontSize: "12px",
            fontWeight: 300,
            color: "#808080",
            margin: 0,
            textAlign: "center",
          }}
        >
          Shortcut: paste the URL directly in the editor. Works for images too.
        </p>
      )}
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={config.manualHeading ?? config.manualTitle}
      ariaLabel={config.manualTitle}
      size="sm"
      footer={footer}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        <TextInput
          ref={urlRef}
          aria-label="URL"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            if (urlError) setUrlError(null);
          }}
          onBlur={() => {
            if (url.trim() && !validate(url.trim())) {
              setUrlError(config.errorMessage);
            }
          }}
          placeholder={config.placeholder}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              e.stopPropagation();
              handleEmbed();
            }
          }}
          error={urlError ? " " : undefined}
        />
        <FormErrorText message={urlError} />
      </div>
    </Modal>
  );
}
