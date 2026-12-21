'use client';

import { useAdres } from '@/lib/useAdres';
import { useState } from 'react';
import { Check, Copy, QrCode, Share2, Users } from 'lucide-react';
import OknoKoduQr from '@/components/turnieje/OknoKoduQr';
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
 * „Otwórz dla okolicy" stało tu jako czwarty przycisk do 2026-12-13; dziś to
 * osobna sekcja „Znajomi nie wystarczą?” w karcie „Brakuje N” na stronie
 * meczu (`data-otworz-dla-okolicy`), bo nie wysyła linku, tylko zmienia
 * widoczność meczu.
 */
export default function ZaprosZnajomychPanel(
  { event, stan, onZaprosZGrupy }: {
    event: EventItem;
    stan?: StanUdostepnienia;
    onZaprosZGrupy?: () => void;
  },
) {
  const [copied, setCopied] = useState(false);
  const [qrOtwarty, setQrOtwarty] = useState(false);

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
      {/* Title on its own line, the three buttons in ONE equal-width row
          under it (owner's call, 2026-12-20). Before, the title and the
          buttons shared a wrapping flex row and, with the third button
          ("Kod QR"), the row broke unevenly: two buttons next to the title,
          the third alone below. "Zaproś", not "Zaproś znajomych"
          (2026-09-13): the card leads to link, copy and QR, mostly for
          people the organiser does not know. The middle column is a bit wider:
          "Skopiowano" is the longest label and touched the border at 360 px. */}
      <p className="flex items-center gap-2 text-sm font-semibold text-white">
        <Share2 className="h-4 w-4 shrink-0 text-slate-400" /> Zaproś
      </p>
      {/* B5 (audyt Lovable): te same nazwy co w reszcie strony meczu
          („Wyślij link" w pasku i w karcie „Brakuje do kompletu"), po
          skopiowaniu „Skopiowano" zamiast „OK", i kod QR do pokazania
          na boisku, jak przy turniejach. */}
      <div data-przyciski-zaproszenia className="mt-2.5 grid grid-cols-[1fr_1.2fr_1fr] gap-2">
        <button
          onClick={share}
          className="flex h-9 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-[10px] bg-accent-500 px-1 text-xs font-bold text-[#1a1205] transition hover:bg-accent-400 active:scale-95"
        >
          <Share2 className="h-3.5 w-3.5 shrink-0" /> Wyślij link
        </button>
        <button
          onClick={copyLink}
          className="flex h-9 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-[10px] border border-slate-600 px-1 text-xs font-semibold text-slate-200 transition hover:bg-white/5 active:scale-95"
        >
          {copied ? <><Check className="h-3.5 w-3.5 shrink-0 text-green-500" /> Skopiowano</> : <><Copy className="h-3.5 w-3.5 shrink-0" /> Kopiuj link</>}
        </button>
        <button
          onClick={() => setQrOtwarty(true)}
          aria-label="Pokaż kod QR meczu"
          className="flex h-9 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-[10px] border border-slate-600 px-1 text-xs font-semibold text-slate-200 transition hover:bg-white/5 active:scale-95"
        >
          <QrCode className="h-3.5 w-3.5 shrink-0" /> Kod QR
        </button>
      </div>
      {qrOtwarty && (
        <OknoKoduQr
          tytul="Kod QR meczu"
          opis="Pokaż ekran telefonu: po zeskanowaniu otworzy się ten mecz."
          link={link()}
          onZamknij={() => setQrOtwarty(false)}
        />
      )}
      {onZaprosZGrupy && (
      <div className="mt-2.5 flex flex-wrap gap-2">
        {onZaprosZGrupy && (
          <button
            onClick={onZaprosZGrupy}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-95 dark:border-slate-600 dark:text-slate-200"
          >
            <Users className="h-3.5 w-3.5" /> Zaproś z ekipy
          </button>
        )}
      </div>
      )}
    </div>
  );
}
