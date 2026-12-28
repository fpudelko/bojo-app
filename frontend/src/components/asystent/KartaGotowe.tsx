import { clsx } from 'clsx';

const PRZYCISK = 'mt-3 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-accent-500 px-4 text-[15px] font-bold text-[#1a1205]';

/** What the assistant prepared, waiting for the person to approve it. Without
 *  `onOtworz` it is the example on the opening screen: same look, no action. */
export default function KartaGotowe({ tytul, wiersze, onOtworz }: {
  tytul: string;
  wiersze: (string | null)[];
  onOtworz?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-slate-600 bg-slate-800 p-4" data-karta-meczu={onOtworz ? '' : undefined}>
      <p className="font-display text-lg font-bold text-white">{tytul}</p>
      <ul className="mt-1 space-y-0.5 text-sm text-slate-700">
        {wiersze.filter(Boolean).map((w) => <li key={w}>{w}</li>)}
      </ul>
      {onOtworz
        ? <button type="button" onClick={onOtworz} className={clsx(PRZYCISK, 'transition-colors hover:bg-accent-400')}>Sprawdź i utwórz</button>
        : <span className={clsx(PRZYCISK, 'opacity-60')}>Sprawdź i utwórz</span>}
    </div>
  );
}
