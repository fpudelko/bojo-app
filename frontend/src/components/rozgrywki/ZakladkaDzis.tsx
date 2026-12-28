'use client';

import clsx from 'clsx';
import { ChevronRight } from 'lucide-react';
import { biezaceOkno, kalendarz, krotkaData, policz, potwierdzone, sprawyNaDzis } from '@/lib/rozgrywki';
import type { Zakladka } from './PanelRozgrywek';
import { LISTA, Naglowek, TEKST, type PropsZakladki } from './wspolne';

export default function ZakladkaDzis({ r, teraz, idz }: PropsZakladki & { idz: (z: Zakladka, meczId?: string) => void }) {
  const sprawy = sprawyNaDzis(r, teraz);
  const { mecze } = policz(r);
  const okno = biezaceOkno(r.ustawienia, teraz.data);
  const liczby: [string, string][] = [
    [`${potwierdzone(r).length} / ${r.ustawienia.liczbaDruzyn}`, 'drużyn potwierdzonych'],
    [String(r.obiekty.filter((o) => o.status === 'tak').length), 'obiektów na „tak”'],
    [`${mecze.filter((m) => m.rozstrzygniety).length} / ${mecze.length || r.ustawienia.liczbaDruzyn * 2}`, 'meczów rozstrzygniętych'],
  ];
  return (
    <>
      <dl className="grid grid-cols-3 gap-3">
        {liczby.map(([n, opis]) => <div key={opis} className="flex flex-col-reverse justify-end"><dt className={TEKST}>{opis}</dt><dd className="font-display text-2xl font-bold tabular-nums text-white sm:text-3xl">{n}</dd></div>)}
      </dl>
      <Naglowek obok={sprawy.length > 0 ? `${sprawy.filter((s) => s.pilne).length} pilnych` : undefined}>Do zrobienia</Naglowek>
      {sprawy.length === 0 ? <p className={TEKST}>Na dziś nic.</p> : (
        <ul className={LISTA}>
          {sprawy.map((s) => (
            <li key={s.klucz}><button onClick={() => idz(s.gdzie, s.meczId)} className="flex min-h-[48px] w-full items-center gap-3 px-1 py-2.5 text-left hover:bg-white/[0.03]">
              <span className={clsx('min-w-0 flex-1 text-[15px]', s.pilne ? 'font-semibold text-white' : 'text-[#b3cfbf]')}>{s.tekst}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#9dbfab]" aria-hidden="true" />
            </button></li>
          ))}
        </ul>
      )}
      <Naglowek>Kalendarz</Naglowek>
      <ul className={LISTA}>
        {kalendarz(r.ustawienia).map((o) => (
          <li key={o.od} className={clsx('flex flex-wrap justify-between gap-x-4 px-1 py-3 text-[15px]', o.od === okno?.od && teraz.data >= o.od ? 'font-semibold text-white' : 'text-[#b3cfbf]')}>
            <span>{o.nazwa}</span><span className="tabular-nums">{o.od === o.do ? krotkaData(o.od) : `${krotkaData(o.od)} do ${krotkaData(o.do)}`}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
