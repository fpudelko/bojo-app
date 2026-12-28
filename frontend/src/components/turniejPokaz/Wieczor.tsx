'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { kolejnoscMeczow, policzWieczor, type Wynik } from '@/lib/turniejTrojki';
import { FOKUS } from '@/components/rezerwacje/styl';

const NAZWY = ['Czerwoni', 'Niebiescy', 'Biali'];
const GODZINY = ['19:00', '19:37', '20:14'];
const DALEJ = [{ t: 'Od razu do 1/8 finału', k: 'text-[#7ddba6]' }, { t: 'Do baraży, druga szansa', k: 'text-accent-500' }, { t: 'Odpada z turnieju', k: 'text-[#9dbfab]' }];
const KROK = `inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[#2a5f43] text-xl text-white hover:bg-white/[0.05] ${FOKUS}`;

export default function Wieczor() {
  const [ile, setIle] = useState<2 | 3>(3);
  const [wyniki, setWyniki] = useState<Wynik[]>([[2, 1], [1, 1], [2, 0]]);
  const { tabela, remis } = policzWieczor(ile, wyniki);
  const zmien = (mecz: number, strona: 0 | 1, o: number) => setWyniki((w) => w.map((x, i) => {
    if (i !== mecz) return x;
    const n: Wynik = [x[0], x[1]];
    n[strona] = Math.min(15, Math.max(0, n[strona] + o));
    return n;
  }));
  const przyciski = (mecz: number, strona: 0 | 1, nazwa: string) => (
    <span className="flex flex-col gap-1">
      <button type="button" className={KROK} aria-label={`Dodaj bramkę: ${nazwa}, mecz ${mecz + 1}`} onClick={() => zmien(mecz, strona, 1)}>+</button>
      <button type="button" className={KROK} aria-label={`Odejmij bramkę: ${nazwa}, mecz ${mecz + 1}`} onClick={() => zmien(mecz, strona, -1)}>−</button>
    </span>
  );
  return (
    <div className="mt-7 grid gap-x-14 gap-y-8 md:grid-cols-2">
      <div>
        <div className="mb-4 flex flex-wrap gap-2">
          {([[3, 'Przyszły trzy'], [2, 'Jedna nie przyszła']] as const).map(([n, tekst]) => (
            <button key={n} type="button" aria-pressed={ile === n} onClick={() => setIle(n)} className={clsx('h-11 rounded-xl px-4 text-[15px] font-semibold', FOKUS, ile === n ? 'bg-accent-500 text-[#1a1205]' : 'border border-[#2a5f43] text-white hover:bg-white/[0.05]')}>{tekst}</button>
          ))}
        </div>
        {kolejnoscMeczow(ile, wyniki[0]).map(([a, b], k) => (
          <div key={k} className="border-t border-[#1d4a32] py-3">
            <p className="text-sm text-[#9dbfab]">{ile === 2 ? '19:00, dłuższy mecz 2 × 30 minut' : `${GODZINY[k]}, 2 × 15 minut`}</p>
            <div className="mt-1.5 grid grid-cols-[1fr_auto_auto_auto_1fr] items-center gap-1.5 text-white">
              <span className="min-w-0 truncate text-right">{NAZWY[a]}</span>{przyciski(k, 0, NAZWY[a])}
              <b className="min-w-[3.75rem] text-center text-2xl tabular-nums">{wyniki[k][0]}:{wyniki[k][1]}</b>
              {przyciski(k, 1, NAZWY[b])}<span className="min-w-0 truncate">{NAZWY[b]}</span>
            </div>
          </div>
        ))}
      </div>
      <div aria-live="polite">
        <h3 className="mb-3 text-xl font-bold text-white">Po wieczorze</h3>
        <ol>
          {tabela.map((m, i) => (
            <li key={m.druzyna} className="border-t border-[#1d4a32] py-3.5">
              <span className="flex justify-between gap-3 text-lg text-white"><strong>{i + 1}. {NAZWY[m.druzyna]}</strong><span className="tabular-nums">{m.punkty} pkt</span></span>
              <span className={DALEJ[i].k}>{DALEJ[i].t}</span>
            </li>
          ))}
          {ile === 2 && <li className="border-t border-[#1d4a32] py-3.5 text-[#9dbfab]"><strong className="block text-lg">Biali</strong>Nie przyszli, więc odpadają. Wieczór i tak się odbył.</li>}
        </ol>
        {remis && <p className="border-t border-[#1d4a32] pt-3.5 text-accent-500">Pełny remis: o kolejności decydują karne od razu na boisku.</p>}
      </div>
    </div>
  );
}
