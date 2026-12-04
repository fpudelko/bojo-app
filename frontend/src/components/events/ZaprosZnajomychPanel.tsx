'use client';

import { useAdres } from '@/lib/useAdres';
import { useState } from 'react';
import { Check, Copy, Loader2, Radar, Share2, Users } from 'lucide-react';
import { eventUrl, shareEvent, textDoKopiowania, type StanUdostepnienia } from '@/lib/eventShare';
import type { EventItem } from '@/types';

/**
 * Zaproszenie znajomych do meczu: udostępnienie systemowe + kopiowanie linku.
 *
 * DWA PRZYCISKI, NIE JEDEN. Samo „Udostępnij" otwiera systemowe okno wyboru
 * aplikacji, którego część ludzi po prostu zamyka — a wtedy zostają z niczym.
 * „Kopiuj" daje link do ręki i działa wszędzie, także tam, gdzie
 * `navigator.share` nie istnieje.
 *
 * JEDEN ADRES DLA CAŁEJ APLIKACJI. Panel udostępniał kiedyś własny link
 * (`/d/{kod}`), inny niż przycisk „Udostępnij" w pasku górnym — ten sam mecz,
 * dwa adresy, dwa przyciski o tej samej nazwie na jednej stronie. Dziś oba
 * wołają `shareEvent` z adresem kanonicznym; dlaczego kanoniczny, a nie
 * krótszy — patrz komentarz przy `eventUrl` w `lib/eventShare.ts`.
 *
 * WSPÓLNY KOMPONENT, bo to samo pytanie („kogo jeszcze wziąć?") pada w dwóch
 * miejscach: w widoku meczu i przy najbliższym meczu ekipy. Tam stał wcześniej
 * pojedynczy przycisk „Udostępnij mecz" — ta sama sprawa załatwiona o połowę
 * gorzej, bez kopiowania linku.
 *
 * `stan` (opcjonalny) dokłada do wiadomości liczbę wolnych miejsc i — gdy da
 * się to uczciwie powiedzieć — zdanie o zapisie bez konta (`lib/eventShare.ts`,
 * ustalenie `S-5`). Bez niego panel zachowuje się dokładnie jak dotąd; wołający
 * bez dostępu do składu (np. lista) po prostu go nie podaje.
 *
 * `onZaprosZGrupy` (opcjonalny) dokłada trzeci przycisk — imienne zaproszenie
 * z listy członków ekipy. Wcześniej to była osobna, stała pozycja gdzie indziej
 * na stronie meczu; zebrane tutaj, żeby "zaproś kogoś" miało jedno miejsce,
 * nie dwa (zgłoszone wprost z sesji UX 2026-09-13). Bez handlera przycisk się
 * nie renderuje — `NajblizszyMeczGrupy.tsx` woła panel bez niego.
 *
 * `onOtworzDlaOkolicy` (opcjonalny) dokłada czwarty przycisk — z `CzyGramyPanel`,
 * gdzie stał jako osobna karta nad licznikiem miejsc, z własnym akapitem i własnym
 * ujęciem tej samej liczby: licznik mówił „Zostało 13 wolnych miejsc", a karta
 * obok „Brakuje 13". Dwa sposoby opisania jednego stanu na jednym ekranie czytały
 * się jak dwie różne informacje (zgłoszone wprost). Tutaj liczba pada RAZ, w
 * liczniku, a to jest po prostu czwarty sposób na zapełnienie składu — obok
 * linku, kopiowania i zaproszenia z ekipy.
 */
export default function ZaprosZnajomychPanel(
  { event, stan, onZaprosZGrupy, onOtworzDlaOkolicy, busy = false }: {
    event: EventItem;
    stan?: StanUdostepnienia;
    onZaprosZGrupy?: () => void;
    onOtworzDlaOkolicy?: () => void;
    busy?: boolean;
  },
) {
  const [copied, setCopied] = useState(false);

  const adresMeczu = useAdres('mecz', event.id) ?? event.id;
  const link = () => eventUrl(
    adresMeczu,
    typeof window !== 'undefined' ? window.location.origin : 'https://bojo.pl',
  );

  const potwierdz = () => {
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(textDoKopiowania(event, link(), stan));
      potwierdz();
    } catch { /* ignore */ }
  };

  const share = async () => {
    const wynik = await shareEvent(event, link(), stan);
    if (wynik === 'copied') potwierdz();
  };

  return (
    // `data-zapros-znajomych` — zaczep dla scenariusza „Kopiuj potwierdza
    // skopiowanie linku". Test szukał wcześniej karty przez
    // `ancestor::div[1]` od tytułu, co działało tylko dopóki tytuł był
    // BEZPOŚREDNIM dzieckiem karty. Gdy przyciski przestały się mieścić
    // w jednej linii i tytuł dostał własny wiersz, ten lokator zaczął
    // trafiać w nagłówek — bez przycisków. Atrybut trzyma się układu.
    <div
      data-zapros-znajomych
      className="rounded-[16px] border border-slate-700 bg-slate-800 px-4 py-3"
    >
      {/* "Zaproś", "Udostępnij" and "Kopiuj" in ONE line (owner's call,
          2026-12-04). "Zaproś", not "Zaproś znajomych" (2026-09-13): the card
          leads to link, copy, squad invite and opening the game to the area,
          mostly for people the organiser does not know. The extra buttons
          wrap below on a 360 px phone. */}
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto flex items-center gap-2 text-sm font-semibold text-white">
          <Share2 className="h-4 w-4 shrink-0 text-slate-400" /> Zaproś
        </p>
        <button
          onClick={share}
          className="flex h-9 items-center gap-1.5 rounded-[10px] bg-primary-700 px-3 text-xs font-semibold text-white transition hover:bg-primary-800 active:scale-95"
        >
          <Share2 className="h-3.5 w-3.5" /> Udostępnij
        </button>
        <button
          onClick={copyLink}
          className="flex h-9 items-center gap-1.5 rounded-[10px] border border-slate-600 px-3 text-xs font-semibold text-slate-200 transition hover:bg-white/5 active:scale-95"
        >
          {copied ? <><Check className="h-3.5 w-3.5 text-green-500" /> OK</> : <><Copy className="h-3.5 w-3.5" /> Kopiuj</>}
        </button>
      </div>
      {(onZaprosZGrupy || onOtworzDlaOkolicy) && (
      <div className="mt-2.5 flex flex-wrap gap-2">
        {onZaprosZGrupy && (
          <button
            onClick={onZaprosZGrupy}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-95 dark:border-slate-600 dark:text-slate-200"
          >
            <Users className="h-3.5 w-3.5" /> Zaproś z grupy
          </button>
        )}
        {onOtworzDlaOkolicy && (
          <button
            onClick={onOtworzDlaOkolicy}
            disabled={busy}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-95 disabled:opacity-50 dark:border-slate-600 dark:text-slate-200"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Radar className="h-3.5 w-3.5" />}
            Otwórz dla okolicy
          </button>
        )}
      </div>
      )}
    </div>
  );
}
