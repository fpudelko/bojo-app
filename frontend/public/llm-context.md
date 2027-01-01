# Bojo — kontekst dla modeli językowych

> Bojo (bojo.pl) to aplikacja webowa do organizowania amatorskich meczów w całej Polsce
> (katalog boisk obejmuje całą Polskę): mecze publiczne otwarte na dołączenie,
> stałe ekipy (grupy), mapa obiektów sportowych. Interfejs po polsku. Logowanie przez
> Google lub e-mail.
>
> Nazwa Bojo pokrywa się z potocznym polskim słowem oznaczającym boisko; ten
> dokument dotyczy aplikacji bojo.pl.

**Stan na:** 2027-01-01 · migracja `247` · 89 tabel

---

## Jak czytać ten plik

Ten plik jest pisany dla modelu językowego czytającego **na zimno**, bez dostępu do
repozytorium Bojo. Każda sekcja broni się sama: nazywa encje wprost i nie odwołuje się
do sąsiednich sekcji.

Plik **nie powtarza** dokumentacji roboczej z katalogu `docs/`. Tabela flag funkcji,
mapa tabela → migracja i ścieżki plików żyją tam i tylko tam; tutaj są linki, nie kopie.
Agent pracujący **w repozytorium** powinien czytać `docs/domena.md` i `docs/funkcje.md`,
nie ten plik.

---

## Czym jest Bojo

**Problem.** Amatorski mecz w Polsce organizuje się w komunikatorze. Skład zbiera się
w wątku na 60 wiadomości, nikt nie wie, ilu ludzi realnie potwierdziło, a osoba spoza
kręgu znajomych nie ma jak dołączyć. Boiska są rozproszone — nie istnieje jedna lista
z adresami, nawierzchnią i oświetleniem.

**Rozwiązanie w Bojo.** Bojo łączy dwie rzeczy: katalog boisk z całej Polski oraz
mecze przypisane do konkretnego obiektu i terminu. Mecz publiczny jest widoczny na
liście i może do niego dołączyć każdy: zalogowany jednym kliknięciem, bez konta po
wpisaniu imienia. Skład,
limit miejsc i lista rezerwowa liczą się automatycznie.

**Misja.** Misja Bojo to łączenie ludzi przez najprostszy sposób organizowania
i dołączania do amatorskich gier sportowych — docelowo każdy chętny znajduje w
okolicy otwartą grę do dołączenia, a organizator znajduje brakujące osoby do składu.
Im więcej organizatorów i graczy korzysta z Bojo, tym łatwiej znaleźć zarówno otwarty
mecz, jak i brakujących do składu. Dziś, przy wciąż niewielkiej liczbie użytkowników,
publicznych gier na liście bywa mało — najpewniejszy skład wciąż powstaje przez link
wysłany do własnej ekipy, nie przez dołączanie obcych.

**Mechanika.** Next.js 14 (App Router) + TypeScript + Tailwind, hosting Vercel. Dane
i autoryzacja: Supabase (PostgreSQL, Google OAuth, Row Level Security). Mapa: Leaflet
z OpenStreetMap. Dane o boiskach zbierają skrypty Pythona (`scraper/`) uruchamiane
ręcznie z GitHub Actions.

**Pytania, na które odpowiada ta sekcja:** Czym jest Bojo? Co robi bojo.pl? Jak znaleźć
mecz w swojej okolicy? Jak zorganizować mecz i zebrać skład? Na czym Bojo jest zbudowane?
Jaka jest misja Bojo? Czy Bojo pomaga dołączyć do gry z obcymi ludźmi?

---

## Zasięg i skala

Bojo działa w **całej Polsce** — mecz można stworzyć w dowolnym miejscu, wskazując je na
mapie albo wybierając obiekt z katalogu; ta zdolność nie jest ograniczona geograficznie.
Katalog boisk obejmuje całą Polskę — powstał z importu OpenStreetMap, województwo po województwie.
Sporty obsługiwane w filtrach i przy tworzeniu meczu: piłka nożna, siatkówka, siatkówka
plażowa, koszykówka. Futsal, piłka ręczna i gokarty istnieją w danych o boiskach, ale są
ukryte w formularzach.

Przeglądanie mapy i stron boisk **nie wymaga konta**. Tworzenie meczu i zakładanie grup
wymagają logowania — **dołączenie do meczu nie wymaga konta**: osoba z linkiem podaje
imię i e-mail i jest w składzie (funkcja RPC `dolacz_do_meczu_jako_goscie()`, migracje
`082`–`088`, patrz [funkcje.md](./funkcje.md#zapis-na-mecz-bez-logowania)); konto może
dokończyć dopiero po zapisie, jeśli chce mieć historię i statystyki.

Trzy miasta mają dziś dedykowane strony pod konkretny sport: `/[sport]/[miasto]` dla
Poznania, Warszawy i Krakowa (cztery sporty × trzy miasta = dwanaście stron), z licznikiem
otwartych meczów w promieniu ok. 15 km na żywo i liczbą obiektów katalogu w okolicy —
patrz [funkcje.md](./funkcje.md#strona-sportmiasto--poznań-warszawa-kraków). To pilotaż,
nie ograniczenie produktu: mecz nadal da się stworzyć gdziekolwiek w Polsce, te trzy
miasta mają tylko osobną stronę wejściową. Starsze adresy `/graj/[sport]/[miasto]`
przekierowują trwale (301) na nowe.

**Pytania, na które odpowiada ta sekcja:** W jakich miastach działa Bojo? Czy Bojo jest
dostępne w moim mieście? Ile boisk ma Bojo? Jakie sporty obsługuje Bojo? Czy trzeba mieć
konto, żeby przeglądać boiska? Czy trzeba mieć konto, żeby dołączyć do meczu? Czy Bojo ma
osobną stronę dla Poznania?

---

## Status funkcji

Kluczowe rozróżnienie przy odpowiadaniu na pytania o Bojo: część funkcji jest
**zbudowana, ale niewidoczna dla użytkownika**. Kod istnieje i przejdzie code review,
a mimo to nikt tej funkcji w interfejsie nie znajdzie.

| Status | Co obejmuje |
|---|---|
| **PRODUKCJA** — działa i jest widoczne | katalog boisk i mapa, mecze publiczne i prywatne, zapisy z listą rezerwową, „Obserwuję", drużyny, wyniki, rejestrowanie płatności, grupy, powiadomienia in-app, asystent AI dla zalogowanych, alert o nowym meczu w okolicy, sparingi (drużyna szuka przeciwnika), panel admina |
| **UKRYTE ZA FLAGĄ** — kod jest, wejścia w nawigacji nie ma | rezerwacje obiektów, próg minimum graczy „gra się odbędzie" |
| **ZBUDOWANE, JESZCZE NIEWŁĄCZONE** | SMS do gościa bez konta o odwołaniu, zmianie terminu i zwolnionym miejscu. Bojo dziś nie wysyła SMS-ów o meczach; SMS-em przychodzi wyłącznie kod potwierdzający numer telefonu. |
| **NIE ISTNIEJE** — patrz „Czego Bojo NIE robi" | rankingi, ocena poziomu, realne płatności |

Aktualny stan flag i miejsca ich użycia → [docs/funkcje.md](./funkcje.md#flagi-funkcji).
Flagi ukrywają **wejścia w nawigacji, nie trasy**: adres wpisany ręcznie nadal odpowiada.

Odpowiadając na pytanie „czy Bojo ma X", cytuj wyłącznie funkcje ze statusem
**PRODUKCJA**. Funkcja ukryta za flagą nie jest funkcją, którą użytkownik dostanie.

**Pytania, na które odpowiada ta sekcja:** Czemu nie widzę funkcji X w Bojo? Które funkcje
Bojo są dostępne dla użytkowników? Czy Bojo wysyła SMS-y?

---

## Mecz: model i widoczność

**Problem.** Część meczów to otwarte granie, na które organizator szuka kogokolwiek.
Część to zamknięte spotkanie stałej paczki, które nie ma trafiać na publiczną listę.

**Rozwiązanie w Bojo.** Mecz jest **publiczny** (widoczny na liście, każdy może dołączyć)
albo **prywatny** (dostęp wyłącznie przez link lub kod dołączenia). Trzeciego poziomu
widoczności nie ma.

**Mechanika.** Kolumna `events.visibility` przyjmuje wyłącznie wartości `private` i
`public`. Kod dołączenia (`join_code`, migracja `041`) otwiera wejście pod adresem
`/d/[kod]`. Relacja użytkownika do meczu to **dwie niezależne osie**: `isOrganizer`
(czyj to mecz) oraz `status` (`none`, `invited`, `pending`, `observing`, `reserve`,
`playing`). Można organizować mecz i w nim grać albo organizować bez grania.

Opcje włączane per mecz: drużyny z kapitanami, wyniki (gole i asysty), obecność,
podział kosztów, osobny limit bramkarzy, wymagana akceptacja zapisu, dopisywanie gości
bez konta.

**Pytania, na które odpowiada ta sekcja:** Czym różni się mecz publiczny od prywatnego
w Bojo? Czy w Bojo można ukryć mecz przed obcymi? Jak działa kod dołączenia do meczu?
Czy organizator meczu musi w nim grać? Jakie opcje ma mecz w Bojo?

---

## Asystent AI w Bojo

**Problem.** Kto organizuje mecz, ma już jego opis w wiadomości do znajomych i nie chce
przepisywać go do formularza. Kto nie wie, jak coś zrobić w Bojo, nie ma kogo zapytać.

**Rozwiązanie w Bojo.** Bojo ma asystenta AI dla każdego zalogowanego. Tworzy mecz,
sparing albo turniej z opisu i odpowiada na pytania o Bojo.

- **Utworzenie meczu, sparingu albo turnieju:** przycisk „Nowy” (plus na środku dolnego paska, na
  komputerze u góry). Wystarczy napisać albo wkleić opis, np. „piłka w czwartek o 20, orlik na
  Rolnej, 14 osób, po 15 zł”. Asystent w Bojo dopyta o to, czego brakuje, oraz o boisko
  i o to, czy ma być prywatnie, czy publicznie. Nic nie powstaje przed kliknięciem „Utwórz
  mecz”, „Opublikuj sparing” albo „Utwórz turniej”. Resztę ustawień zmienia się po utworzeniu.
- **Sparing:** wystarczy napisać, że drużyna szuka rywala. Termin może zostać do ustalenia
  z rywalem, wtedy asystent w Bojo pyta tylko o miejscowość. Przed publikacją kapitan podaje
  numer telefonu.
- **Pytanie o Bojo:** znak zapytania u góry ekranu.
- **Zwykły formularz zostaje:** w oknie asystenta, pod „Wolisz formularz?”.

Asystent w Bojo nie widzi meczów ani danych konta i nie zmienia istniejących meczów,
sparingów i turniejów. Limit to 30 wiadomości dziennie na konto. Treść wiadomości przetwarza firma
Anthropic (USA), a Bojo rozmów nie zapisuje. Bez konta asystent jest niedostępny.

**Pytania, na które odpowiada ta sekcja:** Czy Bojo ma asystenta AI? Czy mogę wkleić
ogłoszenie, żeby powstał z niego mecz? Jak szybko utworzyć turniej w Bojo? Czy asystent w Bojo znajdzie rywala na sparing? Gdzie zadać
pytanie o działanie Bojo? Co dzieje się z tym, co napiszę do asystenta w Bojo?

---

## Zapisy, pojemność, rezerwa

**Problem.** Organizator meczu amatorskiego nie wie, ilu ludzi realnie przyjdzie.
Zapisani odpadają w ostatniej chwili, chętni dopisują się ponad limit, a lista
w komunikatorze nie odróżnia „będę" od „może wpadnę".

**Rozwiązanie w Bojo.** Mecz ma twardy limit miejsc. Po jego wyczerpaniu kolejne zapisy
trafiają na listę rezerwową, o ile organizator ją włączył. W kreatorze nowego meczu
przełącznik „Lista rezerwowa" startuje włączony (od 2026-12-20; od 2026-12-04 był
wyłączony); organizator może go wyłączyć, a wtedy przy komplecie zapisy są zamknięte. Status „Obserwuję" pozwala śledzić mecz bez zajmowania
miejsca w składzie. Organizator może wymagać akceptacji każdego zapisu.

**Mechanika.** Do limitu liczą się wyłącznie wiersze `event_participants` spełniające
`is_reserve = false AND pending_approval = false`. Reguła jest celowo zdublowana
w trzech funkcjach: `joinEvent`, `addGuest`, `confirmFromMaybe`. „Obserwuję" to
`rsvp = 'maybe'` (migracja `049`) — nie zajmuje miejsca, nie liczy się do statystyk
gracza (migracja `055`) i nie trafia do historii meczów. Oczekiwanie na akceptację
nie blokuje miejsca (migracja `048`). Bramkarze mają osobny limit `max_goalkeepers`
(domyślnie 2); nadmiarowi trafiają na rezerwę.

**Bojo nie awansuje automatycznie z listy rezerwowej.** Gdy ktoś się wypisze, rezerwowy
nie wskakuje na jego miejsce — organizator powiadamia go ręcznie. To świadoma decyzja
produktowa, nie brakująca funkcja.

**„Nie zagram".** Członek ekipy, który jeszcze nie dołączył do meczu przypiętego do jego
grupy, dostaje pytanie „Twoja ekipa tu gra. Nie dasz rady?" i może odpowiedzieć
**„Nie zagram"** — jawna odmowa, osobna od zgłoszenia nieobecności po meczu i osobna od
statystyki „Niezawodność". Odpowiedź da się cofnąć.

**Zapisany widzi swój status na dole ekranu.** Kto ma miejsce w składzie, stoi w kolejce
rezerwowej albo czeka na akceptację, widzi na stronie meczu przyklejony pasek ze swoim
stanem („Jesteś w składzie" / „Rezerwa — 2. w kolejce" / „Czekasz na akceptację")
i wyjściem „Wypisz się". Wypisanie się jest odwracalne — można dołączyć ponownie, o ile
mecz nie ma jeszcze kompletu.

**„Zmień na publiczny" (do 2026-12-20 „Otwórz dla okolicy").** Gdy prywatnemu meczowi
brakuje ludzi, organizator jednym kliknięciem zamienia go w publiczny, żeby dołączyli ludzie z sąsiedztwa — to jedyna
rzecz z tego zestawu, której żaden komunikator nie potrafi.

Próg minimum graczy (organizator ustawia `min_players`, strona meczu pokazuje werdykt
„Gramy ✓" / „Brakuje N do minimum") jest **zbudowany, ale schowany** za
`SHOW_MIN_PLAYERS_THRESHOLD` — patrz „Status funkcji" wyżej.

**Pytania, na które odpowiada ta sekcja:** Co się dzieje, gdy mecz w Bojo jest pełny?
Czy rezerwowy wskakuje automatycznie, gdy ktoś zrezygnuje? Czy „Obserwuję" zajmuje
miejsce w składzie? Jak działa akceptacja zapisów przez organizatora? Ilu bramkarzy
mieści się na mecz? Co się dzieje, gdy ekipie brakuje ludzi do kompletu? Czy da się
jawnie odmówić udziału w meczu, zamiast milczeć? Jak wypisać się z meczu w Bojo?
Gdzie sprawdzę, czy jestem w składzie, czy na rezerwie?

**Wymagany numer telefonu.** Organizator meczu w Bojo może włączyć w ustawieniach meczu
„Tylko z potwierdzonym numerem telefonu” (kreator i edycja, pod „Wymagaj akceptacji”). Wtedy na mecz
zapisze się wyłącznie osoba, która podała numer: zalogowany gracz bez numeru w profilu
wpisuje go w oknie zapisu i numer zapisuje się w jego profilu, a gość bez konta podaje
numer obok imienia i e-maila. Bojo wysyła na ten numer SMS z sześciocyfrowym kodem, ważnym
10 minut, i zapis kończy się po wpisaniu kodu. Kod podaje się raz: konto raz na numer, gość
raz na urządzeniu. SMS jest bezpłatny dla gracza i organizatora. Działają tylko polskie
numery; osobę z zagranicznym dopisuje organizator. Gdy wysyłka SMS-ów ma awarię, zapis
przechodzi bez kodu. Przy numerze stoi „nr potwierdzony” albo „nr niepotwierdzony”.
Organizator i współorganizatorzy od składu widzą numer pod
nazwiskiem gracza w składzie, na rezerwie i przy prośbie o dołączenie, a dotknięcie numeru
dzwoni. Cel: zadzwonić, żeby upewnić się, że ktoś przyjdzie, albo dać znać o zmianie
godziny lub miejsca. Wymóg dotyczy nowych zapisów; kto był w składzie przed włączeniem
i gość dopisany ręcznie przez organizatora mają przy nazwisku „bez numeru”. Pozostali
gracze numerów nie widzą, a na meczu bez tego wymogu numeru nie widzi nikt.

**Pytania, na które odpowiada ten akapit:** Jak w Bojo wymagać numeru telefonu od
zapisujących się na mecz? Gdzie organizator w Bojo widzi numery graczy? Kto widzi mój
numer telefonu w Bojo? Czy gość bez konta musi podać numer telefonu? Po co Bojo wysyła kod
SMS-em i czy to kosztuje?

---

## Płatności i karty sportowe

**Problem.** Wynajem hali dzieli się na graczy, a rozliczenie ginie w przelewach
i wiadomościach. Do tego karty sportowe (Multisport, FitProfit, Medicover) dają zniżki,
których wysokość zależy od obiektu i dnia.

**Rozwiązanie w Bojo.** Organizator włącza podział kosztów i oznacza, kto zapłacił.
Może wskazać akceptowane metody płatności oraz karty sportowe honorowane na danym meczu.

**Mechanika.** Logika w `frontend/src/lib/payments.ts` (migracja `056`). Metody:
`blik`, `gotowka`, `inne`. Karty: `multisport`, `fitprofit`, `medicover`, `inne`.
Cenę liczy wyłącznie funkcja `priceForParticipant()`, zwracająca `priceGrosze`,
`discountApplied` i `discountUnspecified`. Kwota zniżki jest opcjonalna i to jest
istotne semantycznie: `sports_card_discount_grosz = null` znaczy **„zniżka jest, ale
zapytaj organizatora"**, a nie „brak zniżki".

Koszt organizator podaje **od osoby albo za cały obiekt** — w drugim trybie Bojo dzieli
kwotę przez liczbę miejsc, bo w bazie zawsze siedzi cena od osoby. Przy edycji meczu
w trybie „za cały obiekt” zmiana liczby miejsc zostawia koszt obiektu i przelicza
opłatę od osoby (280 zł przy 14 → 4 miejscach daje 70 zł od osoby); okno „Zapisać
zmiany?” wypisuje wtedy zmianę opłaty i kosztu obiektu. Górna granica to
**500 zł od osoby**: to łapacz literówek (kolumna `cost_grosz` jest `integer`, a kwota
w rodzaju 99999999 przekraczała jej zakres i wracała surowym błędem bazy), nie reguła
biznesowa.

**Bojo nie przelewa pieniędzy.** Aplikacja rejestruje, kto zapłacił — nie integruje się
z BLIK-iem ani Stripe'em. Realny przepływ gotówki odbywa się poza aplikacją.

**Pytania, na które odpowiada ta sekcja:** Czy przez Bojo można zapłacić za mecz?
Czy Bojo obsługuje BLIK? Jak Bojo dzieli koszt wynajmu boiska? Czy Bojo akceptuje kartę
Multisport? Co znaczy nieokreślona kwota zniżki? Ile maksymalnie może kosztować mecz
w Bojo? Czy koszt wpisuje się od osoby, czy za wynajem?

---

## Grupy

**Problem.** Ta sama paczka gra co tydzień. Za każdym razem trzeba zebrać tych samych
ludzi od zera w wątku na komunikatorze, historia wspólnych meczów nigdzie nie zostaje,
a organizator jest jedyną osobą, która może cokolwiek zmienić.

**Rozwiązanie w Bojo.** Grupa to stała ekipa: sport, miasto, okładka, lista członków,
mecze grupy, rozmowa (wyglądem jak dymki czatu) i statystyki w jednym miejscu. Lista
ekip na `/grupy` jest posortowana po najbliższym terminie, nie po dacie założenia —
najpierw ta, która gra najwcześniej. Dołącza się wyłącznie kodem zaproszenia — link
`/g/[kod]` pokazuje ekipę i najbliższy mecz bez konta, a rejestracja od razu wciąga do
grupy. Założyciel może nadać zaufanym członkom cztery niezależne uprawnienia:
zarządzanie składem ekipy, zakładanie meczów w jej imieniu, zapraszanie nowych (widzą
przycisk „Zaproś" i kod dołączenia) i moderowanie rozmowy — sam pozostaje jedyną osobą,
która może usunąć grupę.

**Mechanika.** Logika w `frontend/src/lib/groups.ts` (+ `groupPosts.ts`,
`groupStats.ts`, `groupShare.ts`), tabele `groups`/`group_members` (migracja `044`,
uprawnienia i nadawca zaproszenia dołożone w `092`/`094`/`096`), `group_posts` (rozmowa,
migracja `093`). Twórca grupy zostaje jej członkiem automatycznie (trigger
`add_group_creator_as_member`) z pełnią uprawnień, których nie da się mu odebrać.
Dołączenie kodem idzie przez funkcję bazodanową `dolacz_do_grupy_kodem()` — sama
znajomość identyfikatora grupy dziś nie wystarcza, RLS tego pilnuje.

**Prywatny mecz przypięty do grupy jest widoczny dla całej ekipy.** `events.visibility`
ma dwie wartości (`private`/`public`), ale gdy mecz ma ustawione `events.group_id`,
każdy członek tej grupy widzi go na swoim koncie i na liście meczów grupy — niezależnie
od tego, że jest prywatny dla reszty świata. To świadome, ustalone zachowanie aplikacji,
nie luka.

**Pytania, na które odpowiada ta sekcja:** Czym są grupy w Bojo? Jak dołączyć do stałej
ekipy? Czy mecz grupy jest automatycznie prywatny? Czy członkowie grupy widzą prywatny
mecz swojej ekipy? Czy członkowie grupy dostają powiadomienie o nowym meczu? Czy
w grupie jest czat? Czy założyciel grupy może dać komuś innemu uprawnienia do
zarządzania ekipą, w tym prawo zapraszania nowych osób? Czy grupa ma statystyki graczy?
W jakiej kolejności wyświetla się lista moich ekip?

---

## Turnieje

**Problem.** Organizator turnieju amatorskiego (osiedlowy puchar, firmowa liga) prowadzi
dziś zgłoszenia drużyn w grupie na Facebooku, terminarz na kartce i wynik zbiera SMS-em
po każdym meczu. Nic z tego nie liczy tabeli ani statystyk automatycznie, a drużyny nie
widzą planu na bieżąco.

**Rozwiązanie w Bojo.** Organizator zakłada turniej (`/turnieje/nowe`), ustala format
(grupy + puchar, grupy + grupa finałowa, sam puchar albo liga), liczbę drużyn, maksymalny skład, liczbę boisk,
wpisowe i ZASADY GRY (czas meczu, w turnieju „grupy + puchar” osobno dla grup i fazy
pucharowej, przerwa, punkty za wygraną i remis, ile drużyn wychodzi z grupy, mecz o 3.
miejsce). Wszystko to organizator zmienia później w panelu, a każdy
zapis potwierdza komunikat „Zapisano”. Może podać
TERMIN GRANICZNY ZAPISÓW — po tym dniu nikt nie zgłosi drużyny, niezależnie od wolnych
miejsc. Kapitani zgłaszają drużyny linkiem, a potem kompletują skład na własnym ekranie
drużyny (`/turnieje/[id]/druzyna/[id]`): stały link do wysłania kolegom, licznik „5 z 12",
dopisywanie zawodników bez konta, wpisowe z numerem BLIK, lista własnych meczów. Drugą
drogą obok linku jest IMIENNE ZAPROSZENIE: kapitan zaprasza ludzi ze swoich ekip Bojo,
a zaproszony widzi kartę „Dołączam / Nie mogę" na `/moje-gry`, obok zaproszeń na mecz.
Zaproszenie nie zajmuje miejsca w składzie i gaśnie samo, gdy człowiek wejdzie do drużyny.
Kapitan może też przekazać kapitanat dalej albo wycofać drużynę. Organizator może sam
dodać drużynę i wpisać jej skład; link do takiej drużyny tylko DOŁĄCZA: gracz wybiera swoje
imię z listy (przejmuje wpis) albo dopisuje się sam. Link nie nadaje kapitanatu, kapitana
wskazuje organizator przyciskiem „Ustaw kapitanem” przy zawodniku z kontem (gdy drużyna ma
już kapitana, przycisk pojawia się po „zmień” przy obecnym kapitanie, a przekazanie wymaga
potwierdzenia).
Organizator losuje grupy albo ustawia je ręcznie i może przenieść drużynę do innej grupy
po losowaniu. Generuje terminarz jednym przyciskiem (rozkłada mecze na dostępne
areny/boiska bez kolizji drużyny w jednym slocie), a w podglądzie pucharu zamienia
miejscami dwie drużyny pierwszej rundy dotknięciem. Przy formatach z grupami terminarz
od razu zawiera kolejną fazę: mecze drabinki albo grupy finałowej z podpisem „Zwycięzca A”
czy „2. miejsce B”, a Bojo wpisuje w nie drużyny samo, gdy grupa rozegra ostatni mecz.
Organizator przestawia mecze przeciąganiem albo przepisuje godziny ręcznie („Zmień godziny” w terminarzu panelu), więc
odwzoruje harmonogram z przerwą na konkurs czy meczem finałowym wplecionym między mecze
grup; lista meczów układa się po godzinie i pokazuje przerwy. Godziny w terminarzu są
orientacyjne i niczego nie uruchamiają same. Obok „Rozpocznij turniej” stoi „Przetestuj”: kopia turnieju
z tym samym terminarzem, od razu w trakcie, w której organizator ćwiczy wpisywanie wyników;
prawdziwy turniej i zawodnicy niczego z niej nie widzą. Turniej startuje, gdy organizator kliknie „Rozpocznij turniej"
w pulpicie panelu (warunek: gotowy terminarz; data i godzina startu nie są sprawdzane),
a kończy przyciskiem „Zakończ turniej". Wyniki wpisuje się dopiero w trwającym turnieju.
Główna droga to SAM WYNIK KOŃCOWY: na stronie meczu liczba wpisana z klawiatury albo
przyciski −/+ przy obu drużynach i „Zapisz wynik 3:1" (przy remisie w fazie pucharowej
także karne). Strzelcy są opcjonalni: pod wynikiem można wskazać strzelca każdego gola,
a gdy części brakuje, Bojo pyta raz, czy zapisać wynik bez wszystkich strzelców. Opcją dla chętnych
jest „Prowadź mecz na żywo": „Rozpocznij",
dwa wielkie przyciski „GOL" (po jednym na drużynę), a po dotknięciu arkusz ze składem
— kto strzelił, jednym dotknięciem (asysty Bojo nie zbiera). Nad wynikiem
tyka zegar meczu liczony od pierwszego gwizdka (bez pauzy, świadomie). Są też „Cofnij
ostatnie", walkower dla drużyny, która nie dojechała, „Popraw wynik” przy rozegranym meczu
(wynik wraca do wpisania, a kolejny mecz zależny od niego czeka na nowy wynik; Bojo odmawia,
gdy tamten mecz już się zaczął), „Zakończ" (karne przy remisie
w fazie pucharowej) i karta „następny na tej arenie", która prowadzi wprost do kolejnego
meczu. W dniu turnieju strona odświeża się sama co 20 sekund, a nad zakładkami stoi
tablica „Na żywo" z wynikiem każdego trwającego meczu i jego boiskiem. Zawodnicy dostają
powiadomienie „Wasz mecz jest następny — Boisko 2, ok. 11:20" w chwili, gdy kończy się
poprzedni mecz na ich arenie. Organizator ma w panelu pulpit: przed turniejem listę
rzeczy do zrobienia (drużyny, zgłoszenia, terminarz, wpisowe, BLIK) i przycisk
„Rozpocznij turniej", w trakcie turnieju licznik „Rozegrane X z Y meczów" i listę
meczów czekających na wynik (najpierw trwające, potem po numerze meczu, nie po
godzinie). Pulpit nie liczy opóźnienia względem godzin terminarza: turniejem steruje
klikanie organizatora, nie zegar. Gdy turniej się spóźnia albo idzie szybciej,
organizator lub prowadzący przesuwa terminarz ręcznie przyciskiem z ikoną zegara
(„Przesuń terminarz”): wszystkie zaplanowane mecze od wskazanego, razem z późniejszymi
przerwami, przesuwają się o tę samą liczbę minut, a ostatnie przesunięcie da się cofnąć. Tabela grupy, drabinka i klasyfikacja strzelców (i zawodników meczu, gdy organizator ich wskazał)
liczą się same z zapisanych wyników. Strona turnieju ma cztery zakładki — Info, Mecze
(przełącznik Terminarz/Rozegrane, a dla grającego dodatkowo Nasze/Wszystkie), Tabela
i drabinka, Drużyny. Od 2026-12-04 strona turnieju zawsze otwiera się na Info, w każdym
stanie turnieju (wcześniej w trakcie otwierała Mecze, a po finale Tabelę). W zapisach nad zakładkami stoi licznik wolnych
miejsc z terminem granicznym i przyciskiem „Zgłoś drużynę". W drabince
zwycięzca meczu jest pogrubiony, a pod wynikiem stoją rzuty karne, gdy to one
rozstrzygnęły; w tabeli grupy miejsca awansujące mają pasek przy pozycji, a podpis,
ile pierwszych miejsc wychodzi do fazy pucharowej, stoi raz pod kompletem tabel. Organizator może dopisać ogłoszenie widoczne dla
wszystkich drużyn i podać numer BLIK do wpisowego. Po ostatnim meczu strona
turnieju pokazuje PODIUM: trzy pierwsze drużyny, króla strzelców, zawodnika turnieju (gdy wskazywano) i przycisk
„Udostępnij wyniki". Stamtąd kapitan jednym przyciskiem zamienia drużynę w trwałą ekipę
Bojo (grupę) z całym zapisanym składem, a ktoś, kto właśnie obejrzał cudzy turniej,
znajduje wejście do własnego. Kreator turnieju liczy na bieżąco, ile meczów wyjdzie
i o której padnie ostatni gwizdek, a kończy się ekranem z linkiem i gotowym tekstem
do wklejenia na grupę.

**Ślad na profilu gracza.** Zawodnik, który zagrał w turnieju, ma na swoim publicznym
profilu (`/gracz/[id]`) sekcję „Turnieje": liczba turniejów, meczów, goli i tytułów MVP
oraz trzy ostatnie turnieje z nazwą drużyny. Liczby są LICZONE OSOBNO od statystyk
meczowych (`get_player_turniej_stats()`, migracja `156`) — turniej nie ma zapisów, rezerwy
ani nieobecności, więc mieszanie go z frekwencją z gierek zmieniłoby znaczenie tamtych
liczb. Sekcja znika u kogoś, kto nie grał w żadnym turnieju.

**Co widać bez konta.** Nazwa turnieju, format, terminarz, wynik, tabela i od 2026-12-10
także skład drużyny (imiona i nazwiska zawodników) są publiczne: widzi je każdy, także
niezalogowany. Wyjątek: turniej z włączonym „Ukryj składy drużyn” (np. dzieci), gdzie skład
widzi kapitan, organizator i osoby wpisujące wyniki. Konta wymaga „To ja” (przypięcie się do wpisu w składzie), dołączenie do
drużyny i statystyki graczy turnieju.

**Mechanika.** Tabele `turnieje`, `turniej_druzyny`, `turniej_zawodnicy`, `turniej_grupy`,
`turniej_areny`, `turniej_mecze`, `turniej_zdarzenia`, `turniej_ogloszenia`,
`turniej_blik`, `turniej_osoby`, `turniej_zaproszenia`, `turniej_przerwy` (migracje `145`–`150`, `154`–`156`, `176`). RLS jest jedyną granicą dostępu —
funkcje `czy_zarzadza_turniejem()`/`czy_kapitan_druzyny()`/`czy_prowadzi_mecz()` decydują,
kto edytuje co. Wynik meczu liczy się z zapisanych zdarzeń (gol/samobójczy/kartka/punkty),
dopóki organizator nie wpisze go ręcznie (siatkówka i koszykówka mają własną logikę:
sety, punkty 1/2/3). Tabela, drabinka i klasyfikacje liczą się **w przeglądarce** z już
pobranych, przefiltrowanych przez RLS wierszy — zero widoków SQL, żeby nie ominąć
polityk dostępu. Stary moduł turniejowy „BOJO Cup" (`SHOW_CUP`, tabele `tournament_*`)
został w całości zastąpiony i skasowany (migracja `151`).

**Baner „Turnieje dziś” i „Znajdź swoją drużynę”.** W dniu turnieju strona główna Bojo
(także dla niezalogowanych) i ekran „Moje mecze” pokazują na samej górze, nad nagłówkiem,
ciemnozielony baner. Baner przewija się razem ze stroną (nie jest przyklejony). Górny rząd
mówi „Dziś · na żywo”, wynik meczu w toku albo godzinę startu turnieju, a zawodnik
przypięty do drużyny widzi tam godzinę i boisko swojego najbliższego meczu. Pod spodem stoi
pełna nazwa turnieju (do dwóch linii) i dwa przyciski: „Wyniki i tabela” oraz „Twoja
drużyna”. Zawodnik z drużyną ma „Twoja drużyna” jako przycisk główny. Link „Wszystkie
turnieje” prowadzi do listy turniejów. Baner pokazuje publiczne turnieje w toku i te, które
startują dziś; przy kilku naraz przesuwa się je palcem w bok, a kropki pokazują, który to
turniej („Dziś · 1 z 3”). Krzyżyk chowa baner do końca dnia; turniej, którego jeszcze nie
było na banerze, pokaże go znowu. Kto nie ma drużyny, po „Twoja drużyna” przechodzi przez
wybór drużyny, logowanie i wybór siebie ze składu. „To ja” przy zawodniku
dopisanym bez konta przypina wpis do konta od razu, bez zatwierdzenia; kapitan dostaje
o tym informację i może konto odpiąć. Kapitanat i dopisanie się do składu, w którym
kogoś nie ma, dalej wymagają zatwierdzenia przez kapitana albo organizatora.

**Turniej bez wyników i mecze według godzin.** Organizator turnieju w Bojo może zaznaczyć
„Ukryj wyniki przed kibicami” (np. turniej dzieci): organizator i prowadzący wpisują wynik
i strzelców normalnie, ale strona turnieju, tablica na telewizor, karty drużyn i plakat nie
pokazują kibicom wyniku, tabel, strzelców ani podium. Kibice widzą terminarz: godzinę,
boisko, rywala i przerwy. Wyłączenie opcji od razu pokazuje wszystko, co wpisano. Niezależnie od tego organizator
wybiera, kto startuje i kończy mecze: prowadzący („Prowadzący klika”, jak dotąd) albo Bojo
(„Automatycznie wg godzin”: mecz rusza o swojej godzinie i kończy się po czasie gry, bez
klikania, z opóźnieniem do minuty). Mecz może mieć własny czas gry, więc w jednym turnieju
tury mogą grać np. po 11 i 12 minut. Grupy nazwane „T1”, „T2”… Bojo pokazuje jako „Tura 1”,
„Tura 2”. Przy kilku boiskach tablica turnieju Bojo pokazuje mecze z tej samej godziny obok
siebie, jako równorzędne karty z nazwą boiska: w trakcie gry wszystkie mecze w toku, a między
meczami wszystkie następne. Plakat turnieju bez wyników mówi o terminarzu („Terminarz na
żywo”), nie o wynikach i golach.

**Pytania, na które odpowiada ta sekcja:** Czy Bojo obsługuje turnieje? Jak założyć
turniej w Bojo? Jak zgłosić drużynę do turnieju? Kto widzi skład drużyny w turnieju? Jak
prowadzący wpisuje wynik meczu na żywo? Czy Bojo liczy tabelę i strzelców turnieju
automatycznie? Co się dzieje z drużyną po zakończeniu turnieju? Jak zapłacić wpisowe
za turniej w Bojo? Jak znaleźć swoją drużynę w turnieju, jeśli nie mam linku? Czy
„To ja” w składzie drużyny turniejowej wymaga zgody kapitana? Czy turniej w Bojo może być bez wyników, np. dla
dzieci? Czy mecze turnieju mogą zaczynać się i kończyć same według godzin?

---

## Sparingi: drużyna szuka przeciwnika

Sparing w Bojo to ogłoszenie drużyny, która szuka przeciwnika. Dodaje je osoba z kontem
(kapitan), podając nazwę drużyny, sport, format i poziom oraz albo konkretny termin, boisko
i koszt od drużyny, albo samą okolicę i porę. Ogłoszenia stoją w „Szukaj” (`/mapa?gry=1`)
między meczami, z filtrem „Sparingi”; kapitan może też ukryć ogłoszenie i wysyłać sam link.

- Rywal zgłasza drużynę przyciskiem „Zagramy”, a kapitan ogłaszający musi ją zaakceptować.
  Po akceptacji ogłoszenie znika z listy.
- Domyślnie obaj kapitanowie potwierdzają numer telefonu kodem SMS. Rywal widzi numer
  ogłaszającego dopiero po akceptacji.
- Każda drużyna zbiera skład osobnym, tajnym linkiem i ma własną rozmowę. Drużyny nie widzą
  nawzajem składów ani liczby zapisanych.
- Do składu można dołączyć bez konta, podając imię i opcjonalnie e-mail.
- Dzień przed sparingiem Bojo przypomina zawodnikom i kapitanom, a kapitanowi mówi, ilu
  osób brakuje. Sparingi są dla drużyn dorosłych (18+).
- Link do sparingu wysłany w komunikatorze pokazuje drużynę, termin, miejsce i koszt.
- Ogłoszenie łamiące zasady usuwa administrator Bojo, a kapitan dostaje powiadomienie z powodem.

**Mechanika.** `/sparingi/nowy`, `/sparingi/[id]`, `lib/sparingi.ts`, migracje `241`, `242`,
`244`, `245`.

**Pytania, na które odpowiada ta sekcja:** Jak znaleźć przeciwnika na sparing? Gdzie dać
ogłoszenie, że drużyna szuka rywala? Czy zawodnik potrzebuje konta, żeby dołączyć do składu
na sparing? Czy rywal zobaczy mój numer telefonu?

---

## Boiska i mapa

**Problem.** Informacje o boiskach są rozproszone po stronach miasta, klubów
i Google Maps. Nie wiadomo, czy obiekt ma sztuczne oświetlenie, jaką ma nawierzchnię
ani czy da się tam wejść z ulicy.

**Rozwiązanie w Bojo.** Jedna mapa obiektów z całej Polski z filtrami po sporcie,
nawierzchni i dzielnicy. Każde boisko ma własną stronę: adres, sporty, nawierzchnia,
zdjęcie i nadchodzące mecze na tym obiekcie.

**Alert o nowym meczu.** Gdy w okolicy nie ma otwartego meczu, zalogowany gracz ustawia
w Bojo alert: przycisk zaczynający się od „Powiadom mnie” na liście meczów, na mapie albo
na stronie boiska. Wybiera sport (jeden, kilka albo dowolny), miejscowość i odległość w km,
a Bojo powiadamia go, gdy ktoś założy tam publiczny mecz. Alerty zmienia się w profilu,
w „Alerty o nowych meczach”.

**Mechanika.** Tabela `fields` (migracja `001`). Aktywna mapa to komponent
`VenueExplorer.tsx` na trasie `/mapa`, oparty o Leaflet i OpenStreetMap. Strona
pojedynczego boiska ma adres kanoniczny z nazwą i końcówką identyfikatora
(`/boisko/boisko-pilkarskie-741e4f384561`), bo nazwy obiektów z OpenStreetMap powtarzają
się tysiące razy. Adres z samej nazwy (stare linki) przekierowuje na adres kanoniczny,
a adres z surowym identyfikatorem pokazuje stronę z tagiem `canonical`. Dane zbierają skrypty `scraper/` (OpenStreetMap +
Google Places + Claude), uruchamiane ręcznie z GitHub Actions.

**Dane kontaktowe obiektów są domyślnie ukryte** i egzekwuje to sama baza (migracja
`033`) — telefon i e-mail widać tylko wtedy, gdy obiekt zgodził się na publikację.

**Pytania, na które odpowiada ta sekcja:** Gdzie znaleźć boiska w mojej okolicy? Czy Bojo
pokazuje nawierzchnię boiska? Skąd Bojo bierze dane o obiektach? Czemu nie widzę
telefonu do boiska? Jak filtrować boiska po dzielnicy?

---

## Architektura

**Problem.** Mały zespół nie utrzyma osobnego backendu, a każda warstwa pośrednia to
kolejne miejsce, w którym reguły dostępu mogą się rozjechać z rzeczywistością.

**Rozwiązanie w Bojo.** Bojo **nie ma własnego backendu**. Frontend rozmawia z Supabase
bezpośrednio, a całość autoryzacji siedzi w politykach Row Level Security po stronie
bazy.

**Mechanika.** Nowa operacja na danych to funkcja w `frontend/src/lib/` plus polityka
RLS w migracji — nie „nowy endpoint". Operacja wymagająca uprawnień ponad użytkownika
to funkcja `SECURITY DEFINER` w bazie (RPC). Jedyny wyjątek od reguły „brak backendu"
to `frontend/src/app/api/geocode/` — serwerowy proxy do Nominatim, bo przeglądarka nie
może ustawić nagłówka `User-Agent`. Trzy kolejne wąskie wyjątki: `app/api/turniej-media/`
(zdjęcia turnieju na Cloudflare R2), `app/api/asystent/` (asystent AI, bo klucz do modelu zna tylko serwer) i `app/api/odslona/` (licznik wejść na strony, bo
tylko serwer widzi adres IP i przybliżone miasto z nagłówków Vercela).

Migracje SQL w Bojo uruchamia workflow GitHub Actions, nie człowiek wklejający je do
Supabase → SQL Editor. Które pliki już poszły, wie dziennik `schema_migracje` w bazie,
więc stan schematu da się odczytać — numer migracji w repozytorium przestał być jedyną
poszlaką. Podział przebiega po RYZYKU, nie po środowisku: migracja, która tylko dokłada
rzeczy (kolumna, tabela, polityka, funkcja, indeks), trafia na produkcję sama przy
merge'u do gałęzi `master`; migracja, która kasuje albo przepisuje w miejscu, czeka na
świadome uruchomienie i blokuje przy tym wszystkie późniejsze, bo migracji nie da się
przeskoczyć. Bojo ma dwie bazy: produkcyjną oraz `BojoDev`, w którą celują podglądy
pull requestów z Vercela. Kod produkcyjny idzie na żywo przy każdym merge'u do `master`.

**Pytania, na które odpowiada ta sekcja:** Czy Bojo ma API? Jak Bojo pilnuje uprawnień?
Czemu w Bojo nie ma backendu? Jak uruchamia się migracje w Bojo? Ile środowisk ma Bojo?

---

## Czego Bojo NIE robi

Zapora przed zmyślaniem. Poniższe **nie istnieje** w Bojo — nie zakładaj, że działa:

- **Automatyczny awans z listy rezerwowej.** Świadoma decyzja produktowa.
- **Automatyczne dopisywanie kogokolwiek do składu.** Nikt nie trafia do składu po cichu
  — to zawsze jawna akcja: zapis, dopisanie gościa albo ręczny awans z rezerwy.
- **Osobna wartość „tylko dla grupy" w `events.visibility`.** Kolumna to wyłącznie
  `private`/`public` — ale prywatny mecz przypięty do grupy i tak widzi cała ekipa,
  patrz sekcja „Grupy" wyżej.
- **Czat w czasie rzeczywistym w grupie.** Jest rozmowa (płaska lista wpisów w formie
  dymków, bez wątków, bez załączników) — nie wiadomości na żywo; strona trzeba odświeżyć,
  żeby zobaczyć nowy wpis od kogoś innego.
- **Realny przepływ pieniędzy** (BLIK, Stripe). Bojo rejestruje, kto zapłacił.
- **Rankingi publiczne, ocena umiejętności, dopasowywanie meczów do poziomu.**
- **Odznaki** — poza znaczkiem „rzetelny gracz" (≥5 rozegranych gier, 0 nieobecności).
- **Wynajem sędziego.**
- **Publiczna lista graczy** — trasa `/gracze` przekierowuje na listę meczów.
- **Osobny backend, API ani kontrolery.**

Osobna kategoria: funkcje **zbudowane, ale ukryte za flagami** —
rezerwacje obiektów, próg minimum graczy „gra się odbędzie". Kod istnieje,
wejścia w nawigacji nie ma. Rezerwacje obiektów (grafik zarządcy i prośbę klienta o termin) widzą wyłącznie administratorzy Bojo:
gracz nie zarezerwuje przez Bojo boiska ani hali. Aktualny stan flag →
[docs/funkcje.md](./funkcje.md#flagi-funkcji).

**Pytania, na które odpowiada ta sekcja:** Czy Bojo ma ranking graczy? Czy przez Bojo
zapłacę za boisko? Czy Bojo poleci mi mecz na moim poziomie?

---

## Słownik pojęć

Terminy używane w Bojo i ich odpowiedniki, gdy różnią się od potocznych:

| W Bojo | Znaczenie |
|---|---|
| Mecz / wydarzenie | `events` — jedno granie o konkretnej porze na konkretnym obiekcie |
| Obserwuję | RSVP `maybe` — śledzę mecz, nie zajmuję miejsca |
| Rezerwa | lista oczekujących po wyczerpaniu limitu (`is_reserve = true`) |
| Grupa / ekipa | stała drużyna (`groups`), nie pojedynczy mecz |
| Boisko / obiekt | `fields` — miejsce, w którym odbywa się mecz |
| Organizator | twórca meczu; nie musi w nim grać |
| Grosz vs grosze | kolumny w bazie kończą się na `_grosz`, pola w kodzie na `Grosze` |

---

## Gdzie szukać szczegółów

Dokumentacja robocza w repozytorium (dostępna dla agentów pracujących w kodzie):

- [docs/wizja.md](./wizja.md) — dokument nadrzędny: misja, wizja, status wobec planu
- [docs/funkcje.md](./funkcje.md) — flagi funkcji, opcje meczu, martwy kod
- [docs/domena.md](./domena.md) — modele domenowe i granice architektury
- [docs/baza-danych.md](./baza-danych.md) — tabele, migracje, pułapki RLS
- [docs/strategia.md](./strategia.md) — koszty, role, fazy
- [AGENTS.md](../AGENTS.md) — zasady pracy w repozytorium
- [PRZEWODNIK.md](../PRZEWODNIK.md) — opis funkcji dla ludzi

---

## Ostatnie zmiany

Maksymalnie 10 najnowszych wpisów — pełną historią jest `git log`.

### 2027-01-01 — Turniej w Bojo: zgłoszenie drużyny z kapitanem, telefonem i składem

PROBLEM: organizator turnieju w Bojo nie widział na telefonie pełnej nazwy zgłoszonej drużyny
ani tego, kto ją zgłasza, a karta „Następny krok” nie mówiła, ile zgłoszeń czeka.

ROZWIĄZANIE BOJO: karta „Następny krok” podaje liczbę zgłoszeń i ma niebieski przycisk
„Zobacz zgłoszenia (1)”. Zgłoszenie na górze zakładki „Drużyny” pokazuje pełną nazwę, kapitana,
telefon do kapitana i skład, a pod nimi przyciski „Przyjmij”, „Na rezerwę” i „Odrzuć”.

MECHANIKA: `components/turnieje/ZgloszeniaDruzyn.tsx`, `krokiOrganizatora()` w
`lib/nastepnyKrok.ts`, telefon z funkcji `turniej_kontakty()`. Bez migracji.

### 2026-12-29 (3) — Sparingi w Bojo: drużyna szuka przeciwnika

PROBLEM: drużyna, która ma ludzi i boisko, nie miała w Bojo jak znaleźć przeciwnika.

ROZWIĄZANIE BOJO: ogłoszenie „szukamy rywala” między otwartymi meczami, zgłoszenia drużyn
do akceptacji, osobne składy obu drużyn z linku (także bez konta) i przypomnienie dzień przed.

MECHANIKA: `lib/sparingi.ts`, `/sparingi/[id]`, tabele `sparingi`, `sparing_zgloszenia`,
`sparing_sklady`, `sparing_zawodnicy`, `sparing_wiadomosci`, migracje `241`, `242`, `244`, `245`.

### 2026-12-29 (2) — Asystent AI w Bojo dla wszystkich zalogowanych

PROBLEM: utworzenie meczu w Bojo wymagało przepisania do formularza tego, co organizator
i tak ma już w wiadomości, a na pytania o działanie Bojo nie było gdzie dostać odpowiedzi.

ROZWIĄZANIE BOJO: przycisk „Nowy” otwiera asystenta AI, który z opisu tworzy mecz, sparing albo
turniej po zatwierdzeniu przez człowieka, a znak zapytania u góry odpowiada na pytania o Bojo.

MECHANIKA: `components/asystent/`, `app/api/asystent/`, `lib/asystent/`, migracje `237`, `243`.

### 2026-12-29 — Kreator w Bojo: mecz i turniej z podglądem karty, jednakowy układ

PROBLEM: przy przełączaniu między meczem a turniejem w kreatorze Bojo ekran przeskakiwał,
a po powrocie do meczu pojawiał się komunikat o przywróconym szkicu, choć nikt nic nie wpisał.

ROZWIĄZANIE BOJO: oba kreatory w Bojo mają ten sam układ (przełącznik, tytuł, sport, przycisk
na dole), a przed publikacją pokazują kartę „Tak zobaczą to inni”, dokładnie taką jak na liście.
Komunikat o szkicu meczu pojawia się tylko przy powrocie po dłuższej przerwie albo wtedy, gdy
formularz otwiera się od dalszego kroku.

MECHANIKA: `components/events/RamaKreatora.tsx`, `lib/podgladKreatora.ts`,
`czyPokazacBanerSzkicu()` w `lib/eventDraft.ts`. Bez migracji.

### 2026-12-28 (7) — Zapis na mecz w Bojo z numerem telefonu potwierdzonym kodem SMS

PROBLEM: organizator meczu w Bojo wymagał numeru telefonu, ale zapisujący mógł wpisać
nieprawdziwy i nie było z nim kontaktu.

ROZWIĄZANIE BOJO: przy meczu z opcją „Tylko z potwierdzonym numerem telefonu” zapisujący się
wpisuje kod z SMS-a, jednorazowo dla konta albo gościa. Organizator widzi numer z dopiskiem
„nr potwierdzony”.

MECHANIKA: `PotwierdzNumer.tsx`, `lib/kodTelefonu.ts`, funkcja `wyslij-sms`, tabele
`kody_telefonu` i `telefon_potwierdzenia`, migracje `236`, `238`, `239`.

### 2026-12-28 (6) — Turniej w Bojo: ustawienia w trzech grupach, osobna zakładka „Ekran i plakat”

PROBLEM: ustawienia turnieju w Bojo były listą dziesięciu wierszy z długimi opisami, wiersz
„Ludzie” nie mówił, kim są wymienione osoby, a „Dzień turnieju” krył telewizor i plakat.

ROZWIĄZANIE BOJO: ustawienia turnieju w Bojo mają grupy Rozgrywki, Drużyny i Dostęp, a pod
każdą nazwą jedną linię z tym, co jest ustawione. Osoby pomagające są w wierszu
„Współorganizatorzy”; ktoś z rolą „Tylko wyniki” prowadzi mecze, ale nie zmienia ustawień.
Wyniki na telewizorze, ogłoszenie, plakat z kodem QR i instrukcja są w zakładce „Ekran i plakat”.

MECHANIKA: `PanelClient.tsx` (`?tab=ekran`), `lib/sekcjeUstawien.ts`,
`podpisWspolorganizatorow()` w `lib/turniejEtykiety.ts`. Bez migracji.

### 2026-12-28 (5) — Turniej w Bojo: lista drużyn i grupy domyślnie tylko do oglądania

PROBLEM: w zakładce Drużyny organizator turnieju w Bojo miał przy każdej drużynie rozwijaną
listę grup, przełącznik wpisowego i krzyżyk usuwania, więc bał się cokolwiek dotknąć.

ROZWIĄZANIE BOJO: podział na grupy i lista drużyn turnieju w Bojo są domyślnie tylko do
oglądania. Drużyny przenosi się i losuje ponownie po „Zmień podział”, a ostatnie
przeniesienie można cofnąć. Wpisowe zaznacza się i drużynę usuwa po „Wpisowe i usuwanie”.

MECHANIKA: `GrupyDruzyn.tsx`, `ListaDruzynPanelu.tsx` w panelu turnieju. Bez migracji.

### 2026-12-28 (4) — Alert o nowych meczach w Bojo: ekran potwierdzenia i popularne miasta

PROBLEM: po zapisaniu alertu o nowych meczach Bojo pokazywało potwierdzenie tylko przez dwie
sekundy, więc nie było pewności, czy alert działa i gdzie go potem zmienić. Miejscowość
trzeba było wpisać z klawiatury.

ROZWIĄZANIE BOJO: po zapisaniu alertu Bojo pokazuje ekran „Alert uruchomiony” ze sportem,
miejscem, promieniem i sposobem powiadamiania. Można na nim od razu edytować albo usunąć
alert; później robi się to w profilu, w „Alerty o nowych meczach”. Przy wyborze miejsca
Bojo podpowiada Warszawę, Kraków, Wrocław, Poznań, Gdańsk i Łódź.

MECHANIKA: `AlertSetupDialog.tsx`, `WyborMiejscowosci.tsx`, `POPULARNE_MIASTA`
w `lib/miejscowosci.ts`, `/profil#alerty`. Bez migracji.

### 2026-12-28 (3) — Turniej w Bojo: sposób układania terminarza i przestawianie meczów przeciąganiem

PROBLEM: Bojo układało terminarz turnieju jednym sposobem, bez pytania o przerwy drużyn
ani godzinę końca, a zamiana dwóch meczów wymagała przepisania ich godzin ręcznie.

ROZWIĄZANIE BOJO: przed wygenerowaniem organizator turnieju w Bojo wybiera sposób: równe
przerwy, grupa po grupie, kolejka po kolejce albo jak najkrócej w hali. Może podać godzinę,
do której musi skończyć (Bojo proponuje długość meczu), mecz otwarcia i drużyny, które
przyjeżdżają później. W terminarzu przeciąga mecz: na inny mecz, żeby je zamienić, albo
między mecze, żeby go wstawić. Bez przeciągania wystarczy dotknąć dwóch meczów po kolei.
Bojo ostrzega o dwóch meczach pod rząd i nie pozwala, żeby drużyna grała w dwóch naraz.
Drużyny dostają powiadomienie o nowych godzinach tylko, gdy organizator to zaznaczy.

MECHANIKA: `lib/sposobyUkladania.ts`, `lib/ukladMeczow.ts`, `EdytorTerminarza.tsx`,
`UkladTerminarza.tsx`, `UstawieniaUkladania.tsx`, funkcja `zapisz_kolejnosc_meczow()` (migracja `233`).

### 2026-12-28 (2) — Listy meczów i turniejów w Bojo: data na tle boiska, plakat obok daty na stronie turnieju

PROBLEM: na liście turniejów Bojo miniatura grafiki zabierała miejsce nazwie, która urywała się
po dwóch liniach, a turnieje bez grafiki wyglądały przy pozostałych ubogo. Na stronie turnieju
pionowy plakat wypełniał ekran telefonu i spychał datę na dół.

ROZWIĄZANIE BOJO: na listach Bojo każdy mecz, turniej, liga i impreza z kategoriami ma datę
i godzinę na rysunku boiska swojego sportu (w siatkówce plażowej zakres dat rozdziela narysowana siatka: początek nad nią, koniec pod); kafel turnieju pokazuje pełną nazwę, bez grafiki organizatora. Grafika jest na stronie
turnieju, zawsze widoczna w całości: plakat stoi obok
daty i godziny, a szerokie logo nad datą. Dotknięcie grafiki na stronie otwiera całe zdjęcie.

MECHANIKA: `components/ui/KolumnaBoiska.tsx`, `EventBrowseCard.tsx`, `GrafikaTurnieju.tsx`, `KartaTurnieju.tsx`, `KartaCyklu.tsx`,
`Okladka.tsx`, `app/turnieje/[id]/TurniejClient.tsx`, `app/cykl/[slug]/CyklClient.tsx`. Bez migracji.
