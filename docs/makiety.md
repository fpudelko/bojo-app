# Makiety nowego wyglądu — kierunek A („tablica wyników”)

Stan na: 2026-12-04. Dokument roboczy, do usunięcia razem z makietami po wdrożeniu.

## Po co

Właściciel zgłosił, że Bojo „wygląda jak wygenerowane w AI i budzi małe zaufanie”.
Diagnoza (rozmowa 2026-12-04): landing złożony z szablonu (nadtytuł wersalikami +
wyśrodkowany nagłówek + siatka sześciu kart z ikonką), „Wczesny etap” cztery razy
na pierwszym ekranie, zero prawdziwych ludzi i zdjęć, aplikacja wygląda jak panel
ustawień. Z trzech kierunków hero (tablica wyników / zdjęcie ekipy / wątek przed i po)
właściciel wybrał **A** i poprosił o wszystkie ekrany w tym stylu, do obejrzenia na dev.

## Gdzie oglądać

`/makiety` na podglądzie Vercela (każda gałąź dostaje własny adres, baza dev) albo
lokalnie (`npm run dev`, `http://localhost:3000/makiety`). Na produkcji trasa zwraca 404
(`process.env.VERCEL_ENV === 'production'` w `app/makiety/layout.tsx`), w `robots.ts`
jest zablokowana, ma `noindex`.

Ekrany linkują do siebie jak prototyp; pasek ‹ › przy prawej krawędzi przełącza po
kolei. Szerokość okna wybiera wersję: telefon do 767 px, od `md:` komputer.

## Co tam jest

Spis i kolejność: `frontend/src/components/makiety/rejestr.tsx`. Klocki wspólne
(licznik, kropki składu, nawigacje, ikony, paleta jako klasy) w `wspolne.tsx`,
ekrany w `ekrany/*.tsx`. Wszystko statyczne: zero zapytań do bazy, dane zmyślone.

## Zasady kierunku A

- **Licznik zapisów jest znakiem marki.** Duże cyfry Bricolage („9 / 10”) wracają na
  hero, stronie meczu, liście, pinezkach mapy i w podglądzie linku.
- **Ciemna zieleń jako tło** (`#061d12`, karty `#0b2a1a`, ramki `#1d4a32`), delikatne
  linie boiska w tle sekcji otwierających.
- **Bursztyn (`accent-500`) = twój następny ruch:** główny przycisk, wolne miejsce,
  „ostatnie miejsce”. Nic innego.
- Znaczenia kolorów z AGENTS.md bez zmian: różowy tylko wiadomości (liczba), niebieski
  akceptacja i komplet, pomarańczowy nowość (kropka), szary zamknięte zapisy, zielona
  liczba meczów. Czerwony wyłącznie przy usuwaniu i odwoływaniu.

## Sparingi (makieta 2026-12-28, funkcja NIE istnieje)

Ekrany `sparing-*` (`ekrany/sparingi.tsx`) to projekt nowej funkcji, nie nowy wygląd.
Ustalone z właścicielem: ogłoszenia stoją między otwartymi meczami w „Szukaj”, wszystkie
sporty z filtrów, na start drużyny 18+. Ogłoszenie wystawia OSOBA i podaje samą nazwę
drużyny; istniejąca ekipa jest tylko skrótem, który tę nazwę wypełnia.

**Nie wciskamy ekipy** (uwaga właściciela po pierwszej wersji). Kapitan zbiera SKŁAD na ten
sparing: osobny link dla swoich, limit miejsc na stronę, dopisywanie ręczne, także zanim
znajdzie się rywal. „Zapisz ten skład jako ekipę” to jedna cicha linijka pod składem,
widoczna dopiero, gdy zebrała się ponad połowa. Nie ma jej w formularzu, po publikacji ani
w oknie akceptacji. Wniosek dla budowy: dwa składy z osobnymi limitami i kapitanami
należą do PIERWSZEJ wersji, zwykły mecz ze wspólną pulą nie wystarczy.

**Strona sparingu to strona meczu** (prośba właściciela 2026-12-28): ten sam szkielet co
`EventDetailClient` we wszystkich trzech widokach (obcy kapitan, organizator, zawodnik).
Różnice tylko tam, gdzie muszą być: tytuł z dwiema drużynami, zgłoszenia
DRUŻYN w miejscu próśb o dołączenie, jedna duża karta naraz („Brakuje rywala”, potem
„Brakuje N”). „Zagramy” jest niebieskie jak „Poproś o miejsce”, bo wymaga akceptacji.
**Drużyny nie widzą nawzajem składu ani liczby
zapisanych**, w obie strony. W tekstach zgłoszenie się „akceptuje”, nie „wybiera rywala”.

**„Tylko z potwierdzonym numerem telefonu”**: przełącznik w formularzu i pod zębatką, nazwa
jak w zwykłym meczu. Domyślnie WŁĄCZONY (decyzja właściciela). Numer potwierdzają kodem
z SMS-a OBAJ kapitanowie (nie zawodnicy), raz na konto: ogłaszający przy publikacji, rywal
przy zgłoszeniu. Ogłaszający widzi numer przy zgłoszeniu, rywal dopiero po akceptacji.

Kody SMS działają od 2026-12-28 (`236`, `239`), ale tylko przy ZAPISIE NA MECZ. Do sparingu
trzeba dołożyć: wysyłkę kodu bez istniejącego meczu (ogłaszający potwierdza numer, zanim
ogłoszenie powstanie; dziś `wyslij_kod_telefonu()` wymaga `event_id`), wymóg także dla
organizatora (`pilnuj_wymaganego_telefonu()` go pomija) i sprawdzenie przy zgłoszeniu drużyny.
Potwierdzenie konta, okno z kodem i limity są wspólne: kto potwierdził numer w meczu,
nie robi tego drugi raz.

Istniejące alerty nie wysyłają sparingów bez zgody.

## Otwarte decyzje

- Ciemny motyw dla całej aplikacji czy tylko dla landingu i tablicy meczu.
- Prawdziwe zdjęcia (orlik wieczorem) i cytat organizatora: miejsca oznaczone `[…]`.
- Kolejność wdrożenia: proponowana strona meczu i lista gier (najczęściej oglądane).

## Czego NIE robić

Nie importować niczego z `components/makiety` do prawdziwych ekranów. Wdrożenie
kierunku to przepisanie istniejących komponentów, a makiety znikają z repo w tym
samym PR, w którym ostatni ekran przejdzie na nowy wygląd.
