// Teksty pomocy dla organizatora turnieju: okno z linkami kapitanów, pole
// „Co chcesz zrobić?” i trzy krótkie pokazy „jak to działa”. Kroki karty
// „Następny krok” zależą od liczb, więc powstają w `lib/nastepnyKrok.ts`.
import type { KluczKroku, PrzyciskKroku } from '@/lib/nastepnyKrok';
import type { TurniejFormat } from '@/types';

export const OKNO_LINKOW = {
  tytul: 'Wyślij linki kapitanom',
  opis: 'Kapitan otwiera link, przejmuje drużynę i sam zbiera skład. Każdy dostaje swój, link działa raz.',
  wszystkie: 'Wszystkie drużyny mają kapitanów. Nic więcej tu nie zrobisz.',
  komplet: 'Skopiuj wszystkie naraz',
  kompletOpis: 'Do notatek albo do kogoś, kto roześle je za Ciebie. Na wspólną grupę lepiej nie: pierwszy, kto kliknie cudzy link, przejmie nie swoją drużynę.',
  jutro: 'Przypomnij jutro',
  samodzielnie: 'Składy wpiszę samodzielnie',
  samodzielnieCofnij: 'Jednak wyślę linki kapitanom',
} as const;

export const CO_CHCESZ_ZROBIC = {
  etykieta: 'Co chcesz zrobić?',
  podpowiedz: 'np. zmień godzinę startu',
  brak: 'Nie wiemy, gdzie to jest. Napisz do nas, odpowiemy i dopiszemy to tutaj.',
  napisz: 'Napisz do nas',
} as const;

export type KluczPokazu = 'kapitan' | 'zawodnik' | 'gol';

/** Trzy klatki, każda ok. 2 s. Podpis mówi, co się dzieje, obraz to pokazuje. */
export const POKAZY: Record<KluczPokazu, { tytul: string; klatki: readonly [string, string, string] }> = {
  kapitan: {
    tytul: 'Jak kapitan przejmuje drużynę',
    klatki: ['Wysyłasz link na czacie', 'Kapitan otwiera go i przejmuje drużynę', 'Drużyna ma kapitana, skład zbiera on'],
  },
  zawodnik: {
    tytul: 'Jak zawodnik trafia do składu',
    klatki: ['Kapitan wysyła link drużyny', 'Zawodnik dotyka „To ja” albo dopisuje się', 'Jest w składzie, nic nie wpisujesz'],
  },
  gol: {
    tytul: 'Jak wpisać gola',
    klatki: ['Dotykasz „Gol” przy drużynie', 'Wybierasz strzelca ze składu', 'Wynik i tabela zmieniają się od razu'],
  },
};

export const ZASADY_NIESTANDARDOWE = {
  tytul: 'Gracie według innych zasad?',
  opis: 'Opisz je własnymi słowami. Przygotujemy to dla Ciebie i damy znać w Bojo i mailem, gdy będzie gotowe.',
  podpowiedz: 'Np. „Za wygraną po karnych 2 punkty, za przegraną po karnych 1”.',
  przycisk: 'Wyślij do Bojo',
  wyslane: 'Mamy to. Damy znać, gdy będzie gotowe',
  czeka: 'Wysłane, pracujemy nad tym',
  odpisane: 'Mamy odpowiedź',
  zamkniete: 'Zamknięte',
} as const;

/** Zakładka „Tabela i drabinka”, zanim powstanie terminarz. */
export const PUSTA_TABELA: Record<TurniejFormat, { tytul: string; opis: string }> = {
  grupy_puchar: { tytul: 'Tu będą tabele grup i drabinka', opis: 'Powstaną razem z terminarzem. Punkty i awans liczą się same po każdym meczu.' },
  grupy_finalowa: { tytul: 'Tu będą tabele grup', opis: 'Powstaną razem z terminarzem, z grupą finałową na końcu. Punkty i awans liczą się same po każdym meczu.' },
  puchar: { tytul: 'Tu będzie drabinka', opis: 'Powstanie razem z terminarzem. Zwycięzcy przechodzą dalej sami po każdym meczu.' },
  liga: { tytul: 'Tu będzie tabela ligi', opis: 'Powstanie razem z terminarzem. Punkty i miejsca liczą się same po każdym meczu.' },
};

/**
 * Kroki organizatora rozwijane na liście: o co chodzi i dokąd pójść. Stałe,
 * niezależne od liczb; to, co trzeba zrobić teraz, dopowiada `Krok.opis`.
 */
export const OPISY_KROKOW: Record<KluczKroku, { opis: string; odnosniki: readonly PrzyciskKroku[] }> = {
  druzyny: {
    opis: 'Drużyny wpisujesz samodzielnie albo zgłaszają je kapitanowie z linku. Do terminarza wystarczą dwie, resztę dopiszesz później.',
    odnosniki: [
      { etykieta: 'Dodaj drużyny', cel: { typ: 'panel', tab: 'druzyny', kotwica: 'dodaj-druzyne' } },
      { etykieta: 'Wyślij link do zapisów', cel: { typ: 'udostepnij' } },
      { etykieta: 'Ustawienia zapisów', cel: { typ: 'panel', tab: 'ustawienia', sekcja: 'zapisy' } },
    ],
  },
  kapitanowie: {
    opis: 'Każda drużyna ma swój link. Kapitan otwiera go, przejmuje drużynę i sam zbiera skład, więc nie przepisujesz nazwisk.',
    odnosniki: [{ etykieta: 'Linki dla kapitanów', cel: { typ: 'linki' } }],
  },
  terminarz: {
    opis: 'Bojo rozpisuje mecze, godziny i boiska według Twoich zasad. Najpierw widzisz podgląd. Tabela i drabinka powstają razem z terminarzem.',
    odnosniki: [
      { etykieta: 'Otwórz terminarz', cel: { typ: 'panel', tab: 'terminarz' } },
      { etykieta: 'Zasady gry i czas meczu', cel: { typ: 'panel', tab: 'ustawienia', sekcja: 'zasady' } },
      { etykieta: 'Boiska', cel: { typ: 'panel', tab: 'ustawienia', sekcja: 'boiska' } },
    ],
  },
  sklady: {
    opis: 'Ze składu wybierasz strzelca jednym dotknięciem, a zawodnik widzi swoje mecze i dostaje przypomnienia. Bez składów turniej też się odbędzie, tylko bez strzelców.',
    odnosniki: [{ etykieta: 'Zobacz drużyny', cel: { typ: 'panel', tab: 'druzyny', kotwica: 'w-turnieju' } }],
  },
  dzien: {
    opis: 'Plakat z kodem QR przy wejściu, wyniki na telewizorze i druga osoba do wpisywania goli. Nic z tego nie jest obowiązkowe.',
    odnosniki: [
      { etykieta: 'Plakat i telewizor', cel: { typ: 'panel', tab: 'ustawienia', sekcja: 'dzien' } },
      { etykieta: 'Dodaj osobę do wyników', cel: { typ: 'panel', tab: 'ustawienia', sekcja: 'ludzie' } },
    ],
  },
  start: {
    opis: 'W dniu gry naciskasz „Rozpocznij” i wpisujesz wyniki przy meczach. Tabela, drabinka i telewizor zmieniają się same.',
    odnosniki: [
      { etykieta: 'Otwórz „Prowadź”', cel: { typ: 'panel', tab: 'prowadz' } },
      { etykieta: 'Zmień termin', cel: { typ: 'panel', tab: 'ustawienia', sekcja: 'termin' } },
    ],
  },
};
