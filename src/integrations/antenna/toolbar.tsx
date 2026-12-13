// integration: antenna

import type { ToolbarButtonConfig } from "@/components/write/toolbar/toolbarButtons";
import { ANTENNA_ENABLED } from "./config";

/**
 * The write page's toolbar button: opens the "Add Antenna" pop-up (the
 * write page's onOpenAntennaModal). None when Antenna is turned off.
 */
const antennaToolbarButton: ToolbarButtonConfig = {
  key: "antenna",
  title: "Antenna",
  isActive: () => false,
  action: (_editor, _fileInputRef, callbacks) => {
    callbacks?.onOpenAntennaModal?.();
  },
  // The Antenna mark: a TV page with bent rabbit ears (Antenna's
  // Wordmark.tsx), drawn solid like the other toolbar icons: a filled
  // screen with its lines knocked out, and no dot (too small to read here)
  icon: (active) => {
    const color = active ? "#fff" : "#000";
    const knockout = active ? "#000" : "#fff";
    return (
      <svg
        width="16"
        height="22"
        // Room under the TV, so its bottom lines up with the image icon's
        // and the headings' baseline
        viewBox="10 -26 120 166"
        fill="none"
        stroke={color}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M58 42 a12 12 0 0 1 24 0 Z" fill={color} stroke="none" />
        <rect
          x="14"
          y="42"
          width="112"
          height="80"
          rx="18"
          fill={color}
          stroke="none"
        />
        <g stroke={knockout} strokeWidth="10">
          <line x1="34" y1="64" x2="106" y2="64" />
          <line x1="34" y1="82" x2="106" y2="82" />
          <line x1="34" y1="100" x2="76" y2="100" />
        </g>
        <line x1="70" y1="38" x2="50.7" y2="24.6" strokeWidth="10" />
        <line x1="50.7" y1="24.6" x2="35.5" y2="14" strokeWidth="8" />
        <line x1="35.5" y1="14" x2="24" y2="6" strokeWidth="6" />
        <circle cx="24" cy="6" r="7" fill={color} stroke="none" />
        <line x1="70" y1="38" x2="84.3" y2="14.5" strokeWidth="10" />
        <line x1="84.3" y1="14.5" x2="95.5" y2="-4" strokeWidth="8" />
        <line x1="95.5" y1="-4" x2="104" y2="-18" strokeWidth="6" />
        <circle cx="104" cy="-18" r="7" fill={color} stroke="none" />
      </svg>
    );
  },
};

export const antennaToolbarButtons: ToolbarButtonConfig[] = ANTENNA_ENABLED
  ? [antennaToolbarButton]
  : [];
