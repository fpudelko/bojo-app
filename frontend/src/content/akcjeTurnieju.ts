// Słownik pola „Co chcesz zrobić?” w turnieju. Dopisując funkcję organizatora,
// dopisz ją tutaj: `akcjeTurnieju.test.ts` pilnuje, że każda sekcja Ustawień
// da się znaleźć. `slowa` to słowa ludzi, nie nazwy z interfejsu.
import type { Czynnosc } from '@/lib/coChceszZrobic';
import type { CelKroku } from '@/lib/nastepnyKrok';

export type CelCzynnosci =
  | CelKroku
  | { typ: 'strona'; strona: 'plakat' | 'instrukcja' | 'ekran' | 'gosc' };

export const AKCJE_TURNIEJU: readonly Czynnosc<CelCzynnosci>[] = [
  { id: 'linki-kapitanow', nazwa: 'Wyślij linki kapitanom', gdzie: 'Otwiera listę drużyn bez kapitana', slowa: 'kapitan kapitana kapitanowie link zaproszenie przejąć whatsapp messenger wysłać rozesłać', cel: { typ: 'linki' } },
  { id: 'wyslij-zapisy', nazwa: 'Wyślij link do zapisów', gdzie: 'Udostępnia stronę turnieju', slowa: 'udostępnij zaprosić facebook grupa link reklama promować rozgłosić zapisy strona', cel: { typ: 'udostepnij' } },
  { id: 'dodaj-druzyny', nazwa: 'Dodaj drużyny', gdzie: 'Drużyny: jedna albo cała lista naraz', slowa: 'drużyna zespół ekipa wpisać dopisać dodać lista wkleić excel nowa', cel: { typ: 'panel', tab: 'druzyny', kotwica: 'dodaj-druzyne' } },
  { id: 'zgloszenia', nazwa: 'Przyjmij albo odrzuć zgłoszenie', gdzie: 'Drużyny', slowa: 'akceptacja zaakceptować zatwierdzić zgłoszenie przyjąć odrzucić rezerwa czeka', cel: { typ: 'panel', tab: 'druzyny' } },
  { id: 'usun-druzyne', nazwa: 'Usuń albo wycofaj drużynę', gdzie: 'Drużyny: przycisk nad listą „W turnieju”', slowa: 'usunąć skasować wycofać wykreślić zrezygnowała drużyna rezygnacja', cel: { typ: 'panel', tab: 'druzyny', kotwica: 'w-turnieju' } },
  { id: 'dodaj-zawodnikow', nazwa: 'Wpisz zawodników do drużyny', gdzie: 'Drużyny: dotknij nazwy drużyny', slowa: 'zawodnik gracz skład imię nazwisko dopisać lista kadra numer', cel: { typ: 'panel', tab: 'druzyny', kotwica: 'w-turnieju' } },
  { id: 'zmien-kapitana', nazwa: 'Zmień kapitana drużyny', gdzie: 'Drużyny: dotknij nazwy drużyny', slowa: 'kapitan inny przekazać zmienić zamienić', cel: { typ: 'panel', tab: 'druzyny', kotwica: 'w-turnieju' } },
  { id: 'grupy', nazwa: 'Podziel drużyny na grupy', gdzie: 'Drużyny: podział na grupy, „Zmień podział”', slowa: 'grupa grupy losowanie wylosować losować podział koszyk przenieść', cel: { typ: 'panel', tab: 'druzyny', kotwica: 'grupy' } },
  { id: 'wpisowe-oplacone', nazwa: 'Zaznacz, kto zapłacił wpisowe', gdzie: 'Drużyny: „Wpisowe i usuwanie” nad listą', slowa: 'opłacone zapłacił płatność pieniądze przelew wpłata wpisowe odhaczyć', cel: { typ: 'panel', tab: 'druzyny', kotwica: 'w-turnieju' } },
  { id: 'terminarz', nazwa: 'Ułóż terminarz', gdzie: 'Ustawienia: Terminarz', slowa: 'terminarz harmonogram plan rozpiska mecze generować wygenerować kolejność drabinka', cel: { typ: 'panel', tab: 'terminarz' } },
  { id: 'godziny-meczow', nazwa: 'Zmień godziny meczów', gdzie: 'Ustawienia: Terminarz, „Zmień godziny”', slowa: 'godzina mecz przesunąć opóźnienie później wcześniej zamienić terminarz', cel: { typ: 'panel', tab: 'terminarz' } },
  { id: 'kolejnosc-meczow', nazwa: 'Zamień kolejność meczów', gdzie: 'Ustawienia: Terminarz, przeciągnij mecz', slowa: 'zamienić zamiana kolejność przestawić przeciągnąć mecz mecze przesunąć pod rząd przerwy', cel: { typ: 'panel', tab: 'terminarz' } },
  { id: 'przerwa', nazwa: 'Dodaj przerwę', gdzie: 'Ustawienia: Terminarz, „Dodaj przerwę”', slowa: 'przerwa konkurs dekoracja obiad pauza', cel: { typ: 'panel', tab: 'terminarz' } },
  { id: 'termin', nazwa: 'Zmień datę, godzinę albo miejsce', gdzie: 'Ustawienia: Termin i miejsce', slowa: 'data dzień termin godzina start przełożyć przenieść miejsce adres lokalizacja', cel: { typ: 'panel', tab: 'ustawienia', sekcja: 'termin' } },
  { id: 'zapisy-do', nazwa: 'Ustaw, do kiedy trwają zapisy', gdzie: 'Ustawienia: Zapisy', slowa: 'zapisy termin zgłoszeń deadline koniec zapisów otworzyć akceptacja', cel: { typ: 'panel', tab: 'ustawienia', sekcja: 'zapisy' } },
  { id: 'zamknij-zapisy', nazwa: 'Zamknij albo otwórz zapisy', gdzie: 'Ustawienia: Zapisy', slowa: 'zamknąć zapisy komplet stop zablokować otworzyć wznowić', cel: { typ: 'panel', tab: 'ustawienia', sekcja: 'zapisy' } },
  { id: 'limity', nazwa: 'Zmień liczbę drużyn albo zawodników', gdzie: 'Ustawienia: Drużyny i składy', slowa: 'limit maksymalnie ile drużyn zawodników miejsc zwiększyć zmniejszyć nazwa drużyny', cel: { typ: 'panel', tab: 'ustawienia', sekcja: 'druzyny' } },
  { id: 'wpisowe', nazwa: 'Ustaw wpisowe i numer BLIK', gdzie: 'Ustawienia: Wpisowe', slowa: 'wpisowe blik cena kwota opłata koszt pieniądze numer telefon', cel: { typ: 'panel', tab: 'ustawienia', sekcja: 'wpisowe' } },
  { id: 'zasady', nazwa: 'Zmień czas meczu, punkty albo format', gdzie: 'Ustawienia: Zasady gry', slowa: 'czas długość połowy punkty wygrana remis awans format puchar liga sety zasady mecz o trzecie miejsce', cel: { typ: 'panel', tab: 'ustawienia', sekcja: 'zasady' } },
  { id: 'boiska', nazwa: 'Dodaj boisko', gdzie: 'Ustawienia: Boiska', slowa: 'boisko hala kort arena sala sektor drugie', cel: { typ: 'panel', tab: 'ustawienia', sekcja: 'boiska' } },
  { id: 'ludzie', nazwa: 'Dodaj osobę do wpisywania wyników', gdzie: 'Ustawienia: Kto pomaga', slowa: 'sędzia pomocnik osoba współorganizator prowadzący stolik wpisywać wyniki uprawnienia dostęp', cel: { typ: 'panel', tab: 'ustawienia', sekcja: 'ludzie' } },
  { id: 'widocznosc', nazwa: 'Zmień, kto widzi turniej', gdzie: 'Ustawienia: Kto widzi', slowa: 'prywatny publiczny ukryć ukryty widoczność lista pokazać widzi', cel: { typ: 'panel', tab: 'ustawienia', sekcja: 'widocznosc' } },
  { id: 'ukryj-sklady', nazwa: 'Składy albo wyniki tylko dla swoich', gdzie: 'Ustawienia: Zasady gry', slowa: 'schować składy nazwiska zawodnicy dzieci prywatność rodo wyniki kibice', cel: { typ: 'panel', tab: 'ustawienia', sekcja: 'zasady' } },
  { id: 'wyglad', nazwa: 'Zmień okładkę, opis albo regulamin', gdzie: 'Ustawienia: Wygląd strony', slowa: 'zdjęcie okładka opis regulamin nazwa sponsor logo galeria nagrody wygląd', cel: { typ: 'panel', tab: 'wyglad' } },
  { id: 'plakat', nazwa: 'Wydrukuj plakat z kodem QR', gdzie: 'Otwiera plakat A4 i A3', slowa: 'plakat wydruk drukować kod qr drzwi kartka', cel: { typ: 'strona', strona: 'plakat' } },
  { id: 'ekran', nazwa: 'Pokaż wyniki na telewizorze', gdzie: 'Ustawienia: Dzień turnieju', slowa: 'telewizor tv ekran rzutnik projektor telebim tablica wyniki wyświetlić', cel: { typ: 'panel', tab: 'ustawienia', sekcja: 'dzien' } },
  { id: 'instrukcja', nazwa: 'Wyślij instrukcję kapitanom', gdzie: 'Otwiera instrukcję do wysłania', slowa: 'instrukcja pomoc pdf jak działa wyjaśnić kapitan', cel: { typ: 'strona', strona: 'instrukcja' } },
  { id: 'wynik', nazwa: 'Wpisz wynik albo gola', gdzie: 'Prowadź: dotknij meczu', slowa: 'wynik gol bramka strzelec kartka punkt wpisać mecz walkower karne', cel: { typ: 'panel', tab: 'prowadz', kotwica: 'terminarz' } },
  { id: 'start', nazwa: 'Rozpocznij turniej', gdzie: 'Prowadź', slowa: 'start rozpocząć zacząć ruszyć', cel: { typ: 'panel', tab: 'prowadz' } },
  { id: 'gosc', nazwa: 'Zobacz turniej oczami drużyn', gdzie: 'Otwiera stronę turnieju', slowa: 'podgląd strona gość widok kibic zobaczyć', cel: { typ: 'strona', strona: 'gosc' } },
  { id: 'odwolaj', nazwa: 'Odwołaj albo usuń turniej', gdzie: 'Ustawienia: na samym dole', slowa: 'odwołać anulować usunąć skasować koniec', cel: { typ: 'panel', tab: 'ustawienia', sekcja: 'usun' } },
];

/** Skróty pod pustym polem: trzy rzeczy, o które organizator pyta najczęściej. */
export const SKROTY_CZYNNOSCI = ['linki-kapitanow', 'dodaj-druzyny', 'termin', 'ludzie'] as const;
