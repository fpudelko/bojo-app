/** Faint pitch markings behind a section, as on the direction-A mockups:
 *  touchlines, halfway line, centre circle, both penalty boxes and the arcs
 *  ("D") in front of them. */
export default function LinieBoiska() {
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 400 800" preserveAspectRatio="none" fill="none" stroke="white" strokeOpacity="0.06" strokeWidth="2">
      <rect x="16" y="16" width="368" height="768" vectorEffect="non-scaling-stroke" />
      <line x1="16" y1="400" x2="384" y2="400" vectorEffect="non-scaling-stroke" />
      <ellipse cx="200" cy="400" rx="70" ry="70" vectorEffect="non-scaling-stroke" />
      <rect x="110" y="16" width="180" height="90" vectorEffect="non-scaling-stroke" />
      <path d="M160 106 A50 50 0 0 0 240 106" vectorEffect="non-scaling-stroke" />
      <rect x="110" y="694" width="180" height="90" vectorEffect="non-scaling-stroke" />
      <path d="M160 694 A50 50 0 0 1 240 694" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
