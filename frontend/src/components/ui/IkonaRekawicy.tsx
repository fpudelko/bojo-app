// One goalkeeper glove drawn as a line icon (owner, 2026-12-08). The 🧤 emoji
// is a PAIR of gloves and every system draws it differently: on Android two
// separate gloves, which looked like two players in one small circle.
export default function IkonaRekawicy({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {/* fingers and palm */}
      <path d="M8 14V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V5.5a1.5 1.5 0 0 1 3 0V14a5 5 0 0 1-5 5h-1a5 5 0 0 1-3.6-1.5" />
      {/* thumb */}
      <path d="M8 14 6 11.5a1.5 1.5 0 0 0-2.4 1.8L7 18" />
      {/* cuff */}
      <path d="M8 21h8" />
    </svg>
  );
}
