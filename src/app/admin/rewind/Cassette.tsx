// Separate hubs let the tape wind with scroll position.
export default function Cassette() {
  return (
    <svg viewBox="0 0 720 466" aria-hidden="true" width="100%">
      <defs>
        <linearGradient id="shell" x2=".35" y2="1">
          <stop stopColor="#808080" />
          <stop offset=".11" stopColor="var(--edge)" />
          <stop offset=".45" stopColor="var(--shell)" />
          <stop offset=".9" stopColor="var(--edge)" />
          <stop offset="1" stopColor="var(--shell)" />
        </linearGradient>
        <linearGradient id="silver" x2=".88" y2=".6">
          <stop stopColor="white" />
          <stop offset=".4" stopColor="#808080" />
          <stop offset=".65" stopColor="#E6E6E6" />
          <stop offset="1" stopColor="var(--edge)" />
        </linearGradient>
        <pattern
          id="ridging"
          width="4"
          height="4"
          patternUnits="userSpaceOnUse"
        >
          <path d="M0 1H4" stroke="#000" opacity=".62" />
        </pattern>
        <pattern id="dots" width="5" height="5" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.7" fill="var(--shell)" />
        </pattern>
        <filter id="grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency=".55"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
        <clipPath id="glass">
          <rect x="284" y="171" width="152" height="67" rx="7" />
        </clipPath>
      </defs>
      <rect
        x="4"
        y="12"
        width="712"
        height="449"
        rx="28"
        stroke="var(--steel)"
        strokeWidth="3"
        fill="var(--shell)"
      />
      <rect
        x="4"
        y="4"
        width="712"
        height="447"
        rx="25"
        fill="url(#shell)"
        stroke="url(#silver)"
        strokeWidth="4"
      />
      <rect
        x="14"
        y="13"
        width="692"
        height="427"
        rx="19"
        fill="url(#ridging)"
        stroke="var(--shell)"
        strokeWidth="2"
      />
      <rect
        x="40"
        y="33"
        width="640"
        height="310"
        rx="26"
        stroke="black"
        strokeWidth="9"
        fill="var(--paper)"
      />
      <path d="M41 134H679V281H41Z" fill="var(--red)" />
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={i}
          d={`M41 ${150 + i * 24}H679`}
          stroke="var(--shell)"
          strokeWidth={i * 2 + 2}
        />
      ))}
      <g
        fill="var(--shell)"
        fontFamily="var(--font-dm-sans), sans-serif"
        fontWeight="bold"
      >
        <rect x="64" y="60" width="54" height="54" rx="5" />
        <text x="75" y="101" fontSize="44" fill="var(--paper)">
          A
        </text>
        <path
          d="M137 111H562M137 73H562"
          stroke="var(--steel)"
          strokeWidth="1"
        />
        <text
          x="168"
          y="105"
          fontSize="51"
          transform="rotate(-3 168 105)"
          style={{ fontFamily: "var(--font-over-the-rainbow)" }}
        >
          Riff — 2026
        </text>
        <text x="584" y="104" fontSize="58" letterSpacing="-4">
          90
        </text>
        <text x="70" y="320" fontSize="26" letterSpacing="-1">
          STEREO
        </text>
        <text x="653" y="319" textAnchor="end" fontSize="16">
          TYPE I / NORMAL BIAS
        </text>
      </g>
      <rect
        x="151"
        y="144"
        width="418"
        height="122"
        rx="59"
        fill="url(#shell)"
        stroke="var(--shell)"
        strokeWidth="6"
      />
      <g clipPath="url(#glass)">
        <rect x="284" y="171" width="152" height="67" fill="#9C9C9C" />
        {[216, 504].map((x) => (
          <circle
            key={x}
            cx={x}
            cy="205"
            r={x === 216 ? 122 : 98}
            stroke="black"
            strokeWidth="5"
            fill="var(--edge)"
          />
        ))}
        <path
          d="M297 228H430"
          stroke="#CCCCCC"
          strokeWidth="11"
          strokeDasharray="2 11"
        />
      </g>
      {[216, 504].map((x) => (
        <g key={x} transform={`translate(${x} 205)`}>
          <circle r="49" fill="black" stroke="var(--steel)" strokeWidth="2" />
          <g data-hub="">
            <circle r="35" fill="none" stroke="var(--paper)" strokeWidth="10" />
            {Array.from({ length: 6 }, (_, i) => (
              <rect
                key={i}
                x="-5"
                y="-36"
                width="10"
                height="14"
                fill="var(--paper)"
                transform={`rotate(${i * 60})`}
              />
            ))}
          </g>
        </g>
      ))}
      <path
        d="M111 451L136 370Q138 362 147 362H573Q582 362 584 370L609 451Z"
        fill="url(#shell)"
        stroke="var(--shell)"
        strokeWidth="4"
      />
      <path d="M121 448L146 370H574L599 448Z" fill="url(#dots)" />
      {[192, 266, 454, 528].map((x) => (
        <circle
          key={x}
          cx={x}
          cy={x === 192 || x === 528 ? 421 : 407}
          r="16"
          fill="black"
          stroke="var(--steel)"
          strokeWidth="3"
        />
      ))}
      {[
        [27, 27],
        [693, 27],
        [27, 426],
        [693, 426],
        [360, 385],
      ].map(([x, y]) => (
        <g key={x + y} transform={`translate(${x} ${y}) rotate(${x + y})`}>
          <circle r="12" fill="url(#silver)" stroke="black" strokeWidth="4" />
          <path d="M-7 0H7M0 -7V7" stroke="var(--shell)" strokeWidth="4" />
        </g>
      ))}
      <rect
        x="6"
        y="6"
        width="708"
        height="443"
        rx="24"
        filter="url(#grain)"
        opacity=".24"
        style={{ mixBlendMode: "overlay" }}
      />
    </svg>
  );
}
