# Bojo — kontekst dla modeli językowych

> Bojo (bojo.pl) to aplikacja webowa do organizowania amatorskich meczów w całej Polsce
> (katalog boisk obejmuje całą Polskę): mecze publiczne otwarte na dołączenie,
> stałe ekipy (grupy), mapa obiektów sportowych. Interfejs po polsku. Logowanie przez
> Google lub e-mail.
>
> Nazwa Bojo pokrywa się z potocznym polskim słowem oznaczającym boisko; ten
> dokument dotyczy aplikacji bojo.pl.

**Stan na:** 2026-12-21 · migracja `222` · 69 tabel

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
| **PRODUKCJA** — działa i jest widoczne | katalog boisk i mapa, mecze publiczne i prywatne, zapisy z listą rezerwową, „Obserwuję", drużyny, wyniki, rejestrowanie płatności, grupy, powiadomienia in-app, alert o nowym meczu w okolicy, panel admina |
| **UKRYTE ZA FLAGĄ** — kod jest, wejścia w nawigacji nie ma | potwierdzenia i przypomnienia SMS, rezerwacje obiektów, próg minimum graczy „gra się odbędzie" |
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
„Wymagaj numeru telefonu” (kreator i edycja, pod „Wymagaj akceptacji”). Wtedy na mecz
zapisze się wyłącznie osoba, która podała numer: zalogowany gracz bez numeru w profilu
wpisuje go w oknie zapisu i numer zapisuje się w jego profilu, a gość bez konta podaje
numer obok imienia i e-maila. Organizator i współorganizatorzy od składu widzą numer pod
nazwiskiem gracza w składzie, na rezerwie i przy prośbie o dołączenie, a dotknięcie numeru
dzwoni. Cel: zadzwonić, żeby upewnić się, że ktoś przyjdzie, albo dać znać o zmianie
godziny lub miejsca. Wymóg dotyczy nowych zapisów; kto był w składzie przed włączeniem
i gość dopisany ręcznie przez organizatora mają przy nazwisku „bez numeru”. Pozostali
gracze numerów nie widzą, a na meczu bez tego wymogu numeru nie widzi nikt.

**Pytania, na które odpowiada ten akapit:** Jak w Bojo wymagać numeru telefonu od
zapisujących się na mecz? Gdzie organizator w Bojo widzi numery graczy? Kto widzi mój
numer telefonu w Bojo? Czy gość bez konta musi podać numer telefonu?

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
Organizator przepisuje godziny meczów ręcznie („Zmień godziny” w terminarzu panelu), więc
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
niezalogowany. Konta wymaga „To ja” (przypięcie się do wpisu w składzie), dołączenie do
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

## Boiska i mapa

**Problem.** Informacje o boiskach są rozproszone po stronach miasta, klubów
i Google Maps. Nie wiadomo, czy obiekt ma sztuczne oświetlenie, jaką ma nawierzchnię
ani czy da się tam wejść z ulicy.

**Rozwiązanie w Bojo.** Jedna mapa obiektów z całej Polski z filtrami po sporcie,
nawierzchni i dzielnicy. Każde boisko ma własną stronę: adres, sporty, nawierzchnia,
zdjęcie i nadchodzące mecze na tym obiekcie.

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
może ustawić nagłówka `User-Agent`. Dwa kolejne wąskie wyjątki: `app/api/turniej-media/`
(zdjęcia turnieju na Cloudflare R2) i `app/api/odslona/` (licznik wejść na strony, bo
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

Osobna kategoria: funkcje **zbudowane, ale ukryte za flagami** — potwierdzenia SMS,
rezerwacje obiektów, próg minimum graczy „gra się odbędzie". Kod istnieje,
wejścia w nawigacji nie ma. Aktualny stan flag →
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

### 2026-12-21 (3) — Bojo: karta „Brakuje N” z gotową wiadomością, okno po zapisie z kwotą, kreator zaczyna od listy boisk, jeden ekran szukania

PROBLEM: organizator meczu Bojo, któremu brakowało ludzi, dostawał kafelek „Brakuje
ludzi?” na samym dole strony i jedyną akcję „Zmień na publiczny”, a karta z liczbą
brakujących pokazywała się dopiero 72 h przed meczem. Gość po zapisie widział sześć
przycisków (Google, hasło, „Utwórz profil gracza”, „Nie teraz”, „Lub potwierdź tutaj”,
„Zapisz sobie link”) i ani słowa o tym, ile i jak płaci. Osoba z kontem dostawała
dymek „Dołączyłeś do meczu!”, który zasłaniał datę. Krok „Gdzie gracie?” w kreatorze
zaczynał od mapy, choć większość ekip gra w jednym miejscu. Mecze dało się szukać na
dwóch różnych ekranach (`/wydarzenia` i „Szukaj”). Nowa osoba po „Zorganizuj mecz”
lądowała na ekranie logowania.

ROZWIĄZANIE BOJO: organizator widzi w zakładce Skład kartę „Brakuje N” zawsze, gdy są
wolne miejsca i mecz się nie zaczął: liczba, pasek, gotowa wiadomość w trzech liniach
(kiedy i gdzie; ilu brakuje z ceną i sposobem płatności; „Wpisujcie się z linku, bez
zakładania konta.”), bursztynowe „Wyślij na grupę”, „Kopiuj tekst”, „Zaproś z ekipy”
i „Pokaż kod QR na boisku”; przy meczu prywatnym na dole „Znajomi nie wystarczą?”
z „Zmień na publiczny”. Gość po zapisie widzi termin, krótkie miejsce, kwotę ze
sposobem płatności („Płacisz organizatorowi 20 zł · gotówka”), „Do kalendarza”,
„Zaproś kolegę” i jedną główną akcję „Gotowe, pokaż mecz”; konto to jedna zachęta
„Grasz częściej? Załóż konto”, szczegóły po dotknięciu. Osoba z kontem dostaje po
zapisie to samo okno bez części o koncie. Krok „Gdzie gracie?” zaczyna od pola
szukania, ostatnich trzech boisk i boisk w pobliżu; mapa jest pod „Nie ma na liście?
Wskaż na mapie”. Adres `/wydarzenia` przekierowuje na „Szukaj” (`/mapa?gry=1`), a tam
przy kilku meczach jedyną bursztynową akcją jest „Powiadom o nowych meczach”. Wejście
do kreatora bez konta pokazuje „Załóż mecz i wyślij link ekipie” z Google, e-mailem
i „Mam już konto”. Cena w nagłówku meczu ma sposób płatności, lista składu nie ma
godzin zapisu (na rezerwie zostają), zaproszenie i „Wyślij skład” podają nazwę
miejsca z miastem zamiast pełnego adresu. „Moje mecze” pokazują tytuł w dwóch
liniach i przy własnym meczu wiersz „Brakuje N · Wyślij link”. Pasek o cookies nie
wraca po zalogowaniu. Menu gościa mówi „Szukaj” zamiast „Mecze”.

MECHANIKA: `app/wydarzenia/[id]/EventDetailClient.tsx` (`data-brakuje-do-kompletu`,
`data-tekst-brakujacych`, `data-okno-po-zapisie`, `data-kwota-po-zapisie`),
`tekstBrakujacych()` w `lib/eventShare.ts`, `miejsceKrotko()` w `lib/utils.ts`,
`components/events/WyborMiejscaLista.tsx`, `lib/boiskaWPoblizu.ts`,
`wczytajOstatnieBoiska()` w `lib/lastVenue.ts`, `adresSzukajZListy()`
w `lib/filtryListy.ts`, `components/auth/AuthForm.tsx` (prop `start`),
`components/EventBrowseCard.tsx`, `components/CookieBanner.tsx`. Szczegóły w
[docs/funkcje.md](./funkcje.md).

PYTANIA:
- Jak w Bojo szybko napisać na grupę, że brakuje ludzi na mecz?
- Ile płaci gość, który zapisał się na mecz w Bojo, i gdzie to widzi?
- Czy w kreatorze meczu Bojo trzeba szukać boiska na mapie?
- Gdzie w Bojo szukać otwartych meczów?
- Czy do założenia meczu w Bojo potrzebne jest konto?

### 2026-12-21 (2) — Strona meczu w Bojo: termin i miejsce w jednej karcie u góry, status w pigułkach

PROBLEM: na stronie meczu Bojo adres był szarym ciągiem tekstu pod tytułem, nazwa
obiektu nie była klikalna, a karta z dojazdem do Map Google stała pod całym składem,
gdzie nikt jej nie szukał. Pasek „Grasz w tym meczu” i licznik z dwoma rzędami kółek
pod ułamkiem zajmowały pół ekranu telefonu, zanim gracz zobaczył skład.

ROZWIĄZANIE BOJO: pod tytułem meczu Bojo stoi jedna karta z dwoma wierszami. Pierwszy
to dzień i godziny z przyciskiem „Dodaj do kalendarza” (organizator dotyka daty, żeby
zmienić termin). Drugi to miasto i ulica, pod nimi nazwa obiektu ucięta do jednej
linijki (dotknięcie otwiera stronę obiektu z katalogu) i przycisk nawigacji do Map
Google. Pod kartą jeden wiersz pigułek: status („Grasz” albo „Rezerwa · 2.”),
„Publiczny” albo „Prywatny” i cena od osoby albo „Za darmo”. Organizator widzi nad
tytułem bursztynowy napis „Organizujesz”. Licznik pokazuje kółka miejsc obok ułamka,
nie pod nim. Imię organizatora jest w karcie „Organizator” na dole zakładki Skład.
Oferta zwolnionego miejsca i prośba czekająca na akceptację zostają osobnymi kartami.

MECHANIKA: `app/wydarzenia/[id]/EventDetailClient.tsx` (znaczniki `data-kiedy-gdzie`,
`data-miejsce-meczu`, `data-pigulki-meczu`, `data-status-meczu`, `data-licznik-meczu`),
`linkDojazdu()` i `eventLocation()` w `lib/utils.ts`, `kolumnySlotow()`
w `lib/slotyMeczu.ts`.

PYTANIA:
- Jak w Bojo otworzyć nawigację do boiska, na którym jest mecz?
- Gdzie na stronie meczu Bojo widać, czy mecz jest publiczny i ile kosztuje?
- Skąd gracz w Bojo wie, że jest w składzie albo na rezerwie?
- Gdzie na stronie meczu Bojo jest organizator?

### 2026-12-21 — Bojo: podgląd linku do prywatnego meczu z terminem, powiadomienie o nowych osobach, kreator domyślnie prywatny

PROBLEM: link do prywatnego meczu Bojo, czyli ten, który organizator wysyła znajomym
na grupę, miał w komunikatorze pusty podgląd „Zaproszenie na mecz w Bojo” bez nazwy,
terminu i miejsca, a mecz publiczny pokazywał wszystko. Organizator nie wiedział, że
ktoś dołączył, dopóki skład nie był pełny albo sam nie otworzył meczu. Kreator meczu
zaznaczał domyślnie „Publiczny”, więc kto nie przeczytał kroku 3, wystawiał mecz dla
znajomych obcym. Przełącznik „Mecz publiczny” w ustawieniach meczu zmieniał widoczność
jednym dotknięciem, bez pytania.

ROZWIĄZANIE BOJO: podgląd linku do prywatnego meczu Bojo ma nazwę, termin, miejsce
i stan miejsc, jak mecz publiczny; prywatny mecz nadal nie trafia do wyszukiwarki
(noindex, bez danych strukturalnych). Organizator dostaje w Bojo powiadomienie „Nowa
osoba w składzie” z imieniem i stanem składu („Skład: 5 z 14, brakuje 9”). Kolejne
zapisy przed przeczytaniem łączą się w jeden wpis („3 nowe osoby w składzie”), a gdy
zapis domyka skład, przychodzi tylko „Masz komplet”. Rodzaj „Nowe osoby w składzie”
da się wyłączyć w ustawieniach powiadomień. Kreator zaznacza domyślnie „Prywatny”.
Przełącznik „Mecz publiczny” pyta o potwierdzenie przy przejściu na publiczny, tak jak
przycisk „Zmień na publiczny”. Kafelek pod kartą „Zaproś” mówi, ilu brakuje („Brakuje
11 osób?”).

MECHANIKA: `metadataDlaMeczu()` w `app/wydarzenia/[id]/eventMeta.ts`,
`app/wydarzenia/[id]/opengraph-image.tsx`, wyzwalacz `powiadom_o_nowym_w_skladzie()`
i kolumna `notifications.ile_zbiorczo` (migracja `222`), typ `nowy_w_skladzie`
w `lib/ikonyPowiadomien.ts` i `lib/ustawieniaPowiadomien.ts`,
`app/wydarzenia/nowe/page.tsx`, sekcja `data-otworz-dla-okolicy` w karcie „Brakuje N”.

PYTANIA:
- Czy link do prywatnego meczu w Bojo pokazuje na WhatsAppie termin i miejsce?
- Czy organizator meczu w Bojo dostaje powiadomienie, gdy ktoś dołączy?
- Czy nowy mecz w Bojo jest domyślnie publiczny czy prywatny?
- Czy prywatny mecz w Bojo widać w Google?

### 2026-12-20 (5) — Bojo: koszt obiektu nie zmienia się przy zmianie liczby miejsc, zamknięte zapisy wygrywają z kompletem

PROBLEM: w edycji meczu Bojo zmniejszenie liczby miejsc z 14 do 4 przy koszcie obiektu
280 zł samo zmieniało koszt obiektu na 80 zł (opłata zostawała 20 zł od osoby), a okno
potwierdzenia wymieniało tylko „Liczba miejsc 14 → 4”. Rozliczenie pokazywało jedno
„Brakuje 260 zł”, mieszając niezapłacone wpłaty zapisanych z kosztem wolnych miejsc,
a udział organizatora nazywało „płaci za boisko 20 zł”. Strona meczu z kompletem
i zamkniętymi zapisami mówiła „Komplet: dołącz do rezerwy” nad „Zapisy zamknięte”.
Kliknięcie jedynej zaznaczonej gotówki w kreatorze zostawiało mecz bez sposobu
płatności. Podsumowanie kreatora powtarzało nazwę obiektu w adresie.

ROZWIĄZANIE BOJO: w edycji w trybie „za cały obiekt” koszt obiektu stoi, a opłata od
osoby przelicza się z liczby miejsc; pod polem stoi „Opłata od osoby zmieni się
z 20,00 zł na 70,00 zł”. Okno „Zapisać zmiany?” ma wiersz „Koszt obiektu: 280,00 zł →
80,00 zł”, gdy zmienia się iloczyn opłaty i miejsc. W trybie „od osoby” podpis mówi,
że suma to wpłaty graczy, nie cena wynajmu. Rozliczenie ma wiersze „Opłacasz obiekt”,
„Twój udział”, „Zebrane od graczy”, „Do wpłaty od zapisanych” i „Niepokryty koszt
wolnych miejsc”. Licznik miejsc przy zamkniętych zapisach mówi „Zapisy zamknięte”.
Ostatniego sposobu płatności nie da się odznaczyć; żeby zmienić, wybiera się najpierw
inny. Podsumowanie kreatora: etykieta nad pełnoszeroką wartością, pod nazwą obiektu
ulica i miasto. Na komputerze (od 1024 px) zakładka „Skład” ma skład po lewej, dane
meczu po prawej. Drobne: link „Chcesz po prostu zagrać? Znajdź mecz” na stronie
głównej, wszystkie wejścia szukania na `/mapa?gry=1`, bez „0 / 0” w pustym wyniku,
„Zobacz, jak działa” zamiast drugiego „Zorganizuj turniej”, bursztynowe „Utwórz
turniej”, „Załóż ekipę”, „Wchodzę” i „Zapisz zmiany”, „0 goli” na profilu, potwierdzenie
rezerwy mówi o ofercie zwolnionego miejsca, nie o przypomnieniu.

MECHANIKA: `app/wydarzenia/[id]/edytuj/page.tsx`, `policzZmiany()` w
`lib/zmianyMeczu.ts` (klucz `kosztObiektu`, bez powiadomienia), rozliczenie
w `app/wydarzenia/[id]/EventDetailClient.tsx`, `components/events/EventPaymentFields.tsx`,
`ulicaIMiasto()` w `lib/eventSummary.ts`, `app/wydarzenia/nowe/PodsumowanieMeczu.tsx`.
Bez migracji.

### 2026-12-20 (4) — Bojo: jedno pole szukania miejsca, krótki adres, zaproszenie z płatnością, skład z poprzedniego meczu

PROBLEM: w kreatorze meczu Bojo wpisanie „Orlik Poznań” dawało „nie znaleziono”, bo
katalog szukał całej frazy naraz, a adresy wymagały naciśnięcia lupy, o której nic nie
mówiło. Wybrany adres zapisywał się jako długi napis z województwem, kodem i „Polska”,
który lądował w nagłówku meczu i w zaproszeniu. Zaproszenie nie mówiło, jak się płaci
i czy organizator zatwierdza zapisy. Zapraszanie na stronie meczu miało cztery nazwy
(„Udostępnij”, „Kopiuj”, „Wyślij link znajomym”), po skopiowaniu przycisk mówił „OK”.
Organizator, któremu brakowało ludzi, nie mógł jednym ruchem zaprosić składu z
poprzedniego meczu. Osoba spoza ekipy widziała na stronie ekipy tekst dla założyciela
(„Wrzuć pierwszy termin…”). Przy jednym meczu w całej Polsce ekran „Szukaj” nie mówił,
że to wszystko. Tekst „Usuń konto” obiecywał, że mecze organizatora zostaną.

ROZWIĄZANIE BOJO: pole szukania miejsca w kreatorze Bojo szuka słowo po słowie
w katalogu obiektów, a gdy obiektów jest mniej niż trzy, ta sama lista podpowiada
adresy (sekcja „Adresy”); obiekty z wybranym sportem i bliższe środkowi mapy stoją
wyżej. Adres zapisuje się krótko: „nazwa, ulica z numerem, osiedle, miasto”; stare
długie adresy też wyświetlają się w skrócie. Zaproszenie dopisuje sposób płatności
(„20 zł od osoby (BLIK lub gotówka)”) i zdanie „Organizator zatwierdza każdy zapis.”
Karta „Zaproś” ma „Wyślij link”, „Kopiuj link” (po kliknięciu „Skopiowano”) i „Kod QR”.
Karta „Brakuje N osób do kompletu” ma przycisk „Zaproś skład z poprzedniego meczu (N
osób)”: imienne zaproszenia dla graczy z kontem z ostatniego wcześniejszego meczu tego
organizatora w tym samym sporcie (w meczu ekipy: z meczów tej ekipy). Strona ekipy
u osoby spoza niej mówi „Nie jesteś w tej ekipie” i jak dołączyć; ustawienia ekipy są
zębatką, żeby zakładki mieściły się na telefonie. Ekran „Szukaj” przy 1–3 meczach bez
filtrów mówi „To jedyny mecz do zapisania w Bojo” i daje „Zorganizuj mecz” oraz „Zobacz
turnieje”. Kreator turnieju pokazuje „Kto widzi turniej” nad przyciskiem „Utwórz
turniej”. Główne przyciski (zapis w oknie, „Opublikuj mecz”, „Udostępnij wyniki”,
„Powiadom o nowych meczach”) są bursztynowe, zapis z akceptacją niebieski. „Usuń
konto” mówi, że mecze organizowane przez tę osobę zostaną usunięte.

MECHANIKA: `components/map/UnifiedLocationPickerImpl.tsx`, `searchExplorerFields()`
w `lib/api.ts`, `skrocAdres()` w `lib/utils.ts` (używana przez `eventLocation()`
i `miastoMeczu()`), `/api/geocode?q=…&limit=5`, `eventShareText()` w
`lib/eventShare.ts`, `components/events/ZaprosZnajomychPanel.tsx`, `poprzedniSklad()`
w `lib/playerInvites.ts`, `app/grupy/[id]/GroupDetailClient.tsx`,
`components/groups/SkladGrupy.tsx`, `components/map/VenueExplorer.tsx`,
`app/turnieje/nowe/page.tsx`, `app/profil/page.tsx`. Bez migracji.

### 2026-12-20 (3) — Bojo: oferta z rezerwy u góry strony meczu, rezerwa włączona w kreatorze, cena na liście meczów

PROBLEM: gość bez konta w Bojo nie widział, czy jest w składzie, na rezerwie, czy czeka
na akceptację, a oferta zwolnionego miejsca leżała nisko w zakładce Skład. Po zapisie
okno sprzedawało konto i nic nie mówiło o meczu. Organizator nie dostawał podpowiedzi,
gdy dwa dni przed meczem brakowało ludzi, a rozliczenie porównywało zebrane pieniądze
z sumą od składu zamiast z ceną boiska. Kreator chował listę rezerwową i nazwę meczu.
Lista meczów nie pokazywała ceny, a literówka w nazwie miasta kończyła się pustą listą.

ROZWIĄZANIE BOJO: strona meczu w Bojo pokazuje u góry stan zapisu gościa („Grasz w tym
meczu”, „Rezerwa: jesteś N. w kolejce”, „Oczekujesz na akceptację”) i ofertę miejsca
z rezerwy z przyciskami „Wchodzę” / „Odpuszczam” (także dla gościa bez konta). Gdy wpis
gościa zniknie, Bojo mówi „Nie ma Cię już na liście”. Okno po zapisie bez konta
pokazuje mecz, „Do kalendarza”, „Zaproś kolegę” i osobną sekcję „Załóż konto
w 15 sekund”. Strona „Twój zapis” ma „Przejdź do meczu” i „Do kalendarza”. Organizator
widzi kartę „Brakuje N osób do kompletu” na 3 dni przed meczem, „Rozliczenie boiska”
(boisko, zebrane od graczy, brakuje), okno przed „Zamknij zapisy” i przed odrzuceniem
prośby. Kreator Bojo startuje z włączoną listą rezerwową, pyta o „Nazwę meczu” na
początku ostatniego kroku z podpowiedzią z dnia i miejsca (np. „Sobotnia piłka · Orlik
Rataje”). Edycja meczu pyta o koszt boiska, jak
kreator. Karta na liście meczów pokazuje cenę („20 zł / os.” albo „za darmo”)
i „Brakuje N”; wyszukiwanie znajduje mecze po mieście i przy literówce pyta „Chodziło
Ci o Poznań?”. Kafelek „Turnieje” na stronie głównej liczy tylko turnieje, które
trwają albo się zaczną. Link do prywatnego meczu ma w komunikatorze podgląd
„Zaproszenie na mecz w Bojo” (od 2026-12-21 z nazwą, terminem i miejscem, patrz
wpis z tego dnia).

MECHANIKA: `app/wydarzenia/[id]/EventDetailClient.tsx` (blok `data-status-meczu`,
`data-oferta-miejsca`, `data-brakuje-do-kompletu`, `data-rozliczenie-boiska`),
`app/gracz/przejmij/[token]/PrzejmijClient.tsx`, `lib/podpowiedzNazwyMeczu.ts`,
`podpowiedzLiterowki()` w `lib/searchText.ts`, `app/wydarzenia/nowe/page.tsx`,
`app/wydarzenia/[id]/edytuj/page.tsx`, `components/EventBrowseCard.tsx`,
`app/wydarzenia/EventsListView.tsx`, `metadataDlaMeczu()` w `app/wydarzenia/[id]/eventMeta.ts`,
`components/home/landing/liczbyBojo.ts`. Bez migracji.

### 2026-12-20 — Turniej w Bojo: osobny czas meczu w fazie pucharowej

PROBLEM: turnieje firmowe i halowe często grają drabinkę dłużej niż grupy (np. grupy
11 minut, ćwierćfinały i finał 12 minut). Ustawienia turnieju w Bojo miały jedno pole
„Czas meczu”, więc organizator nie mógł tego ustawić sam, a terminarz dawał każdemu
meczowi ten sam odstęp.

ROZWIĄZANIE BOJO: w turnieju „grupy, potem puchar” Zasady gry w Bojo mają dwa pola:
„Czas meczu w grupach” i „Czas meczu w pucharze”. Generowany terminarz rozstawia mecze
drabinki co czas pucharu plus przerwa, zegar meczu i automatyczny start/koniec liczą
czas fazy, a strona turnieju pokazuje oba czasy. Zmiana czasu nie przesuwa godzin
w gotowym terminarzu; trzeba wygenerować go jeszcze raz.

MECHANIKA: migracja `221` (`turnieje.czas_meczu_puchar_min`, funkcja
`czas_gry_meczu_min()`), `czasGryMeczu()` w `lib/zegarMeczu.ts`; szczegóły w
[funkcje.md](./funkcje.md) i [baza-danych.md](./baza-danych.md).

PYTANIA:
- Czy w turnieju w Bojo mecze pucharowe mogą trwać dłużej niż grupowe?
- Gdzie organizator ustawia czas meczu fazy pucharowej w Bojo?
- Czy zmiana czasu meczu przesuwa godziny w gotowym terminarzu turnieju w Bojo?

### 2026-12-20 (2) — Strona meczu w Bojo: „Poproś o miejsce” przy akceptacji, jedno słowo „publiczny”

PROBLEM: przy meczu z akceptacją przycisk w Bojo mówił „Dołącz”, a gracz dopiero po
kliknięciu dowiadywał się, że czeka na decyzję organizatora. Ta sama zmiana widoczności
nazywała się w Bojo czterema nazwami („Publiczne”, „Widoczne publicznie”, „Otwórz dla
okolicy”, „otwarty mecz”). Gość zapisany bez konta trafiał na zakładkę „Rozmowa”, której
nie widzi, i tracił pasek ze swoim zapisem.

ROZWIĄZANIE BOJO: mecz z akceptacją pokazuje w Bojo niebieską kartę „Wymaga akceptacji”
i niebieski przycisk „Poproś o miejsce →” (zalogowany i gość). Zmiana widoczności nazywa
się wszędzie „publiczny/prywatny”: kafelek „Zmień na publiczny”, okno „Zmienić mecz na
publiczny?”, przełącznik „Mecz publiczny”, wybór „Publiczny/Prywatny” w kreatorze i edycji.
Okno zapisu gościa pokazuje dzień, datę i godziny meczu. Gość na „Rozmowie” widzi swój stan
zapisu i przycisk „Zaloguj się lub załóż konto”. Do tego: „Zapisz zmiany” w edycji meczu
przyklejone do dołu ekranu, podpowiedź pod przygaszonym „Dalej” w kroku 2 kreatora, „Powtórz mecz” proponuje termin co najmniej tydzień po meczu
(wcześniej potrafił zaproponować ten sam dzień), profil gracza dzieli mecze na
„Nadchodzące” i „Rozegrane”, karta meczu na stronie głównej pokazuje tytuł meczu
i obiekt pod nim, mniejszy baner cookies.

MECHANIKA: `app/wydarzenia/[id]/EventDetailClient.tsx` (blok `data-status-meczu`,
pasek gościa, zakładka Rozmowa, `PublishedTeamsCard` chowany bez przydzielonych graczy),
sekcja `data-otworz-dla-okolicy` w `EventDetailClient.tsx`, `components/events/EventVisibilityFields.tsx`,
`domyslnyTerminPowtorki()` w `lib/recurring.ts`, `opisFormatu()` w `lib/turniejEtykiety.ts`
(pusta liga bez „0 drużyn gra”), `app/gracz/[id]/page.tsx`,
`components/home/landing/TablicaHero.tsx`, `components/CookieBanner.tsx`.

### 2026-12-20 — Turniej w Bojo kończy się sam po ostatnim meczu

PROBLEM: po rozegraniu ostatniego meczu turniej w Bojo pokazywał na swojej stronie
„Zakończony” z podium, ale na liście turniejów dalej „Trwa”, na górze zakładki
„Nadchodzące”, dopóki organizator nie kliknął „Zakończ turniej” w panelu.

ROZWIĄZANIE BOJO: gdy wszystkie mecze turnieju albo ligi w Bojo są rozegrane
(wynik albo walkower), Bojo samo oznacza turniej jako zakończony: znika z
„Nadchodzących” i pokazuje się jako „Zakończony” wszędzie. Wyjątek: turniej
„grupy, potem puchar” po fazie grupowej, zanim powstanie drabinka, nadal trwa.
Poprawienie wyniku po końcu nie otwiera turnieju z powrotem.
Na liście turniejów Bojo (`/turnieje`) zakończony turniej przechodzi z karty
„Moje” do karty „Zakończone”; własne zakończone turnieje niepubliczne też tam są.

MECHANIKA: migracja `220` (wyzwalacz na `turniej_mecze`, funkcja
`turniej_rozegrany_w_komplecie()`), `turniejeMojeIZakonczone()` w `lib/turnieje.ts`, szczegóły w
[baza-danych.md](./baza-danych.md).

PYTANIA:
- Czy organizator musi ręcznie zakończyć turniej w Bojo?
- Dlaczego turniej w Bojo pokazywał „Trwa”, choć wszystkie mecze były rozegrane?
- Kiedy turniej w Bojo przechodzi w stan „Zakończony”?
- Czy turniej z drabinką kończy się po fazie grupowej?
- Gdzie w Bojo znaleźć turniej, w którym grałem, gdy już się skończył?

### 2026-12-19 (3) — Statystyki turnieju w Bojo: organizator widzi turniej, analityka kont zostaje w zespole Bojo

PROBLEM: organizator turnieju, któremu administrator Bojo udostępnił statystyki,
widział w zakładce „Statystyki” i w raporcie PDF dane o samym Bojo: ilu zawodników
ma konto, ilu dopisano bez konta, prośby „To ja”, drogę do drużyny przez linki,
nowe konta przez Google, powroty uczestników po turnieju. To było za dużo i nie
o jego turnieju; raport wysyłany sponsorom niósł liczby, które ich nie dotyczą.

ROZWIĄZANIE BOJO: Bojo liczy wejścia na strony turniejów bez ciasteczek i bez
zapisywania adresu IP („osoba” to jedna przeglądarka w danym dniu), bez organizatorów,
obsługi turnieju i administratorów. Organizator turnieju widzi statystyki swojego
turnieju w panelu (zakładka „Statystyki”) dopiero wtedy, gdy administrator Bojo je
udostępni. Od 2026-12-19 organizator dostaje wyłącznie statystyki turnieju: drużyny
(zgłoszone, dodane, czekające, rezerwa, regulamin, wpisowe), liczbę zawodników na
listach, skany kodów QR z plakatu, ekranu i instrukcji, mecze (rozegrane, walkowery,
gole albo punkty, strzelcy, kartki), obserwujących, udostępnienia, galerię,
ogłoszenia, sponsorów z kliknięciami oraz oglądalność (odwiedzający, dni, godziny,
źródła, urządzenia, miasta, czas wizyty). Raport PDF organizatora ma na górze:
drużyny, zawodników, mecze rozegrane, gole (albo punkty) i odwiedzających. Tylko
zespół Bojo widzi: zawodników z kontem i bez konta, nowe konta i konta przez Google,
prośby (dołączenie, „To ja”, kapitan, wycofanie), drogę do drużyny przez link drużyny
i link kapitana, kody pokazane w oknie kodów, mecze prowadzone na żywo, zaproszenia
do drużyn, zalogowanych odwiedzających i ciąg „Po turnieju”.
Administrator Bojo na stronie raportu PDF turnieju przełącza „Pełny (Bojo)” albo
„Dla organizatora”; wersja dla organizatora jest identyczna z raportem, który
organizator pobiera sam, więc administrator może ją wysłać bez analityki Bojo.
Zakładka „Statystyki” w panelu turnieju pokazuje wersję organizatora również
administratorowi Bojo; pełne dane są na stronie analityki turnieju w panelu
administratora. Typowa wizyta (mediana czasu) i liczba wizyt dłuższych niż minuta
należą do analityki Bojo; organizator widzi łączny czas oglądania.

MECHANIKA: `lib/raportTurnieju.ts`: wiersze i sekcje z `wewnetrzne: true`, filtr
zależny od `pelny` (flaga administratora z `analityka_turnieju()`, migracja `215`)
w `sekcjeRaportu()`, `sekcjeWiecej()`, `sekcjaOgladalnosci()`, `liczbyGlowne()`;
`components/analityka/StatystykiTurnieju.tsx` (zakładka i strona administratora),
`app/turnieje/[id]/raport/RaportClient.tsx` (PDF). Pomiar: tabela `odslony`
(migracja `214`), „Turniej w liczbach” `analityka_turnieju_aktywnosc()` (`216`),
`analityka_turnieju_wiecej()` (`217`). Bez nowej migracji; funkcje bazy nadal
zwracają organizatorowi liczby, ukrywa je widok. Szczegóły:
[docs/funkcje.md](./funkcje.md).

PYTANIA:
- Co widzi organizator turnieju w statystykach swojego turnieju w Bojo?
- Czy organizator turnieju widzi, ilu zawodników ma konto w Bojo?
- Co zawiera raport PDF turnieju z Bojo wysyłany sponsorom?
- Czy Bojo używa ciasteczek albo zapisuje adres IP do liczenia odwiedzin turnieju?
- Ile osób zeskanowało kod QR z plakatu turnieju w Bojo?
