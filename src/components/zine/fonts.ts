// The cover's font combinations. A cover takes one whole: its parts can't be
// changed. zine.css says how each is set ([data-fonts]). The files in fonts/
// come from Google Fonts, under the licenses in fonts/LICENSES.txt.

import localFont from "next/font/local";
import type { CoverFonts } from "./types";

const poster = localFont({
  src: "./fonts/anton.woff2",
  weight: "400",
  variable: "--font-zine-poster",
  preload: false,
});
const modern = localFont({
  src: "./fonts/syne-800.woff2",
  weight: "800",
  variable: "--font-zine-modern",
  preload: false,
});
const elegant = localFont({
  src: [
    { path: "./fonts/instrument-serif.woff2", weight: "400", style: "normal" },
    {
      path: "./fonts/instrument-serif-italic.woff2",
      weight: "400",
      style: "italic",
    },
  ],
  variable: "--font-zine-elegant",
  preload: false,
});
const typewriter = localFont({
  src: "./fonts/special-elite.woff2",
  weight: "400",
  variable: "--font-zine-typewriter",
  preload: false,
});

/** Makes the fonts available to what's inside. */
export const fontVariables = [poster, modern, elegant, typewriter]
  .map((font) => font.variable)
  .join(" ");

export const COVER_FONTS: { value: CoverFonts; label: string }[] = [
  { value: "classic", label: "Classic" },
  { value: "bold", label: "Bold" },
  { value: "modern", label: "Modern" },
  { value: "elegant", label: "Elegant" },
  { value: "typewriter", label: "Typewriter" },
];
