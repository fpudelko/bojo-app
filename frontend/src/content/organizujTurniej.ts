// Strona `/organizuj-turniej` (2026-12-05, prośba właściciela): adres do
// wysyłania organizatorom turniejów. Animacja turnieju z trzech perspektyw
// (`components/turnieje/animacja/`) i krótki opis, co Bojo robi w turnieju.
// Treść osobno od JSX, żeby test zakazanych fraz ją widział
// (`turniejAnimacja.test.ts`).
export const ORGANIZUJ_TURNIEJ = {
  sciezka: '/organizuj-turniej',
  tytulStrony: 'Zorganizuj turniej w Bojo',
  opisStrony:
    'Zapisy drużyn, terminarz, wyniki na żywo i tabela w jednym linku. Zobacz, jak turniej ' +
    'w Bojo wygląda oczami organizatora, kapitana i zawodnika.',
  nadtytul: 'Dla organizatorów turniejów',
  h1: 'Turniej w jednym linku.',
  lead:
    'Drużyny zgłaszają się same, terminarz układa się sam, a wyniki i tabela są na żywo ' +
    'w telefonie każdego zawodnika. Zobacz, jak to wygląda z każdej strony.',
  cta: { label: 'Zorganizuj turniej', href: '/turnieje/nowe' },
  ctaDrugi: { label: 'Zobacz turnieje', href: '/turnieje' },
  coRobiNaglowek: 'Co Bojo robi za organizatora',
  coRobi: [
    {
      tytul: 'Zapisy drużyn',
      tresc: 'Wysyłasz link, kapitanowie zgłaszają drużyny, a Ty przyjmujesz je jednym ruchem. Licznik miejsc pilnuje limitu.',
    },
    {
      tytul: 'Skład bez listy na kartce',
      tresc: 'Kapitan wysyła drużynie swój link, zawodnicy wpisują się sami, bez zakładania konta.',
    },
    {
      tytul: 'Terminarz',
      tresc: 'Grupy, puchar albo liga. Bojo układa mecze na boiska i godziny, a przesunięcie przelicza resztę dnia.',
    },
    {
      tytul: 'Wyniki i tabela na żywo',
      tresc: 'Wpisujesz gol i strzelca, a tabela grupy, drabinka i klasyfikacja strzelców liczą się same.',
    },
  ],
} as const;
