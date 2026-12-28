'use client';

// „Wyniki do zatwierdzenia” (migracja 219, 2026-12-18): wyniki zgłoszone
// przez kapitanów, na górze strony turnieju dla organizatora i prowadzących.
// Tu prowadzi powiadomienie „Wynik do zatwierdzenia”. Zatwierdzenie jednym
// dotknięciem; szczegóły (sety, strzelcy) na stronie meczu. Niebieska, bo
// czeka na decyzję (AGENTS.md: kolory), jak prośby do drużyn.
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { getWynikiDoZatwierdzenia, przyjmijZgloszonyWynik, type WynikZgloszony } from '@/lib/turniejWynikiZgloszone';
import { useToast } from '@/lib/toast';
import type { TurniejMecz } from '@/types';

export default function WynikiDoZatwierdzenia({
  turniejId, mecze, druzynyPoId, hrefMeczu, onZmiana,
}: {
  turniejId: string;
  mecze: readonly TurniejMecz[];
  druzynyPoId: ReadonlyMap<string, string>;
  hrefMeczu: (meczId: string) => string;
  /** Po zatwierdzeniu mecz ma wynik: rodzic odświeża mecze. */
  onZmiana?: () => void;
}) {
  const { toast } = useToast();
  const [lista, setLista] = useState<WynikZgloszony[]>([]);
  const [wTrakcie, setWTrakcie] = useState<string | null>(null);

  const wczytaj = useCallback(async () => {
    setLista(await getWynikiDoZatwierdzenia(turniejId));
  }, [turniejId]);

  useEffect(() => { void wczytaj(); }, [wczytaj]);

  const meczePoId = new Map(mecze.map((m) => [m.id, m]));
  const widoczne = lista.filter((z) => meczePoId.has(z.meczId));
  if (widoczne.length === 0) return null;

  const zatwierdz = async (z: WynikZgloszony, mecz: TurniejMecz) => {
    setWTrakcie(z.id);
    try {
      await przyjmijZgloszonyWynik(z, mecz);
      toast(`Wynik ${z.wynikA}:${z.wynikB} zatwierdzony`);
      await wczytaj();
      onZmiana?.();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zatwierdzić wyniku', 'error');
    } finally {
      setWTrakcie(null);
    }
  };

  return (
    <section className="space-y-2 rounded-2xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-950/40" aria-label="Wyniki do zatwierdzenia">
      <h2 className="text-sm font-semibold text-blue-900 dark:text-blue-200">Wyniki do zatwierdzenia ({widoczne.length})</h2>
      {widoczne.map((z) => {
        const m = meczePoId.get(z.meczId)!;
        const a = (m.druzynaAId && druzynyPoId.get(m.druzynaAId)) || 'Drużyna A';
        const b = (m.druzynaBId && druzynyPoId.get(m.druzynaBId)) || 'Drużyna B';
        const strzelcow = z.strzelcyA.length + z.strzelcyB.length;
        return (
          <div key={z.id} className="flex flex-col gap-3 rounded-xl bg-white p-3 dark:bg-slate-800 sm:flex-row sm:items-center">
            <Link prefetch={false} href={hrefMeczu(z.meczId)} className="min-w-0 sm:flex-1">
              <p className="break-words text-sm font-medium text-ink">
                {a} <span className="font-mono font-bold">{z.wynikA}:{z.wynikB}</span> {b}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                M{m.numer}{strzelcow > 0 ? ` · strzelcy: ${strzelcow}` : ''}{z.sety?.length ? ` · sety ${z.sety.map((x) => `${x.a}:${x.b}`).join(', ')}` : ''} · szczegóły →
              </p>
            </Link>
            <button
              type="button"
              onClick={() => zatwierdz(z, m)}
              disabled={wTrakcie === z.id}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-lg bg-blue-600 px-3 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Check className="h-4 w-4" aria-hidden /> Zatwierdź
            </button>
          </div>
        );
      })}
    </section>
  );
}
