// Teksty pomocy dla organizatora turnieju: okno z linkami kapitanów, pole
// „Co chcesz zrobić?” i trzy krótkie pokazy „jak to działa”. Kroki karty
// „Następny krok” zależą od liczb, więc powstają w `lib/nastepnyKrok.ts`.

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
