# Audyt Lovable 11–12.12.2026: lista prac

Jedna lista z trzech raportów Lovable (całość v2 z 11.12, tworzenie meczu i zaproszenia
z 11.12, przejście drzewka na dev z 12.12). Raport „tworzenie meczu” jest identyczny
w dwóch paczkach, liczony raz. Zgłoszenia powtarzające się w kilku raportach są
scalone; przy takich stoi `×2` albo `×3`.

Ocena zrobiona 2026-12-13 na `master` (#569). Wersja dev z przeglądu to master + 1 commit,
więc raporty opisują aktualny kod. Zrzuty i makiety z raportów NIE są w repo
(~10 MB); numery propozycji (`prop. N`) odnoszą się do plansz z paczek Lovable.

**Status:** ✅ potwierdzone w kodzie · 🔎 do odtworzenia na początku sesji wdrożeniowej ·
⛔ świadoma decyzja, nie ruszać · ❓ czeka na decyzję właściciela

**Model:** `Opus` = logika, RLS, migracje, płatności, stany zapisu · `Sonnet` = teksty,
układ, spójność, drobne poprawki według specyfikacji

Ograniczenia z raportów, których trzymamy się przy każdej paczce: brak auto-awansu
z rezerwy, menu akcji gracza pod czerwonym krzyżykiem, brak kropek i dymków na ikonach,
kolory z AGENTS.md (bursztyn = główna akcja, niebieski = akceptacja i komplet, szary =
zamknięte, czerwony = błąd), bez zmiany prywatności ekip i bez zmiany cen na podstawie
liczb z makiet.

---

## Paczka 0. Bezpieczeństwo: cudzy zapis po samym e-mailu (Opus) — ZROBIONE, migracja `211`

| # | Zgłoszenie | Stan w kodzie | P |
|---|---|---|---|
| S1 | Drugi zapis gościa tym samym e-mailem z czystej przeglądarki daje „Mój zapis” | ✅ `dolacz_do_meczu_jako_goscie` (`198_wymagany_telefon.sql`, gałąź `v_ma_wpis`) zwraca ISTNIEJĄCY `claim_token`, a front zapisuje go na urządzeniu. Token jest sekretem na okaziciela: wypisanie, przejęcie wpisu na własne konto. Wystarczy znać e-mail kolegi i link do meczu | P1 |
| S2 | (wyszło przy S1) ta sama odpowiedź zwraca `has_account` dla dowolnego adresu | ✅ sprawdzenie, czy e-mail ma konto w Bojo, dla każdego z linkiem do meczu | P2 |

Zrobione (2026-12-13): migracja `211_powtorny_zapis_goscia_bez_tokenu.sql`, okno w `EventDetailClient.tsx`, asercje w `rls.sql`. Pierwotny kierunek: przy powtórzonym adresie RPC nie zwraca tokenu; front pokazuje „Ten adres jest
już na liście. Wysłaliśmy na niego link do zapisu” (wysyłka przez istniejącą pocztę gościa,
`137`). `has_account` tylko dla świeżo utworzonego wpisu albo wcale. Asercja w
`supabase/test/rls.sql`: anon z cudzym e-mailem nie dostaje tokenu.

## Paczka A. Stan zapisu gościa (A1–A3 Opus, A4–A8 Sonnet)

| # | Zgłoszenie | Stan | P |
|---|---|---|---|
| A1 | Czekający na akceptację i rezerwowy widzą w pasku „Jesteś zapisany(a)” `×2` | ✅ `EventDetailClient.tsx` ~4692: tylko dwa warianty (oferta / zapisany). Cztery stany: w składzie, czeka, rezerwa z numerem, odrzucony (prop. 1 dev, prop. 15) | P1 |
| A2 | Oferta z rezerwy: „Wchodzę / Odpuszczam” pod dolnym paskiem (752 vs 763 px), w pasku osobne „Przyjmij” na inną stronę | 🔎 jedna karta u góry (prop. 2 dev) | P1 |
| A3 | Odrzucona prośba: strona jak dla obcego | 🔎 | P2 |
| A4 | Mecz z akceptacją: „Dołącz bez konta” / „Zapisz się”, potem „Prośba wysłana” | 🔎 przycisk „Poproś o miejsce” | P2 |
| A5 | Okno zapisu bez dnia i godziny; „Jak zapłacisz?” z jedną opcją `×2` | 🔎 | P3 |
| A6 | Ekran po zapisie sprzedaje konto zamiast meczu: brak terminu, kalendarza, „Zaproś kolegę”; przy podwójnym dotknięciu nagłówek „Ten zapis już jest na liście” `×3` | ✅ (prop. 3 zaproszenia, prop. 7) | P1 |
| A7 | „Mój zapis” (`/gracz/przejmij/[token]`): główny „Zaloguj się i potwierdź”, tytuł „Przejmij swój wpis”, „Jeszcze nieopłacone” przy gotówce, brak przejścia do meczu, kalendarza i dojazdu, „Wypisz mnie” na dole `×2` | ✅ `PrzejmijClient.tsx`, `page.tsx`, `TwojaPlatnosc.tsx` | P2 |
| A8 | Zapisany gość na zakładce „Rozmowa” czyta „Dołącz, żeby pisać z ekipą”, znika pasek „Jesteś zapisany” | ✅ tekst w `EventDetailClient.tsx`; ❓ czy gość bez konta ma pisać, czy tylko dostać prawdziwy komunikat | P2 |

## Paczka B. Organizator na stronie meczu

| # | Zgłoszenie | Stan | Model | P |
|---|---|---|---|---|
| B1 | Po „Dopisz osobę”, „Zamknij zapisy”, „Odwołaj mecz”, „Rozpocznij turniej” ekran bez zmian do odświeżenia; „Zamknij zapisy” bez potwierdzenia | 🔎 | Opus | P1 |
| B2 | „Wyślij link do zapisu” przy gościu, który zapisał się sam: „Cześć Ola! Ola zapisał(a) Cię…” | ✅ `lib/guestClaim.ts` bierze `zapraszajacy` z wpisu; nie usuwać ponownej wysyłki, rozróżnić zapis samodzielny od dopisania | Sonnet | P1 |
| B3 | Zielona ramka „gość bez konta w składzie”: 4 linie, także przy gościu z e-mailem | 🔎 | Sonnet | P3 |
| B4 | Karta „Mecz gotowy” znika po pierwszym wejściu; brak chwili „brakuje 2 osób” z drogami (przypomnij ekipie, poprzedni skład, otwórz dla okolicy) `×3` | ✅ znane | Sonnet | P1 ❓ zakres |
| B5 | Zapraszanie w czterech miejscach o czterech nazwach; brak kodu QR przy meczu | 🔎 | Sonnet | P2 |
| B6 | „Otwórz dla okolicy” w karcie „Zaproś”, bez wiadomego potwierdzenia; jedna funkcja, cztery nazwy (Publiczne / Widoczne publicznie / Otwórz dla okolicy / otwarty mecz) `×2` | 🔎 | Sonnet | P2 |
| B7 | Brak powiadomienia o zwykłym zapisie gościa `×2` | 🔎 nowy typ = migracja + `ikonyPowiadomien.ts` + `ustawieniaPowiadomien.ts` (`typyPowiadomien.test.ts`) | Sonnet | P2 |
| B8 | Rozliczenia: „Ty · płaci za obiekt 20 zł”, „Zebrano 0 z 20 zł” przy boisku za 280 zł; pusty stan „0 / 0” `×2` | 🔎 boisko / zebrane / brakuje; NIE zmieniać ceny uczestnika (prop. 4 dev) | Opus | P2 |
| B9 | Wiersze składu, rezerwy, próśb w pięciu układach; dwa różne krzyżyki „Odrzuć”; odrzucenie bez potwierdzenia | 🔎 (prop. 3 dev) | Sonnet | P2 |
| B10 | Edycja: „Edytuj wydarzenie”, drugie „Zapisz zmiany” w oknie na dole długiego formularza | 🔎 | Sonnet | P2 |
| B11 | Drobne: „N”/„C” bez podpisu, gracz widzi puste „Niebiescy / Czerwoni · Brak graczy”, „Powtórz mecz” podpowiada dziś zamiast +7 dni, „+” zasłania ostatni wiersz, „org.” | 🔎 | Sonnet | P3 |
| B12 | Długi myślnik w treści powiadomień („na Malcie — 18.02”) | 🔎 teksty z funkcji SQL; `check:docs` sekcja 11 skanuje tylko `frontend/src` | Sonnet | P3 |

## Paczka C. Kreator meczu (Sonnet)

| # | Zgłoszenie | Stan | P |
|---|---|---|---|
| C1 | Podpowiedzi i lupa szukają w dwóch zbiorach: „Orlik Poznań” → „Nie znaleziono”, „Orlik Poz” → Pozezdrze na Mazurach + komunikat o sporcie `×2` | 🔎 jedno wyszukiwanie, najpierw okolica (prop. 4 zaproszenia) | P1 |
| C2 | Adres jako surowy ciąg Nominatim (11 linii w podsumowaniu, 4 w nagłówku, 3–4 w wiadomości) | 🔎 raport dev z 12.12 pokazuje już krótki adres dla obiektu z katalogu; sprawdzić miejsce spoza katalogu | P1 |
| C3 | „Gotówka” zaznacza się sama po wpisaniu kwoty, dotknięcie ją odznacza, podsumowanie mówi „nie wybrałeś metody” | 🔎 `wydarzenia/nowe/page.tsx` ma logikę auto-wyboru (`useRef`, ~254/396/482) | P1 |
| C4 | „Koszt wynajmu obiektu (zł)” + błąd „Podaj koszt od osoby”; w edycji „Koszt od osoby” `×2` | ✅ | P2 |
| C5 | Tytuł na dole kroku 3, „opcjonalnie”, bez podpowiedzi nazwy | 🔎 | P2 |
| C6 | Podsumowanie meczu prywatnego: „Po opublikowaniu mecz od razu jest widoczny” `×2` | ✅ `wydarzenia/nowe/page.tsx` | P2 |
| C7 | Krok 2: przygaszone „Dalej” bez wyjaśnienia i nieprzyklejone; kółka na mapie w dwóch kolorach bez objaśnienia | 🔎 | P3 |
| C8 | Lista rezerwowa domyślnie wyłączona i schowana | ❓ | P2 |

## Paczka D. Link do meczu na czacie (Sonnet)

| # | Zgłoszenie | Stan | P |
|---|---|---|---|
| D1 | Podgląd linku do meczu: tytuł „Bojo, zbierz ekipę, zagraj dziś”; obrazek już per mecz `×2` | 🔎 ❓ co wolno pokazać dla meczu PRYWATNEGO (raport: link zna tylko adresat; minimum „Michał zaprasza Cię na mecz · czw. 18.02, 19:00”) | P1 |
| D2 | Pierwszy ekran gościa (zakładka „Info”) bez dnia, godziny, ceny nad kreską | 🔎 (prop. 3 zaproszenia, prop. 6) | P1 |
| D3 | Treść zaproszenia nie mówi o akceptacji ani sposobie płatności | 🔎 | P3 |

## Paczka E. Słownik i spójność (Sonnet, szeroko i mechanicznie)

| # | Zgłoszenie | Stan | P |
|---|---|---|---|
| E1 | „grupa” obok „ekipa”: „Nowa grupa”, „Mecz w grupie”, „Dodaj do grupy” `×2` | ✅ `WybierzGrupeDialog.tsx`, `grupy/nowe`, `wydarzenia/nowe`, `EventDetailClient.tsx` | P3 |
| E2 | Główny przycisk raz bursztynowy, raz zielony („Opublikuj mecz”, „Zapisz się”, „Przyjmij”, „Wyślij rozliczenie”, „Udostępnij wyniki”, „Powiadom o nowych meczach”) `×3` | 🔎 zieleń zostaje dla stanu („Grasz”) | P2 |
| E3 | Odmiana: „0 gole”, „1 obiektów”, „4 nadchodzących meczów”, „1 gość … nie dowiedzą się”, „do sobota 01:15”, „Przenieść Wojtek Bez Maila” | 🔎 | P3 |
| E4 | „wydarzenie” zamiast „mecz” („Edytuj wydarzenie”) | 🔎 | P3 |
| E5 | Ucięte zakładki (ekipa: „Ustawienia”, turniej, „O Bojo”), samotne kółko „M” nad składem ekipy | 🔎 | P3 |
| E6 | Dolna krawędź: baner cookies 102 px po 2 s, „+”, pasek akcji zasłaniają treść `×2` | 🔎 | P3 |
| E7 | 360 px: „Zaloguj się” w nagłówku wychodzi poza ekran | 🔎 | P3 |
| E8 | Ikony w górnym pasku bez podpisów | ❓ | P2 |

## Paczka F. Szukanie gry

| # | Zgłoszenie | Stan | Model | P |
|---|---|---|---|---|
| F1 | Alert o nowych meczach wymaga konta, zapis na mecz nie `×2` | ❓ nowa tabela, RLS, potwierdzenie e-maila, wypis z linku | Opus | P1 |
| F2 | Dwa ekrany szukania: `/wydarzenia` („Znajdź mecz”) i `/mapa?gry=1` („Szukaj”) `×2` | ❓ który zostaje | Sonnet | P2 |
| F3 | Pusty i prawie pusty wynik: brak miasta, zdania wyjaśnienia, turniejów, „załóż własny” | 🔎 dev mówi, że pusty wynik jest już uczciwy; zostaje przypadek „1 mecz w Polsce” (prop. 2) | Sonnet | P1 |
| F4 | Karta meczu bez ceny; „Brakuje 2 · jutro” nie wyróżnia się | 🔎 (prop. 8) | Sonnet | P2 |
| F5 | Literówka „Poznna” wygląda jak brak meczów, licznik „0 / 0” | 🔎 | Sonnet | P3 |
| F6 | „Pytania”: do meczu publicznego dołączy „każdy zalogowany gracz”, a mecz ma „Dołącz bez konta” | 🔎 tekst | Sonnet | P3 |

## Paczka G. Pierwsza wizyta i nawigacja (Sonnet, prawie całość ❓)

| # | Zgłoszenie | Stan | P |
|---|---|---|---|
| G1 | Strona główna mówi tylko do organizatora; brak zdania „Bojo to…” i trzech wejść | ❓ pierwszy ekran zmieniany 04–11.12 decyzjami właściciela (#568) | P1 |
| G2 | 14 ekranów, misja ×2, te same pytania na czterech stronach; połączyć „O Bojo” z „Dlaczego Bojo” | ❓ | P1 |
| G3 | Menu inne na telefonie i komputerze, „Mecze” otwiera ekran „Szukaj”, na własnym meczu świeci „Szukaj”, brak „Jak działa” `×2` | ❓ | P2 |
| G4 | „Bojo na Product Hunt” w stopce | ❓ `SiteFooter.tsx` | P3 |
| G5 | Kafel „9 Turnieje” liczy 2 zakończone | 🔎 | P3 |
| G6 | Ogólny tytuł karty przeglądarki na kreatorze, logowaniu, „Moich meczach”, profilu | 🔎 | P3 |
| G7 | Karta meczu na stronie głównej z nazwą obiektu zamiast tytułu | 🔎 | P3 |

## Paczka H. „Moje mecze” i komputer (Sonnet, ❓)

| # | Zgłoszenie | Stan | P |
|---|---|---|---|
| H1 | „Moje mecze” to lista, nie pulpit: sekcje Organizujesz / Grasz / Ekipy, następny krok na karcie (prop. 4) | ❓ | P1 |
| H2 | Komputer 1280 px: kolumna ~500 px, „Moje mecze” przyklejone do lewej (prop. 6 dev) | ❓ | P2 |
| H3 | Ładowanie strony meczu 6–14 s, „Moje mecze” 3–4 s | 🔎 tylko dev; porównać z `raport-wydajnosci.yml` na produkcji | P2 |

## Paczka I. Ekipy (Sonnet)

| # | Zgłoszenie | Stan | P |
|---|---|---|---|
| I1 | Ekipa u osoby bez zaproszenia: tekst dla założyciela („Wrzuć pierwszy termin…”), brak wyjaśnienia (prop. 5 dev) | 🔎 bez zmiany prywatności: „Dołącz” = prośba, nie członkostwo | P2 |

## Paczka J. Turnieje (Sonnet, drobne)

| # | Zgłoszenie | Stan | P |
|---|---|---|---|
| J1 | Widoczność „Publiczny” domyślnie, w zwiniętej sekcji | 🔎 przenieść nad „Utwórz turniej” | P2 |
| J2 | „Zakończ ligę”, „Sezon trwa”, `/ligi/…` w turnieju | ⛔ tester założył turniej w formacie „liga” (#569 „Liga to liga”). Sprawdzić tylko, czy format nie jest domyślny albo mylący przy wyborze | P3 |
| J3 | „Ułożysz go w Edytuj → Terminarz”, zakładka nazywa się „Ustawienia” | ✅ `turnieje/[id]/panel/PanelClient.tsx` | P3 |
| J4 | Nazwa drużyny po cichu ucinana do 40 znaków, „4 drużyny gra”, „0 z 0 opłaciło wpisowe”, „Samobój” w kolorze błędu | 🔎 | P3 |

## Paczka K. Profil (Sonnet)

| # | Zgłoszenie | Stan | P |
|---|---|---|---|
| K1 | „Usuń konto” przy nadchodzących meczach nie mówi, co się z nimi stanie | 🔎 tylko tekst, logika usuwania bez zmian | P2 |
| K2 | Edycja profilu = imię i nazwisko; ucięte nazwisko w profilu | ❓ | P3 |

---

## Kolejność i modele

| Krok | Zakres | Model | Dlaczego tak |
|---|---|---|---|
| 1 | Paczka 0 (S1, S2) | Opus | Migracja + RLS + test; jedyna dziura bezpieczeństwa |
| 2 | A1–A3, B1 | Opus | Stany zapisu i odświeżanie w `EventDetailClient.tsx` (~6000 linii) |
| 3 | Szybkie poprawki: B2, B3, B12, C4, C6, E1, E3, E4, F6, J3, J4 | Sonnet | Teksty i drobne warunki, jeden PR |
| 4 | Paczka C (C1–C3, C5, C7) | Sonnet | Kreator; C1 i C3 najpierw odtworzyć |
| 5 | A4–A7, D2, D3 | Sonnet | Ekrany gościa według makiet |
| 6 | B8 | Opus | Płatności |
| 7 | B5, B7, B9–B11, E2, E5–E7 | Sonnet | Strona organizatora i spójność wyglądu |
| 8 | Po decyzjach: F1 (Opus), D1, B4, B6, C8, F2–F5, G, H, I1, K | wg tabel | |

Każdy krok to osobna sesja i jeden PR. Sesja czyta TEN plik, nie raporty.
