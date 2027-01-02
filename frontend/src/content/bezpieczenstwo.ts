// Copy of /bezpieczenstwo and /usun-konto. Both addresses go into the App Store
// and Google Play forms, so they have to work without an account and keep
// saying what the app really does (reports: migration 249, deletion: 250).
import { LEGAL } from '@/lib/legal';

export interface SekcjaZasad { tytul: string; akapity: readonly string[]; lista?: readonly string[] }

export const BEZPIECZENSTWO_LEAD =
  'Bojo służy do umawiania się na mecze. Nie ma tu miejsca na obrażanie, nękanie ani krzywdzenie kogokolwiek.';

export const BEZPIECZENSTWO: readonly SekcjaZasad[] = [
  {
    tytul: 'Czego nie wolno',
    akapity: ['Poniższe treści usuwamy, a konto możemy zablokować już za pierwszym razem:'],
    lista: [
      'obrażanie, groźby, nękanie i nawoływanie do nienawiści,',
      'treści seksualne i drastyczne,',
      'wszystko, co krzywdzi dziecko albo je seksualizuje,',
      'podszywanie się pod kogoś, oszustwa i spam,',
      'publikowanie cudzych danych bez zgody.',
    ],
  },
  {
    tytul: 'Jak zgłosić',
    akapity: [
      'Przy każdej cudzej wiadomości jest mała chorągiewka. Przy profilu, meczu, ekipie, sparingu, turnieju i zdjęciu jest przycisk „Zgłoś”.',
      'Zgłoszenie widzą tylko administratorzy Bojo. Sprawdzamy je w ciągu 24 godzin.',
      `Nie masz konta? Napisz: ${LEGAL.contactEmail}. Dołącz link i krótki opis.`,
    ],
  },
  {
    tytul: 'Jak kogoś zablokować',
    akapity: [
      'W oknie zgłoszenia albo w menu rozmowy wybierz „Zablokuj”. Ta osoba nie napisze do Ciebie, a jej wiadomości znikną z Twoich rozmów od razu.',
      'Blokadę cofniesz w Profilu, w części „Zablokowane osoby”.',
    ],
  },
  {
    tytul: 'Ochrona dzieci',
    akapity: [
      `Konto w Bojo można mieć od ${LEGAL.minWiek} lat.`,
      'Nie tolerujemy seksualnego wykorzystywania dzieci ani treści, które je pokazują, zachęcają do niego albo mu służą. Takie treści usuwamy, konto blokujemy, a sprawę przekazujemy policji i właściwym instytucjom.',
      'Zgłoś to w aplikacji z powodem „Zagraża dziecku” albo mailem. Jeśli dziecku grozi niebezpieczeństwo teraz, dzwoń pod 112. Bezpłatny telefon zaufania dla dzieci i młodzieży: 116 111.',
      `Kontakt w sprawach ochrony dzieci: ${LEGAL.contactEmail}.`,
    ],
  },
  {
    tytul: 'Twoja treść została usunięta?',
    akapity: [`Powód znajdziesz w powiadomieniach w aplikacji, pod dzwonkiem. Jeśli to pomyłka, napisz: ${LEGAL.contactEmail}. Odpowiemy w ciągu 14 dni.`],
  },
];

export const USUN_KONTO_LEAD = 'Konto w Bojo usuwasz od razu i bez podawania powodu. Nie musisz do nas pisać.';

export const USUN_KONTO: readonly SekcjaZasad[] = [
  {
    tytul: 'W aplikacji i na stronie',
    akapity: ['Zaloguj się, wejdź w Profil, na dole wybierz „Usuń konto” i potwierdź.'],
  },
  {
    tytul: 'Gdy nie możesz się zalogować',
    akapity: [`Napisz z adresu, na który założone jest konto: ${LEGAL.contactEmail}. Usuniemy je w ciągu 30 dni.`],
  },
  {
    tytul: 'Co znika',
    akapity: [],
    lista: [
      'konto, adres e-mail, numer telefonu, nazwa i zdjęcie profilowe,',
      'Twoje wiadomości, komentarze i alerty o meczach,',
      'mecze, sparingi i turnieje, które organizujesz, razem z zapisami innych osób.',
    ],
  },
  {
    tytul: 'Co zostaje',
    akapity: [
      'Miejsce w składzie meczów, w których grałeś u innych: pod nazwą „Usunięty użytkownik”, bez związku z Tobą. Tak samo zostają wpisane przez Ciebie wyniki.',
      'Kopie zapasowe bazy i zapisy techniczne znikają same, najpóźniej po 90 dniach.',
    ],
  },
];
