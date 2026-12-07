# Bojo — kontekst dla modeli językowych

> Bojo (bojo.pl) to aplikacja webowa do organizowania amatorskich meczów w całej Polsce
> (katalog boisk obejmuje całą Polskę): mecze publiczne otwarte na dołączenie,
> stałe ekipy (grupy), mapa obiektów sportowych. Interfejs po polsku. Logowanie przez
> Google lub e-mail.
>
> Nazwa Bojo pokrywa się z potocznym polskim słowem oznaczającym boisko; ten
> dokument dotyczy aplikacji bojo.pl.

**Stan na:** 2026-12-05 · migracja `203` · 65 tabel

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
liście i każdy zalogowany użytkownik może do niego dołączyć jednym kliknięciem. Skład,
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
przełącznik „Lista rezerwowa" startuje wyłączony (od 2026-12-04); bez rezerwy przy
komplecie zapisy są zamknięte. Status „Obserwuję" pozwala śledzić mecz bez zajmowania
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

**„Otwórz dla okolicy".** Gdy prywatnemu meczowi brakuje ludzi, organizator jednym
kliknięciem zamienia go w publiczny, żeby dołączyli ludzie z sąsiedztwa — to jedyna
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
kwotę przez liczbę miejsc, bo w bazie zawsze siedzi cena od osoby. Górna granica to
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
wpisowe i ZASADY GRY (czas meczu, przerwa, punkty za wygraną i remis, ile drużyn wychodzi
z grupy, mecz o 3. miejsce). Wszystko to organizator zmienia później w panelu, a każdy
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
(przełącznik Najbliższe/Rozegrane, a dla grającego dodatkowo Nasze/Wszystkie), Tabela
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

**Ściana logowania.** Nazwa turnieju, format, terminarz, wynik i tabela są publiczne —
widzi je każdy, także niezalogowany. Skład drużyny (imiona, numery) i wszystko, co
wiąże się z konkretnym zawodnikiem (strzelcy, asysty, kartki, MVP), wymaga konta. To
jednocześnie główna droga zakładania kont w tym module.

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
może ustawić nagłówka `User-Agent`.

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

### 2026-12-07 (2) — Turniej: kody QR dla kapitana, graczy i zbiórki w jednym oknie, logo w kodzie

PROBLEM: organizator turnieju w Bojo pokazywał przy stoliku tylko kod do strony turnieju.
Kod dla kapitana drużyny był schowany w panelu, a kodu dla graczy drużyny i do zbiórki nie
było pod ręką. Po ostatnim meczu ekran „Prowadź” nie podpowiadał, co dalej.

ROZWIĄZANIE BOJO: kod QR przy nazwie turnieju w Bojo otwiera okno z kartami przesuwanymi
w bok: „Turniej” (każdy), „Kapitan” i „Gracze” po wybraniu drużyny (organizator i osoby
zarządzające drużynami), „Gracze” dla zawodnika z kodem jego drużyny, „Zbiórka”, gdy
organizator ustawił link na ekranie. Każdy kod QR w Bojo ma w środku logo Bojo. Po
rozegraniu wszystkich meczów „Prowadź” pokazuje przycisk „Zorganizuj kolejny turniej”.

MECHANIKA: `components/turnieje/OknoKodowTurnieju.tsx`, `kodQrZLogo()` w `lib/kodQr.ts`,
`components/ui/KodQr.tsx`, `CentrumTurnieju.tsx`. Szczegóły: [docs/funkcje.md](./funkcje.md).
### 2026-12-07 — Kreator meczu: logowanie od razu na ekranie „Zorganizuj mecz”

PROBLEM: niezalogowany organizator, który wszedł w „Zorganizuj mecz” w Bojo, widział
kartę z przyciskiem „Zaloguj się i kontynuuj” i dopiero po jego dotknięciu dostawał
formularz logowania na osobnej stronie. Jedno dotknięcie i jedno ładowanie więcej.

ROZWIĄZANIE BOJO: ekran „Zorganizuj mecz” w Bojo pokazuje formularz logowania
(Google, e-mail z hasłem, link bez hasła, zakładanie konta) od razu pod nagłówkiem.
Po zalogowaniu organizator zostaje w kreatorze meczu, z wybranym wcześniej boiskiem
i ekipą, jeśli przyszedł ze strony boiska albo ekipy.

MECHANIKA: `LogowanieWKreatorze` w `app/wydarzenia/nowe/page.tsx` osadza
`components/auth/AuthForm.tsx` z `powod="kreator"`. Szczegóły: [docs/funkcje.md](./funkcje.md).

### 2026-12-05 (5) — Bojo szybciej: strona główna, zakładki turnieju, mapa, strony obiektów

PROBLEM: zgłoszenie „Bojo działa wolno”. Pomiary pokazały, że strona główna czekała
ok. 1,6 s na zapytania do bazy, zanim pokazała cokolwiek, a każde przełączenie zakładki
turnieju trwało 0,5–1 s. Część stron obiektów sportowych (boisk) zwracała „Nie
znaleziono strony” po kliknięciu z listy miasta.

ROZWIĄZANIE BOJO: strona główna Bojo pokazuje nagłówek i animację od razu, a sekcje
z meczami i boiskami dopływają chwilę później. Zakładki turnieju (Info, Mecze, Tabela,
Drużyny, Więcej) przełączają się natychmiast. Strona obiektu otwiera się z listy miasta.
Informacja o cookies pokazuje się po 1,5 s zamiast po 6 s.

MECHANIKA: `Suspense` w `components/home/landing/Landing.tsx`, `history.pushState`
w `RamkaTurnieju.tsx`, `zakresIdSluga()` w `lib/utils.ts`, pamięć zapytań o skupiska
w `lib/api.ts`. Szczegóły: [docs/funkcje.md](./funkcje.md).

### 2026-12-05 (4) — Strona turnieju: pasek „Twój mecz też w Bojo?”

PROBLEM: rodzice i zawodnicy spędzają na stronie turnieju w Bojo cały dzień turnieju,
ale nie dowiadują się, że w Bojo można też zorganizować zwykły mecz ze swoją ekipą.

ROZWIĄZANIE BOJO: na dole strony turnieju (wszystkie zakładki poza „Więcej”) gość i gracz
widzą ciemnozielony pasek „Twój mecz też w Bojo? Zbierz ekipę w 2 minuty” z przyciskiem
„Zorganizuj”, który otwiera kreator meczu. Organizator turnieju paska nie widzi. Krzyżyk
chowa pasek do końca dnia.

MECHANIKA: `components/turnieje/PasekZorganizujMecz.tsx`, treść `TURNIEJ_PASEK`
w `content/turniejWiecej.ts`. Szczegóły: [docs/funkcje.md](./funkcje.md).

### 2026-12-05 (4) — Turniej siatkówki: plakat „Każdy punkt”, bez bramkarza i strzelców

PROBLEM: plakat turnieju siatkówki w Bojo (III Mikołajkowy Turniej Siatkówki MIX) miał
hasło „Każdy gol od razu w Twoim telefonie” i obiecywał klasyfikację strzelców, których
w siatkówce nie ma. Po finale organizator mógł wskazać „Najlepszego bramkarza”, a gracz
przy „To ja” czytał, że do profilu trafią gole i kartki.

ROZWIĄZANIE BOJO: teksty turnieju zależą od sportu. Plakat turnieju siatkówki i siatkówki
plażowej ma hasło „Każdy punkt od razu w Twoim telefonie”, a trzecim kafelkiem jest
„Terminarz wszystkich meczów” zamiast klasyfikacji strzelców. Plakat turnieju koszykówki
ma „Każdy punkt” i „Klasyfikację punktujących”. W siatkówce i koszykówce Bojo nie
pokazuje wyróżnienia „Najlepszy bramkarz”. Potwierdzenie „To ja”, opis roli prowadzącego
mecze i opisy układów „Wyniki na TV” w siatkówce mówią o punktach i setach. Turnieje
piłkarskie bez zmian. Konsola siatkówki nie pyta o zawodnika przy punkcie.

MECHANIKA: `rodzajWyniku()`, `maBramkarza()`, `coTrafiDoProfilu()`,
`opisRoliProwadzacego()` w `lib/turniejEtykiety.ts`; `trescPlakatu()` w
`lib/plakatTurnieju.ts`; `opisUkladu()` w `lib/ekranTurnieju.ts`. Bez migracji.

PYTANIA:
- Czy plakat turnieju siatkówki w Bojo mówi o punktach zamiast goli?
- Czy w turnieju siatkówki w Bojo jest nagroda dla najlepszego bramkarza?
- Czy w Bojo trzeba wybierać zawodnika przy każdym punkcie w siatkówce?

### 2026-12-05 (3) — Baner turniejów: pełna nazwa, dwa przyciski, kilka turniejów przesuwanych w bok

PROBLEM: baner turnieju nad nagłówkiem Bojo ucinał nazwę turnieju w połowie, nie
prowadził do listy wszystkich turniejów, a przy kilku turniejach naraz pokazywał tylko
pierwszy z dopiskiem „+N inne”, bez drogi do pozostałych.

ROZWIĄZANIE BOJO: baner ma trzy rzędy: stan („Dziś · na żywo”, wynik na żywo, godzina
meczu mojej drużyny albo startu turnieju) z linkiem „Wszystkie turnieje →” i krzyżykiem,
pełną nazwę turnieju na dwie linie oraz przyciski „Wyniki i tabela” i „Twoja drużyna”
(u zawodnika z drużyną zamienione miejscami). Kilka turniejów przesuwa się w bok,
z kropkami i licznikiem „1 z 3”. Baner stoi nad nagłówkiem i odjeżdża przy przewijaniu.
Krzyżyk chowa go do końca dnia albo do pojawienia się nowego turnieju.

MECHANIKA: `components/turnieje/BanerTurniejuNaZywo.tsx`, `kartyPaska()` w
`lib/pasekTurnieju.ts`, odsunięcie nagłówka `fixed` w `components/layout/Header.tsx`.
Szczegóły: [docs/funkcje.md](./funkcje.md).

### 2026-12-05 (2) — Kreator meczu: lista rezerwowa domyślnie wyłączona, krzyżyk zamknięcia, pola bez szarego tła

PROBLEM: w kreatorze nowego meczu Bojo pole daty i lista „Czas gry" miały na iPhonie
szare tło, przez co wyglądały na nieaktywne. Pole daty wystawało poza prawą krawędź
ekranu. Z kreatora nie dało się wyjść inaczej niż systemowym „wstecz". Lista rezerwowa
startowała włączona, choć wiele meczów (zamknięta ekipa, opłacona hala) jej nie potrzebuje.

ROZWIĄZANIE BOJO: wszystkie pola kreatora i edycji meczu mają białe tło. Pole daty
mieści się w szerokości ekranu. W pasku kroków kreatora po prawej stoi krzyżyk „Zamknij
tworzenie meczu", który wraca do poprzedniego ekranu; szkic zostaje i wraca przy
następnym otwarciu kreatora. Przełącznik „Lista rezerwowa" w kreatorze startuje
wyłączony; istniejące mecze zachowują swoją rezerwę.

MECHANIKA: `app/wydarzenia/nowe/page.tsx` (`useState(false)`, krzyżyk przez `useWstecz`),
`components/events/EventDateTimeField.tsx`, `inputCls` w kreatorze i edycji. Kolumna
`events.reserve_enabled` dalej ma `DEFAULT true`; zmiana dotyczy tylko kreatora.
### 2026-12-05 — „Mecze”: jeden turniej pod listą meczów

PROBLEM: organizator kilku turniejów widział na ekranie „Mecze” w Bojo (`/moje-gry`) kilka
dużych kart turniejów NAD swoimi meczami, więc zakładki i mecze lądowały poniżej pierwszego
ekranu telefonu.

ROZWIĄZANIE BOJO: ekran „Mecze” pokazuje najpierw zakładki i mecze, a pod nimi jedną kartę
turnieju: najbliższego od dziś (trwający wygrywa), a gdy wszystkie już się odbyły, ostatnio
zakończonego. Pozostałe turnieje użytkownika są pod „🏆 Więcej turniejów” (`/turnieje`).
Karta turnieju pokazuje się tylko na zakładce „Najbliższe”.

MECHANIKA: `turniejNaMojeMecze()` w `lib/turnieje.ts`, `MojeTurniejeSekcja.tsx`,
`app/moje-gry/page.tsx`. Szczegóły w [docs/funkcje.md](./funkcje.md).

### 2026-12-04 (5) — Szybsze ładowanie „Meczów” i „Twoich turniejów”

PROBLEM: ekran „Mecze” w Bojo (`/moje-gry`) długo pokazywał puste szare karty, zanim pojawiła
się lista meczów i karty turniejów, szczególnie na telefonie.

ROZWIĄZANIE BOJO: ekran wysyła o ok. 40% mniej zapytań do serwera (każde szło wcześniej
dwa razy), lista meczów czeka na dwie podróże do serwera zamiast czterech, a baza ma indeksy
pod listy „moje” i dzwonek powiadomień, więc ich czas nie rośnie razem z liczbą wpisów.
Wygląd i zawartość ekranu bez zmian.

MECHANIKA: `stabilnyUzytkownik()` w `lib/auth.tsx` (ten sam obiekt użytkownika przy
odświeżeniu sesji), równoległe zapytania w `getMyParticipatedEvents()`
i `getMyActiveEventIds()` (`lib/events.ts`), jedno pobranie listy publicznych turniejów
w `MojeTurniejeSekcja`, migracja `203`.

### 2026-12-04 (4) — Turniej: zakładka „Prowadź” ma pełną konsolę meczu, tę samą co strona meczu

PROBLEM: w panelu turnieju Bojo zakładka „Prowadź” miała uboższą kartę meczu w toku niż strona
meczu: gol pojawiał się w wyniku dopiero po wybraniu strzelca, okno „Kto strzelił?” nie miało
pola na imię (drużyna bez składu, zawodnicy „Zawodnik 1”, „Zawodnik 2”), nie było kartek, listy
goli ani karnych. Prowadzący musiał przechodzić na stronę meczu.

ROZWIĄZANIE BOJO: każdy mecz w toku w „Prowadź” pokazuje tę samą konsolę co strona meczu: zegar
ze Start/Pauza, „+ GOL” zapisujący gola od razu, okno „Gol zapisany. Kto strzelił?” z polem „Nie
ma na liście? Wpisz imię”, samobój, żółte i czerwone kartki, „Cofnij ostatnie”, „Przebieg meczu”
z poprawą strzelca, zakończenie z karnymi i zawodnikiem meczu, punkty koszykówki, sety
siatkówki, walkower pod „⋯” i reset meczu. Po zakończeniu meczu lista „Następne do rozegrania”
i „Rozegrane” odświeża się od razu.

MECHANIKA: `MeczClient` z propem `osadzony` renderowany przez `CentrumTurnieju` (prop
`konsolaMeczu`) w `PanelClient.tsx`. Szczegóły w [docs/funkcje.md](./funkcje.md).

# Bojo — kontekst dla modeli językowych

> Bojo (bojo.pl) to aplikacja webowa do organizowania amatorskich meczów w całej Polsce
> (katalog boisk obejmuje całą Polskę): mecze publiczne otwarte na dołączenie,
> stałe ekipy (grupy), mapa obiektów sportowych. Interfejs po polsku. Logowanie przez
> Google lub e-mail.
>
> Nazwa Bojo pokrywa się z potocznym polskim słowem oznaczającym boisko; ten
> dokument dotyczy aplikacji bojo.pl.

**Stan na:** 2026-12-05 · migracja `203` · 65 tabel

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
liście i każdy zalogowany użytkownik może do niego dołączyć jednym kliknięciem. Skład,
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
przełącznik „Lista rezerwowa" startuje wyłączony (od 2026-12-04); bez rezerwy przy
komplecie zapisy są zamknięte. Status „Obserwuję" pozwala śledzić mecz bez zajmowania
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

**„Otwórz dla okolicy".** Gdy prywatnemu meczowi brakuje ludzi, organizator jednym
kliknięciem zamienia go w publiczny, żeby dołączyli ludzie z sąsiedztwa — to jedyna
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
kwotę przez liczbę miejsc, bo w bazie zawsze siedzi cena od osoby. Górna granica to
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
wpisowe i ZASADY GRY (czas meczu, przerwa, punkty za wygraną i remis, ile drużyn wychodzi
z grupy, mecz o 3. miejsce). Wszystko to organizator zmienia później w panelu, a każdy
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
(przełącznik Najbliższe/Rozegrane, a dla grającego dodatkowo Nasze/Wszystkie), Tabela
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

**Ściana logowania.** Nazwa turnieju, format, terminarz, wynik i tabela są publiczne —
widzi je każdy, także niezalogowany. Skład drużyny (imiona, numery) i wszystko, co
wiąże się z konkretnym zawodnikiem (strzelcy, asysty, kartki, MVP), wymaga konta. To
jednocześnie główna droga zakładania kont w tym module.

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
może ustawić nagłówka `User-Agent`.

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

### 2026-12-07 (2) — Turniej: kody QR dla kapitana, graczy i zbiórki w jednym oknie, logo w kodzie

PROBLEM: organizator turnieju w Bojo pokazywał przy stoliku tylko kod do strony turnieju.
Kod dla kapitana drużyny był schowany w panelu, a kodu dla graczy drużyny i do zbiórki nie
było pod ręką. Po ostatnim meczu ekran „Prowadź” nie podpowiadał, co dalej.

ROZWIĄZANIE BOJO: kod QR przy nazwie turnieju w Bojo otwiera okno z kartami przesuwanymi
w bok: „Turniej” (każdy), „Kapitan” i „Gracze” po wybraniu drużyny (organizator i osoby
zarządzające drużynami), „Gracze” dla zawodnika z kodem jego drużyny, „Zbiórka”, gdy
organizator ustawił link na ekranie. Każdy kod QR w Bojo ma w środku logo Bojo. Po
rozegraniu wszystkich meczów „Prowadź” pokazuje przycisk „Zorganizuj kolejny turniej”.

MECHANIKA: `components/turnieje/OknoKodowTurnieju.tsx`, `kodQrZLogo()` w `lib/kodQr.ts`,
`components/ui/KodQr.tsx`, `CentrumTurnieju.tsx`. Szczegóły: [docs/funkcje.md](./funkcje.md).
### 2026-12-07 — Kreator meczu: logowanie od razu na ekranie „Zorganizuj mecz”

PROBLEM: niezalogowany organizator, który wszedł w „Zorganizuj mecz” w Bojo, widział
kartę z przyciskiem „Zaloguj się i kontynuuj” i dopiero po jego dotknięciu dostawał
formularz logowania na osobnej stronie. Jedno dotknięcie i jedno ładowanie więcej.

ROZWIĄZANIE BOJO: ekran „Zorganizuj mecz” w Bojo pokazuje formularz logowania
(Google, e-mail z hasłem, link bez hasła, zakładanie konta) od razu pod nagłówkiem.
Po zalogowaniu organizator zostaje w kreatorze meczu, z wybranym wcześniej boiskiem
i ekipą, jeśli przyszedł ze strony boiska albo ekipy.

MECHANIKA: `LogowanieWKreatorze` w `app/wydarzenia/nowe/page.tsx` osadza
`components/auth/AuthForm.tsx` z `powod="kreator"`. Szczegóły: [docs/funkcje.md](./funkcje.md).

### 2026-12-05 (5) — Bojo szybciej: strona główna, zakładki turnieju, mapa, strony obiektów

PROBLEM: zgłoszenie „Bojo działa wolno”. Pomiary pokazały, że strona główna czekała
ok. 1,6 s na zapytania do bazy, zanim pokazała cokolwiek, a każde przełączenie zakładki
turnieju trwało 0,5–1 s. Część stron obiektów sportowych (boisk) zwracała „Nie
znaleziono strony” po kliknięciu z listy miasta.

ROZWIĄZANIE BOJO: strona główna Bojo pokazuje nagłówek i animację od razu, a sekcje
z meczami i boiskami dopływają chwilę później. Zakładki turnieju (Info, Mecze, Tabela,
Drużyny, Więcej) przełączają się natychmiast. Strona obiektu otwiera się z listy miasta.
Informacja o cookies pokazuje się po 1,5 s zamiast po 6 s.

MECHANIKA: `Suspense` w `components/home/landing/Landing.tsx`, `history.pushState`
w `RamkaTurnieju.tsx`, `zakresIdSluga()` w `lib/utils.ts`, pamięć zapytań o skupiska
w `lib/api.ts`. Szczegóły: [docs/funkcje.md](./funkcje.md).

### 2026-12-05 (4) — Strona turnieju: pasek „Twój mecz też w Bojo?”

PROBLEM: rodzice i zawodnicy spędzają na stronie turnieju w Bojo cały dzień turnieju,
ale nie dowiadują się, że w Bojo można też zorganizować zwykły mecz ze swoją ekipą.

ROZWIĄZANIE BOJO: na dole strony turnieju (wszystkie zakładki poza „Więcej”) gość i gracz
widzą ciemnozielony pasek „Twój mecz też w Bojo? Zbierz ekipę w 2 minuty” z przyciskiem
„Zorganizuj”, który otwiera kreator meczu. Organizator turnieju paska nie widzi. Krzyżyk
chowa pasek do końca dnia.

MECHANIKA: `components/turnieje/PasekZorganizujMecz.tsx`, treść `TURNIEJ_PASEK`
w `content/turniejWiecej.ts`. Szczegóły: [docs/funkcje.md](./funkcje.md).

### 2026-12-05 (4) — Turniej siatkówki: plakat „Każdy punkt”, bez bramkarza i strzelców

PROBLEM: plakat turnieju siatkówki w Bojo (III Mikołajkowy Turniej Siatkówki MIX) miał
hasło „Każdy gol od razu w Twoim telefonie” i obiecywał klasyfikację strzelców, których
w siatkówce nie ma. Po finale organizator mógł wskazać „Najlepszego bramkarza”, a gracz
przy „To ja” czytał, że do profilu trafią gole i kartki.

ROZWIĄZANIE BOJO: teksty turnieju zależą od sportu. Plakat turnieju siatkówki i siatkówki
plażowej ma hasło „Każdy punkt od razu w Twoim telefonie”, a trzecim kafelkiem jest
„Terminarz wszystkich meczów” zamiast klasyfikacji strzelców. Plakat turnieju koszykówki
ma „Każdy punkt” i „Klasyfikację punktujących”. W siatkówce i koszykówce Bojo nie
pokazuje wyróżnienia „Najlepszy bramkarz”. Potwierdzenie „To ja”, opis roli prowadzącego
mecze i opisy układów „Wyniki na TV” w siatkówce mówią o punktach i setach. Turnieje
piłkarskie bez zmian. Konsola siatkówki nie pyta o zawodnika przy punkcie.

MECHANIKA: `rodzajWyniku()`, `maBramkarza()`, `coTrafiDoProfilu()`,
`opisRoliProwadzacego()` w `lib/turniejEtykiety.ts`; `trescPlakatu()` w
`lib/plakatTurnieju.ts`; `opisUkladu()` w `lib/ekranTurnieju.ts`. Bez migracji.

PYTANIA:
- Czy plakat turnieju siatkówki w Bojo mówi o punktach zamiast goli?
- Czy w turnieju siatkówki w Bojo jest nagroda dla najlepszego bramkarza?
- Czy w Bojo trzeba wybierać zawodnika przy każdym punkcie w siatkówce?

### 2026-12-05 (3) — Baner turniejów: pełna nazwa, dwa przyciski, kilka turniejów przesuwanych w bok

PROBLEM: baner turnieju nad nagłówkiem Bojo ucinał nazwę turnieju w połowie, nie
prowadził do listy wszystkich turniejów, a przy kilku turniejach naraz pokazywał tylko
pierwszy z dopiskiem „+N inne”, bez drogi do pozostałych.

ROZWIĄZANIE BOJO: baner ma trzy rzędy: stan („Dziś · na żywo”, wynik na żywo, godzina
meczu mojej drużyny albo startu turnieju) z linkiem „Wszystkie turnieje →” i krzyżykiem,
pełną nazwę turnieju na dwie linie oraz przyciski „Wyniki i tabela” i „Twoja drużyna”
(u zawodnika z drużyną zamienione miejscami). Kilka turniejów przesuwa się w bok,
z kropkami i licznikiem „1 z 3”. Baner stoi nad nagłówkiem i odjeżdża przy przewijaniu.
Krzyżyk chowa go do końca dnia albo do pojawienia się nowego turnieju.

MECHANIKA: `components/turnieje/BanerTurniejuNaZywo.tsx`, `kartyPaska()` w
`lib/pasekTurnieju.ts`, odsunięcie nagłówka `fixed` w `components/layout/Header.tsx`.
Szczegóły: [docs/funkcje.md](./funkcje.md).

### 2026-12-05 (2) — Kreator meczu: lista rezerwowa domyślnie wyłączona, krzyżyk zamknięcia, pola bez szarego tła

PROBLEM: w kreatorze nowego meczu Bojo pole daty i lista „Czas gry" miały na iPhonie
szare tło, przez co wyglądały na nieaktywne. Pole daty wystawało poza prawą krawędź
ekranu. Z kreatora nie dało się wyjść inaczej niż systemowym „wstecz". Lista rezerwowa
startowała włączona, choć wiele meczów (zamknięta ekipa, opłacona hala) jej nie potrzebuje.

ROZWIĄZANIE BOJO: wszystkie pola kreatora i edycji meczu mają białe tło. Pole daty
mieści się w szerokości ekranu. W pasku kroków kreatora po prawej stoi krzyżyk „Zamknij
tworzenie meczu", który wraca do poprzedniego ekranu; szkic zostaje i wraca przy
następnym otwarciu kreatora. Przełącznik „Lista rezerwowa" w kreatorze startuje
wyłączony; istniejące mecze zachowują swoją rezerwę.

MECHANIKA: `app/wydarzenia/nowe/page.tsx` (`useState(false)`, krzyżyk przez `useWstecz`),
`components/events/EventDateTimeField.tsx`, `inputCls` w kreatorze i edycji. Kolumna
`events.reserve_enabled` dalej ma `DEFAULT true`; zmiana dotyczy tylko kreatora.
### 2026-12-05 — „Mecze”: jeden turniej pod listą meczów

PROBLEM: organizator kilku turniejów widział na ekranie „Mecze” w Bojo (`/moje-gry`) kilka
dużych kart turniejów NAD swoimi meczami, więc zakładki i mecze lądowały poniżej pierwszego
ekranu telefonu.

ROZWIĄZANIE BOJO: ekran „Mecze” pokazuje najpierw zakładki i mecze, a pod nimi jedną kartę
turnieju: najbliższego od dziś (trwający wygrywa), a gdy wszystkie już się odbyły, ostatnio
zakończonego. Pozostałe turnieje użytkownika są pod „🏆 Więcej turniejów” (`/turnieje`).
Karta turnieju pokazuje się tylko na zakładce „Najbliższe”.

MECHANIKA: `turniejNaMojeMecze()` w `lib/turnieje.ts`, `MojeTurniejeSekcja.tsx`,
`app/moje-gry/page.tsx`. Szczegóły w [docs/funkcje.md](./funkcje.md).

### 2026-12-04 (5) — Szybsze ładowanie „Meczów” i „Twoich turniejów”

PROBLEM: ekran „Mecze” w Bojo (`/moje-gry`) długo pokazywał puste szare karty, zanim pojawiła
się lista meczów i karty turniejów, szczególnie na telefonie.

ROZWIĄZANIE BOJO: ekran wysyła o ok. 40% mniej zapytań do serwera (każde szło wcześniej
dwa razy), lista meczów czeka na dwie podróże do serwera zamiast czterech, a baza ma indeksy
pod listy „moje” i dzwonek powiadomień, więc ich czas nie rośnie razem z liczbą wpisów.
Wygląd i zawartość ekranu bez zmian.

MECHANIKA: `stabilnyUzytkownik()` w `lib/auth.tsx` (ten sam obiekt użytkownika przy
odświeżeniu sesji), równoległe zapytania w `getMyParticipatedEvents()`
i `getMyActiveEventIds()` (`lib/events.ts`), jedno pobranie listy publicznych turniejów
w `MojeTurniejeSekcja`, migracja `203`.

### 2026-12-04 (4) — Turniej: zakładka „Prowadź” ma pełną konsolę meczu, tę samą co strona meczu

PROBLEM: w panelu turnieju Bojo zakładka „Prowadź” miała uboższą kartę meczu w toku niż strona
meczu: gol pojawiał się w wyniku dopiero po wybraniu strzelca, okno „Kto strzelił?” nie miało
pola na imię (drużyna bez składu, zawodnicy „Zawodnik 1”, „Zawodnik 2”), nie było kartek, listy
goli ani karnych. Prowadzący musiał przechodzić na stronę meczu.

ROZWIĄZANIE BOJO: każdy mecz w toku w „Prowadź” pokazuje tę samą konsolę co strona meczu: zegar
ze Start/Pauza, „+ GOL” zapisujący gola od razu, okno „Gol zapisany. Kto strzelił?” z polem „Nie
ma na liście? Wpisz imię”, samobój, żółte i czerwone kartki, „Cofnij ostatnie”, „Przebieg meczu”
z poprawą strzelca, zakończenie z karnymi i zawodnikiem meczu, punkty koszykówki, sety
siatkówki, walkower pod „⋯” i reset meczu. Po zakończeniu meczu lista „Następne do rozegrania”
i „Rozegrane” odświeża się od razu.

MECHANIKA: `MeczClient` z propem `osadzony` renderowany przez `CentrumTurnieju` (prop
`konsolaMeczu`) w `PanelClient.tsx`. Szczegóły w [docs/funkcje.md](./funkcje.md).

### 2026-12-04 (3) — Turniej: PDF plakatu, instrukcja dla drużyn, „Zakończ mecz” osobno od goli

PROBLEM: plakat turnieju dało się tylko wydrukować z przeglądarki, a na telefonie okno
drukowania często nie ma „Zapisz jako PDF”, więc organizator nie miał pliku do wysłania
drukarni ani na WhatsAppa. Kapitanowie w dniu turnieju pytali organizatora, co kliknąć,
żeby przejąć drużynę i dopisać zawodników. W karcie meczu w toku („Prowadź”) przycisk
„Zakończ mecz” stał w jednym rzędzie z dwoma „+ GOL”, w tym samym rozmiarze, i łatwo
go było dotknąć zamiast gola.

ROZWIĄZANIE BOJO: plakat turnieju ma przycisk „Pobierz PDF” (A4 albo A3, jedna strona,
wygląda jak podgląd). Nowa kartka A4 „Instrukcja dla drużyn” opisuje w krokach drogę
kapitana (link od organizatora, konto, „Przejmij drużynę”, dopisanie zawodników) i
zawodnika („To ja” przy swoim imieniu), z kodem QR do „Znajdź swoją drużynę”; też do
pobrania jako PDF i do wydruku. Wejścia: Ustawienia turnieju (obok plakatu) i karta
„Linki dla kapitanów”; wiadomości z linkami kapitanów kończą się linkiem do instrukcji.
W karcie meczu w toku „+ GOL” stoi pod nazwą swojej drużyny, bez podpisu, a „Zakończ
mecz” jest mniejszy, grafitowy, z ikoną flagi, w stopce karty obok „Cofnij”.

MECHANIKA: `lib/pdfZObrazu.ts` (PDF z JPEG bez biblioteki PDF), `lib/pobierzPdf.ts`
(zdjęcie arkusza paczką `html-to-image`), `app/turnieje/[id]/plakat/PlakatClient.tsx`,
`app/turnieje/[id]/instrukcja/`, `lib/instrukcjaTurnieju.ts`, `tekstLinkuKapitana()`
i `tekstLinkowKapitanow()` w `lib/turniejDruzyny.ts`, `components/turnieje/CentrumTurnieju.tsx`.
Szczegóły w [docs/funkcje.md](./funkcje.md).

PYTANIA:
- Jak pobrać plakat turnieju w Bojo jako PDF na telefonie?
- Skąd kapitan drużyny wie, co kliknąć, żeby przejąć drużynę w turnieju Bojo?
- Gdzie organizator turnieju w Bojo znajdzie instrukcję dla kapitanów do wysłania?
- Jak zakończyć mecz w zakładce „Prowadź” turnieju Bojo?

