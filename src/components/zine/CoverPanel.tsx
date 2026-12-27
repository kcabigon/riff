"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { PrintedPiece } from "@/components/magazine/book/parts";
import ZineCover, { fitCover, writerNames } from "./ZineCover";
import type { ZineFacts } from "./ZinePages";
import {
  Colors,
  Field,
  Focus,
  Options,
  SoftNote,
  Text,
  Thumbs,
} from "./controls";
import {
  COVER_COLORS,
  MIN_GRID,
  NOISE,
  TEMPLATES,
  allPhotos,
  backgroundOf,
  gridPhotos,
  maxPhotos,
  stripOf,
  takesNoise,
  takesOnePhoto,
  takesPhotos,
} from "./covers";
import { SHEET } from "./sheet";
import type { CoverChoice, CoverStyle } from "./types";

// Width of a template's preview; two fit side by side in the panel
const PREVIEW_WIDTH = 144;

/** A template with this zine's own photos and words, in miniature. */
function Preview({
  label,
  picked,
  onPick,
  ...cover
}: {
  label: string;
  picked: boolean;
  onPick: () => void;
} & Parameters<typeof ZineCover>[0]) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (ref.current) fitCover(ref.current);
  });
  const scale = PREVIEW_WIDTH / SHEET.width;
  return (
    <button
      type="button"
      className="zn-template"
      aria-pressed={picked}
      onClick={onPick}
    >
      <span
        ref={ref}
        className="zn-template-page"
        style={{ height: SHEET.height * scale }}
        aria-hidden="true"
      >
        <span
          style={{
            width: SHEET.width,
            height: SHEET.height,
            transform: `scale(${scale})`,
          }}
        >
          <ZineCover {...cover} />
        </span>
      </span>
      {label}
    </button>
  );
}

/** Everything about the front cover. */
export default function CoverPanel({
  cover,
  pieces,
  facts,
  coverPhoto,
  coverError,
  banner,
  onChange,
  onOwnPhoto,
  onBack,
}: {
  cover: CoverChoice;
  pieces: PrintedPiece[];
  facts: ZineFacts | null;
  coverPhoto: string | null;
  coverError: string | null;
  banner: string | null;
  onChange: (edit: (cover: CoverChoice) => CoverChoice) => void;
  onOwnPhoto: (file: File) => void;
  onBack: () => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  // The photo of a grid whose crop is being changed
  const [adjusting, setAdjusting] = useState<string | null>(null);

  const set = (change: Partial<CoverChoice>) =>
    onChange((c) => ({ ...c, ...change }));
  const setFocus = (key: string, focus: [number, number]) =>
    onChange((c) => ({ ...c, focus: { ...c.focus, [key]: focus } }));

  const { style } = cover;
  const inPieces = facts?.photos ?? {};
  const fromPieces = allPhotos(pieces, inPieces);
  const photos = [...new Set([...fromPieces, ...(banner ? [banner] : [])])];
  const photosFor = (template: CoverStyle) =>
    takesPhotos(template)
      ? gridPhotos(cover, template, pieces, inPieces, banner)
      : [];
  const grid = photosFor(style);
  const most = maxPhotos(style);
  const onePhoto = takesOnePhoto(style);
  // What a one-photo template shows before a photo is picked for it
  const firstPhoto = coverPhoto ?? photos[0] ?? null;
  const ppiOf = (src: string) =>
    facts?.soft.find((s) => s.src === src && s.pieceId === null)?.ppi;

  const templates = TEMPLATES.filter(({ layouts: [{ value }] }) =>
    value === "banner"
      ? !!banner
      : takesPhotos(value)
        ? photos.length >= MIN_GRID
        : // (one photo can also come from this computer)
          true
  );
  const template = TEMPLATES.find(({ layouts }) =>
    layouts.some(({ value }) => value === style)
  );
  const pickStyle = (value: CoverStyle) =>
    set({
      style: value,
      photo: takesOnePhoto(value) && !coverPhoto ? firstPhoto : cover.photo,
    });
  const background = backgroundOf(cover, style);
  const togglePhoto = (src: string) => {
    const next = grid.includes(src)
      ? grid.filter((s) => s !== src)
      : [...grid, src];
    if (next.length >= MIN_GRID && next.length <= most) set({ photos: next });
  };
  const adjusted = adjusting && grid.includes(adjusting) ? adjusting : null;

  return (
    <aside className="zn-panel" aria-label="Cover">
      <div>
        <button type="button" className="zn-button" onClick={onBack}>
          ← Whole zine
        </button>
      </div>
      <h2 className="zn-heading">Cover</h2>

      <Field label="Template">
        <div className="zn-templates">
          {templates.map(({ label, layouts }) => {
            // The one picked is shown in its layout
            const picked = label === template?.label;
            const value = picked ? style : layouts[0].value;
            return (
              <Preview
                key={label}
                label={label}
                picked={picked}
                onPick={() => pickStyle(value)}
                cover={cover}
                style={value}
                photo={firstPhoto}
                photos={photosFor(value)}
                banner={banner}
                pieces={pieces}
                names={writerNames(pieces)}
                bannerSize={facts?.bannerSize ?? null}
              />
            );
          })}
        </div>
      </Field>
      {template && template.layouts.length > 1 && (
        <Options
          label="Layout"
          value={style}
          options={template.layouts}
          onChange={pickStyle}
        />
      )}

      {onePhoto && (
        <Field label="Photo">
          <Thumbs
            photos={photos}
            isPicked={(src) => cover.photo === src}
            onPick={(src) => set({ photo: src })}
          />
          <div className="zn-options">
            <button
              type="button"
              aria-pressed={cover.photo === "own"}
              onClick={() => fileInput.current?.click()}
            >
              Use a photo from this computer
            </button>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
            hidden
            aria-label="Cover photo"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) onOwnPhoto(file);
            }}
          />
          {coverError && <p className="zn-warn">{coverError}</p>}
        </Field>
      )}
      {onePhoto && coverPhoto && (
        <>
          <SoftNote ppi={ppiOf(coverPhoto)} />
          <Focus
            src={coverPhoto}
            value={cover.focus[cover.photo ?? ""] ?? [50, 50]}
            onChange={(focus) => setFocus(cover.photo ?? "", focus)}
          />
        </>
      )}

      {takesPhotos(style) && (
        <>
          <Field label="Photos">
            <Thumbs
              photos={photos}
              isPicked={(src) => grid.includes(src)}
              onPick={togglePhoto}
            />
            <p className="zn-help">
              Pick {MIN_GRID} to {most}. They go on the cover in the order you
              pick them.
            </p>
            {cover.photos && (
              <div>
                <button
                  type="button"
                  className="zn-button"
                  onClick={() => set({ photos: null })}
                >
                  Pick for me
                </button>
              </div>
            )}
          </Field>
          <Field label="Move a photo in its frame">
            <Thumbs
              photos={grid}
              isPicked={(src) => src === adjusted}
              onPick={(src) => setAdjusting(src === adjusted ? null : src)}
            />
          </Field>
          {adjusted && (
            <>
              <SoftNote ppi={ppiOf(adjusted)} />
              <Focus
                src={adjusted}
                value={cover.focus[adjusted] ?? [50, 50]}
                onChange={(focus) => setFocus(adjusted, focus)}
              />
            </>
          )}
        </>
      )}

      {style === "banner" && banner && <SoftNote ppi={ppiOf(banner)} />}
      {background && (
        <Colors
          label="Background"
          colors={COVER_COLORS}
          noise={takesNoise(style) ? NOISE : undefined}
          value={background}
          onChange={(value) =>
            onChange((c) => ({
              ...c,
              backgrounds: { ...c.backgrounds, [c.style]: value },
            }))
          }
        />
      )}
      <Colors
        label="Strip by the spine"
        colors={COVER_COLORS}
        value={stripOf(cover, style)}
        onChange={(strip) => set({ strip })}
        onNone={() => set({ strip: null })}
      />

      <Text
        label="Name"
        maxLength={60}
        value={cover.name}
        onChange={(name) => set({ name })}
      />
      <Text
        label="Title"
        maxLength={120}
        value={cover.title}
        onChange={(title) => set({ title })}
      />
      <Text
        label="Issue number"
        maxLength={40}
        value={cover.issue}
        onChange={(issue) => set({ issue })}
      />
      <Text
        label="Date"
        maxLength={40}
        value={cover.date}
        onChange={(date) => set({ date })}
      />
      <Options
        label={
          style === "color" && background !== NOISE
            ? "Pieces and writers"
            : "Writers"
        }
        value={cover.writers ? "show" : "hide"}
        options={[
          { value: "show", label: "Show" },
          { value: "hide", label: "Hide" },
        ]}
        onChange={(shown) => set({ writers: shown === "show" })}
      />
      {(style === "grid" || (style === "banner" && background === NOISE)) && (
        <p className="zn-help">
          This cover prints only the name and issue number. The title still
          appears inside.
        </p>
      )}
    </aside>
  );
}
