'use client';

// ZGŁOSZENIA DO DECYZJI (2027-01-01, uwaga organizatora z telefonu): trzy
// przyciski stały w jednym wierszu z nazwą i zostawiały jej miejsce na trzy
// litery („SZi…”), a o tym, kto się zgłasza, nie było ani słowa. Karta mówi
// najpierw KTO (nazwa w całości, kapitan, telefon, skład), potem pyta o decyzję.
// Niebieska, bo czeka na akceptację (AGENTS.md: kolory).
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Phone, X } from 'lucide-react';
import Button from '@/components/ui/Button';
import { getKontakty, type KontaktDruzyny } from '@/lib/turniejDruzyny';
import { formatBlikPhone } from '@/lib/payments';
import { odmienZawodnikow } from '@/lib/turniejEtykiety';
import type { TurniejDruzyna } from '@/types';

/** „1 stycznia, 11:18” w czasie polskim. */
function kiedyZgloszona(iso: string): string {
  return new Date(iso).toLocaleString('pl-PL', {
    day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw',
  });
}

export default function ZgloszeniaDruzyn({ turniejId, druzyny, hrefDruzyny, onDecyzja }: {
  turniejId: string;
  /** Tylko drużyny o statusie `zgloszona`, ze składem. */
  druzyny: readonly TurniejDruzyna[];
  hrefDruzyny: (druzynaId: string) => string;
  onDecyzja: (d: TurniejDruzyna, status: TurniejDruzyna['status']) => Promise<void>;
}) {
  const [kontakty, setKontakty] = useState<ReadonlyMap<string, KontaktDruzyny>>(new Map());
  const [wTrakcie, setWTrakcie] = useState<string | null>(null);

  // Telefon nie przychodzi z listą drużyn (kolumna odebrana grantem, 145):
  // oddaje go tylko funkcja dla organizatora. Bez niej karta działa dalej.
  const klucz = druzyny.map((d) => d.id).join();
  useEffect(() => {
    if (!klucz) return;
    let aktualne = true;
    getKontakty(turniejId)
      .then((k) => { if (aktualne) setKontakty(new Map(k.map((x) => [x.druzynaId, x]))); })
      .catch(() => undefined);
    return () => { aktualne = false; };
  }, [turniejId, klucz]);

  if (druzyny.length === 0) return null;

  const decyzja = async (d: TurniejDruzyna, status: TurniejDruzyna['status']) => {
    setWTrakcie(d.id);
    try { await onDecyzja(d, status); } finally { setWTrakcie(null); }
  };

  return (
    <section id="zgloszenia" className="scroll-mt-32 space-y-3" aria-label="Zgłoszenia do decyzji" data-zgloszenia>
      <h2 className="text-sm font-semibold text-blue-700 dark:text-blue-300">Czekają na Twoją decyzję ({druzyny.length})</h2>
      {druzyny.map((d) => {
        const kontakt = kontakty.get(d.id);
        const zawodnicy = d.zawodnicy ?? [];
        const kapitan = d.kontaktImie ?? zawodnicy.find((z) => z.kapitan)?.imie;
        const zajete = wTrakcie === d.id;
        return (
          <article key={d.id} className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-950/40" data-zgloszenie={d.id}>
            <div>
              <h3 className="break-words font-display text-lg font-bold leading-tight text-ink">{d.nazwa}</h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Zgłoszenie: {kiedyZgloszona(d.createdAt)}</p>
            </div>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1.5 text-sm">
              <dt className="text-slate-500 dark:text-slate-400">Kapitan</dt>
              <dd className="break-words font-medium text-ink">{kapitan ?? 'nie podano'}</dd>
              {kontakt && (<>
                <dt className="text-slate-500 dark:text-slate-400">Telefon</dt>
                <dd className="font-medium text-ink">
                  {kontakt.telefon ? (
                    <a href={`tel:${kontakt.telefon}`} className="-my-2.5 inline-flex min-h-[44px] items-center gap-1.5 text-blue-700 underline underline-offset-4 dark:text-blue-300">
                      <Phone className="h-4 w-4" aria-hidden /> {formatBlikPhone(kontakt.telefon)}
                    </a>
                  ) : 'nie podano'}
                </dd>
              </>)}
              {kontakt?.email && (<>
                <dt className="text-slate-500 dark:text-slate-400">E-mail</dt>
                <dd className="break-all font-medium text-ink">{kontakt.email}</dd>
              </>)}
              <dt className="text-slate-500 dark:text-slate-400">Skład</dt>
              <dd className="break-words text-ink">
                <span className="font-medium">{zawodnicy.length === 0 ? 'jeszcze pusty' : odmienZawodnikow(zawodnicy.length)}</span>
                {zawodnicy.length > 0 && <span className="text-slate-600 dark:text-slate-300">: {zawodnicy.map((z) => z.imie).join(', ')}</span>}
              </dd>
            </dl>
            <Link prefetch={false} href={hrefDruzyny(d.id)} className="inline-flex min-h-[44px] items-center text-sm font-medium text-blue-700 underline underline-offset-4 dark:text-blue-300">
              Zobacz stronę drużyny
            </Link>
            {/* Z tekstem, nie samą ikoną: to decyzja, o której kapitan dostaje
                powiadomienie, a klika się ją w biegu, jedną ręką. */}
            <div className="grid grid-cols-2 gap-2">
              <Button variant="akceptacja" disabled={zajete} onClick={() => void decyzja(d, 'przyjeta')} className="col-span-2 min-h-[48px]">
                <Check className="h-4 w-4" aria-hidden /> Przyjmij
              </Button>
              <Button variant="outline" disabled={zajete} onClick={() => void decyzja(d, 'rezerwa')} className="min-h-[44px]">Na rezerwę</Button>
              <Button variant="outline" disabled={zajete} onClick={() => void decyzja(d, 'odrzucona')} className="min-h-[44px]">
                <X className="h-4 w-4" aria-hidden /> Odrzuć
              </Button>
            </div>
          </article>
        );
      })}
    </section>
  );
}
