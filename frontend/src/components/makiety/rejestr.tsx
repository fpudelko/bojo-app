// List of mockup screens served at /makiety/<slug>. Order here is the order on
// the index page and of the "previous / next" arrows.
import type { ComponentType } from 'react';
import { DolaczZLinku, Logowanie, NieMaStrony, StronaGlowna } from './ekrany/start';
import { Mapa, Mecz, MeczGram, MeczKomplet, MeczOrganizator, MojeGry, Rozliczenie, ZnajdzGre, ZnajdzGrePusto } from './ekrany/mecze';
import { KreatorMiejsce, KreatorSport, KreatorZasady, MeczGotowy } from './ekrany/kreator';
import { Ekipa, Ekipy, Powiadomienia, Rozmowa, Rozmowy } from './ekrany/spolecznosc';
import { Gracz, Obiekt, Profil, Turniej, Turnieje } from './ekrany/inne';
import { SparingDlaZawodnika, SparingLista, SparingNowy, SparingOgloszenie, SparingZgloszenia } from './ekrany/sparingi';

export type Makieta = { slug: string; tytul: string; grupa: string; opis: string; Ekran: ComponentType };

export const MAKIETY: Makieta[] = [
  { slug: 'strona-glowna', tytul: 'Strona główna', grupa: 'Pierwszy kontakt', opis: 'Hero z tablicą wyników, przed i po, trzy ruchy, dowód społeczny', Ekran: StronaGlowna },
  { slug: 'dolacz-z-linku', tytul: 'Wejście z linku', grupa: 'Pierwszy kontakt', opis: 'Gracz bez konta otwiera link od organizatora', Ekran: DolaczZLinku },
  { slug: 'logowanie', tytul: 'Logowanie', grupa: 'Pierwszy kontakt', opis: 'Google albo link na maila', Ekran: Logowanie },

  { slug: 'znajdz-gre', tytul: 'Znajdź grę', grupa: 'Szukanie gry', opis: 'Lista otwartych gier, na komputerze z mapą obok', Ekran: ZnajdzGre },
  { slug: 'znajdz-gre-pusto', tytul: 'Znajdź grę: pusto', grupa: 'Szukanie gry', opis: 'Brak gier w okolicy, alert', Ekran: ZnajdzGrePusto },
  { slug: 'mapa', tytul: 'Mapa', grupa: 'Szukanie gry', opis: 'Pinezki ze stanem zapisów', Ekran: Mapa },
  { slug: 'obiekt', tytul: 'Strona obiektu', grupa: 'Szukanie gry', opis: 'Boisko, parametry, mecze na nim', Ekran: Obiekt },

  { slug: 'sparing-lista', tytul: 'Sparing 1: na liście gier', grupa: 'Sparingi', opis: 'Ogłoszenia między otwartymi meczami, filtr', Ekran: SparingLista },
  { slug: 'sparing-ogloszenie', tytul: 'Sparing 2: strona dla rywala', grupa: 'Sparingi', opis: 'Widok rywala i zgłoszenie „Zagramy”', Ekran: SparingOgloszenie },
  { slug: 'sparing-nowy', tytul: 'Sparing 3: dodawanie', grupa: 'Sparingi', opis: 'Formularz i wysłanie linku rywalom', Ekran: SparingNowy },
  { slug: 'sparing-zgloszenia', tytul: 'Sparing 4: rywal i skład', grupa: 'Sparingi', opis: 'Zgłoszenia rywali i zbieranie swoich ludzi', Ekran: SparingZgloszenia },
  { slug: 'sparing-dla-zawodnika', tytul: 'Sparing 5: link dla swoich', grupa: 'Sparingi', opis: 'Zawodnik odpowiada, czy gra', Ekran: SparingDlaZawodnika },

  { slug: 'mecz', tytul: 'Mecz: przed dołączeniem', grupa: 'Mecz', opis: 'Tablica 9/10, skład, przycisk Dołącz', Ekran: Mecz },
  { slug: 'mecz-gram', tytul: 'Mecz: grasz', grupa: 'Mecz', opis: 'Po dołączeniu: płatność, kalendarz, dojazd', Ekran: MeczGram },
  { slug: 'mecz-komplet', tytul: 'Mecz: komplet i rezerwa', grupa: 'Mecz', opis: 'Kolejka rezerwowa z kolejnością', Ekran: MeczKomplet },
  { slug: 'mecz-organizator', tytul: 'Mecz: widok organizatora', grupa: 'Mecz', opis: 'Prośby, płatności, zarządzanie', Ekran: MeczOrganizator },
  { slug: 'rozliczenie', tytul: 'Rozliczenie po meczu', grupa: 'Mecz', opis: 'Wynik, obecność, kto zapłacił', Ekran: Rozliczenie },

  { slug: 'kreator-sport', tytul: 'Kreator 1: sport i termin', grupa: 'Organizowanie', opis: 'Sport, liczba miejsc, dzień', Ekran: KreatorSport },
  { slug: 'kreator-miejsce', tytul: 'Kreator 2: boisko i godzina', grupa: 'Organizowanie', opis: 'Wybór boiska z mapy', Ekran: KreatorMiejsce },
  { slug: 'kreator-zasady', tytul: 'Kreator 3: zasady i cena', grupa: 'Organizowanie', opis: 'Koszt, publiczny, akceptacja', Ekran: KreatorZasady },
  { slug: 'mecz-gotowy', tytul: 'Mecz gotowy: wyślij link', grupa: 'Organizowanie', opis: 'Podgląd linku w Messengerze', Ekran: MeczGotowy },
  { slug: 'moje-gry', tytul: 'Moje gry', grupa: 'Organizowanie', opis: 'Najbliższy mecz, kalendarz, do rozliczenia', Ekran: MojeGry },

  { slug: 'ekipy', tytul: 'Ekipy', grupa: 'Ekipy i rozmowy', opis: 'Lista ekip, dołączanie kodem', Ekran: Ekipy },
  { slug: 'ekipa', tytul: 'Ekipa', grupa: 'Ekipy i rozmowy', opis: 'Najbliższy mecz, statystyki, tablica, kod', Ekran: Ekipa },
  { slug: 'rozmowy', tytul: 'Rozmowy', grupa: 'Ekipy i rozmowy', opis: 'Mecze, ekipy i prywatne na jednej liście', Ekran: Rozmowy },
  { slug: 'rozmowa', tytul: 'Rozmowa meczu', grupa: 'Ekipy i rozmowy', opis: 'Czat składu', Ekran: Rozmowa },
  { slug: 'powiadomienia', tytul: 'Powiadomienia', grupa: 'Ekipy i rozmowy', opis: 'Prośby, oferta miejsca, przypomnienia', Ekran: Powiadomienia },

  { slug: 'profil', tytul: 'Profil', grupa: 'Konto', opis: 'Statystyki i ustawienia', Ekran: Profil },
  { slug: 'gracz', tytul: 'Profil gracza', grupa: 'Konto', opis: 'Jak widzą Cię inni', Ekran: Gracz },

  { slug: 'turnieje', tytul: 'Turnieje', grupa: 'Turnieje', opis: 'Na żywo, zapisy, wyniki', Ekran: Turnieje },
  { slug: 'turniej', tytul: 'Turniej', grupa: 'Turnieje', opis: 'Mecz na żywo, tabela grupy, drabinka', Ekran: Turniej },

  { slug: 'nie-ma-strony', tytul: 'Nie ma strony', grupa: 'Inne', opis: '404', Ekran: NieMaStrony },
];

export function znajdzMakiete(slug: string) {
  const i = MAKIETY.findIndex((x) => x.slug === slug);
  if (i < 0) return null;
  return { makieta: MAKIETY[i], poprzednia: MAKIETY[i - 1] ?? null, nastepna: MAKIETY[i + 1] ?? null };
}
