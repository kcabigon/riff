"use client";

import { useState, useEffect, useRef } from "react";
import Modal from "@/components/shared/Modal";
import PrimaryButton from "@/components/PrimaryButton";
import TextInput from "@/components/TextInput";
import FormErrorText from "@/components/shared/FormErrorText";
import AntennaMark from "@/components/shared/AntennaMark";
import { ANTENNA_URL, parseAntennaStory } from "@/lib/antenna";
import type { ReactNode } from "react";

interface MediaEmbedModalProps {
  isOpen: boolean;
  onClose: () => void;
  type: MediaEmbedType;
  /** If provided, shows paste-confirm UI instead of URL input */
  prefilledUrl?: string;
  onEmbed: (url: string) => void;
}

export type MediaEmbedType = "youtube" | "spotify" | "antenna";

const CONFIG: Record<
  MediaEmbedType,
  {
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
> = {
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
  antenna: {
    // "Link": the story was made in Antenna and is connected here. "Add" or
    // "Create" is kept for making an Antenna from the piece (the planned
    // export).
    manualTitle: "Link Antenna story",
    confirmTitle: "Link Antenna story",
    // The logo in place of "story", and one title for both: pasting a link
    // reads the same as adding one
    manualHeading: (
      <>
        Link Antenna <AntennaMark />
      </>
    ),
    confirmHeading: (
      <>
        Link Antenna <AntennaMark />
      </>
    ),
    actionLabel: "Link",
    placeholder: `${ANTENNA_URL.replace(/^https?:\/\//, "")}/username/story`,
    // Exactly a story's link: <antenna>/<username>/<slug>, nothing after
    validate: (url) => parseAntennaStory(url) !== null,
    errorMessage: "Please enter the link to an Antenna story",
  },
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
