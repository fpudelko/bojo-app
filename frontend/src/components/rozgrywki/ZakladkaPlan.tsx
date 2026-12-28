'use client';

import { useState } from 'react';
import clsx from 'clsx';
import PoleDaty from '@/components/ui/PoleDaty';
import { noweId, zmienStart, type Ustawienia } from '@/lib/rozgrywki';
import { ETYKIETA, POLE } from '@/components/rezerwacje/styl';
import { CICHY, DRUGI, LISTA, Naglowek, PoleLiczby, PoleTekstu, TEKST, type PropsZakladki } from './wspolne';

export default function ZakladkaPlan({ r, zmien, teraz, usun }: PropsZakladki & { usun?: () => void }) {
  const [zadanie, setZadanie] = useState('');
  const { ustawienia: u } = r;
  const ustaw = (z: Partial<Ustawienia>) => zmien((x) => ({ ...x, ustawienia: { ...x.ustawienia, ...z } }));
  const suma = (kto: 'organizator' | 'zrzutka') => r.koszty.filter((k) => k.kto === kto).reduce((s, k) => s + k.kwotaZl, 0);
  const zrzutka = suma('zrzutka');
  return (
    <>
      <Naglowek>Zadania</Naglowek>
      <ul className={LISTA}>
        {[...r.zadania].sort((a, b) => (a.termin || '9').localeCompare(b.termin || '9')).map((z) => {
          const zm = (n: Partial<typeof z>) => zmien((x) => ({ ...x, zadania: x.zadania.map((y) => (y.id === z.id ? { ...y, ...n } : y)) }));
          return (
            <li key={z.id} className="grid grid-cols-[2.75rem_1fr] items-center gap-x-2 py-2 sm:grid-cols-[2.75rem_1fr_14rem]">
              <label className="flex h-11 w-11 shrink-0 items-center justify-center"><input type="checkbox" checked={z.zrobione} onChange={(e) => zm({ zrobione: e.target.checked })} className="h-5 w-5 accent-[#F5A623]" /><span className="sr-only">Zrobione: {z.tekst}</span></label>
              <PoleTekstu etykieta="Zadanie" value={z.tekst} onZmiana={(tekst) => (tekst.trim() ? zm({ tekst }) : zmien((x) => ({ ...x, zadania: x.zadania.filter((y) => y.id !== z.id) })))} className={clsx('!border-transparent !bg-transparent !px-1', z.zrobione && 'text-[#9dbfab] line-through')} />
              <PoleDaty aria-label="Termin zadania" className={clsx('col-start-2 h-9 px-1 text-sm sm:col-start-3 sm:h-11', !z.zrobione && z.termin && z.termin < teraz.data ? 'font-semibold text-red-300' : 'text-[#b3cfbf]')} value={z.termin} onChange={(e) => zm({ termin: e.target.value })} />
            </li>
          );
        })}
      </ul>
      <form className="mt-4 flex gap-3" onSubmit={(e) => { e.preventDefault(); const tekst = zadanie.trim(); if (tekst && zmien((x) => ({ ...x, zadania: [...x.zadania, { id: noweId(), tekst, termin: teraz.data, zrobione: false }] }))) setZadanie(''); }}>
        <input aria-label="Nowe zadanie" placeholder="Nowe zadanie" className={POLE} value={zadanie} onChange={(e) => setZadanie(e.target.value)} />
        <button className={clsx(DRUGI, 'shrink-0')}>Dodaj</button>
      </form>
      <p className={clsx(TEKST, 'mt-2')}>Żeby usunąć zadanie, wyczyść jego treść.</p>

      <Naglowek>Koszty</Naglowek>
      <ul className={LISTA}>
        {r.koszty.map((k) => {
          const zm = (n: Partial<typeof k>) => zmien((x) => ({ ...x, koszty: x.koszty.map((y) => (y.id === k.id ? { ...y, ...n } : y)) }));
          return (
            <li key={k.id} className="grid grid-cols-[1fr_7rem] gap-2 py-3 sm:grid-cols-[1fr_7rem_12rem_auto]">
              <PoleTekstu etykieta="Nazwa kosztu" value={k.nazwa} onZmiana={(nazwa) => zm({ nazwa })} />
              <PoleLiczby etykieta={`Kwota w zł: ${k.nazwa}`} value={k.kwotaZl} onZmiana={(kwotaZl) => zm({ kwotaZl })} />
              <select aria-label="Kto płaci" className={POLE} value={k.kto} onChange={(e) => zm({ kto: e.target.value as typeof k.kto })}><option value="organizator">Płacę ja</option><option value="zrzutka">Zrzutka finalistów</option></select>
              <button className={CICHY} onClick={() => zmien((x) => ({ ...x, koszty: x.koszty.filter((y) => y.id !== k.id) }))}>Usuń</button>
            </li>
          );
        })}
      </ul>
      <button className={clsx(DRUGI, 'mt-4')} onClick={() => zmien((x) => ({ ...x, koszty: [...x.koszty, { id: noweId(), nazwa: 'Nowy koszt', kwotaZl: 0, kto: 'organizator' }] }))}>Dodaj koszt</button>
      <p className="mt-4 text-lg font-semibold text-white">Płacę ja: {suma('organizator')} zł</p>
      <p className={TEKST}>Zrzutka: {zrzutka} zł, czyli {Math.ceil(zrzutka / 4)} zł od każdej z 4 drużyn w dniu finałowym.</p>

      <Naglowek>Ustawienia</Naglowek>
      <div className="grid gap-4 sm:grid-cols-2">
        <label><span className={ETYKIETA}>Liczba drużyn</span><select className={POLE} value={u.liczbaDruzyn} disabled={r.mecze.length > 0} onChange={(e) => ustaw({ liczbaDruzyn: Number(e.target.value) as 16 | 32 })}><option value={32}>32 (8 grup, 64 mecze)</option><option value={16}>16 (4 grupy, 32 mecze)</option></select></label>
        <label><span className={ETYKIETA}>Pierwszy dzień (poniedziałek)</span><PoleDaty className={POLE} value={u.start} onChange={(e) => { const v = e.target.value; if (v) zmien((x) => zmienStart(x, v)); }} /></label>
        <label><span className={ETYKIETA}>Ile dni kapitanowie mają na wybór terminu</span><select className={POLE} value={u.dniNaWybor} onChange={(e) => ustaw({ dniNaWybor: Number(e.target.value) })}>{[3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n}>{n}</option>)}</select></label>
        <label><span className={ETYKIETA}>Najmniej osób w drużynie</span><PoleLiczby etykieta="Najmniej osób" value={u.minOsob} onZmiana={(minOsob) => ustaw({ minOsob })} /></label>
        <label className="sm:col-span-2"><span className={ETYKIETA}>Regulamin i notatki</span><PoleTekstu wiele etykieta="Regulamin i notatki" value={u.zasady} onZmiana={(zasady) => ustaw({ zasady })} /></label>
      </div>
      {usun && <button className="mt-6 inline-flex min-h-[44px] items-center text-sm font-semibold text-red-300 hover:text-red-200" onClick={usun}>Usuń rozgrywki</button>}
    </>
  );
}
