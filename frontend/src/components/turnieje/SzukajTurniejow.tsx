'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Trophy } from 'lucide-react';
import { getTurniejePubliczne } from '@/lib/turnieje';
import KartaTurnieju from '@/components/turnieje/KartaTurnieju';
import type { Turniej } from '@/types';

/** Tournaments worth showing to someone browsing "Szukaj": anything still to
 *  play or to sign up for. Finished ones go in a short tail section. */
export function czyTurniejDoPokazania(t: Pick<Turniej, 'status'>): boolean {
  return t.status === 'zapisy' || t.status === 'zamkniete_zapisy' || t.status === 'trwa';
}

/**
 * "Szukaj" → "Turnieje" (owner's decision 2026-12-05). Tournaments bring
 * most of the traffic today, but the bottom bar stays Mecze · Szukaj · ＋ ·
 * Rozmowy · Ekipy: tournaments are found where people browse, next to open
 * matches, instead of getting their own tab. Same cards as `/turnieje`.
 */
export default function SzukajTurniejow() {
  const [lista, setLista] = useState<Turniej[] | null>(null);

  useEffect(() => {
    let aktualne = true;
    getTurniejePubliczne()
      .then((t) => { if (aktualne) setLista(t); })
      .catch(() => { if (aktualne) setLista([]); });
    return () => { aktualne = false; };
  }, []);

  if (lista === null) {
    return <div className="py-16 text-center text-sm text-slate-400">Ładuję turnieje…</div>;
  }

  const trwaja = lista.filter((t) => t.status === 'trwa' || t.status === 'zamkniete_zapisy');
  const zapisy = lista.filter((t) => t.status === 'zapisy');
  const zakonczone = lista.filter((t) => t.status === 'zakonczony').reverse().slice(0, 5);

  const sekcja = (tytul: string, turnieje: Turniej[]) => turnieje.length > 0 && (
    <section className="space-y-3">
      <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-slate-400">{tytul}</h2>
      {turnieje.map((t) => <KartaTurnieju key={t.id} t={t} />)}
    </section>
  );

  return (
    <div className="space-y-6 px-3 pb-8 pt-4">
      {trwaja.length === 0 && zapisy.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-[20px] border border-dashed border-slate-700 px-5 py-10 text-center">
          <Trophy className="h-8 w-8 text-slate-500" aria-hidden />
          <p className="font-semibold text-white">Żaden turniej nie przyjmuje teraz zgłoszeń.</p>
          <Link href="/turnieje/nowe" className="text-sm font-semibold text-primary-300 underline underline-offset-4">
            Zorganizuj własny turniej
          </Link>
        </div>
      )}
      {sekcja('Trwają teraz', trwaja)}
      {sekcja('Zapisy otwarte', zapisy)}
      {sekcja('Ostatnio zakończone', zakonczone)}
      <Link href="/turnieje" className="block text-center text-sm font-semibold text-primary-300 underline underline-offset-4">
        Wszystkie turnieje
      </Link>
    </div>
  );
}
