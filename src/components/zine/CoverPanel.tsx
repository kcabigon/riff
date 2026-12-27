"use client";

import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PrintedPiece } from "@/components/magazine/book/parts";
import ZineCover, { fitCover, useFontsLoaded, writerNames } from "./ZineCover";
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
  INK_COLORS,
  MATCH_NAME,
  MIN_GRID,
  TEMPLATES,
  TEMPLATE_GROUPS,
  allPhotos,
  anotherBackground,
  backgroundOf,
  contrast,
  edgeColorOf,
  edgeOf,
  gridPhotos,
  inkOf,
  inkOnLight,
  lightOf,
  maxPhotos,
  nameColorOf,
  prints,
  takesOnePhoto,
  takesPhotos,
} from "./covers";
import { SHEET } from "./sheet";
import { shuffled } from "./chance";
import { COVER_FONTS, fontVariables } from "./fonts";
import { useNameArea } from "./photoInk";
import type {
  CoverChoice,
  CoverStyle,
  CoverTab,
  CoverText,
  Selection,
} from "./types";

const TABS: { value: CoverTab; label: string }[] = [
  { value: "design", label: "Design" },
  { value: "photos", label: "Photo" },
  { value: "colors", label: "Colors" },
  { value: "words", label: "Words" },
];
// Under this, type is hard to read on what's behind it (WCAG, for large type)
const READABLE = 3;

// Width of a template's preview; three fit side by side in the panel
const PREVIEW_WIDTH = 94;

const TEXTS: { words: CoverText; label: string; maxLength: number }[] = [
  { words: "name", label: "Name", maxLength: 60 },
  { words: "title", label: "Title", maxLength: 120 },
  { words: "issue", label: "Issue number", maxLength: 40 },
  { words: "date", label: "Date", maxLength: 40 },
];

type PreviewProps = Parameters<typeof ZineCover>[0] & { fontsLoaded: number };

/**
 * Whether two previews look the same. Most changes to a cover leave most of
 * its previews alone, and they're a lot to draw.
 */
function looksSame(before: PreviewProps, after: PreviewProps): boolean {
  const same = <T extends object>(a: T, b: T, skip?: keyof T) =>
    (Object.keys({ ...a, ...b }) as (keyof T)[]).every(
      (key) => key === skip || a[key] === b[key]
    );
  const { cover, photos, ...rest } = before;
  const { cover: nextCover, photos: nextPhotos, ...nextRest } = after;
  return (
    same(rest, nextRest) &&
    // (each draws its own style, not the cover's)
    same(cover, nextCover, "style") &&
    photos.join() === nextPhotos.join()
  );
}

/** A template with this zine's own photos and words, in miniature. */
const Preview = memo(function Preview({ fontsLoaded, ...cover }: PreviewProps) {
  const ref = useRef<HTMLSpanElement>(null);
  // (and again when a font comes in)
  useLayoutEffect(() => {
    if (ref.current) fitCover(ref.current);
  }, [fontsLoaded, cover]);
  const scale = PREVIEW_WIDTH / SHEET.width;
  return (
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
        <ZineCover {...cover} small />
      </span>
    </span>
  );
}, looksSame);

/** Everything about the front cover. */
export default function CoverPanel({
  cover,
  pieces,
  facts,
  coverPhoto,
  coverError,
  banner,
  clicked,
  onChange,
  onOwnPhoto,
}: {
  cover: CoverChoice;
  pieces: PrintedPiece[];
  facts: ZineFacts | null;
  coverPhoto: string | null;
  coverError: string | null;
  banner: string | null;
  // The cover, with what was last clicked on it
  clicked: Extract<Selection, { kind: "cover" }>;
  onChange: (edit: (cover: CoverChoice) => CoverChoice) => void;
  onOwnPhoto: (file: File) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  // The photo of a grid whose crop is being changed
  const [adjusting, setAdjusting] = useState<string | null>(null);

  const [tab, setTab] = useState<CoverTab>(clicked.tab ?? "design");
  const fields = useRef<Partial<Record<CoverText, HTMLElement | null>>>({});
  useEffect(() => {
    if (!clicked.tab) return;
    setTab(clicked.tab);
    if (clicked.src) setAdjusting(clicked.src);
  }, [clicked]);
  // (once the words' own controls are up)
  useEffect(() => {
    if (tab === "words" && clicked.words && clicked.words !== "writers")
      fields.current[clicked.words]?.focus();
  }, [tab, clicked]);

  const set = (change: Partial<CoverChoice>) =>
    onChange((c) => ({ ...c, ...change }));
  const setFocus = (key: string, focus: [number, number]) =>
    onChange((c) => ({ ...c, focus: { ...c.focus, [key]: focus } }));

  const { style } = cover;
  const template = TEMPLATES[style];
  const names = writerNames(pieces);
  const fontsLoaded = useFontsLoaded();
  const inPieces = facts?.photos ?? {};
  const fromPieces = allPhotos(pieces, inPieces);
  const photos = [...new Set([...fromPieces, ...(banner ? [banner] : [])])];
  const photosFor = (value: CoverStyle) =>
    takesPhotos(value)
      ? gridPhotos(cover, value, pieces, inPieces, banner)
      : [];
  const grid = photosFor(style);
  const most = maxPhotos(style);
  const onePhoto = takesOnePhoto(style);
  // What a one-photo template shows before a photo is picked for it
  const firstPhoto = coverPhoto ?? photos[0] ?? null;
  const ppiOf = (src: string) =>
    facts?.soft.find((s) => s.src === src && s.pieceId === null)?.ppi;

  // (one photo can also come from this computer)
  const canUse = (value: CoverStyle) =>
    value === "banner"
      ? !!banner
      : !takesPhotos(value) || photos.length >= MIN_GRID;
  const hasPhotos = !!template.photos;
  const pickStyle = (value: CoverStyle) => {
    set({
      style: value,
      photo: takesOnePhoto(value) && !coverPhoto ? firstPhoto : cover.photo,
    });
    // It can't be drawn without one, so that's next
    if (takesOnePhoto(value) && !firstPhoto) setTab("photos");
  };
  const setInk = (color: string | undefined) =>
    onChange((c) => ({ ...c, inks: { ...c.inks, [c.style]: color } }));
  const edge = edgeOf(cover, style);
  const edgeColor = edgeColorOf(cover);
  const shownTab = tab === "photos" && !hasPhotos ? "design" : tab;

  // ── Whether the name can be read ───────────────────────────────────────
  const poster = style === "poster" ? coverPhoto : null;
  const nameArea = useNameArea(poster, cover.focus[cover.photo ?? ""]);
  const nameColor =
    nameColorOf(cover, "poster") ?? inkOnLight(nameArea?.average ?? 1);
  const lost =
    !!nameArea &&
    [nameArea.darkest, nameArea.lightest].some(
      (light) => contrast(light, lightOf(nameColor)) < READABLE
    );
  const background = backgroundOf(cover, style);
  const togglePhoto = (src: string) => {
    const next = grid.includes(src)
      ? grid.filter((s) => s !== src)
      : [...grid, src];
    if (next.length >= MIN_GRID && next.length <= most) set({ photos: next });
  };
  // The whole cover, or only the photos or colors from their own tabs
  const shuffle = (what: CoverTab) =>
    onChange((c) => {
      const next = { ...c };
      if (what === "design") next.seed = (c.seed ?? 0) + 1;
      if (what !== "colors") {
        // Photos someone picked stay, and change places. With only a few, a
        // shuffle can land where it was, so it goes again.
        const shown = (choice: CoverChoice) =>
          gridPhotos(choice, c.style, pieces, inPieces, banner).join();
        for (let tries = 0; tries < 20; tries++) {
          next.photos = c.photos && shuffled(c.photos, Math.random);
          next.photoSeed = (next.photoSeed ?? 0) + 1;
          if (shown(next) !== shown(c)) break;
        }
      }
      if (what !== "photos") {
        next.colorSeed = (c.colorSeed ?? 0) + 1;
        next.backgrounds = {
          ...c.backgrounds,
          [c.style]: anotherBackground(c, c.style, Math.random),
        };
      }
      return next;
    });
  const faint =
    style === "two-ink" &&
    !!background &&
    contrast(lightOf(background), lightOf(inkOf(cover))) < READABLE;
  const adjusted = adjusting && grid.includes(adjusting) ? adjusting : null;

  return (
    <aside className="zn-panel" aria-label="Cover">
      <h2 className="zn-heading">Cover</h2>

      <div className="zn-tabs" role="tablist" aria-label="Cover controls">
        {TABS.filter(({ value }) => value !== "photos" || hasPhotos).map(
          ({ value, label }) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={value === shownTab}
              onClick={() => setTab(value)}
            >
              {value === "photos" && !onePhoto ? "Photos" : label}
            </button>
          )
        )}
      </div>
      {lost && shownTab !== "words" && (
        <p className="zn-warn">
          The name may be hard to read on this photo. Try another name color,
          move the photo, or use the Shaded design.
        </p>
      )}

      {template.shuffles && shownTab !== "words" && (
        <div>
          <button
            type="button"
            className="zn-button"
            onClick={() => shuffle(shownTab)}
          >
            {shownTab === "design"
              ? "Shuffle everything"
              : `Shuffle the ${shownTab}`}
          </button>
        </div>
      )}

      {shownTab === "design" && (
        <>
          {TEMPLATE_GROUPS.map(({ label, styles }) => ({
            label,
            styles: styles.filter(canUse),
          }))
            .filter(({ styles }) => styles.length > 0)
            .map(({ label, styles }) => (
              <Field key={label} label={label}>
                <div className="zn-templates">
                  {styles.map((value) => (
                    <button
                      key={value}
                      type="button"
                      className="zn-template"
                      aria-pressed={value === style}
                      onClick={() => pickStyle(value)}
                    >
                      <Preview
                        cover={cover}
                        style={value}
                        photo={firstPhoto}
                        photos={photosFor(value)}
                        banner={banner}
                        pieces={pieces}
                        names={names}
                        bannerSize={facts?.bannerSize ?? null}
                        fontsLoaded={fontsLoaded}
                      />
                      {TEMPLATES[value].label}
                    </button>
                  ))}
                </div>
              </Field>
            ))}
          <p className="zn-help">
            Click a photo or any words on the cover to change them.
          </p>
        </>
      )}

      {shownTab === "photos" && onePhoto && (
        <>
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
          {coverPhoto && (
            <>
              <SoftNote ppi={ppiOf(coverPhoto)} />
              <Focus
                src={coverPhoto}
                value={cover.focus[cover.photo ?? ""] ?? [50, 50]}
                onChange={(focus) => setFocus(cover.photo ?? "", focus)}
              />
            </>
          )}
        </>
      )}
      {shownTab === "photos" && !onePhoto && (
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
          {adjusted ? (
            <>
              <SoftNote ppi={ppiOf(adjusted)} />
              <Focus
                src={adjusted}
                value={cover.focus[adjusted] ?? [50, 50]}
                onChange={(focus) => setFocus(adjusted, focus)}
              />
            </>
          ) : (
            <p className="zn-help">
              To move a photo in its frame, click it on the cover.
            </p>
          )}
        </>
      )}

      {shownTab === "colors" && (
        <>
          {template.name && (
            <Colors
              label="Name"
              colors={COVER_COLORS}
              value={nameColorOf(cover, style)}
              onChange={setInk}
              onNone={
                template.name === "auto" ? () => setInk(undefined) : undefined
              }
              noneLabel="Black or white"
            />
          )}
          {background && (
            <Colors
              label={style === "two-ink" ? "Light ink" : "Background"}
              colors={COVER_COLORS}
              noises={template.noises}
              value={background}
              onChange={(value) =>
                onChange((c) => ({
                  ...c,
                  backgrounds: { ...c.backgrounds, [c.style]: value },
                }))
              }
            />
          )}
          {style === "two-ink" && (
            <Colors
              label="Dark ink"
              colors={INK_COLORS}
              value={inkOf(cover)}
              onChange={setInk}
            />
          )}
          {faint && (
            <p className="zn-warn">
              These two colors are close, so the name and photo will be hard to
              make out.
            </p>
          )}
          {template.edge !== null && (
            <Options
              label="Edge"
              value={edge}
              options={[
                { value: "none", label: "None" },
                { value: "spine", label: "Spine strip" },
                { value: "border", label: "Border" },
              ]}
              onChange={(picked) => set({ edge: picked })}
            />
          )}
          {edge !== "none" && (
            <Colors
              label={edge === "spine" ? "Strip color" : "Border color"}
              colors={COVER_COLORS}
              value={edgeColor === MATCH_NAME ? null : edgeColor}
              onChange={(color) => set({ edgeColor: color })}
              onNone={() => set({ edgeColor: MATCH_NAME })}
              noneLabel="Same as the name"
            />
          )}
        </>
      )}

      {shownTab === "words" && (
        <>
          {!template.ownFonts && (
            <Options
              label="Fonts"
              className={`zn-fonts ${fontVariables}`}
              value={cover.fonts ?? "classic"}
              options={COVER_FONTS}
              onChange={(fonts) => set({ fonts })}
            />
          )}
          {template.riffs && (
            <Options
              label="Lettering"
              className={`zn-fonts ${fontVariables}`}
              value={cover.italic ? "riff-italic" : "classic"}
              options={[
                { value: "classic", label: "Upright" },
                { value: "riff-italic", label: "Italic" },
              ]}
              onChange={(fonts) => set({ italic: fonts === "riff-italic" })}
            />
          )}
          {TEXTS.map(({ words, ...text }) => (
            <Text
              key={words}
              {...text}
              value={cover[words]}
              onChange={(value) => set({ [words]: value })}
              help={
                prints(cover, style, words)
                  ? undefined
                  : "Only inside, with this design."
              }
              inputRef={(el) => {
                fields.current[words] = el;
              }}
            />
          ))}
          {prints(cover, style, "writers") && (
            <Options
              label={style === "color" ? "Pieces and writers" : "Writers"}
              value={cover.writers ? "show" : "hide"}
              options={[
                { value: "show", label: "Show" },
                { value: "hide", label: "Hide" },
              ]}
              onChange={(shown) => set({ writers: shown === "show" })}
            />
          )}
        </>
      )}
    </aside>
  );
}
