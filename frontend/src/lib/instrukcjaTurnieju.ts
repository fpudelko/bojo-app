// INSTRUKCJA DLA KAPITANÓW I ZAWODNIKÓW (2026-12-04, prośba z czatu
// organizatorów): kartka A4 do wydruku albo PDF na WhatsAppa. Kapitanowie
// pytali przy stoliku „co mam kliknąć”, a organizator tłumaczył to samo
// kilkanaście razy. Kod QR prowadzi do „Znajdź swoją drużynę” (`/jestem`),
// bo to jedyne wejście, które działa dla każdego zawodnika bez osobnego linku.
//
// Treść jako czyste dane, żeby test pilnował zakazanych znaków bez renderowania.
import type { Turniej } from '@/types';

export type FormatInstrukcji = 'A4' | 'A3';

export function adresInstrukcji(adresTurnieju: string): string {
  return `/turnieje/${adresTurnieju}/instrukcja`;
}

/** Strona „Znajdź swoją drużynę” (199): wybór drużyny, logowanie, „To ja”. */
export function adresZnajdzDruzyne(adresTurnieju: string): string {
  return `/turnieje/${adresTurnieju}/jestem`;
}

export type Krok = { tytul: string; opis: string };
export type Sekcja = { kto: string; podtytul: string; kroki: Krok[] };

export const INSTRUKCJA_KAPITAN: Sekcja = {
  kto: 'Kapitan',
  podtytul: 'Przejmujesz drużynę i prowadzisz skład',
  kroki: [
    { tytul: 'Otwórz link od organizatora', opis: 'Każda drużyna ma swój link kapitana (albo kod QR przy stoliku). Działa jeden raz.' },
    { tytul: 'Załóż konto', opis: 'Google albo e-mail, kilka sekund. Bez instalowania aplikacji.' },
    { tytul: 'Kliknij „Przejmij drużynę”', opis: 'Od teraz jesteś kapitanem i widzisz wszystkie mecze drużyny.' },
    { tytul: 'Dodaj zawodników', opis: 'Wpisz imię i nazwisko, kliknij „Dopisz”. Albo „Udostępnij” i wyślij kolegom link do składu.' },
  ],
};

export const INSTRUKCJA_ZAWODNIK: Sekcja = {
  kto: 'Zawodnik',
  podtytul: 'Przypinasz się do drużyny',
  kroki: [
    { tytul: 'Zeskanuj kod obok', opis: 'Albo otwórz link do składu od kapitana.' },
    { tytul: 'Wybierz swoją drużynę i zaloguj się', opis: 'Google albo e-mail.' },
    { tytul: 'Kliknij „To ja” przy swoim imieniu', opis: 'Nie ma Cię na liście? Kliknij „Poproś o dołączenie”, kapitan dostanie powiadomienie.' },
  ],
};

export function trescInstrukcji(t: Pick<Turniej, 'bezWynikow'>) {
  return {
    naglowek: 'Instrukcja dla drużyn',
    skanuj: 'Zawodniku, zeskanuj aparatem telefonu',
    kibic: t.bezWynikow
      ? 'Kibice skanują ten sam kod i widzą godziny i boiska wszystkich meczów, bez konta.'
      : 'Kibice skanują ten sam kod i widzą wyniki na żywo, bez konta.',
    pomoc: 'Coś nie działa? Zapytaj organizatora przy stoliku.',
    stopka: 'Turniej prowadzony w Bojo',
  };
}

/** Jedna linijka do wiadomości z linkami kapitanów. */
export function linijkaInstrukcji(origin: string, adresTurnieju: string): string {
  return `Instrukcja krok po kroku: ${origin}${adresInstrukcji(adresTurnieju)}`;
}
