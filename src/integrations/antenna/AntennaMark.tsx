// integration: antenna

/**
 * The Antenna logo (from Antenna's Wordmark.tsx): a TV page with bent rabbit
 * ears and three lines of text ending in a dot, drawn in the text colour
 * with a cyan dot. Sized in em to sit inside a line of text: the TV runs
 * from the capitals' height down to the baseline, so its lines sit level
 * with the words, and the ears reach up above them (sized for DM Serif Text,
 * the modal titles' face).
 */
export default function AntennaMark({ label }: { label?: string }) {
  return (
    <svg
      viewBox="10 -26 120 151"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{
        display: "inline-block",
        width: "1.05em",
        height: "1.32em",
        flexShrink: 0,
        position: "relative",
        top: "0.03em",
        // The ears don't make the line taller
        marginTop: "-0.6em",
        verticalAlign: "baseline",
      }}
    >
      <path d="M58 42 a12 12 0 0 1 24 0 Z" fill="currentColor" stroke="none" />
      <rect x="14" y="42" width="112" height="80" rx="18" strokeWidth="5" />
      <line x1="32" y1="64" x2="108" y2="64" strokeWidth="5" />
      <line x1="32" y1="82" x2="108" y2="82" strokeWidth="5" />
      <line x1="32" y1="100" x2="76" y2="100" strokeWidth="5" />
      <circle cx="87" cy="96.5" r="6" fill="#01EFFC" stroke="none" />
      <line x1="70" y1="38" x2="50.7" y2="24.6" strokeWidth="6" />
      <line x1="50.7" y1="24.6" x2="35.5" y2="14" strokeWidth="4.5" />
      <line x1="35.5" y1="14" x2="24" y2="6" strokeWidth="3" />
      <circle cx="24" cy="6" r="4.5" fill="currentColor" stroke="none" />
      <line x1="70" y1="38" x2="84.3" y2="14.5" strokeWidth="6" />
      <line x1="84.3" y1="14.5" x2="95.5" y2="-4" strokeWidth="4.5" />
      <line x1="95.5" y1="-4" x2="104" y2="-18" strokeWidth="3" />
      <circle cx="104" cy="-18" r="4.5" fill="currentColor" stroke="none" />
    </svg>
  );
}
