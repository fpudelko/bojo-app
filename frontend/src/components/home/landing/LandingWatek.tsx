import { LANDING_WATEK as W } from './content';

/** "Koniec liczenia w wątku.": the group-chat thread next to the same match
 *  as a Bojo card (direction A mockup, 2026-12-04). Side by side only from
 *  lg: at 768 px the headline got a third of the width (owner, 2026-12-21). */
export default function LandingWatek() {
  return (
    <section className="bg-slate-950 py-16 text-white md:py-24">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 lg:grid-cols-2 lg:items-center lg:gap-16 md:px-12">
        <div className="flex flex-col gap-4">
          <h2 className="font-display text-[40px] font-extrabold leading-none tracking-[-0.02em] md:text-[56px]">{W.h2}</h2>
          <p className="text-[17px] leading-relaxed text-slate-200">{W.lead}</p>
        </div>
        <div className="grid grid-cols-2 gap-3 md:gap-5">
          <div className="flex flex-col gap-2">
            <p className="text-xs font-bold uppercase tracking-[0.1em] text-slate-400">{W.przed}</p>
            <div className="flex flex-col gap-2 rounded-[20px] bg-white/5 p-3 opacity-80" aria-hidden="true">
              {W.watek.map(([t, ja], i) => (
                <span key={i} className={`max-w-[90%] rounded-2xl px-3 py-2 text-[13px] leading-snug text-slate-200 ${ja ? 'self-end bg-white/15' : 'self-start bg-white/10'}`}>{t}</span>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-xs font-bold uppercase tracking-[0.1em] text-accent-500">{W.wBojo}</p>
            <div className="flex flex-col gap-3 rounded-[20px] border border-slate-700 bg-slate-800 p-4">
              <div className="flex items-center justify-between gap-1">
                <span className="font-display text-lg font-extrabold">{W.karta.kiedy}</span>
                <span className="inline-flex items-center rounded-full bg-blue-900 px-2.5 py-1 text-xs font-bold text-blue-100">{W.karta.stan}</span>
              </div>
              <span className="flex items-baseline gap-2 font-display tabular-nums">
                <span className="text-[40px] font-extrabold leading-[0.85] tracking-[-0.03em] text-blue-300">10</span>
                <span className="text-xl font-semibold leading-none text-[#4f7a62]">/ 10</span>
              </span>
              {W.karta.gracze.map((n) => (
                <div key={n} className="flex items-center justify-between gap-1 text-[13px]">
                  <span className="truncate">{n}</span><span className="shrink-0 font-semibold text-primary-300">{W.karta.oplacone}</span>
                </div>
              ))}
              <div className="rounded-lg bg-white/5 px-2.5 py-2 text-xs text-slate-200">{W.karta.rezerwa}</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
