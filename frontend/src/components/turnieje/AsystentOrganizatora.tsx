'use client';

// ASYSTENT ORGANIZATORA (2026-12-23): karta „Następny krok”, pole „Co chcesz
// zrobić?” i okno z linkami kapitanów, które przy 2. i 3. wejściu otwiera się
// samo. Stoi na „Info” i na „Prowadź”, zawsze z tymi samymi danymi. Co jest
// następnym krokiem, liczy `lib/nastepnyKrok.ts`; tutaj są zapisy i nawigacja.
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Check, ChevronDown, Clock } from 'lucide-react';
import Button from '@/components/ui/Button';
import CoChceszZrobic from '@/components/ui/CoChceszZrobic';
import PokazJakToDziala from '@/components/turnieje/PokazJakToDziala';
import WyslijLinkiKapitanom from '@/components/turnieje/WyslijLinkiKapitanom';
import { AKCJE_TURNIEJU, SKROTY_CZYNNOSCI, type CelCzynnosci } from '@/content/akcjeTurnieju';
import { OPISY_KROKOW, type KluczPokazu } from '@/content/asystentTurnieju';
import {
  biezacyKrok, czySamoOtworzycLinki, druzynyBezLinku, krokiOrganizatora, type KluczKroku, type Krok,
} from '@/lib/nastepnyKrok';
import { przejdzWPanelu } from '@/lib/miejsceWPanelu';
import { ustawStanOrganizatora, wejscieOrganizatora, type StanOrganizatora } from '@/lib/stanOrganizatora';
import { getWyslaneLinki } from '@/lib/turniejDruzyny';
import { setStatusTurnieju } from '@/lib/turnieje';
import { useLinkPubliczny } from '@/lib/useLinkPubliczny';
import { udostepnijTurniej } from '@/lib/turniejShare';
import { sciezkaTurnieju } from '@/lib/rodzajTurnieju';
import { adresPlakatu } from '@/lib/plakatTurnieju';
import { adresInstrukcji } from '@/lib/instrukcjaTurnieju';
import { terazWPolsce } from '@/lib/czasPolski';
import { usePotwierdzenie } from '@/lib/usePotwierdzenie';
import { useToast } from '@/lib/toast';
import { track } from '@/lib/analytics';
import type { Turniej, TurniejDruzyna } from '@/types';

const POKAZ_KROKU: Partial<Record<KluczKroku, KluczPokazu>> = { kapitanowie: 'kapitan', sklady: 'zawodnik', start: 'gol' };

export default function AsystentOrganizatora({ turniej, adres, druzyny, liczbaMeczow, onZmiana, onStart }: {
  turniej: Turniej;
  adres: string;
  /** Ze składami (`liczbaZawodnikow`). */
  druzyny: readonly TurniejDruzyna[];
  liczbaMeczow: number;
  onZmiana: () => void | Promise<void>;
  /** „Rozpocznij” z potwierdzeniem; bez tego przycisk prowadzi do „Prowadź”. */
  onStart?: () => void;
}) {
  const router = useRouter();
  const sciezka = usePathname();
  const { toast } = useToast();
  const publiczny = useLinkPubliczny(turniej, adres);
  const { potwierdz, oknoPotwierdzenia } = usePotwierdzenie();
  const [stan, setStan] = useState<StanOrganizatora | null>(null);
  const [wyslane, setWyslane] = useState<Map<string, string> | null>(null);
  const [okno, setOkno] = useState<'samo' | 'reczne' | null>(null);
  const [lista, setLista] = useState(false);
  const [rozwiniety, setRozwiniety] = useState<KluczKroku | null>(null);
  // Zapis stanu odświeża samą kartę: osobno od danych turnieju.
  const odswiez = useCallback(async () => {
    const [s, w] = await Promise.all([
      // Bez migracji 225 albo bez sieci karta działa dalej, tylko bez pamięci.
      wejscieOrganizatora(turniej.id).catch(() => ({ wejscia: 0, linkiOdlozoneDo: null, skladySamodzielnie: false, dzienGotowy: false })),
      getWyslaneLinki(turniej.id).catch(() => new Map<string, string>()),
    ]);
    setStan(s);
    setWyslane(w);
  }, [turniej.id]);
  useEffect(() => { void odswiez(); }, [odswiez]);

  const aktywny = turniej.status === 'zapisy' || turniej.status === 'zamkniete_zapisy';
  const dzis = terazWPolsce().data;

  // OKNO, KTÓRE OTWIERA SIĘ SAMO: raz na wejście, nie przy każdej zmianie zakładki.
  const sprawdzone = useRef(false);
  useEffect(() => {
    if (!stan || !wyslane || !aktywny || sprawdzone.current) return;
    sprawdzone.current = true;
    const klucz = `bojo-linki-kapitanow-${turniej.id}`;
    if (!czySamoOtworzycLinki({
      wejscia: stan.wejscia, odlozoneDo: stan.linkiOdlozoneDo, skladySamodzielnie: stan.skladySamodzielnie,
      bezLinku: druzynyBezLinku({ druzyny, wyslane: new Set(wyslane.keys()) }),
      status: turniej.status, dataStartu: turniej.dataStartu, dzis,
    })) return;
    try {
      if (sessionStorage.getItem(klucz) === String(stan.wejscia)) return;
      sessionStorage.setItem(klucz, String(stan.wejscia));
    } catch { /* prywatne okno: najwyżej pokaże się drugi raz */ }
    if (stan.linkiOdlozoneDo) void ustawStanOrganizatora(turniej.id, 'odloz_koniec').catch(() => undefined);
    setOkno('samo');
  }, [stan, wyslane, aktywny, druzyny, turniej, dzis]);

  const idz = async (cel: CelCzynnosci) => {
    switch (cel.typ) {
      case 'linki': setOkno('reczne'); return;
      case 'udostepnij': {
        const wynik = await udostepnijTurniej({ ...turniej, nazwa: publiczny.nazwa }, publiczny.link);
        if (wynik === 'copied') toast('Link skopiowany. Wklej go na czat albo na grupę');
        return;
      }
      case 'zamknij_zapisy': {
        const w = await potwierdz({
          tytul: 'Zamknąć zapisy?',
          konsekwencje: ['Nowa drużyna już się nie zgłosi', 'Drużyny dopiszesz dalej samodzielnie', 'Zapisy otworzysz ponownie w ustawieniach'],
          potwierdzLabel: 'Zamknij zapisy',
        });
        if (w !== 'tak') return;
        try { await setStatusTurnieju(turniej.id, 'zamkniete_zapisy'); await onZmiana(); toast('Zapisy zamknięte'); }
        catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się zamknąć zapisów', 'error'); }
        return;
      }
      case 'dzien_gotowy':
        try { await ustawStanOrganizatora(turniej.id, 'dzien'); await odswiez(); toast('Dzień turnieju przygotowany'); }
        catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się zapisać', 'error'); }
        return;
      case 'start':
        if (onStart) onStart(); else przejdzWPanelu(router, sciezka, turniej, { tab: 'prowadz' });
        return;
      case 'strona':
        router.push(cel.strona === 'plakat' ? adresPlakatu(adres)
          : cel.strona === 'instrukcja' ? adresInstrukcji(adres)
            : `${sciezkaTurnieju(adres, turniej)}?tab=info`);
        return;
      default: przejdzWPanelu(router, sciezka, turniej, cel);
    }
  };

  const kroki: Krok[] | null = aktywny && stan && wyslane ? krokiOrganizatora({
    turniej, druzyny, liczbaMeczow, dzis,
    wyslane: new Set(wyslane.keys()), skladySamodzielnie: stan.skladySamodzielnie, dzienGotowy: stan.dzienGotowy,
  }) : null;
  const krok = kroki && biezacyKrok(kroki);
  const gotowych = kroki?.filter((k) => k.stan === 'gotowe').length ?? 0;
  const pokaz = krok && POKAZ_KROKU[krok.klucz];

  return (
    <div className="space-y-3">
      {aktywny && !krok && <div className="h-[170px] animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" aria-hidden />}
      {kroki && krok && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-600 dark:bg-slate-800" aria-label="Następny krok" data-nastepny-krok={krok.klucz}>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {krok.stan === 'zrob' ? 'Następny krok' : 'Przygotowania'}
            </p>
            <p className="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">{gotowych} z {kroki.length} gotowe</p>
          </div>
          <div className="mt-1.5 flex gap-1" aria-hidden>
            {kroki.map((k) => (
              <span key={k.klucz} className={`h-1.5 flex-1 rounded-full ${k.stan === 'gotowe' ? 'bg-primary-600' : k.klucz === krok.klucz ? 'bg-slate-400' : 'bg-slate-200 dark:bg-slate-700'}`} />
            ))}
          </div>
          <h2 className="mt-3 font-display text-xl font-extrabold leading-tight text-ink">{krok.tytul}</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{krok.opis}</p>
          {(krok.przycisk || krok.drugi) && (
            <div className="mt-3 space-y-1">
              {krok.przycisk && (
                <Button variant={krok.decyzja ? 'akceptacja' : krok.stan === 'zrob' ? 'accent' : 'outline'} size="lg" onClick={() => void idz(krok.przycisk!.cel)} className="min-h-[48px] w-full">
                  {krok.przycisk.etykieta}
                </Button>
              )}
              {krok.drugi && (
                <Button variant="ghost" onClick={() => void idz(krok.drugi!.cel)} className="min-h-[44px] w-full">{krok.drugi.etykieta}</Button>
              )}
            </div>
          )}
          <div className="mt-1 flex flex-wrap items-start justify-between gap-x-4">
            <button
              type="button" onClick={() => setLista((v) => !v)} aria-expanded={lista}
              className="inline-flex min-h-[44px] items-center gap-1 text-sm font-medium text-slate-600 dark:text-slate-300"
            >
              Wszystkie kroki <ChevronDown className={`h-4 w-4 transition-transform ${lista ? 'rotate-180' : ''}`} aria-hidden />
            </button>
            {pokaz && !lista && <PokazJakToDziala key={pokaz} pokaz={pokaz} />}
          </div>
          {lista && (
            <ol className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-700 dark:border-slate-700">
              {kroki.map((k, i) => (
                <li key={k.klucz}>
                  <button type="button" onClick={() => setRozwiniety((v) => (v === k.klucz ? null : k.klucz))} aria-expanded={rozwiniety === k.klucz} className="flex min-h-[44px] w-full items-center gap-3 py-1.5 text-left" data-krok={k.klucz} data-stan={k.stan}>
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      k.stan === 'gotowe' ? 'bg-primary-600 text-white'
                        : k.klucz === krok.klucz ? 'border-2 border-ink text-ink' : 'border border-slate-300 text-slate-500 dark:border-slate-500 dark:text-slate-300'}`}>
                      {k.stan === 'gotowe' ? <Check className="h-3.5 w-3.5" aria-label="gotowe" /> : k.stan === 'czeka' ? <Clock className="h-3.5 w-3.5" aria-label="czekasz na kapitanów" /> : i + 1}
                    </span>
                    <span className={`min-w-0 flex-1 text-sm ${k.klucz === krok.klucz ? 'font-semibold text-ink' : 'text-slate-600 dark:text-slate-300'}`}>{k.nazwa}</span>
                    {k.skrot && <span className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400">{k.skrot}</span>}
                    <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${rozwiniety === k.klucz ? 'rotate-180' : ''}`} aria-hidden />
                  </button>
                  {/* Dotknięcie kroku tłumaczy, a nie przenosi (właściciel, 2026-12-23):
                      dopiero odnośniki w środku prowadzą na ekran. */}
                  {rozwiniety === k.klucz && (
                    <div className="space-y-2 pb-3 pl-9" data-opis-kroku={k.klucz}>
                      <p className="text-sm text-slate-600 dark:text-slate-300">{OPISY_KROKOW[k.klucz].opis}</p>
                      {(k.stan === 'zrob' || k.stan === 'czeka') && k.opis && (
                        <p className="text-sm font-medium text-ink"><span className="font-semibold">Teraz:</span> {k.opis}</p>
                      )}
                      <div className="flex flex-wrap gap-x-5">
                        {OPISY_KROKOW[k.klucz].odnosniki.map((o) => (
                          <button key={o.etykieta} type="button" onClick={() => void idz(o.cel)} className="inline-flex min-h-[44px] items-center text-sm font-semibold text-primary-700 underline underline-offset-4 dark:text-primary-300">
                            {o.etykieta}
                          </button>
                        ))}
                      </div>
                      {POKAZ_KROKU[k.klucz] && <PokazJakToDziala pokaz={POKAZ_KROKU[k.klucz]!} />}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      <CoChceszZrobic
        czynnosci={AKCJE_TURNIEJU}
        skroty={SKROTY_CZYNNOSCI}
        onWybor={(c) => { track('turniej_co_zrobic', { turniejId: turniej.id, akcja: c.id }); void idz(c.cel); }}
        onBrak={(fraza) => track('turniej_co_zrobic', { turniejId: turniej.id, fraza })}
      />

      {okno && (
        <WyslijLinkiKapitanom
          turniej={turniej} adres={adres} samo={okno === 'samo'} skladySamodzielnie={stan?.skladySamodzielnie}
          onZamknij={() => setOkno(null)}
          onZmiana={() => { void odswiez(); }}
        />
      )}
      {oknoPotwierdzenia}
    </div>
  );
}
