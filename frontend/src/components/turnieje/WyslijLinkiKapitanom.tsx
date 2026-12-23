'use client';

// OKNO „WYŚLIJ LINKI KAPITANOM” (2026-12-23). Wcześniej linki stały w środku
// zakładki Drużyny, za przyciskiem „Przygotuj linki”, a głównym przyciskiem
// było „Kopiuj wszystkie”: komplet wklejony na wspólną grupę to pierwszy lepszy
// zawodnik przejmujący cudzą drużynę. Teraz głównym ruchem jest „Wyślij” przy
// drużynie, komplet jest niżej, a Bojo pamięta, co już poszło (223).
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { BookOpen, Check, Loader2, QrCode, Send, X } from 'lucide-react';
import Button from '@/components/ui/Button';
import OknoKoduQr from '@/components/turnieje/OknoKoduQr';
import PokazJakToDziala from '@/components/turnieje/PokazJakToDziala';
import { OKNO_LINKOW } from '@/content/asystentTurnieju';
import {
  oznaczLinkiWyslane, przygotujLinkiKapitanow, tekstLinkowKapitanow, tekstLinkuKapitana, type LinkKapitana,
} from '@/lib/turniejDruzyny';
import { ustawStanOrganizatora } from '@/lib/stanOrganizatora';
import { track } from '@/lib/analytics';
import { adresInstrukcji } from '@/lib/instrukcjaTurnieju';
import { kanonicznyOrigin } from '@/lib/powrotPoLogowaniu';
import { useBlokadaPrzewijania } from '@/lib/blokadaPrzewijania';
import { useToast } from '@/lib/toast';
import { WARSTWA } from '@/lib/warstwy';
import type { Turniej } from '@/types';

const dzienKrotko = (iso: string) => new Date(iso).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', timeZone: 'Europe/Warsaw' });

export default function WyslijLinkiKapitanom({ turniej, adres, samo = false, skladySamodzielnie = false, onZamknij, onZmiana }: {
  turniej: Pick<Turniej, 'id' | 'nazwa'>;
  adres: string;
  /** Otworzyło się samo przy wejściu, więc ma drogi „nie teraz” i „nigdy”. */
  samo?: boolean;
  skladySamodzielnie?: boolean;
  onZamknij: () => void;
  /** Coś się zmieniło (wysyłka albo „samodzielnie”): karta liczy się od nowa. */
  onZmiana?: () => void;
}) {
  const { toast } = useToast();
  const [linki, setLinki] = useState<LinkKapitana[] | null>(null);
  const [blad, setBlad] = useState(false);
  const [qr, setQr] = useState<LinkKapitana | null>(null);
  useBlokadaPrzewijania(true);

  const wczytaj = useCallback(() => {
    setBlad(false);
    // Najpierw te, z którymi jest coś do zrobienia. Kolejność ustala się RAZ,
    // przy wczytaniu: wiersz uciekający spod palca po „Wyślij” podstawiał pod
    // drugie dotknięcie inną drużynę.
    przygotujLinkiKapitanow(turniej.id).then(
      (l) => setLinki([...l].sort((a, b) => Number(!a.kod) - Number(!b.kod) || Number(!!a.wyslanyAt) - Number(!!b.wyslanyAt))),
      () => setBlad(true),
    );
  }, [turniej.id]);
  useEffect(() => {
    wczytaj();
    track('turniej_okno_linkow', { turniejId: turniej.id, samo });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wczytaj]);

  useEffect(() => {
    if (qr) return;
    const naKlawisz = (e: KeyboardEvent) => { if (e.key === 'Escape') onZamknij(); };
    window.addEventListener('keydown', naKlawisz);
    return () => window.removeEventListener('keydown', naKlawisz);
  }, [qr, onZamknij]);

  const wyslane = (ids: string[], skad: 'arkusz' | 'kopia' | 'komplet' | 'qr') => {
    const teraz = new Date().toISOString();
    setLinki((l) => l && l.map((x) => (ids.includes(x.druzynaId) ? { ...x, wyslanyAt: teraz } : x)));
    track('turniej_linki_kapitanow', { turniejId: turniej.id, ile: ids.length, skad });
    // Nieudany zapis nie cofa wysyłki, która już poszła: Bojo najwyżej
    // przypomni o tej drużynie jeszcze raz.
    oznaczLinkiWyslane(ids).then(() => onZmiana?.(), () => undefined);
  };

  const wyslij = async (l: LinkKapitana) => {
    const tekst = tekstLinkuKapitana(turniej.nazwa, l, window.location.origin, adres);
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ text: tekst }); wyslane([l.druzynaId], 'arkusz'); return; }
      catch (e) { if (e instanceof Error && e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(tekst); toast(`Link dla ${l.nazwa} skopiowany. Wklej go kapitanowi`); wyslane([l.druzynaId], 'kopia'); }
    catch { toast('Nie udało się skopiować', 'error'); }
  };

  const doWyslania = (linki ?? []).filter((l) => l.kod);
  const skopiujKomplet = async () => {
    try {
      await navigator.clipboard.writeText(tekstLinkowKapitanow(turniej.nazwa, doWyslania, window.location.origin, adres));
      toast('Wszystkie linki skopiowane');
      wyslane(doWyslania.map((l) => l.druzynaId), 'komplet');
    } catch { toast('Nie udało się skopiować', 'error'); }
  };

  const zapisz = async (co: 'odloz' | 'samodzielnie' | 'samodzielnie_cofnij', komunikat: string) => {
    try {
      await ustawStanOrganizatora(turniej.id, co);
      toast(komunikat);
      onZmiana?.();
      if (co !== 'samodzielnie_cofnij') onZamknij();
    } catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się zapisać', 'error'); }
  };

  const przejete = (linki ?? []).length - doWyslania.length;
  const razem = (linki ?? []).length;
  const czeka = doWyslania.filter((l) => l.wyslanyAt).length;

  return (
    <div
      className={`fixed inset-0 flex items-end justify-center bg-black/60 sm:items-center sm:p-4 ${WARSTWA.modal}`}
      onClick={onZamknij} role="dialog" aria-modal="true" aria-label={OKNO_LINKOW.tytul} data-okno-linkow
    >
      <div
        className="relative flex max-h-[88vh] w-full max-w-lg flex-col rounded-t-2xl bg-white dark:bg-slate-800 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 pb-3 pt-5">
          <button type="button" onClick={onZamknij} aria-label="Zamknij" className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700">
            <X className="h-5 w-5" />
          </button>
          <h2 className="pr-9 font-display text-xl font-extrabold text-ink">{OKNO_LINKOW.tytul}</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{OKNO_LINKOW.opis}</p>
          {razem > 0 && (
            <div className="mt-3">
              <p className="text-sm font-semibold text-ink">Przejęte: {przejete} z {razem}{czeka > 0 && <span className="font-normal text-slate-500 dark:text-slate-400">, wysłane i czekają: {czeka}</span>}</p>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
                <div className="h-full rounded-full bg-primary-600 transition-all" style={{ width: `${Math.round((przejete / razem) * 100)}%` }} />
              </div>
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto border-y border-slate-100 px-5 dark:border-slate-700">
          {blad ? (
            <div className="py-8 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-300">Nie udało się przygotować linków.</p>
              <Button size="sm" variant="outline" onClick={wczytaj} className="mt-3">Spróbuj jeszcze raz</Button>
            </div>
          ) : linki === null ? (
            <p className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Przygotowuję linki…</p>
          ) : razem === 0 ? (
            <p className="py-8 text-center text-sm text-slate-600 dark:text-slate-300">Najpierw dodaj drużyny, wtedy każda dostanie swój link.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-700">
              {linki.map((l) => (
                <li key={l.druzynaId} className="flex min-h-[60px] items-center gap-2 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-medium text-ink">{l.nazwa}</span>
                    <span className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                      {!l.kod ? <><Check className="h-3.5 w-3.5 text-primary-600" aria-hidden /> Kapitan: {l.kapitan ?? 'jest'}</>
                        : l.wyslanyAt ? `Wysłany ${dzienKrotko(l.wyslanyAt)}, czeka na kapitana` : 'Bez kapitana'}
                    </span>
                  </span>
                  {l.kod && (
                    <>
                      <button
                        type="button" onClick={() => setQr(l)} aria-label={`Kod QR dla kapitana drużyny ${l.nazwa}`}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                      >
                        <QrCode className="h-5 w-5" aria-hidden />
                      </button>
                      <Button
                        variant={l.wyslanyAt ? 'outline' : 'primary'} onClick={() => wyslij(l)}
                        aria-label={`${l.wyslanyAt ? 'Wyślij ponownie' : 'Wyślij'} link kapitana: ${l.nazwa}`}
                        className="min-h-[44px] shrink-0"
                      >
                        {l.wyslanyAt ? 'Ponów' : <><Send className="h-4 w-4" aria-hidden /> Wyślij</>}
                      </Button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
          {razem > 0 && doWyslania.length === 0 && <p className="pb-4 text-sm text-slate-600 dark:text-slate-300">{OKNO_LINKOW.wszystkie}</p>}
          {doWyslania.length > 0 && (
            <div className="space-y-2 border-t border-slate-100 py-3 dark:border-slate-700">
              <PokazJakToDziala pokaz="kapitan" />
              {doWyslania.length > 1 && (
                <div>
                  <button type="button" onClick={skopiujKomplet} className="min-h-[44px] text-sm font-medium text-primary-600">{OKNO_LINKOW.komplet}</button>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{OKNO_LINKOW.kompletOpis}</p>
                </div>
              )}
              <Link prefetch={false} href={adresInstrukcji(adres)} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-primary-600">
                <BookOpen className="h-4 w-4" aria-hidden /> Instrukcja dla kapitanów
              </Link>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-5 pt-2" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}>
          {skladySamodzielnie ? (
            <Button variant="ghost" onClick={() => zapisz('samodzielnie_cofnij', 'Znów przypomnimy o linkach')} className="min-h-[44px]">{OKNO_LINKOW.samodzielnieCofnij}</Button>
          ) : doWyslania.length > 0 && (
            <>
              {samo && <Button variant="outline" onClick={() => zapisz('odloz', 'Przypomnimy jutro')} className="min-h-[44px]">{OKNO_LINKOW.jutro}</Button>}
              <Button variant="ghost" onClick={() => zapisz('samodzielnie', 'W porządku, nie będziemy przypominać o linkach')} className="min-h-[44px]">{OKNO_LINKOW.samodzielnie}</Button>
            </>
          )}
          <Button variant="ghost" onClick={onZamknij} className="ml-auto min-h-[44px]">Gotowe</Button>
        </div>
      </div>
      {qr?.kod && (
        <div onClick={(e) => e.stopPropagation()}>
          <OknoKoduQr
            turniejId={turniej.id} karta="kapitan"
            tytul={`Kapitan drużyny ${qr.nazwa}`}
            opis="Kapitan skanuje kod aparatem telefonu, loguje się i przejmuje drużynę. Kod działa raz."
            link={`${kanonicznyOrigin(window.location.origin)}/k/${qr.kod}`}
            onZamknij={() => setQr(null)}
          />
        </div>
      )}
    </div>
  );
}
