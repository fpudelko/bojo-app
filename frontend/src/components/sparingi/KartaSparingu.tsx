import type { ReactNode } from 'react';
import Link from 'next/link';
import KolumnaBoiska from '@/components/ui/KolumnaBoiska';
import { dzienTekst, formatTekst, kiedyTekst, kosztTekst, miejsceTekst, poziomTekst, tytulSparingu, type Sparing } from '@/lib/sparingi';

type Dane = Pick<Sparing, 'druzyna' | 'sport' | 'naStrone' | 'data' | 'godzina' | 'kiedy' | 'miejsce' | 'miasto' | 'kosztGrosze' | 'poziom'>;

/** An ad on the "Szukaj" list, in "Moje mecze" and as the form's preview.
 *  Same shape as a match card, without a squad counter: how many people the
 *  other team has is nobody else's business. */
export default function KartaSparingu({ s, href, rywal = null, stopka }: { s: Dane; href?: string; rywal?: string | null; stopka?: ReactNode }) {
  const gora = s.data ? s.godzina : kiedyTekst(s.kiedy);
  const tresc = (
    <>
      <KolumnaBoiska
        sport={s.sport}
        className="-my-3.5 -ml-3.5"
        gora={<span className={`font-display font-extrabold leading-tight tracking-[-0.02em] text-[color:var(--tekst-boiska)] ${s.data ? 'text-[22px]' : 'text-[15px]'}`}>{gora}</span>}
        dol={<span className="mt-1 text-[11px] font-semibold leading-tight text-[color:var(--data-boiska)]">{s.data ? dzienTekst(s.data) : 'do ustalenia'}</span>}
      />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <span className="flex items-center gap-2">
          <span className="rounded-md bg-[#e6f4ec] px-1.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.06em] text-[#061d12]">Sparing</span>
          <span className="whitespace-nowrap font-display text-[15px] font-extrabold">{formatTekst(s.naStrone)}</span>
        </span>
        <h3 className="line-clamp-2 break-words text-[15px] font-semibold leading-snug">{tytulSparingu(s, rywal)}</h3>
        <span className="line-clamp-2 text-[13px] text-slate-400">{miejsceTekst(s)}</span>
        <span className="text-[13px] font-semibold text-slate-200">{poziomTekst(s.poziom)} · {kosztTekst(s)}</span>
        {stopka}
      </div>
    </>
  );
  const klasy = 'flex items-stretch gap-3.5 overflow-hidden rounded-[18px] border border-slate-700 bg-slate-800 p-3.5 text-white';
  return href
    ? <Link href={href} className={`${klasy} transition hover:border-slate-600`} data-karta-sparingu>{tresc}</Link>
    : <div className={klasy} data-karta-sparingu>{tresc}</div>;
}
