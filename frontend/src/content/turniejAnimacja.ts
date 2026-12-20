// Animacja turnieju w telefonie (2026-12-05): ten sam telefon i te same style
// co animacja tworzenia meczu na stronie głównej, ale trzy perspektywy:
// organizator, kapitan, zawodnik. Wszystkie napisy POZA telefonem (przełącznik,
// nazwy rozdziałów, podpisy) żyją tutaj, żeby test zakazanych fraz je widział
// (`turniejAnimacja.test.ts`). Ekrany w środku telefonu to obrazek aplikacji
// (`components/turnieje/animacja/turniejEkrany.ts`).

export type KluczPerspektywy = 'organizator' | 'kapitan' | 'zawodnik';

export interface RozdzialAnimacji {
  nazwa: string;
  /** Minimalna długość rozdziału: pasek wypełnia się do końca w tym czasie. */
  czasMs: number;
}

export interface PerspektywaAnimacji {
  klucz: KluczPerspektywy;
  nazwa: string;
  rozdzialy: readonly RozdzialAnimacji[];
}

export const TURNIEJ_ANIMACJA = {
  naglowek: 'Tak wygląda turniej w Bojo',
  opis: 'Zobacz go oczami organizatora, kapitana albo zawodnika.',
  // Link z sekcji na /turnieje do strony dla organizatorów.
  wiecej: 'Co Bojo robi za organizatora →',
  // Przycisk pod opisem (2026-12-18): niezalogowany nie miał na /turnieje
  // wyraźnej drogi do /organizuj-turniej, tylko link w tekście i w stopce.
  // Review 2026-12-20: "Zorganizuj turniej" stood next to "Utwórz turniej",
  // a similar promise leading somewhere else (a page, not the creator).
  przycisk: 'Zobacz, jak działa',
  przelacznikGrupa: 'Perspektywa',
  paskiGrupa: 'Rozdziały animacji turnieju',
  paskiPrzycisk: 'Przejdź do rozdziału:',
  perspektywy: [
    {
      klucz: 'organizator',
      nazwa: 'Organizator',
      rozdzialy: [
        { nazwa: 'Zakładasz turniej', czasMs: 9000 },
        { nazwa: 'Drużyny się zgłaszają', czasMs: 8000 },
        { nazwa: 'Terminarz i wyniki', czasMs: 12000 },
      ],
    },
    {
      klucz: 'kapitan',
      nazwa: 'Kapitan',
      rozdzialy: [
        { nazwa: 'Zgłaszasz drużynę', czasMs: 8000 },
        { nazwa: 'Zbierasz skład', czasMs: 9000 },
        { nazwa: 'Dzień turnieju', czasMs: 9000 },
      ],
    },
    {
      klucz: 'zawodnik',
      nazwa: 'Zawodnik',
      rozdzialy: [
        { nazwa: 'Dołączasz z linku', czasMs: 8000 },
        { nazwa: 'Twój terminarz', czasMs: 7000 },
        { nazwa: 'Wyniki na żywo', czasMs: 9000 },
      ],
    },
  ] as readonly PerspektywaAnimacji[],
  // Podpis pod telefonem: jedna linia, najwyżej 40 znaków.
  podpisy: {
    nazwa: 'Nazwa, format i liczba drużyn',
    publikacja: 'Jedno kliknięcie i zapisy ruszają',
    zgloszenia: 'Drużyny zgłaszają się same',
    akceptacja: 'Przyjmujesz zgłoszenie jednym ruchem',
    terminarz: 'Terminarz układa się sam',
    naZywo: 'Wpisujesz gole, tabela liczy się sama',
    zglos: 'Zgłaszasz drużynę ze strony turnieju',
    link: 'Wysyłasz link do drużyny na grupę',
    sklad: 'Zawodnicy dopisują się sami',
    najblizszy: 'Widzisz, kiedy i gdzie gracie',
    awans: 'Wynik i tabela od razu po meczu',
    zLinku: 'Kapitan wysłał link do drużyny',
    dolacz: 'Wpisujesz się do składu',
    terminarzGracza: 'Twoje mecze w jednym miejscu',
    przypomnienie: 'Przypomnienie przed meczem',
    gol: 'Twój gol od razu w relacji',
    strzelcy: 'Klasyfikacja strzelców na żywo',
  },
} as const;

/** Wszystkie rozdziały po kolei, z perspektywą: tak gra pętla. */
export const ROZDZIALY_TURNIEJU = TURNIEJ_ANIMACJA.perspektywy.flatMap((p, pi) =>
  p.rozdzialy.map((r, ri) => ({ ...r, perspektywa: pi, wPerspektywie: ri })),
);
