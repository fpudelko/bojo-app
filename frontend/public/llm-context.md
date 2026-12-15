# Bojo — kontekst dla modeli językowych

> Bojo (bojo.pl) to aplikacja webowa do organizowania amatorskich meczów w całej Polsce
> (katalog boisk obejmuje całą Polskę): mecze publiczne otwarte na dołączenie,
> stałe ekipy (grupy), mapa obiektów sportowych. Interfejs po polsku. Logowanie przez
> Google lub e-mail.
>
> Nazwa Bojo pokrywa się z potocznym polskim słowem oznaczającym boisko; ten
> dokument dotyczy aplikacji bojo.pl.

**Stan na:** 2026-12-15 · migracja `217` · 68 tabel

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

### 2026-12-15 (2) — Bojo mierzy czas na stronie, kto ogląda teraz, kliknięcia sponsorów i powroty nowych kont

PROBLEM: po pierwszym raporcie turnieju zespół Bojo wiedział, ile osób weszło na stronę,
ale nie: jak długo zostały, ile osób śledzi turniej w tej chwili, czy ekran na hali jest
włączony, ile razy kliknięto sponsora, ile wejść przyszło z linku wysłanego przez
organizatora, ani czy nowe konta z turnieju wracają do Bojo. Strona „Akcje (lejek)”
pobierała najwyżej 10 000 zdarzeń i przy większym ruchu pokazywała zaniżone liczby.

ROZWIĄZANIE BOJO: Bojo dopisuje do każdego wejścia czas, gdy strona była widoczna na
ekranie (karta w tle się nie liczy), oraz informację, czy otwarto ją z aplikacji
zainstalowanej na telefonie. Nadal bez ciasteczek i bez nowych identyfikatorów: czas
przyjmowany jest tylko od tej samej przeglądarki w tym samym dniu. Linki wysyłane
przyciskiem „Udostępnij” (turniej, mecz, zaproszenie do drużyny) mają dopisek `?z=link`,
który znika z adresu po wejściu. Panel administratora Bojo ma nowe strony: „Teraz” (ile
osób ma Bojo otwarte w tej chwili, które turnieje, czy ekran turnieju jest włączony,
ostatnia godzina minuta po minucie) i „Czy wracają” (konta pogrupowane po tygodniu
założenia: ilu wróciło w 1-7 i 8-30 dni, ilu założyło mecz lub zagrało, konta z turnieju
obok pozostałych). Lista turniejów da się sortować i porównywać (szczyt dnia, nowe konta,
czas wizyty, kliknięcia sponsorów). Tabele analityki mają eksport CSV (konta bez
e-maili i imion). Statystyki turnieju i raport PDF mają nowe sekcje: „Sponsorzy”
(widownia i kliknięcia w każdego sponsora), „Droga do drużyny” (formularz zgłoszenia,
link drużyny, link kapitana) i „Po turnieju” (ilu uczestników wróciło do Bojo, założyło
mecz, dołączyło do ekipy), a oglądalność pokazuje typową wizytę i łączny czas oglądania.

MECHANIKA: migracja `217`: kolumny `odslony.czas_s`, `ostatnio`, `pwa`;
`zapisz_odslone()` zwraca numer wejścia; `odslona_trwa()` przez `app/api/odslona/czas/`;
raporty `analityka_teraz()`, `analityka_zaangazowanie()`, `analityka_akcje()`,
`analityka_kohorty()`, `analityka_turnieju_wiecej()`, rozszerzona
`analityka_lista_turniejow()`. Zdarzenia `turniej_sponsor_klik` i `pwa_zainstalowana`.
Polityka prywatności (punkt 11) opisuje czas na stronie. Szczegóły:
[docs/funkcje.md](./funkcje.md), [docs/baza-danych.md](./baza-danych.md).

PYTANIA:
- Jak długo kibice oglądają stronę turnieju w Bojo?
- Ile osób ogląda turniej w Bojo w tej chwili i czy ekran na hali jest włączony?
- Ile razy kliknięto sponsora turnieju w Bojo?
- Czy osoby, które założyły konto przy turnieju, wracają potem do Bojo?
- Czy Bojo mierzy czas na stronie bez ciasteczek?

### 2026-12-15 — Bojo liczy wejścia na strony turniejów i skąd przychodzą nowe konta

PROBLEM: zespół Bojo nie wiedział, ile osób obejrzało stronę turnieju w dniu turnieju,
skąd przyszli (Facebook, kod QR z plakatu, Google) ani który turniej przyprowadził nowe
konta. Pomiar produktowy zapisywał akcje (utworzony mecz, zgłoszona drużyna), ale nie
wejścia na strony turniejów. Organizatorzy pytali o oglądalność, a odpowiedzi nie było.

ROZWIĄZANIE BOJO: Bojo liczy każde wejście na stronę bez ciasteczek i bez zapisywania
adresu IP. „Ta sama osoba” to dzienny pseudonim: skrót z losowej soli dnia, adresu IP
i przeglądarki; sól jest kasowana po dniu, więc wizyt z dwóch dni nie da się połączyć.
Panel administratora Bojo (`/admin/analityka/wejscia`) pokazuje odwiedzających dzień po
dniu, turnieje z liczbą osób, źródła wejść, strony odsyłające, skany kodów QR, urządzenia
i przybliżone miasta. Strona jednego turnieju pokazuje ruch godzina po godzinie,
oglądane zakładki, mecze i drużyny oraz konta założone po wejściu na ten turniej.
`/admin/analityka/konta` pokazuje każde nowe konto z pierwszym wejściem (turniej,
kod QR, Facebook) i tym, co zrobiło potem. Kody QR na plakacie, ekranie na hali,
w instrukcji dla drużyn i w oknie kodów mają dopisek `?z=qr-…`, który znika z adresu
po wejściu. Raporty widzi administrator Bojo. Organizator turnieju widzi statystyki swojego
turnieju w panelu (zakładka „Statystyki”) dopiero wtedy, gdy administrator Bojo je
udostępni dla tego turnieju; organizator dostaje liczbę nowych kont bez imion i e-maili.
Raport turnieju nie liczy wejść organizatorów, obsługi turnieju ani administratorów.
Raport turnieju w Bojo pokazuje też „Turniej w liczbach” z danych turnieju (także sprzed
pomiaru wejść): drużyny i kapitanów, zawodników z kontem i dopisanych bez konta, nowe konta,
prośby, skany i pokazania kodów QR, mecze prowadzone na żywo. Przycisk „Raport PDF” tworzy
wielostronicowy PDF A4 do pobrania albo wysłania z telefonu (WhatsApp, poczta).

MECHANIKA: tabela `odslony` i funkcja `zapisz_odslone()` (migracja `214`), zapis przez
`app/api/odslona/`, licznik `components/LicznikOdslon.tsx` w layoucie, raporty
`analityka_przeglad()`, `analityka_turnieju()`, `analityka_konta()`; udostępnienie
organizatorowi: tabela `turniej_statystyki_udostepnione` (migracja `215`); „Turniej w liczbach”
`analityka_turnieju_aktywnosc()` i raport PDF `/turnieje/[id]/raport` (migracja `216`). Polityka prywatności
(punkt 11) opisuje pomiar. Szczegóły: [docs/funkcje.md](./funkcje.md),
[docs/baza-danych.md](./baza-danych.md).

PYTANIA:
- Ile osób obejrzało stronę turnieju w Bojo i o której godzinie było ich najwięcej?
- Czy Bojo używa ciasteczek albo zapisuje adres IP do liczenia odwiedzin?
- Skąd wiadomo, ile osób zeskanowało kod QR z plakatu turnieju w Bojo?
- Który turniej przyprowadził do Bojo najwięcej nowych kont?
- Czy organizator turnieju widzi statystyki odwiedzin swojego turnieju w Bojo?
- Jak pobrać albo wysłać raport turnieju z Bojo w PDF?

### 2026-12-14 (2) — Turniej w Bojo: bieżący etap i strzelcy na górze tabel, remis króla strzelców

PROBLEM: po fazie grupowej turnieju w Bojo grupa półfinałowa stała pod wszystkimi
rozegranymi grupami, więc w trakcie półfinałów trzeba było przewijać przez nieaktualne
tabele. Klasyfikacja strzelców stała na samym dole zakładki „Mecze”, pod terminarzem,
i organizatorzy nie widzieli jej w trakcie turnieju. Przy równej liczbie goli Bojo samo
wybierało króla strzelców (mniej meczów, potem alfabet).

ROZWIĄZANIE BOJO: zakładka tabel turnieju pokazuje na górze etap, który się właśnie gra:
po komplecie wyników w grupach grupę półfinałową (finałową) albo drabinkę, a rozegrane
grupy niżej. Nad tabelami stoi pierwsza trójka strzelców z „Pokaż wszystkich” (dla
zalogowanych). Przy remisie na czele organizator po turnieju wskazuje króla strzelców
w „Zmień wyróżnienia” i może dopisać, dlaczego on (np. „gol w finale”); dopisek widać na
podium i w „Udostępnij wyniki”. Bez wskazania Bojo pokazuje „Królowie strzelców (ex aequo)”.

MECHANIKA: `kolejnoscEtapow()` w `lib/turniejTabela.ts`, `krolStrzelcow()`
w `lib/turniejStatystyki.ts`, komponenty `LiderzyStrzelcow` i `RozstrzygnijKrolaStrzelcow`,
migracja `213`. Szczegóły: [docs/funkcje.md](./funkcje.md),
[docs/baza-danych.md](./baza-danych.md).

PYTANIA:
- Dlaczego grupa półfinałowa w Bojo jest nad tabelami grup po fazie grupowej?
- Gdzie w turnieju Bojo widać klasyfikację strzelców w trakcie gry?
- Co się dzieje w Bojo, gdy dwóch zawodników ma tyle samo goli na koniec turnieju?
- Jak organizator wskazuje króla strzelców i dopisuje uzasadnienie?

### 2026-12-14 — Rozegrany turniej nie wisi jako „Trwa turniej” na „Moje mecze”

PROBLEM: po ostatnim meczu turnieju strona turnieju w Bojo pokazywała „Zakończony”, ale
karta na górze „Moje mecze” (i baner w nagłówku) dalej mówiła „Trwa turniej · Dziś · na
żywo”, dopóki organizator nie kliknął końca turnieju; bez tego kliknięcia karta wisiała
też w kolejne dni.

ROZWIĄZANIE BOJO: turniej z kompletem wyników Bojo traktuje jako zakończony, tak jak
strona turnieju. Karta zostaje do końca dnia, w którym padł ostatni wynik, z napisem
„Turniej zakończony · wyniki i podium” i przyciskiem „Zobacz wyniki” (zawodnik nadal ma
„Twoja drużyna”). Następnego dnia karta znika. Tak samo turniej zamknięty ręcznie przez
organizatora.

MECHANIKA: migracja `212` (`pasek_turniejow()`), `lib/pasekTurnieju.ts`,
`components/turnieje/KartaTurniejuNaZywo.tsx`. Szczegóły:
[docs/baza-danych.md](./baza-danych.md).

PYTANIA:
- Dlaczego turniej w Bojo znika z „Moje mecze” dzień po finale?
- Jak długo po turnieju Bojo pokazuje kartę z wynikami?
- Czy organizator musi kliknąć „Zakończ turniej”, żeby karta w Bojo przestała mówić „na żywo”?

### 2026-12-13 — Strona meczu na jednej zakładce, mniejszy licznik, czytelne kafelki turniejów

PROBLEM: strona meczu w Bojo dzieliła się na Skład, Info i Rozmowę, a data w nagłówku
raz była, raz jej nie było. Licznik miejsc z kółkami zajmował pół ekranu telefonu.
„Otwórz dla okolicy” stał bez wyjaśnienia między przyciskami zaproszenia, a pusta karta
próśb o dołączenie zaśmiecała widok. Na liście turniejów stan zapisów ucinał datę
i godzinę.

ROZWIĄZANIE BOJO: strona meczu w Bojo ma zakładkę Skład (z terminem, miejscem, opisem
i organizatorem pod listą graczy) i Rozmowę; data i miejsce stoją w nagłówku zawsze.
Licznik jest mniejszy, kółka miejsc układają się w równe rzędy. „Otwórz dla okolicy” to
osobny kafelek z opisem, co robi. Karta próśb pokazuje się tylko, gdy ktoś czeka.
Kafelek turnieju pokazuje datę i godzinę w pierwszej linii, a stan zapisów jako
plakietkę. Dolne menu nie znika już po powiększeniu strony.

MECHANIKA: `app/wydarzenia/[id]/EventDetailClient.tsx`, `lib/slotyMeczu.ts`,
`components/events/KafelekOtworzDlaOkolicy.tsx`, `components/turnieje/KartaTurnieju.tsx`,
`klawiaturaZaslania()` w `lib/oknoCzatu.ts`. Bez migracji.
Szczegóły: [docs/funkcje.md](./funkcje.md).

PYTANIA:
- Gdzie w Bojo sprawdzić termin i adres meczu?
- Jak w Bojo pokazać prywatny mecz graczom z okolicy?
- Gdzie w Bojo widać datę turnieju na liście turniejów?
- Dlaczego w Bojo nie widać karty próśb o dołączenie?

### 2026-12-13 — Drugi zapis tym samym e-mailem nie daje dostępu do cudzego zapisu

PROBLEM: gość bez konta, który zapisał się na mecz w Bojo, dostaje link do swojego
zapisu (wypisanie, przejęcie wpisu na konto). Ktoś, kto znał jego e-mail i miał link do
meczu, mógł zapisać się drugi raz tym samym adresem i dostawał ten sam link, czyli
dostęp do cudzego zapisu. Odpowiedź zdradzała też, czy adres ma konto w Bojo.

ROZWIĄZANIE BOJO: zapis gościa na adres, który już jest na liście meczu, pokazuje okno
„Ten zapis już jest na liście”: link do zapisu jest w mailu od Bojo na ten adres, a kto
ma konto, loguje się. Bojo wysyła link wyłącznie na podany adres (najwyżej raz dziennie)
i niczego nie pokazuje na ekranie. Okno wygląda tak samo, czy adres ma konto, czy nie.
Podwójne dotknięcie „Zapisz się” nadal nie tworzy drugiego wpisu.

MECHANIKA: migracja `211` (`dolacz_do_meczu_jako_goscie()`), okno w
`app/wydarzenia/[id]/EventDetailClient.tsx`, asercje w `supabase/test/rls.sql`.
Szczegóły: [docs/baza-danych.md](./baza-danych.md).

PYTANIA:
- Zgubiłem link do zapisu na mecz w Bojo, jak go odzyskać?
- Co się stanie, gdy zapiszę się w Bojo drugi raz tym samym e-mailem?
- Czy ktoś, kto zna mój e-mail, może wypisać mnie z meczu w Bojo?

### 2026-12-13 — Turniej w Bojo: organizator dodaje drużynę bez zgłoszenia

PROBLEM: organizator turnieju w Bojo, do którego drużyny zgłaszają się telefonicznie,
klikał „Zgłoś drużynę” na stronie turnieju. Ten formularz robi z wypełniającego
kapitana, więc organizator zostawał kapitanem pierwszej cudzej drużyny, a drugą Bojo
odrzucało komunikatem „Masz już drużynę w tym turnieju”. Właściwe „Dodaj drużynę”
stało na samym dole panelu, pod wszystkimi listami.

ROZWIĄZANIE BOJO: organizator i współorganizator z prawem do drużyn widzą na zakładce
„Drużyny” turnieju link „+ Dodaj drużynę” zamiast „+ Zgłoś drużynę”. Prowadzi on do
panelu (Drużyny), gdzie formularz „Dodaj drużynę” stoi na górze z kursorem w polu
nazwy. Drużyna dodana przez organizatora jest od razu w turnieju, nie ma kapitana,
a przycisk „Wyślij link drużynie” otwiera udostępnianie linku do składu. Kapitana drużyna dostaje później przez link kapitana.
Formularz „Zgłoś drużynę” pokazuje organizatorowi odnośnik „Dodaj drużynę jako
organizator”, także na ekranie „Masz już drużynę” i przy zamkniętych zapisach.

MECHANIKA: `dodajDruzyneRecznie()` w `lib/turniejDruzyny.ts` (bez zmian),
`app/turnieje/[id]/panel/PanelClient.tsx` (`#dodaj-druzyne`),
`app/turnieje/[id]/TurniejClient.tsx`, `app/turnieje/[id]/zglos/page.tsx`. Bez migracji.
Szczegóły: [docs/funkcje.md](./funkcje.md).

### 2026-12-11 — Liga w Bojo mówi „liga”: adres /ligi, status sezonu, kolejki, przełożone mecze

PROBLEM: liga w Bojo wyglądała jak turniej. Adres miał `/turnieje/`, udostępniony
link mówił „turniej w Bojo”, status „Trwa” pokazywał datę meczu przełożonego
w sierpniu, terminarz 210 meczów był jedną długą listą, a organizator nie miał jak
przełożyć meczu ani oznaczyć go „termin do ustalenia”.

ROZWIĄZANIE BOJO: liga w Bojo ma adres `bojo.pl/ligi/<nazwa>` (stary adres
`/turnieje/...` dalej działa) i we wszystkich tekstach nazywa się „liga”: tytuł strony,
tekst udostępnienia, okna w panelu, strona meczu i drużyny. Status ligi to „Sezon trwa”
z najbliższą kolejką („Kolejka 3 niedz. 13 grudnia”). Zakładka „Mecze” ligi pokazuje
jedną kolejkę naraz z przełącznikiem, zakresem dat i drużyną, która pauzuje; startuje
na bieżącej kolejce. Mecze niezagrane z minioną datą są „zaległe” i mają osobny widok
„Zaległe”; mecze bez daty stoją pod „Termin do ustalenia”. Prowadzący przekłada mecz
na stronie meczu („Zmień termin”: data, godzina, arena albo „Termin do ustalenia”).
Wyniki dalej wpisuje organizator; wpisywanie przez kapitanów jest na później.

MECHANIKA: `lib/rodzajTurnieju.ts`, `middleware.ts` (przepisanie `/ligi`),
`useAdresTurniejuWPasku()`, `stanTurnieju()`, `biezacaKolejka()`, `czyZalegly()`,
`czyBezTerminu()`, `zakresKolejki()` w `lib/turniejEtykiety.ts`;
`components/turnieje/TerminarzLigi.tsx`, `ZmianaTerminuMeczu.tsx`. Bez migracji.
Szczegóły: [docs/funkcje.md](./funkcje.md), [docs/domena.md](./domena.md).

PYTANIA:
- Jak udostępnić ligę w Bojo pod adresem /ligi?
- Jak w Bojo przełożyć mecz ligi albo zostawić go bez terminu?
- Gdzie w Bojo widać zaległe mecze ligi?
- Którą kolejkę Bojo pokazuje jako pierwszą?
- Czy kapitan może sam wpisać wynik meczu ligi w Bojo?

### 2026-12-10 (2) — Liga w Bojo: terminarz po kolejkach, zakres dat, jedna „Tabela”

PROBLEM: liga w Bojo gra co tydzień, a strona turnieju była zrobiona pod turniej
jednodniowy. Między kolejkami terminarz pokazywał „Przerwa 21:55–19:00” (tydzień jako
przerwa), nagłówek turnieju mówił tylko o dniu i godzinie startu, zakładka z jedną
tabelą nazywała się „Tabele”, a każdy mecz miał plakietkę „Liga”.

ROZWIĄZANIE BOJO: terminarz turnieju, który trwa więcej niż jeden dzień (liga, turniej
dwudniowy), dzieli mecze nagłówkami dni; w lidze nagłówek ma też numer kolejki
(„Kolejka 5 · Pon. 14 grudnia”). Odstęp między dniami nie jest już przerwą; przerwy
w obrębie dnia zostają. „Rozegrane” też są podzielone na dni. Nagłówek turnieju na kilka
dni pokazuje zakres dat („16 listopada - 28 grudnia”) bez godziny; tak samo obrazek
i opis podglądu linku. Zakładka ligi nazywa się „Tabela”. Mecz ligi nie ma plakietki
fazy. Ekran w hali i „Centrum” turnieju nie pokazują nagłówków dni.

MECHANIKA: `terminarzZPrzerwami()` w `lib/turniejEtykiety.ts` zwraca wiersze
`{ typ: 'dzien' }`; `kolejkaDnia()`, `etykietaTerminuTurnieju()`, `bezNaglowkowDni()`;
komponent `components/turnieje/WierszDnia.tsx`; `opisTurnieju()` w `lib/turniejOpis.ts`
czyta `turnieje.data_konca`. Szczegóły: [docs/funkcje.md](./funkcje.md).

PYTANIA:
- Czy w Bojo da się poprowadzić ligę rozgrywaną co tydzień?
- Jak Bojo pokazuje terminarz ligi z kilkoma kolejkami?
- Dlaczego turniej w Bojo pokazuje zakres dat zamiast godziny startu?
- Gdzie w Bojo jest tabela ligi?
### 2026-12-10 — Skład drużyny turnieju bez konta, pełne nazwy w terminarzu, liczby na stronie głównej

PROBLEM: zawodnik, który z linku do turnieju w Bojo kliknął „Gram w drużynie”, trafiał na
kłódkę zamiast składu. Terminarz turnieju ucinał nazwy drużyn, a strona meczu turnieju
pokazywała na telefonie sam znacznik „M.”. Strona główna Bojo nie mówiła, czy w Bojo
coś się dzieje.

ROZWIĄZANIE BOJO: skład drużyny turnieju w Bojo widzi każdy, z imieniem i nazwiskiem.
Terminarz pokazuje obie drużyny meczu w dwóch wierszach, pełnymi nazwami. Strona meczu
turnieju ma tytuł „Grupa A, mecz 1” w osobnym wierszu. Strona główna Bojo ma pod
przyciskiem „Zorganizuj mecz” dwa kafle z liczbami: turnieje i otwarte mecze, a gdy
otwartych meczów nie ma, liczbę meczów rozegranych już w Bojo; pod nimi otwarty mecz
z miejscami do zajęcia i najbliższy turniej. Menu „Udostępnij” na stronie turnieju ma „Kopiuj link”. Lista turniejów nie ma
już pływającego przycisku „Nowy turniej”: turniej zakłada się plusem w dolnym menu.

MECHANIKA: migracja `209` (polityka `Sklad czyta kazdy` na `turniej_zawodnicy`),
`WierszMeczu.tsx`, `KafleBojo.tsx`, `liczbyBojo.ts` (`rozegrane`),
`UdostepnijTurniej.tsx`, `PrzyciskNowego.tsx`.
Szczegóły: [funkcje.md](./funkcje.md#trzecia-tura-wybrane-poprawki-po-drugim-przeglądzie-2026-12-10).

PYTANIA:
- Czy bez konta w Bojo widać skład drużyny w turnieju?
- Jak skopiować link do turnieju w Bojo?
- Jak w Bojo założyć turniej z telefonu?
- Ile meczów rozegrano w Bojo?

