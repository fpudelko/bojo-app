import { LANDING_TABLICA as T } from './content';

/** Sample scoreboard card next to the hero headline (direction A, 2026-12-04).
 *  An illustration like the former phone animation: initials only, no data. */
export default function TablicaHero() {
  return (
    <section
      aria-label={T.etykieta}
      className="flex flex-col gap-4 rounded-[20px] border border-slate-700 bg-slate-800 p-5 shadow-[0_30px_80px_rgba(0,0,0,0.45)] md:p-8"
    >
      <div className="flex justify-between text-xs font-bold uppercase tracking-[0.1em] text-slate-400">
        <span>{T.kiedy}</span><span>{T.sport}</span>
      </div>
      <div className="text-lg font-semibold text-white md:text-xl">{T.miejsce}</div>
      <div className="flex items-center gap-3">
        <span className="flex items-baseline gap-2 font-display tabular-nums">
          <span className="text-[84px] font-extrabold leading-[0.85] tracking-[-0.045em] text-accent-500">{T.ile}</span>
          <span className="text-4xl font-semibold leading-none text-[#4f7a62]">/ {T.z}</span>
        </span>
        <span className="ml-auto rounded-full bg-primary-700 px-3 py-1.5 text-sm font-semibold text-white">{T.plakietka}</span>
      </div>
      <div className="grid grid-cols-10 gap-1.5" aria-hidden="true">
        {Array.from({ length: T.z }, (_, i) =>
          i < T.sklad.length ? (
            <span key={i} className="flex aspect-square items-center justify-center rounded-full bg-primary-700 text-[10px] font-bold text-white">
              {T.sklad[i]}
            </span>
          ) : (
            <span key={i} className="aspect-square rounded-full border-2 border-dashed border-accent-500" />
          ),
        )}
      </div>
      <div className="flex justify-between border-t border-slate-700 pt-4 text-sm text-slate-400">
        <span>{T.rezerwa}</span><span className="font-semibold text-white">{T.cena}</span>
      </div>
    </section>
  );
}
