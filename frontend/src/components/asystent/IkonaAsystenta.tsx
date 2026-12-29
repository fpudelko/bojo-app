/** The assistant's mark: a clipboard with a tick and a spark, "it gets done for
 *  you". Drawn for 20-24 px, so no lines of text on the board. Not used on the
 *  plus in the bottom bar: there a plus says "add" better than anything. */
export default function IkonaAsystenta({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="7" y="2" width="8" height="4" rx="1" />
      <path d="M15 4h2a2 2 0 0 1 2 2v5" />
      <path d="M7 4H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6" />
      <path d="m7.5 12 2 2 4-4" />
      <path d="M18 14.5c.4 2.3 1.2 3.1 3.5 3.5-2.3.4-3.1 1.2-3.5 3.5-.4-2.3-1.2-3.1-3.5-3.5 2.3-.4 3.1-1.2 3.5-3.5Z" />
    </svg>
  );
}
