'use client';

import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { clsx } from 'clsx';
import Button from '@/components/ui/Button';
import { useToast } from '@/lib/toast';
import type { PanelObiektuDane, ZrodloGrafiku } from '@/lib/rezerwacjeObiektu';
import PrzelacznikiWymagan from './PrzelacznikiWymagan';
import { FOKUS, POLE_BEZ_SZER } from './styl';

export const OPCJE_CZESCI = [[1, 'Całość'], [2, '2 połowy'], [3, '3 części'], [4, '4 części']] as const;

export default function UstawieniaPanelu({ dane, zrodlo, onZapisano }: { dane: PanelObiektuDane; zrodlo: ZrodloGrafiku; onZapisano: () => Promise<void> }) {
  const { toast } = useToast();
  const [boiska, setBoiska] = useState(dane.boiska);
  const [nowe, setNowe] = useState('');
  const zrob = async (f: () => Promise<void>, komunikat: string) => {
    try { await f(); await onZapisano(); toast(komunikat); return true; }
    catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się zapisać', 'error'); return false; }
  };
  const zmien = (id: string, z: Partial<{ nazwa: string; czesci: number }>) => setBoiska((l) => l.map((b) => (b.id === id ? { ...b, ...z } : b)));
  const zapisz = (id: string, z: Partial<{ nazwa: string; czesci: number }> = {}) => {
    const b = { ...boiska.find((x) => x.id === id)!, ...z };
    const stare = dane.boiska.find((x) => x.id === id);
    const nazwa = b.nazwa.trim() || (stare?.nazwa ?? '');
    zmien(id, { ...z, nazwa });
    if (stare && stare.nazwa === nazwa && stare.czesci === b.czesci) return;
    void zrob(() => zrodlo.zmienBoisko(id, { nazwa, czesci: b.czesci }), 'Boisko zapisane');
  };
  // `boiska` is a local copy for typing; courts added or removed come from `dane`.
  const lista = dane.boiska.map((b) => boiska.find((x) => x.id === b.id) ?? b);
  if (lista.length !== boiska.length || lista.some((b, i) => b.id !== boiska[i]?.id)) setBoiska(lista);

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-5xl px-4 py-5 lg:px-8">
        <h1 className="text-[28px] font-bold text-white">Boiska i ustawienia</h1>
        <div className="mt-6 grid gap-10 xl:grid-cols-2 xl:gap-16">
          <section>
            <h2 className="text-lg font-bold text-white">Boiska</h2>
            <p className="mb-4 mt-1 text-[15px] text-[#9dbfab]">Halę dzieloną kotarą można wynajmować w całości albo po części.</p>
            <ul className="space-y-2">
              {lista.map((b) => (
                <li key={b.id} className="flex gap-2">
                  <input aria-label="Nazwa boiska" className={clsx(POLE_BEZ_SZER, 'flex-1')} value={b.nazwa} maxLength={40} onChange={(e) => zmien(b.id, { nazwa: e.target.value })} onBlur={() => zapisz(b.id)} />
                  <select aria-label={`Podział: ${b.nazwa}`} className={clsx(POLE_BEZ_SZER, 'w-32 shrink-0')} value={b.czesci} onChange={(e) => zapisz(b.id, { czesci: Number(e.target.value) })}>
                    {OPCJE_CZESCI.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
                  </select>
                  <button type="button" aria-label={`Usuń: ${b.nazwa}`} onClick={() => void zrob(() => zrodlo.usunBoisko(b.id), 'Boisko usunięte')}
                    className={clsx('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#9dbfab] hover:bg-white/[0.06] hover:text-white', FOKUS)}><Trash2 className="h-[18px] w-[18px]" /></button>
                </li>
              ))}
            </ul>
            <form className="mt-3 flex gap-2" onSubmit={(e) => {
              e.preventDefault();
              if (nowe.trim()) void zrob(() => zrodlo.dodajBoisko(nowe.trim(), 1, dane.boiska.length + 1), 'Boisko dodane. Ustaw mu jeszcze cennik.').then((ok) => { if (ok) setNowe(''); });
            }}>
              <input aria-label="Nazwa nowego boiska" className={clsx(POLE_BEZ_SZER, 'flex-1')} placeholder="np. Boisko 3" value={nowe} maxLength={40} onChange={(e) => setNowe(e.target.value)} />
              <Button type="submit" variant="outline" className="h-11" disabled={!nowe.trim()}><Plus className="h-4 w-4" aria-hidden="true" />Dodaj</Button>
            </form>
          </section>
          <section>
            <h2 className="text-lg font-bold text-white">Czego wymagać od rezerwującego</h2>
            <p className="mb-2 mt-1 text-[15px] text-[#9dbfab]">Zadziała, gdy włączymy rezerwacje przez internet. Rezerwacje z telefonu wpisujesz bez tych wymagań.</p>
            <PrzelacznikiWymagan u={dane.ustawienia} onZmien={(u) => void zrob(() => zrodlo.zapiszUstawienia(u), 'Ustawienia zapisane')} />
            <h2 className="mt-8 text-lg font-bold text-white">Płatność</h2>
            <p className="mt-1 text-[15px] text-[#9dbfab]">Na miejscu, bezpośrednio obiektowi. Płatność online dojdzie później.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
