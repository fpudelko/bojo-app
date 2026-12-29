import { clsx } from 'clsx';

const PRZYCISK = 'flex w-full items-center justify-center bg-accent-500 px-4 font-bold text-[#1a1205]';

/** What the assistant prepared, waiting for the person to approve it. Without
 *  `onUtworz` it is the example on the opening screen: scaled down, no action. */
export default function KartaGotowe({ tytul, wiersze, przycisk, onUtworz, tworze = false, children }: {
  tytul: string;
  wiersze: (string | null)[];
  przycisk: string;
  onUtworz?: () => void;
  tworze?: boolean;
  /** A field still to fill in, above the button. */
  children?: React.ReactNode;
}) {
  const przyklad = !onUtworz;
  return (
    <div
      className={clsx('border border-slate-600 bg-slate-800', przyklad ? 'rounded-xl p-3' : 'rounded-2xl p-4')}
      data-karta-meczu={przyklad ? undefined : ''}
    >
      <p className={clsx('font-display font-bold text-white', przyklad ? 'text-sm' : 'text-lg')}>{tytul}</p>
      <ul className={clsx('mt-1 space-y-0.5 text-slate-700', przyklad ? 'text-xs' : 'text-sm')}>
        {wiersze.filter(Boolean).map((w) => <li key={w}>{w}</li>)}
      </ul>
      {children}
      {przyklad
        ? <span className={clsx(PRZYCISK, 'mt-2 rounded-lg py-2 text-[13px]')}>{przycisk}</span>
        : (
          <>
            <button type="button" onClick={onUtworz} disabled={tworze} className={clsx(PRZYCISK, 'mt-3 min-h-[48px] rounded-xl text-[15px] transition-colors hover:bg-accent-400 disabled:opacity-60')}>
              {tworze ? 'Zapisuję…' : przycisk}
            </button>
            <p className="mt-2 text-xs text-slate-500">Resztę ustawień zmienisz po utworzeniu.</p>
          </>
        )}
    </div>
  );
}
