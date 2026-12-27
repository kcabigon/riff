"use client";

// The controls that the panels beside a zine's pages are made of.

import { useId, type ReactNode, type Ref } from "react";
import Image from "next/image";
import {
  darkNoiseTileStyle,
  noiseTileStyle,
} from "@/components/NoiseBackground";
import TextInput from "@/components/TextInput";
import { ACCENTS } from "@/components/magazine/book/parts";
import { DARK_NOISE } from "./covers";
import { BLURRY_BELOW } from "./sheet";

const ACCENT_NAMES = ["Green", "Blue", "Yellow", "Orange"];

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="zn-field">
      <legend>{label}</legend>
      {children}
    </fieldset>
  );
}

export function Options<T extends string>({
  label,
  options,
  value,
  onChange,
  className = "",
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  // For how the options themselves look
  className?: string;
}) {
  return (
    <Field label={label}>
      <div className={`zn-options ${className}`}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            data-value={option.value}
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </Field>
  );
}

export function Swatches({
  value,
  onChange,
}: {
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <Field label="Color">
      <div className="zn-swatches">
        {ACCENTS.map((color, n) => (
          <button
            key={color}
            type="button"
            aria-label={ACCENT_NAMES[n]}
            aria-pressed={n === value % ACCENTS.length}
            style={{ background: color }}
            onClick={() => onChange(n)}
          />
        ))}
      </div>
    </Field>
  );
}

export function Text({
  label,
  value,
  onChange,
  multiline,
  maxLength,
  help,
  inputRef,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  maxLength: number;
  help?: string;
  inputRef?: Ref<HTMLInputElement>;
}) {
  const id = useId();
  return (
    <div className="zn-field">
      <label htmlFor={id}>{label}</label>
      {multiline ? (
        <TextInput
          id={id}
          multiline
          rows={6}
          maxLength={maxLength}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <TextInput
          id={id}
          ref={inputRef}
          maxLength={maxLength}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {help && <p className="zn-help">{help}</p>}
    </div>
  );
}

/** Click the photo where it should stay in view when it's cropped. */
export function Focus({
  src,
  value,
  onChange,
}: {
  src: string;
  value: [number, number];
  onChange: (value: [number, number]) => void;
}) {
  return (
    <Field label="Keep in view">
      <button
        type="button"
        className="zn-focus"
        aria-label="Choose the part of the photo to keep in view. Arrow keys move it."
        onClick={(event) => {
          // (a press of Enter has no place on the photo)
          if (event.detail === 0) return;
          const box = event.currentTarget.getBoundingClientRect();
          const percent = (at: number, from: number, size: number) =>
            Math.round(Math.min(100, Math.max(0, ((at - from) / size) * 100)));
          onChange([
            percent(event.clientX, box.left, box.width),
            percent(event.clientY, box.top, box.height),
          ]);
        }}
        onKeyDown={(event) => {
          const step = {
            ArrowLeft: [-10, 0],
            ArrowRight: [10, 0],
            ArrowUp: [0, -10],
            ArrowDown: [0, 10],
          }[event.key];
          if (!step) return;
          event.preventDefault();
          const keep = (n: number) => Math.min(100, Math.max(0, n));
          onChange([keep(value[0] + step[0]), keep(value[1] + step[1])]);
        }}
      >
        <Image src={src} alt="" width={312} height={312} unoptimized />
        <i style={{ left: `${value[0]}%`, top: `${value[1]}%` }} />
      </button>
      <p className="zn-help">Click the part of the photo that matters most.</p>
    </Field>
  );
}

export function Thumbs({
  photos,
  isPicked,
  isHidden,
  onPick,
}: {
  photos: string[];
  isPicked: (src: string) => boolean;
  isHidden?: (src: string) => boolean;
  onPick: (src: string) => void;
}) {
  return (
    <div className="zn-thumbs">
      {photos.map((src, n) => (
        <button
          key={src}
          type="button"
          aria-label={`Photo ${n + 1}`}
          aria-pressed={isPicked(src)}
          data-hidden={isHidden?.(src) ?? false}
          onClick={() => onPick(src)}
        >
          <Image
            src={src}
            alt=""
            fill
            unoptimized
            style={{ objectFit: "cover" }}
          />
        </button>
      ))}
    </div>
  );
}

export function SoftNote({ ppi }: { ppi: number | undefined }) {
  if (!ppi) return null;
  return (
    <p className="zn-warn">
      {ppi < BLURRY_BELOW
        ? `This photo is small and will look blurry at this size (${ppi} pixels per inch). Print it smaller.`
        : `This photo may print a little soft at this size (${ppi} pixels per inch; printers like 300).`}
    </p>
  );
}

/** Riff's colors, or any other. */
export function Colors({
  label,
  colors,
  value,
  onChange,
  onNone,
  noneLabel = "None",
  noises = [],
}: {
  label: string;
  colors: { value: string; label: string }[];
  // Null when there's no color
  value: string | null;
  onChange: (value: string) => void;
  // For a color that can be left out
  onNone?: () => void;
  noneLabel?: string;
  // The kinds of Riff's noise that are choices too
  noises?: string[];
}) {
  const id = useId();
  const custom =
    !!value &&
    value.startsWith("#") &&
    !colors.some((color) => color.value === value);
  return (
    <Field label={label}>
      <div className="zn-swatches">
        {colors.map((color) => (
          <button
            key={color.value}
            type="button"
            aria-label={color.label}
            aria-pressed={color.value === value}
            style={{ background: color.value }}
            onClick={() => onChange(color.value)}
          />
        ))}
        {noises.map((noise) => (
          <button
            key={noise}
            type="button"
            aria-label={noise === DARK_NOISE ? "Black noise" : "White noise"}
            aria-pressed={value === noise}
            style={noise === DARK_NOISE ? darkNoiseTileStyle : noiseTileStyle}
            onClick={() => onChange(noise)}
          />
        ))}
      </div>
      <div className="zn-options">
        {onNone && (
          <button type="button" aria-pressed={!value} onClick={onNone}>
            {noneLabel}
          </button>
        )}
        <label htmlFor={id} className="zn-own-color" data-picked={custom}>
          <input
            id={id}
            type="color"
            value={value?.startsWith("#") ? value : "#00FF66"}
            onChange={(event) => onChange(event.target.value.toUpperCase())}
          />
          Your own color
        </label>
      </div>
    </Field>
  );
}
