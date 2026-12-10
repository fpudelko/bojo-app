import { LANDING_STATS } from './content';

/** Three numbers in the scoreboard style of the hero (big display digits),
 *  between two thin rules, on the page background. */
export default function LandingStats() {
  const stats = [
    { value: LANDING_STATS.sportsValue, label: LANDING_STATS.sportsLabel },
    { value: LANDING_STATS.timeValue, label: LANDING_STATS.timeLabel },
    { value: LANDING_STATS.priceValue, label: LANDING_STATS.priceLabel },
  ];

  return (
    <section className="bg-slate-950 text-white">
      <div className="mx-auto max-w-6xl px-5 md:px-12">
        <div className="grid grid-cols-3 divide-x divide-white/10 border-y border-white/10 py-6 md:py-10">
          {stats.map((s) => (
            <div key={s.label} className="px-2 text-center">
              <p className="font-display text-[32px] font-extrabold leading-none tracking-[-0.02em] md:text-[56px]">{s.value}</p>
              <p className="mt-2 text-[11px] leading-tight text-slate-400 md:text-sm">{s.label}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
