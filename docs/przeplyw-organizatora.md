# Przepływ organizatora — audyt

> Przejście całej ścieżki człowieka, który pierwszy raz widzi bojo.pl i chce szybko
> zorganizować mecz: landing → brama logowania → trzy kroki kreatora → publikacja →
> zarządzanie meczem. Powstało pod priorytet z [strategia.md §0](./strategia.md)
> („pozyskiwanie organizatorów i szlifowanie przepływu organizacji gry").
>
> **Stan: 2026-08-08, `O-26`/`O-27` dopisane 2026-08-10, `O-28`…`O-31` dopisane
> 2026-08-12, `O-32`…`O-35` dopisane 2026-08-13.** Wnioski są czytaniem kodu, nie
> obserwacją użytkowników — patrz „Czego ten audyt nie sprawdził" na końcu.

Ustalenia mają numery `O-n`; [BACKLOG.md](../BACKLOG.md) odwołuje się do tych samych.
Kolumna **stan** mówi, czy rzecz została zrobiona, czy czeka.

---

## Decyzje właściciela produktu (2026-08-08)

Zapisane, żeby nie wracały co kwartał jako „a może by jednak".

1. **Brama logowania przed kreatorem ZOSTAJE.** Odroczenie logowania — kreator dostępny bez
   konta, konto dopiero przy „Opublikuj mecz" — było rozważone i **odrzucone**. Techniczne
   warunki były spełnione (szkic w `localStorage` z TTL 12 h oraz `?next=` już istnieją),
   więc to decyzja produktowa, nie brak możliwości. Poprawiamy bramę, nie znosimy jej.
2. **Nazwa organizatora.** Rejestracja e-mailem wymaga imienia i nazwiska. Konto z Google
   bez nazwy dostaje powiadomienie kierujące do `/profil`. `displayName()` nigdy nie zwraca
   pełnego adresu e-mail, a kreator pokazuje przed publikacją, pod jaką nazwą organizator
   się pojawi.
3. **Kanoniczny link do udostępniania meczu to `/wydarzenia/{id}`**, nie `/d/{kod}`.
   Powód jest twardy: `robots.ts` trzyma `/d/` poza indeksowaniem (kod dołączenia to jedyna
   kontrola dostępu do meczu prywatnego), a crawlery Facebooka i WhatsAppa respektują
   `robots.txt` — więc krótki link leci na czat **bez podglądu**. Trasa `/d/[code]` żyje
   dalej dla linków już rozesłanych; znika tylko jako drugi przycisk w interfejsie.

---

## Faza 0 — landing `/`

**Działa i zostaje bez zmian.** Hero mówi językiem organizatora („Zorganizuj mecz w dwie
minuty", `components/home/landing/content.ts`), jedno mocne CTA zamiast czterech słabych,
pasek zaufania („Za darmo · Google lub e-mail · Bez instalacji"), sekcja „Trzy kroki do
składu", FAQ odpowiadające wprost na „ile to zajmie" i „czy muszę mieć konto".

| # | Ustalenie | Stan |
|---|---|---|
| **O-1** | **Wylogowany traci wejście do kreatora poza stroną główną.** `BottomNavGate.tsx` nie pokazuje dolnej nawigacji niezalogowanym, a pływające `+` (`StickyCta`) żyje wyłącznie na landingu. Oglądając **niepustą** listę na `/wydarzenia` wylogowany nie miał stamtąd żadnego wejścia do kreatora — pusty stan miał swoje CTA od dawna, brakowało go dokładnie w tym przypadku. | zrobione |

`/mapa` świadomie pominięta: mapa jest pełnoekranowa, a dokładanie CTA psuje układ
pływających kontrolek.

---

## Faza 1 — brama logowania (`/wydarzenia/nowe`)

**Ekran-brama zostaje.** To nie jest redirect, tylko strona sprzedażowa: nagłówek, trzy
korzyści, karta „Zaloguj się, żeby opublikować mecz" i rozmyty podgląd kreatora z podpisem
„↑ tak wygląda kreator po zalogowaniu".

| # | Ustalenie | Stan |
|---|---|---|
| **O-2** | **`?next=` gubił query string.** Cel powrotu liczony był z samej ścieżki. Wejście „Zorganizuj tu mecz" ze strony boiska (`?fieldId=`) i „Stwórz mecz w grupie" (`?group=`) wracało po zalogowaniu na goły `/wydarzenia/nowe` — bez boiska i bez grupy, czyli do formularza wyglądającego na zaczęty od zera. | zrobione |
| **O-3** | **Rejestracja e-mailem gubiła cel całkowicie.** `signUpWithEmail` ustawiało `emailRedirectTo` bez argumentu, więc po kliknięciu w link potwierdzający organizator lądował na `/`. Google i magic link przekazywały `next` od zawsze — wyłamywała się tylko rejestracja hasłem. | zrobione |
| **O-4** | **Mecz publikował się pod pełnym adresem e-mail organizatora.** `displayName()` spadało na `user.email`, podczas gdy `firstName()` obcinało adres na „@" od dawna; ta niespójność dwóch funkcji w jednym pliku była wyciekiem na publiczną, indeksowaną stronę meczu z JSON-LD. | zrobione |

---

> **Uwaga o nazwach kroków (2026-09-02).** Kreator ma dziś kroki **„Kiedy" / „Gdzie" /
> „Dla kogo"** i pyta najpierw o TERMIN, a dopiero potem o miejsce — odwrotnie niż
> w chwili powstania tego audytu. Nagłówki faz niżej zostawiamy w brzmieniu z 2026-08-08,
> żeby numery ustaleń `O-n` dalej wskazywały to samo miejsce w historii; mapowanie:
> „Co i gdzie" → dzisiejsze „Gdzie", „Kiedy i ile" → „Kiedy", „Opcje" → „Dla kogo".

## Faza 2 — krok 1 „Co i gdzie"

**Zostaje:** cztery sporty jako chipsy + zapasowy `<select>`, domyślnie piłka nożna, jedno
wymagane pole na cały krok. Krok jest lekki i to jest jego zaleta.

| # | Ustalenie | Stan |
|---|---|---|
| **O-5** | **Mapa startowała na sztywno w Poznaniu**, bez geolokalizacji, mimo że mecz da się stworzyć gdziekolwiek w Polsce. Gotowy `components/map/LocateMeButton.tsx` był używany na `/mapa` i w widoku mapy `/wydarzenia` — tu go po prostu nie wpięto. | zrobione |
| **O-6** | **Szukanie nie przesuwało mapy.** Zbiór pinezek się podmieniał, ale widok stał w miejscu, więc wpisanie nazwy boiska spoza kadru wyglądało jak brak reakcji. `/mapa` miało to rozwiązane. | zrobione |
| **O-7** | **Zero wyników = zero komunikatu**, a lupa (geokoder Nominatim) była ukrytą afordancją bez `aria-label`. Filtr sportu potrafił wyzerować listę bez słowa — przy sportach zanieczyszczonych sąsiedztwem przy imporcie z OSM trafia to też w prawidłowe boiska. | zrobione |
| **O-8** | **Zmiana sportu po cichu kasowała wybrane boisko.** Organizator wracał na krok 1 i zastawał pustą mapę bez wyjaśnienia. | zrobione |
| **O-9** | **Mecz mógł się nazwać „52.40123".** Dla pinezki spoza katalogu nazwa brała się z pierwszego segmentu adresu Nominatim, a przy nieudanym reverse geocodingu zostawały same współrzędne. | zrobione |

---

## Faza 3 — krok 2 „Kiedy i ile"

**Zostaje i nie należy tego ruszać:** domyślne wartości (jutro, 18:00, 90 min, skład per
sport), podgląd „Koniec o HH:MM", tryb wpisywania kosztu **„za obiekt"** jako domyślny wraz
z przeliczaniem ceny po zmianie liczby miejsc. To dobrze uzasadnione decyzje — każda
zdejmuje z organizatora jedną decyzję.

| # | Ustalenie | Stan |
|---|---|---|
| **O-10** | **Krok jest przeładowany** — do 15 kontrolek przy 2 na kroku 1 i 4 na kroku 3. Wskaźnik kroków sugeruje równy podział, którego nie ma. Rozwiązywane częściowo przez O-11; osobnej przebudowy kroku 2 świadomie nie zakładamy. | częściowo |
| **O-11** | **„Czas na decyzję z rezerwy" to decyzja, której pierwszy organizator nie ma jak podjąć** — dotyczy listy rezerwowej, która jeszcze nie istnieje, a stała na kroku obiecującym dwie minuty. Schodzi pod „Więcej opcji"; domyślne 3 h bez zmian. | **odwrócone 2026-08-08** |
| **O-12** | **Płatny mecz bez żadnej metody płatności przechodził walidację.** Gracz widział cenę i nie wiedział, jak ją uregulować. Gotówka jest teraz domyślna (jednorazowo), a pusty zestaw daje ostrzeżenie — nie blokadę, bo płatność można ustalić poza aplikacją. | zrobione |
| **O-13** | **Przy numerze BLIK nie padało to, co organizatora uspokaja.** `canSeeBlikPhone()` odsłania numer uczestnikowi dopiero 60 minut przed meczem, a formularz o tym milczał. | zrobione |

**Zostaje:** `maxGoalkeepers = 2` bez kontrolki, opisane w UI jako fakt („Max 2 bramkarzy
i N zawodników z pola") — kolejny suwak nic tu nie kupuje.

---

## Faza 4 — krok 3 „Opcje"

**Zostaje:** tytuł opcjonalny z podglądem domyślnej nazwy, opis za przełącznikiem, dwie
karty widoczności z uczciwym opisem, akceptacja zapisów jako osobny przełącznik działający
dla obu widoczności, domyślna widoczność `private` (od 2026-12-21; wcześniej `public`,
patrz pkt 7 niżej).

| # | Ustalenie | Stan |
|---|---|---|
| **O-14** | **Nie było podsumowania przed publikacją.** Organizator klikał „Opublikuj mecz" z kroku, na którym nie widział ani daty, ani miejsca, ani ceny, ani liczby miejsc — wszystko ustawił dwa kroki wcześniej. Zła data to najczęstsza pomyłka organizatora. | zrobione |
| **O-15** | **Organizator nie wiedział, pod jaką nazwą się pokaże.** Druga połowa naprawy O-4. | zrobione |

⚠️ **Regresyjny hot spot — nie ruszać bez potrzeby.** `blokujEnter()`, `type="button"`
z osobnymi `key` na przyciskach „Dalej"/„Opublikuj" oraz guard `if (step !== 3)` w
`handleSubmit` (`app/wydarzenia/nowe/page.tsx`). Każde z tych trzech powstało po realnym
błędzie produkcyjnym, w którym mecz publikował się sam. Dowolna przebudowa kroku 3 musi je
zachować.

---

## Faza 5 — publikacja i pierwsza minuta po niej

Największa dziura w całym przepływie i jednocześnie największa dźwignia wzrostu.

| # | Ustalenie | Stan |
|---|---|---|
| **O-16** | **Nie było momentu „wyślij link".** Kreator kończył się przekierowaniem na stronę meczu i niczym więcej — organizator lądował na widoku identycznym z tym, który widzi każdy inny, w chwili największej gotowości do działania. A obietnica produktu brzmi „stwórz grę i wyślij ekipie jeden link". | zrobione |
| **O-17** | **Dwa różne linki pod tą samą etykietą „Udostępnij".** Pasek górny wysyłał `window.location.href`, panel „Zaproś znajomych" — `/d/{kod}`. Ten sam mecz, dwa adresy, dwa przyciski o tej samej nazwie na jednej stronie. | zrobione |
| **O-18** | **`navigator.share` dostawał sam link, bez tekstu.** Na czacie lądował goły odnośnik — gorzej niż post na grupie, który ma datę, miejsce i cenę. Bojo umiało to lepiej w grupach. | zrobione |
| **O-19** | **Podpowiedź cytowała przycisk, którego nie ma** („użyj «Zaproś / wyślij link» niżej"). | zrobione |
| **O-20** | **„Zaproś z ekipy" dublował się** na jednej stronie, z różnymi ikonami i warunkami widoczności. Ślepy zaułek dialogu bez grupy naprawiony (przycisk do `/grupy/nowe`); drugi, redundantny przycisk usunięty — jedyny stały punkt imiennego zaproszenia jest teraz przy liczniku wolnych miejsc, ikona ujednolicona na `Users` wszędzie. | zrobione |

---

## Faza 6 — zarządzanie meczem

**Zostaje bez zmian:** licznik `X / Y` z paskiem postępu i progami koloru, „Zostało N
wolnych miejsc" z poprawną odmianą, karta „Prośby o dołączenie", rozwinięty domyślnie skład
dla organizatora, panel „Podział kosztów" liczący zniżki kartowe.

| # | Ustalenie | Stan |
|---|---|---|
| **O-21** | **Odwołanie meczu było CICHE.** `cancelEvent()` zmieniało `status` i logowało aktywność; uczestnik dowiadywał się wyłącznie wchodząc na stronę meczu. Kto nie wszedł — przyjeżdżał na boisko. To jedyne miejsce, w którym Bojo było obiektywnie gorsze od zwykłej wiadomości na czacie. | zrobione (migracja `070`) |
| **O-22** | **Interfejs kłamał w drugą stronę:** checkbox przy zmianie terminu twierdził „Bojo jeszcze tego nie robi", podczas gdy migracja `065` powiadomienie wysyła. | zrobione |
| **O-23** | **Uczestnik nie widział, ile ma zapłacić.** `showPaymentStatus` było zapisywane przez formularz edycji i **nigdzie nieodczytywane**. Nowa karta „Twoja płatność" (kwota po uwzględnieniu zniżki kartowej, sposób płatności, status opłacone/nieopłacone) — pierwsze miejsce, które tę flagę respektuje. To ta sama luka co [BACKLOG §1.4](../BACKLOG.md), teraz zamknięta z obu stron. | zrobione |
| **O-24** | **Organizator nie miał widoku „gdzie brakuje ludzi".** Nowa sekcja „Brakuje graczy" na `/moje-gry` (zakładka „Nadchodzące") — organizowane, niepełne mecze, sortowane od najbliższego terminu. | **cofnięte 2026-08-28** (commit `8c12ced`): filtr zawężał listę, która na tej zakładce i tak jest krótka, a plakietka „N wolnych miejsc" na karcie mówi to samo. Sekcji NIE MA w kodzie — wpis zostaje, żeby nie wracała jako „przecież to było zrobione" |
| **O-25** | **Nie było widać, kogo się zaprosiło i kto odpowiedział.** Nowa karta „Zaproszeni" na stronie meczu (tylko organizator — RLS na `event_player_invites` i tak nie przepuści reszty): imię, awatar i status Czeka / Dołączył(a) / Nie tym razem. Reguła „uczestnictwo bije wcześniejszą odmowę" wydzielona do `lib/inviteStatus.ts` pod testem — pierwsza wersja tej logiki inline w komponencie miała to odwrócone. | zrobione |
| **O-26** | **Martwy kod na ścieżce organizatora:** nieosiągalny modal „Zgłoś uczestnika" (`setReportTarget` nigdy nie wołane), `handleSendSms` + stan `smsBusy` zdefiniowane i nieużywane, `lib/invites.ts` (86 linii, gotowy polski szablon zaproszenia mailem) bez ani jednego importu. Usunięto wraz z całym rurociągiem (`submitReport`, `getEventReports`, typy `ReportType`/`PlayerReport`) — nic innego tego nie czytało. | zrobione |
| **O-27** | **Zaproszenie do przejęcia wpisu gościa (`066`) niosło goły link** — `kopiujLinkPrzejecia` kopiował sam URL, bez tekstu tłumaczącego, po co go kliknąć. Ten sam błąd co `O-18`, tu nienaprawiony do 2026-08-10. Naprawione wzorem `eventShareText`/`shareEvent`: `tekstZaproszeniaGoscia()` w `lib/guestClaim.ts`, `navigator.share` z fallbackiem do schowka. Dodatkowo: przycisk „Zaproś do Bojo" żył wyłącznie w edytowalnym składzie przed startem meczu — po starcie meczu organizator przechodzi na widok `ParticipantsList` i przycisk znikał całkowicie, dokładnie w momencie, gdy naturalnie wraca wpisać wynik. Dodano tam ten sam przycisk oraz zbiorczy sygnał „N gości bez konta" nad składem (widoczny w obu widokach). | zrobione |
| **O-28** | **Organizator nie dowiadywał się o zmianie stanu kompletu.** Żaden z wyzwalaczy powiadomień (`025`, `062`, `065`, `067`, `070`, `072`, `073`, `076`) nie mówił niczego organizatorowi o zmianie składu — jedyny wyzwalacz na `DELETE` powiadamiał *odrzuconego gracza*, nie jego. Wypisanie się z kompletnego składu było ostatnim miejscem, w którym Bojo jest gorsze od wątku na czacie: cisza aż do wejścia na stronę meczu. Migracja `079` dodaje wyzwalacz na `event_participants`, który powiadamia o przejściu niekomplet→komplet i komplet→niekomplet (nie o każdym zapisie z osobna — inaczej kilkanaście wpisów pod dzwonkiem na jeden mecz zagłuszyłoby te dwa istotne). | zrobione (migracja `079`) |
| **O-29** | **Rozliczenie kończyło się na ekranie organizatora.** Panel „Podział kosztów" liczy wszystko poprawnie, ale żeby powiedzieć ekipie „jeszcze nie oddali: Marek, Kuba", trzeba było przepisać to ręcznie na czat — ten sam błąd co `O-18`/`O-27`, tu po prostu w innym miejscu. Goście bez konta w ogóle nie mają jak zobaczyć swojej kwoty w Bojo, więc dla nich wiadomość na czacie jest jedynym kanałem. Nowy przycisk „Wyślij rozliczenie ekipie" (`lib/settlementShare.ts`) otwiera systemowy arkusz udostępniania z gotowym tekstem: kwota, lista zaległości z kwotami (uwzględniają zniżkę kartową), numer BLIK, gdy organizator go akceptuje. | zrobione |
| **O-30** | **Powrót z logowania nie kończył zapisu.** Wylogowany na stronie meczu klikał „Zaloguj się, aby dołączyć", zakładał konto i wracał na widok identyczny z tym sprzed logowania — musiał od nowa znaleźć przycisk „Dołącz →". Dwa dodatkowe kroki dokładnie w punkcie największego odpadania. `?dolacz=1` (ten sam wzorzec co `?utworzono=1`) niesie intencję przez logowanie i otwiera okno zapisu automatycznie po powrocie — w trybie rezerwy, jeśli skład jest już pełny. | zrobione |
| **O-31** | **Zaproszenie do przejęcia wpisu gościa mógł wysłać tylko organizator**, mimo że `allowGuestAdds` pozwala dopisać gościa każdemu uczestnikowi — a to właśnie ta osoba zna gościa i ma z nim kontakt, nie organizator. Warunek `isOrganizer` zamieniony na `mozeZaprosic(p)`, który przepuszcza też tego, kto konkretnego gościa dopisał (`p.addedBy === user.id`). Zbiorczy baner „N gości bez konta" nad składem zostaje przy `isOrganizer` — to podsumowanie całego składu, nie pojedynczego gościa. | zrobione |

---

## Faza 7 — po gwizdku

Dane produkcyjne (2026-08-13): 122 rozegrane mecze, 6 zapisanych wyników, 45
nierozliczonych płatnych meczów, zero przejętych wpisów gości. Bojo umie rozliczenie,
wyniki i przejęcie wpisu gościa — nic o nie nie prosiło we właściwym momencie.

| # | Ustalenie | Stan |
|---|---|---|
| **O-32** | **Nie było listy „co zostało" po meczu.** Strona pokazywała jedną bursztynową linijkę „wpisz wynik" i nic o rozliczeniu ani o gościach bez konta — organizator musiał sam wywnioskować, co jeszcze zrobić. Nowa karta „Po meczu" (`PoMeczuCard.tsx`) zbiera rozliczenie, wynik i zaproszenie gości w jednym miejscu, z żywym stanem każdej pozycji; „Powtórz mecz" zawsze dostępne jako oferta. | zrobione |
| **O-33** | **Okno „Powtórz mecz" otwierało się z pustym polem daty** i zablokowanym przyciskiem — dla cotygodniowej gierki trzy zbędne kliknięcia. `domyslnyTerminPowtorki()` (`lib/recurring.ts`) wypełnia najbliższy przyszły termin tego samego dnia tygodnia. | zrobione |
| **O-34** | **Zakładka Historia na `/moje-gry` nic nie domykała.** Mecz z zaległością wyglądał identycznie jak mecz w pełni rozliczony. Nowa sekcja „Do rozliczenia" (`doRozliczenia()` w `lib/myEvents.ts`) na górze zakładki. | zrobione |
| **O-35** | **FAQ, `llms.txt` i `docs/llm-context.md` twierdziły, że dołączenie do meczu wymaga konta** — nieprawda od migracji `082` (self-service zapis gościa). To dokładnie argument, którym organizator przebija opór graczy przed zakładaniem konta, i sami go sobie zabieraliśmy. Poprawione we wszystkich trzech miejscach; dodane cztery strony treści (`/jak-dziala-bojo`, `/dlaczego-bojo`, `/faq`, `/o-nas`) tłumaczące mechanikę pod SEO/GEO/AEO. | zrobione |

Świadomie poza zakresem: powiadomienie „mecz się odbył, wpisz wynik" i przypomnienie
o zaległej wpłacie wymagałyby schedulera (`pg_cron`), którego stanu na produkcji nie da
się potwierdzić z repo — ten sam powód, dla którego cron wygasania oferty zwolnionego
miejsca zostaje poza zakresem (`BACKLOG.md §0`). Przywrócenie „obecności" (`track_attendance`)
świadomie odrzucone — kolumna została usunięta migracją `064` jako uproszczenie, nie luka.


---

## Faza 8 — druga runda audytu (2026-09-02)

Runda przeszła cały przepływ jeszcze raz, tym razem z pytaniem „co jest NIEZAWODNE,
a co tylko wygląda na zrobione". Punkt wyjścia: wszystkie bramki repo są zielone
(`tsc`, ESLint, 885 testów Vitest, migracje od zera + RLS, build produkcyjny,
66 testów klikalności) — czyli to, co zostało, nie jest zepsutym kodem, tylko dziurą
w cyklu życia.

| # | Ustalenie | Stan |
|---|---|---|
| **O-36** | **Wpis gościa bez konta był ulicą jednokierunkową.** Zapis „bez konta" to główny argument, którym organizator przebija opór graczy przed zakładaniem konta — i jednocześnie JEDYNY zapis w Bojo, którego zapisany nie mógł cofnąć: usunąć go mógł wyłącznie organizator. Do tego żaden wyzwalacz powiadomień gościa nie widzi (`user_id IS NOT NULL` w `070`, `114`, `116`), więc o ODWOŁANIU MECZU nie dowiadywał się w ogóle i przyjeżdżał na boisko. Po zamknięciu okna „Utwórz profil" tracił link do wpisu bezpowrotnie: nic nie zostawało na urządzeniu, żaden e-mail nie wychodził. Skutki brał na siebie organizator — skład kłamał dokładnie w tej części, którą sam przyprowadził, a „nie dam rady" i tak przychodziło na WhatsAppie. | zrobione (migracja `128`) |
| **O-37** | **E-mail gościa, telefony i tokeny czytał każdy.** Polityka `Participants readable by all` ma `USING (true)`, a `getEvent()` czytało skład przez `select('*')` — więc jednym zapytaniem do REST-a, bez logowania, dla dowolnego meczu (także prywatnego) dało się pobrać `guest_email`, `guest_phone`, `phone` i `claim_token`. Przy tokenach broniło się to modelem „sekret na okaziciela" (BACKLOG §5); przy adresach e-mail nie — to dane osobowe ludzi, którzy podali je wyłącznie po to, żeby wejść do składu. Żadnej z tych kolumn nie czytał ani jeden komponent. | zrobione (migracja `127`) |
| **O-38** | **Decyzje nieodwracalne siedziały za `confirm()` przeglądarki.** Siedem miejsc na stronie meczu, w tym odwołanie meczu — z treścią „Odwołać mecz? Uczestnicy zobaczą że mecz jest odwołany.", która nie mówiła ani o powiadomieniach, ani o tym, że goście bez konta ich NIE dostaną, ani o tym, że odwołanie da się cofnąć przyciskiem stojącym obok. Na telefonie systemowe okno czyta się jak błąd strony, a nie jak pytanie zadane przez aplikację — która ma zresztą własne, porządne okna, więc połowa decyzji wyglądała inaczej niż druga połowa. | zrobione |

### Druga część rundy (osobny PR)

| # | Ustalenie | Stan |
|---|---|---|
| **O-39** | **W całym Bojo nie ma ani jednego przypomnienia opartego o czas.** Wszystkie powiadomienia są reakcją na czyjeś kliknięcie; jedyny `cron.schedule` w repo dotyczy serii, a te są za wyłączoną flagą. Nikt nie dostaje „jutro grasz o 20:00", organizator nie dostaje „jutro mecz, brakuje 2 osób" (ostatni moment, żeby coś z tym zrobić), a po meczu nic nie prosi o wynik ani rozliczenie — dane produkcyjne z fazy 7: 122 rozegrane mecze, 6 zapisanych wyników, 45 nierozliczonych. Przypominanie to jest ta czynność, którą organizator wykonuje ręcznie co tydzień na WhatsAppie. | zrobione (migracja `129`). Infrastruktura była — wstawienie wiersza do `notifications` odpala push (`102`), a ustawienia „czego nie chcę na telefon" (`109`) działają; brakowało wyłącznie zegara. Zadanie `pg_cron` `bojo-przypomnienia` o 16:00 UTC; dwa typy: „jutro grasz" (skład + organizator, z dopiskiem o brakach) i „po meczu" (organizator, tylko gdy jest co domknąć). Testy w `supabase/test/przypomnienia.sql` |
| **O-40** | **„Powtórz mecz" jest ukryte przed organizatorem, który wraca co tydzień.** Akcja żyje na stronie meczu i przy najbliższym meczu ekipy, ale na `/moje-gry → Historia` — czyli tam, gdzie organizator ląduje w poniedziałek, żeby wrzucić czwartek — nie ma jej wcale. Skoro gry cykliczne są świadomie wyłączone, „Powtórz" jest ich jedynym zamiennikiem. | zrobione, potem cofnięte 2026-09-13. `components/events/PowtorzZHistorii.tsx` dodawało przycisk pod KAŻDĄ kartą w Historii; zgłoszone wprost jako powtarzający się bez sensu, skoro te same dwie akcje żyją już na stronie meczu (Ustawienia → „Powtórz mecz", karta „Po meczu" → „Powtórz"). Komponent usunięty |
| **O-41** | **Baza liczy czas w UTC, mecze są w czasie polskim.** Kilkanaście funkcji porównuje `(event_date + event_time)::timestamp <= now()`; `SHOW timezone` na produkcji zwraca `UTC`, więc mecz o 20:00 jest „rozpoczęty" dopiero o 22:00 czasu polskiego (latem). Skutki dziś drobne (statystyka „zagrane mecze" nie tyka po meczu, oferty z rezerwy chodzą jeszcze dwie godziny), ale KAŻDE nowe zadanie oparte o czas odziedziczy ten błąd. Migracja `073` robi to poprawnie (`AT TIME ZONE 'Europe/Warsaw'`) — reszta nie; migracja `128` też liczy już poprawnie. | zrobione (migracja `130`): `teraz_pl()`/`dzis_pl()` plus poprawka w `sync_reserve_claim` i w wyzwalaczach `079`/`097`. **Funkcje statystyk zostają nietknięte** — tam ta sama poprawka zmieniłaby liczby na profilach graczy, więc należy jej się osobna decyzja, nie doklejenie do migracji o czymś innym |

---

## Faza 9 — trzecia runda audytu (2026-09-03)

Runda przeszła ścieżkę narzędziami, nie samym czytaniem: bramki repo (`tsc`, 923 testy
Vitest, build produkcyjny) na zielono, przejście przeglądarką na telefonie, odczyt bazy
PRODUKCYJNEJ i test reguł dostępu wykonany na niej w transakcji zakończonej `ROLLBACK`.
Ustalenia mają numery `E-n`, żeby nie kolidowały z `O-n` z rund wcześniejszych.

| # | Ustalenie | Stan |
|---|---|---|
| **E-1** | **Uczestnik mógł wejść do składu sam.** Polityka `Own participation update` (`053`) brzmi `auth.uid() = user_id` i nie mówi, KTÓRE kolumny — a Postgres nie zawęża RLS do kolumn. Sprawdzone na produkcji (transakcja + `ROLLBACK`): jeden `UPDATE` ustawiał `pending_approval = false, is_reserve = false, has_paid = true`. Łamało to trzy obietnice składane organizatorowi naraz: akceptację zapisów, twardy limit miejsc i rozliczenie. Bojo nie ma backendu, a klucz `anon` jest jawny w paczce JS, więc wystarczała konsola przeglądarki. **Druga połowa tej samej dziury nie wymagała niczyjej złej woli:** `confirmFromMaybe()` („Obserwuję” → „Gram”) pytała bazę o wolne miejsce i dopiero OSOBNYM zapytaniem zapisywała `is_reserve` — czyli wyścig, który `dolacz_do_meczu()` (`078`) usunął dla zwykłego „Dołącz”. Dwie osoby obserwujące mecz z jednym wolnym miejscem, klikające w tej samej sekundzie, lądowały obie w składzie | zrobione (migracja `132`) |
| **E-8** | **Przełącznik „Uczestnicy mogą dodawać gości” nie działał NIGDY.** Znalezione przy okazji `E-1`, potwierdzone tym samym sposobem. Polityka INSERT dopuszcza `auth.uid() = user_id`, a wiersz gościa ma `user_id IS NULL`, więc warunek wychodzi NULL; pozostałe gałęzie to organizator, delegat i admin. Uczestnik widział pole „Dopisz osobę bez konta”, wpisywał imię i dostawał komunikat o polityce — a organizator, który przed chwilą włączył przełącznik, dostał od aplikacji potwierdzenie „Uczestnicy mogą teraz dodawać gości”. To była nieprawda | zrobione (migracja `132`) |

| **E-2** | **Strona meczu mówiła „Nie znaleziono wydarzenia” przy KAŻDYM błędzie.** Całe wczytywanie w jednym `try`, którego `catch` ustawiał `notFound`; pierwszą instrukcją w tym bloku było `await syncReserveClaim()`, czyli porządkowanie kolejki rezerwowej — awaria czynności POMOCNICZEJ gasiła całą stronę. Gracz na słabym zasięgu, otwierający link od organizatora, czytał „twój kolega wysłał ci link do czegoś, czego nie ma” | zrobione |
| **E-5** | **Rozmyta makieta na bramie kreatora pokazywała kreator, którego nie ma** — Sport → Lokalizacja → Data, czyli układ sprzed przebudowy kroków, podczas gdy krok pierwszy to Sport → Termin → Liczba miejsc → przełączniki, a lokalizacja jest krokiem drugim. Pierwszy ekran organizatora obiecywał inny formularz niż ten, który dostanie — dokładnie tam, gdzie prosimy go o konto | zrobione |
| **E-6** | **Sześć `confirm()` przeglądarki zostało na ścieżce organizatora.** `O-38` domknęło samą stronę meczu; poza nią zostały: „Otwórz dla okolicy” (`CzyGramyPanel`, przeoczone bo komponent potomny) oraz pięć w ekranach ekip — w tym **usunięcie ekipy**, decyzja nieodwracalna, opisana jednym zdaniem w oknie wyglądającym jak błąd strony | zrobione |

Dlaczego `E-1` nie znalazł się w rundach wcześniejszych: obie poprzednie czytały kod, a kod
aplikacji jest tu POPRAWNY — `dolacz_do_meczu()` liczy wszystko jak trzeba, interfejs nigdy
takiego żądania nie wysyła. Dziura jest wyłącznie w tym, czego polityka NIE mówi, i widać ją
dopiero wtedy, gdy pominie się interfejs. To jest dokładnie ten rodzaj ustalenia, dla którego
powstał `supabase/test/rls.sql` — i dlatego obie poprawki wchodzą razem z asercjami.

---

## Faza 10 — czwarta runda audytu (2026-09-08)

Runda przeszła przepływ NARZĘDZIAMI I DANYMI: bramki repo, odczyt bazy PRODUKCYJNEJ
(uprawnienia, liczby, treść funkcji) oraz pełny stos ze scenariuszami za logowaniem.
Ustalenia mają numery `P-n`.

**Wspólny mianownik całej rundy: Bojo mówiło coś, czego nie robiło.** To nie są usterki
wyglądu — to obietnice składane w chwili decyzji, których baza nie dotrzymywała.

| # | Ustalenie | Stan |
|---|---|---|
| **P-1** | **Okno „Odpuszczasz to miejsce?" obiecywało kolejną ofertę, a jej nie było.** Tekst mówił wprost „Zostajesz na rezerwie… kolejna oferta przyjdzie, gdy zwolni się następne miejsce", a `declineReserveClaim()` ustawiało `claim_passed = true`, które `sync_reserve_claim()` wyklucza z kolejki na stałe. **Gorsza połowa nie wymagała żadnej decyzji gracza:** WYGAŚNIĘCIE oferty ustawiało to samo pole, więc kto nie odpowiedział w oknie (domyślnie 3 h) — bo spał albo nie miał zasięgu — wypadał z kolejki na zawsze, w całkowitej ciszy. Organizator tracił rezerwowego po jednym nieodebranym powiadomieniu i nie miał jak się o tym dowiedzieć | zrobione (migracja `135`). Decyzja właściciela: **odmowa jest ostateczna, brak odpowiedzi nie jest odmową**. Kolumna `oferta_wygasla_at`, kolejność `(oferta_wygasla_at IS NOT NULL), oferta_wygasla_at, zapisano_at`, nowy typ powiadomienia `oferta_wygasla` |
| **P-2** | **Anulowanie WŁASNEJ prośby wysyłało graczowi „Organizator nie przyjął Twojej prośby".** `powiadom_o_odrzuceniu_prosby()` (`076`) sprawdzało `OLD.pending_approval` i `OLD.user_id`, ale NIE to, kto usuwa wiersz — a przycisk „Anuluj" w banerze gracza woła ten sam DELETE co odrzucenie przez organizatora. Bojo obciążało organizatora decyzją, której nie podjął; toast mówił to samo („Odrzucono prośbę") | zrobione (migracja `135`) |
| **P-3** | **Gość na rezerwie nie dostawał oferty NIGDY.** `sync_reserve_claim()` filtruje `user_id IS NOT NULL`, bo oferta szła wyłącznie przez `notifications`. Wpis gościa stał w kolejce i był omijany bez śladu — a gdy w kolejce byli sami goście, kolejka nie robiła nic. Jednocześnie mail `zapis` obiecywał mu wprost „Damy znać, gdy zwolni się miejsce". Lista rezerwowa organizatora nie działała dokładnie w tej części, którą sam przyprowadził | zrobione (migracja `137`). Kanał pocztowy z `133` usunął powód istnienia filtra. Żeby oferta nie była kolejną obietnicą bez pokrycia, gość dostał JAK ją przyjąć: `przyjmij_oferte_goscia()` / `odpusc_oferte_goscia()` — sam token nie wystarcza, baza sprawdza, że oferta stoi i nie wygasła. Gość BEZ adresu jest dalej pomijany, ale **widocznie**: kolumna pochodna `ma_guest_email` niesie sam fakt, nie adres |
| **P-4** | **Gość w poczekalni dostawał mailem „Masz miejsce w składzie".** `wyslij_mail_do_goscia()` odczytywało `pending_approval` do rekordu i nie przekazywało go dalej. O rozpatrzeniu prośby gość nie dowiadywał się przy tym W OGÓLE — wyzwalacze `076` wymagają konta, a poczta `133` takiego powodu nie miała: organizator klikał „Akceptuj" i po drugiej stronie nie działo się nic | zrobione (migracja `137`): trzy warianty maila `zapis` zamiast dwóch, nowe powody `zaakceptowano` i `odrzucono` |
| **P-5** | **„Zmień" w oknie przed publikacją prowadziło na ODWROTNY krok.** `lib/eventSummary.ts` trzymało numery sprzed zamiany kroków z 2026-08-22, więc „Zmień" przy dacie przenosiło na mapę, a przy miejscu — na wybór terminu. I to w oknie, które powstało dokładnie dlatego, że **zła data to najczęstsza pomyłka organizatora**. Bliźniacza mapa `STEP_OF_FIELD` została wtedy poprawiona, ta nie, bo utrwalał ją własny test | zrobione. Przyczyną był układ kroków zapisany niezależnie w TRZECH miejscach — dziś jedna stała `KROK_KREATORA` w `lib/eventWizard.ts` |
| **P-6** | **Wyłączony „Mecz płatny" wracał jako koszt.** Cena od osoby jest pochodną kosztu obiektu (tryb domyślny), a wyłączenie przełącznika czyściło tylko cenę. Najbliższa zmiana liczby miejsc — kontrolki stojącej tuż obok — odtwarzała kwotę, więc mecz publikował się jako PŁATNY z pustą listą metod płatności, przy przełączniku pokazującym WYŁĄCZONY. Gracz widział cenę i nie miał jak jej uregulować — ten sam objaw co `O-12`, innymi drzwiami | zrobione. Reguła wyjechała do `czyMeczPlatny()` w `lib/`. Przy okazji: „Zacznij od nowa" pomijało `platny` i `reserveEnabled` |
| **P-7** | **Niezalogowany dostawał „Dołącz bez konta" na meczu z zamkniętymi zapisami.** Gałąź `!user` stała PIERWSZA w pasku, a starannie zrobione warianty „Komplet — zapisy zamknięte" miały warunek `user &&`. Niezalogowany wypełniał imię, adres i metodę płatności, klikał „Zapisz się" i dostawał surowy komunikat wyzwalacza. **To jest ścieżka gracza zaproszonego linkiem od organizatora** | zrobione. Bramka kompletu stoi teraz przed pytaniem o konto. Domknięty też wariant z bramkarzami, gdzie pełna jest tylko jedna rola |
| **P-8** | **Strony treści obiecywały, że Bojo NIE wysyła maili ani pusha.** FAQ odpowiadał „Nie wysyła", `zakazaneFrazy.ts` trzymało `push` z komentarzem „no push notifications", a `przypomnien` z „no scheduler exists". Wszystkie cztery zdania były nieprawdziwe: push działa od `102`, przypomnienia od `129`, poczta od `133`. Strony **zaniżały możliwości produktu** w miejscu, które ma je tłumaczyć — a po włączeniu poczty zaczęłyby wprost kłamać | zrobione. SMS-ów nadal nie ma i to zdanie zostaje |
| **P-9** | **Pozycja w kolejce ignorowała rolę bramkarza.** Baza prowadzi dwie osobne kolejki, a baner rezerwowego filtrował tylko `claimPassed`: bramkarz jedyny w swojej kolejce czytał „Rezerwa · 4." i „przed Tobą 3 osoby", choć wchodził następny. Okno zapisu tuż obok liczyło to z rolą — jedna aplikacja podawała dwie różne liczby | zrobione: `lib/kolejkaRezerwy.ts` jako lustro reguły z bazy, jedno źródło dla obu miejsc |
| **P-10** | **Push „Potwierdź, że to Ty" prowadził na stronę meczu**, gdzie nie ma czego potwierdzać — wyzwalacz `119` nie wkładał `claim_token` do ładunku, mimo że komentarz funkcji brzegowej deklaruje parytet z dzwonkiem. Dotyczyło osoby, którą próbujemy zamienić z gościa w użytkownika | zrobione (migracja `136`) |
| **P-11** | Drobne, zweryfikowane po drodze: podpowiedź odsyłała do przycisku „Udostępnij" NA GÓRZE strony, którego tam nie ma od czasu, gdy świadomie go stamtąd zdjęto (dwa wystąpienia); odhaczenie wpłaty pojedynczej osoby nie dawało żadnej informacji zwrotnej, a `busy` blokuje w tym czasie wszystkie przełączniki; sześć realnie przychodzących typów powiadomień nie miało ikony; nadawca `noreply@bojo.app` w dwóch funkcjach brzegowych, czyli domena inna niż strona; trzy różne adresy kontaktowe; pięć `console.debug` w produkcji | zrobione |

### Czego ta runda nauczyła o samych bramkach

Dwie regresje wyszły **dopiero na scenariuszach za logowaniem** i żadnej nie widziały ani
testy jednostkowe, ani „Migracje od zera":

1. **Migracja `135` dodała kolumnę i nie nadała na nią `GRANT SELECT`.** Od `127`
   uprawnienie jest KOLUMNOWE, więc nowa kolumna dziedziczy `INSERT`/`UPDATE`, ale nie
   `SELECT`. `getEvent()` ją czyta, więc strona meczu przestałaby się wczytywać
   wszystkim. Naprawione migracją `138`; asercję dołożono do `rls.sql`.
2. **`scripts/stos-lokalny.sh` odbierał to, co migracje właśnie nadały.** Skrypt
   odtwarzał ograniczenia z `127` z zaszytej listy kolumn WIDOCZNYCH, więc każda nowa
   kolumna była po cichu wycinana — 44 padające scenariusze i „Nie udało się wczytać
   meczu" na każdym meczu, przy zielonej bramce migracji. Lista jest dziś **odwrócona**
   (wymienia pięć kolumn ukrytych, resztę wylicza z katalogu) i skrypt ma własną bramkę
   sprawdzającą, że rola API przeczyta wszystko, czego potrzebuje `getEvent()`.

Wniosek na przyszłość: **przy zmianie schematu `event_participants` bramką jest stos
z PostgREST-em, nie sam Postgres.** Migracje i testy SQL idą jako superuser, dla którego
granty nie mają znaczenia.

## Faza 11 — piąta runda audytu (2026-09-09)

Runda przeszła ścieżkę narzędziami: bramki repo na zielono przed startem
(`tsc`, 958 testów Vitest, build produkcyjny, 72 testy klikalności na telefonie
i komputerze), migracje od zera z testami RLS, poczty i przypomnień. Czego ta
runda NIE zrobiła: scenariuszy za logowaniem (`scenariusze.spec.ts`) — środowisko
nie miało Dockera, więc wszystkie 42 padły na braku stosu Supabase, nie na
regresji. Zrzuty wizualne w tym samym kontenerze są niemiarodajne (inne fonty,
brak kafelków mapy).

Ustalenia mają numery `R-n`: `P-n` zajęła runda z 2026-09-08 (faza wyżej), która
poszła równolegle.

Wniosek ogólny ten sam co po rundach 3 i 4: kod nie jest zepsuty. To, co zostało, to
trzy rozjazdy w zapisie i w wyzwalaczach oraz dziury w tym, CO ORGANIZATOR WIE
o skutkach własnego kliknięcia.

| # | Ustalenie | Stan |
|---|---|---|
| **R-1** | **`updateEvent()` nie zapisywała `custom_location_name` ani `custom_address`.** `createEvent()` zapisuje obie, formularz edycji obie zbiera, UPDATE je gubił. Skutki widać wyłącznie przy miejscu spoza katalogu — czyli tam, gdzie te kolumny są JEDYNYM źródłem adresu: mecz przeniesiony z jednej pinezki na drugą zostawał ze STARYM adresem pod nową nazwą, a przeniesiony z katalogu na pinezkę tracił adres całkowicie. To nie jest tylko strona meczu — `custom_address` zasila `streetAddress` w JSON-LD (`lib/structuredData.ts`) i metadane Open Graph (`app/wydarzenia/[id]/eventMeta.ts`), więc nieaktualny adres szedł do Google i do podglądu linku na czacie | zrobione |
| **R-2** | **`updateEvent()` pomijała całą walidację i sanityzację, którą stosuje `createEvent()`.** Tytuł dłuższy niż 80 znaków odpadał przy zakładaniu meczu i przechodził przy jego edycji. Wspólny `przygotujPolaMeczu()` zdejmuje rozjazd u źródła — jedno miejsce dla obu dróg do tej samej tabeli | zrobione |
| **R-3** | **`065` nie miało strażników, które `114` ma od początku** (`status <> 'cancelled'`, `event_date >= dzis_pl()`). Poprawienie daty w meczu ODWOŁANYM wysyłało całemu składowi „Nowy termin: …" — komunikat, który czyta się jak „mecz wraca" | zrobione (migracja `139`) |
| **R-4** | **Przywrócenie odwołanego meczu było CICHE.** `070` milczy świadomie („to nie jest zła wiadomość"), ale ten argument nie broni się z miejsca, w którym stoi skład: te osoby dostały wcześniej „Mecz odwołany" i porobiły inne plany. Aplikacja tę drogę wprost ZACHĘCA — okno odwołania mówi „Możesz go przywrócić tym samym panelem" — więc zachęcaliśmy do drogi, której druga połowa nie działała | zrobione (migracja `139`, decyzja właściciela 2026-09-09). Osobny wyzwalacz, `070` nietknięte; odbiorcami są dokładnie ci, którzy dostali `mecz_odwolany`, plus dedup na dobę. W aplikacji: okno potwierdzenia w kształcie okna odwołania, z drugą drogą „Przywróć i wyślij wiadomość" |
| **R-5** | **Edycja meczu nie mówiła NIC o skutkach — największa dziura tej rundy.** Odwołanie ma wzorcowe okno konsekwencji od `O-38`. Edycja — czynność wykonywana CZĘŚCIEJ i wysyłająca dwa rodzaje powiadomień (`065`, `114`) plus maile do gości (`133`) — kończyła się przyciskiem i przekierowaniem. Skutek jest podwójny i oba warianty są złe: raz organizator pisze to samo drugi raz na czacie, kiedy indziej nie pisze wcale, bo zakłada, że Bojo zrobiło coś, czego nie zrobiło | zrobione. `lib/zmianyMeczu.ts` liczy diff i tłumaczy go na zdania; flaga „ta zmiana powiadamia" jest LUSTREM wyzwalaczy, pod testem sprawdzającym dokładny zbiór kluczy. Przy okazji: brak zmian = brak zapisu (dotąd pusty zapis szedł UPDATE-em i dopisywał „Edytowano mecz" do dziennika) |
| **R-6** | **Nigdzie w ścieżce organizatora nie było widać, że Bojo przypomina za niego.** `129` działa, ale mówią o tym FAQ i `docs/llm-context.md` — miejsca, których organizator nie czyta przy zakładaniu meczu. Dopóki nie wie, że Bojo przypomni, przypomina ręcznie na WhatsAppie, a razem z przypomnieniem zostaje tam cała reszta rozmowy o meczu | zrobione. Zdanie w podsumowaniu przed publikacją i w panelu „Mecz gotowy". **NA LANDINGU ŚWIADOMIE NIE:** `content/zakazaneFrazy.ts` zakazuje tam wymieniania kanałów w ogóle i ten zakaz zostaje nietknięty — karta o przypomnieniach została z tego powodu wycofana |
| **R-7** | **Pole daty nigdy nie pokazywało dnia tygodnia.** Podsumowanie kreatora łapało złą datę dopiero dwa kroki dalej, a edycja nie łapała jej wcale — mimo że ten audyt sam nazywa złą datę najczęstszą pomyłką organizatora | zrobione. `opisDaty()` w `lib/eventDates.ts`, wpięte w `EventDateTimeField`, czyli w kreatorze i w edycji naraz |
| **R-8** | **Zmniejszenie liczby miejsc poniżej obsadzonego składu było ciche.** Strona edycji nie znała składu, mimo że `getEvent()` zwraca go tym samym zapytaniem | zrobione. Ostrzeżenie, nie blokada — ta sama zasada co w podsumowaniu kreatora |
| **R-9** | **Uczestnik Z KONTEM bywał gorzej poinformowany niż gość BEZ konta.** Gość z adresem dostaje maile (`133`), posiadacz konta — dzwonek i push, ten drugi wyłącznie po włączeniu w przeglądarce. Kto nie włączył i nie wszedł do aplikacji, o odwołaniu meczu nie dowiadywał się wcale. Aplikacja mówi to zresztą sama w oknie odwołania: „(i na telefon, jeśli je włączyli)" | zrobione (migracja `140`), **ale nic nie doręczy, dopóki kanał nie jest włączony**: `konfiguracja_poczty` jest na produkcji pusta, bo wymaga weryfikacji domeny `bojo.pl` w Resend (SPF/DKIM — poza repo, `strategia.md §3`) |

### Znalezione przy okazji, poza numeracją

- **`/jak-dziala-bojo` twierdziła, że „Bojo nie wysyła SMS-ów ani maili o meczu
  i nie ma powiadomień push".** Nieprawda od `102`, `129` i `133`. To jest ta sama
  klasa co `P-8` z fazy wyżej — tamta runda poprawiła FAQ i `zakazaneFrazy.ts`,
  ale sekcja „Co Bojo powiadamia i gdzie" na `/jak-dziala-bojo` została z dawnym
  zdaniem. Strona tłumacząca produkt zaniżała go dokładnie tam, gdzie organizator
  sprawdza, czego się spodziewać.

  **Ta sama klasa wróciła dwa razy, więc dostała bramkę** (2026-09-09).
  `tresciStron.test.ts` pilnował dotąd wyłącznie kierunku „nie obiecuj funkcji,
  której nie ma" — a oba te ustalenia są kierunkiem ODWROTNYM: „nie zaprzeczaj
  funkcji, która jest". Zdanie z `/jak-dziala-bojo` przechodziło przy tym
  WSZYSTKIE testy: frazy `push` nie ma już na liście zakazanych (`P-8` ją zdjęło),
  a wymagany kanał był nazwany („w aplikacji"). Dziś osobny test odrzuca
  zaprzeczenie każdego z trzech działających kanałów — push (`102`), poczta
  (`133`/`137`/`140`), przypomnienia (`129`). Lista trzyma się kanałów, nie zdań:
  **dopisując kanał, dopisz wzorzec jego zaprzeczenia.** SMS-a na liście nie ma
  i być nie powinno — jego Bojo faktycznie nie wysyła.

- **Sześć `console.debug` w `PostSignupRoleModal.tsx`**, w tym jeden wypisujący
  nazwę zalogowanego do konsoli przeglądarki. Ta sama klasa, którą `P-11` zdjęło
  z `lib/powrotPoLogowaniu.ts`, w pliku, którego tamta runda nie ruszała.
- **`zmiana_terminu` i `zmiana_warunkow_meczu` nie były na liście ustawień
  powiadomień ani w mapie ikon dzwonka**, choć realnie przychodzą od `065`
  i `114`: nie dało się ich wyłączyć nawet dla pusha, a pod dzwonkiem lądowały
  jako szare „Powiadomienie".

### Czwarty zgniły wzorzec: `bramkarze-rezerwacja-okno` (2026-09-13)

Ten sam mechanizm co trzy niżej, znaleziony przy zupełnie innej zmianie. Zrzut
okna „w polu jest już komplet" łapie też kartę **„Kiedy i gdzie"** pod spodem,
a `seed_wizualne.sql` liczy datę jako ODSTĘP od dnia uruchomienia — więc
wzorzec niósł konkretny dzień („Czwartek, 17 września") i nazajutrz meldował
„zmianę wyglądu", choć nic się nie zmieniło. Przyjęcie takiego wzorca niczego
nie naprawia: zamraża kolejną datę, która zgnije następnego dnia.

Poprawka jak przy `kreator-krok-1.png`: `mask` na nowym `[data-termin-meczu]`
(data, godzina i „za 3 h" w karcie „Kiedy i gdzie" — wszystko, co rusza się
z dnia na dzień), a nie rezygnacja ze zrzutu. Atrybut jest na obu gałęziach
karty: tej z edycją dla organizatora i tej bez. Pilnuje go `maskiZrzutow.test.ts`,
który trzyma JAWNĄ listę selektorów — dopisanie maski wymaga świadomej zmiany
tej listy, więc nie da się jej dodać po cichu ani po cichu usunąć.

### Dopisane po merge'u (2026-09-09)

**Wzorzec `kreator-krok-1.png` nie mógł być zielony od 2026-08-22.** Zrzut robi
`fullPage` z komentarzem „krok 1 nie ma w sobie żadnej daty ani liczby z bazy" —
prawdziwym do dnia, w którym kroki zamieniono miejscami i data przeszła na krok
PIERWSZY. Kreator ustawia domyślnie JUTRO, więc wzorzec przyjęty dowolnego dnia
padał nazajutrz; nagłówek `scenariusze.spec.ts` formułuje zresztą tę zasadę
wprost („zrzuty obejmują FRAGMENTY bez daty"), tylko ten jeden zrzut jej nie
dotrzymywał. Każdy przebieg pokazywał to jako świeżą „zmianę wyglądu", więc
przyczyny nikt nie szukał — a `R-7` (dzień tygodnia pod datą) dołożyło drugą
ruchomą wartość i uczyniło to widocznym.

Poprawka: `mask` na `[data-pole-daty]` zamiast rezygnacji z `fullPage` — reszta
kroku zostaje pod ochroną. Atrybut pilnuje `poleDaty.test.tsx`, bo Playwright
NIE zgłasza błędu, gdy maska nie trafia w nic: usunięcie atrybutu przywróciłoby
dokładnie ten sam cichy rozjazd.

Wniosek ogólniejszy: **komentarz uzasadniający zrzut całej strony jest
zobowiązaniem, nie opisem.** Gdy ekran przestaje spełniać warunek, na który
powołuje się komentarz, wzorzec zaczyna kłamać — i wygląda przy tym na zwykłą
zmianę wyglądu, czyli na coś, co się przyjmuje bez zastanowienia.

**Druga maska, która nie maskowała nic — znaleziona przy sprawdzaniu pierwszej.**
Przemiał po trasach w `wizualne.spec.ts` podaje `mask: [page.locator('[data-zrzut-maskuj]')]`
z uzasadnieniem „liczniki z katalogu boisk rosną z każdym importem". Atrybutu
`data-zrzut-maskuj` **nigdy nie było w `frontend/src`** — wszedł do scenariusza
razem z komentarzem i od tego dnia malował zero pikseli. Licznik
„Znalezionych obiektów: N" jechał na wzorzec bez osłony, a plik wyglądał na
zabezpieczony. Dziś atrybut siedzi na samej liczbie (`boiska/[sport]`,
`boiska/[sport]/[miasto]`, `boiska/woj/[wojewodztwo]`) — zdanie wokół niej
zostaje widoczne, bo to ono jest treścią wartą pilnowania.

Stąd `maskiZrzutow.test.ts`, który **zastępuje pilnowanie atrybutów z nazwy**:
wyciąga selektory `data-*` ze wszystkich `mask:` w scenariuszach i sprawdza, że
każdy występuje w kodzie aplikacji. Nowa maska jest objęta ochroną od razu,
bez dopisywania czegokolwiek. Zasada, którą to zapisuje: **maska Playwrighta
jest obietnicą, którą da się złożyć i nigdy nie dotrzymać** — brak trafienia nie
jest błędem, tylko ciszą, a komentarz obok brzmi identycznie w obu przypadkach.

**Trzeci przypadek tej samej rodziny: chmurka na zrzucie.** `oczekuje-na-akceptacje.png`,
`karta-rezerwy.png` i `licznik-po-dolaczeniu.png` robią zrzut kafelka zaraz po
kliknięciu, które wywołuje chmurkę — a ta żyje 4,5 sekundy (`lib/toast.tsx`)
i pływa NAD treścią. Zrzut łapał ją w przypadkowej klatce: raz dwa słowa, raz
cztery, raz krzyżyk zamknięcia. `uspokoj()` tego nie ratuje, bo wyłącza
animacje, a nie cofa czasu, który minął od kliknięcia. Wzorzec zmieniał się
więc z przebiegu na przebieg — ten sam mechanizm co przy dacie, tylko napędzany
zegarem sekundowym zamiast kalendarza. Poprawką jest `bezChmurki(page)` przed
zrzutem; asercja NA treść chmurki zostaje tam, gdzie była, bo to ona jest
sednem tych testów.

**Czwarty przypadek: pasek przyklejony do dołu ekranu (2026-09-11).** Poprawka
z chmurką była NIEPEŁNA i wyszło to przy pierwszym uczciwym przebiegu bez
etykiety — `oczekuje-na-akceptacje.png` znowu się ruszyło. Treść kafelka
identyczna; różniła się wyłącznie **wysokość zasłonięcia** przez przyklejony
pasek stanu („Czekasz na akceptację"): raz urywał kafelek na „Gdy to zrobi,",
raz linijkę niżej.

Mechanizm jest ogólniejszy, niż wyglądał przy chmurce. **Zrzut ELEMENTU to
w Playwrighcie wycinek strony w prostokącie tego elementu, więc łapie wszystko,
co jest NA NIM narysowane** — dolną nawigację, pasek stanu, pasek „Dołącz".
Ile z kafelka przykryją, zależy od pozycji przewinięcia, czyli od rzeczy,
której żaden z tych testów nie ustala. Chmurka była pierwszą taką nakładką,
ale nie jedyną; po jej usunięciu druga wyszła spod spodu.

**Chowa, a nie maskuje** — maska zamalowałaby prostokąt paska, czyli także ten
kawałek kafelka, który pasek zasłania. `display: none` na elemencie `fixed` nie
przesuwa treści, więc kafelek nie drgnie; zmienia się wyłącznie to, co jest na
nim narysowane.

Wniosek do zapamiętania: **każdy zrzut elementu leżącego w treści strony jest
zrzutem tego elementu RAZEM z tym, co na nim pływa.** Pierwsza znaleziona
nakładka rzadko jest ostatnia.

**Piąty przypadek: schowanie NA STAŁE zdjęło przycisk, który test klika zaraz
potem (2026-09-12).** Pierwsza wersja poprawki wyżej (`ukryjPaskiDolne`) chowała
pasek jednym `page.addStyleTag()` bez odwołania — i to wystarczyło, żeby
bramka scenariuszy zapaliła się na czerwono jako **regresja ZACHOWANIA**, nie
jako zmiana wyglądu: cztery scenariusze (osiem, licząc telefon i komputer
osobno) padały na `page.getByRole('button', { name: /^Dołącz/ }).first().click()`
z 30-sekundowym timeoutem.

Przyczyna: pasek „Dołącz" (`joinBarVisible` w `EventDetailClient.tsx`) MA
`data-pasek-dolny`, bo tak samo pływa nad kafelkami jak dolna nawigacja i pasek
stanu — ale jest jednocześnie przyciskiem, który test klika ZARAZ PO zrzucie
licznika stojącego nad nim (`licznik-przed-dolaczeniem.png`,
`bramkarze-rezerwacja-licznik.png`, `bramkarze-wspolna-licznik.png`). Trwałe
schowanie zdejmowało ten przycisk z ekranu na resztę testu, więc kliknięcie
czekało na coś, co samo sobie ukryło chwilę wcześniej.

To jest ten sam mechanizm co przy dacie i przy chmurce — osłona, która robi
więcej, niż powinna, i psuje rzecz, której miała bronić — tylko przesunięty
o jeden krok: tam osłona NIE DZIAŁAŁA (malowała zero pikseli), tutaj DZIAŁAŁA
ZA DŁUGO (chowała element, który miał wrócić).

Poprawką jest `zaslonPaskamiDolnymi(page, () => expect(X).toHaveScreenshot(...))` —
chowanie SCOPED do jednego zrzutu: `page.addStyleTag()` zwraca uchwyt do
wstrzykniętego `<style>`, więc `finally` go usuwa zaraz po zdjęciu zrzutu,
niezależnie od tego, czy zrzut się udał. Kolejny krok testu widzi pasek
z powrotem taki, jaki był.

Wniosek do zapamiętania, obok poprzedniego: **schowanie elementu na potrzeby
zrzutu musi być tak samo tymczasowe jak sam zrzut** — jeśli przeżywa go
o linijkę, przenosi swój efekt na kod, który nic nie wie o zrzutach.


### Odłożone i domknięte (2026-09-11)

Obie pozycje czekały na decyzję produktową. Obie zapadły.

**`R-10` — „Zamknij zapisy" bez odwoływania meczu. ZROBIONE (migracja `141`).**
Organizator z 10/14 miał dotąd dwie drogi i obie kłamały: zmniejszyć liczbę
miejsc (nieprawda o boisku, nie do cofnięcia bez pamiętania poprzedniej wartości,
rozjazd pułapów przy osobnej puli bramkarzy) albo odwołać mecz (komunikat
odwrotny do prawdy, wysyłany całemu składowi). Trzecia możliwość to jedno
kliknięcie, odwracalne, milczące.

Rozstrzygnięcia, które trzeba było podjąć po drodze, wszystkie w tę samą stronę —
**zamknięcie zapisów blokuje wejście NOWEJ osoby i nic poza tym**: rezerwa jest
blokowana (kolejka do meczu rozstrzygniętego to czekanie na coś, co nie nadejdzie),
ale ręczne dopisanie gościa przez organizatora, oferta zwolnionego miejsca dla
kogoś JUŻ stojącego w kolejce, wypisanie się i odzyskanie wpisu przez gościa —
nie. Pełna tabela w [funkcje.md](./funkcje.md).

Dwie rzeczy warte zapamiętania z wykonania, obie o tym, gdzie stoi warunek:

- **Granica jest w bazie, nie w interfejsie.** Warunek siedzi wewnątrz
  `dolacz_do_meczu()` i `dolacz_do_meczu_jako_goscie()` — jedynych wejść do
  `event_participants` dla zapisującego się. Nie w polityce RLS (obie funkcje są
  `SECURITY DEFINER`, więc polityka i tak by ich nie dotyczyła) i tym bardziej
  nie w schowanym przycisku.
- **W funkcji gościa strażnik stoi PO gałęziach „masz już wpis".** Postawiony
  trzy linijki wyżej zamieniłby „zamknięcie zapisów" w „odebranie ludziom dostępu
  do własnego wpisu" — a ścieżka odzyskiwania `claim_token` nie ma w interfejsie
  własnego ekranu błędu, więc nikt by tego nie zgłosił.

Asercje w `supabase/test/zapisy-zamkniete.sql` puszczono też **przy zdjętym
strażniku**, osobno dla konta i dla gościa. Pierwsze podejście ujawniło przy tym
błąd nie w migracji, tylko w samym teście: pomocnik `_z_oczekuj_blad` wołał
sprawdzany kod i podnosił własny wyjątek „a zapis PRZESZEDŁ" **wewnątrz** bloku
`EXCEPTION WHEN OTHERS`. Ten wyjątek niósł w treści szukany fragment, więc łapał
się we własną gałąź i przechodził jako sukces — a przy okazji wycofywał
podtransakcję, przez co druga asercja („żaden nowy wiersz nie powstał") też nie
miała czego zobaczyć. Cała suita była zielona przy całkowicie zdjętym strażniku.
To jest ta sama rodzina co maski z poprzedniej rundy: **ochrona, która wygląda
jak ochrona i nie broni niczego** — tyle że tym razem po stronie testu.

**`R-11` — przypomnienia na landingu. ZROBIONE, bez zmiany reguły.**
Zarzut wobec reguły z `content/zakazaneFrazy.ts` był mocny: przypomnienia są
jedyną rzeczą, której post na grupie i ankieta na WhatsAppie nie umieją w ogóle,
a landing sprzedaje organizatorowi dokładnie „to samo co post, tylko z tym, czego
tam brakuje" ([strategia.md §0](./strategia.md)). Milczenie o jedynym prawdziwym
wyróżniku jest dziwną strategią.

Reguła mimo to została nietknięta, bo **zarzut i reguła mówią o dwóch różnych
rzeczach**. Reguła zakazuje nazywania KANAŁU („push", „mail", samo słowo
o powiadomieniach) i robi to z dobrego powodu: landing jest czysto sprzedażowy
i nie ma w nim miejsca na kontekst „gdzie to przychodzi". Wyróżnikiem nie jest
kanał, tylko SKUTEK — skład, który wie, że gra. Landing dostał więc kafelek
„Skład wie, że gra" i ikonę kalendarza, nie dzwonka: dzwonek nazwałby kanał
obrazkiem, skoro nie wolno go nazwać słowem.

Wniosek ogólniejszy: **gdy reguła copy zderza się z funkcją, najpierw sprawdź,
czy naprawdę zakazuje TEJ rzeczy.** Tutaj nie zakazywała — zakazywała gorszego
sposobu opowiedzenia o niej. Uzasadnienie zapisane przy samej regule, nie tylko
tutaj, bo tam trafi następna osoba, która będzie chciała ją złamać.

---

## Faza 12 — szósta runda audytu (2026-09-12)

Runda przeszła bramki repo na zielono (`tsc`, 1077 testów Vitest, build
produkcyjny, 76 testów klikalności na telefonie i komputerze, migracje od zera
z RLS/przypomnieniami/pocztą/zapisami zamkniętymi/notatką odwołania) i
dodatkowo sprawdziła zachowanie zapytaniami na postawionej lokalnie bazie
(`./scripts/baza-testowa.sh --zostaw`), w transakcjach kończonych `ROLLBACK` —
tym samym sposobem co runda trzecia na produkcji. Scenariuszy za logowaniem
nie dało się uruchomić: środowisko nie miało Dockera, więc stos Supabase nie
wstał; próba uruchomienia bez filtra dała mylące „196 passed" tylko dlatego,
że wynik obcięło `tail`, a osobne uruchomienie pojedynczego scenariusza
pokazało `waitForURL` padające na logowaniu.

Ustalenia mają numery `S-n`.

| # | Ustalenie | Stan |
|---|---|---|
| **S-1** | **Kolejka rezerwowa nie miała zegara.** `sync_reserve_claim()` jest wołane WYŁĄCZNIE czyimś kliknięciem — wejściem na stronę meczu, wypisaniem się kogoś, odpuszczeniem oferty. Sprawdzone zapytaniami: 6 h po wygaśnięciu okna oferty (domyślnie 180 min), gdy nikt nie otworzył strony, oferta dalej wisiała, druga osoba w kolejce miała zero powiadomień, skład 1 z 2. Gorsza połowa: po starcie meczu funkcja wychodzi natychmiast, więc taka oferta nie wygasała już NIGDY. Migracja `079` mówi przy tym organizatorowi wprost „Miejsce trafia do pierwszej osoby z rezerwy" — obietnica, której druga połowa działała tylko przypadkiem | zrobione (migracja `143`) + uzupełnienie 2026-09-13, patrz niżej |
| **S-3** | **Przypomnienie dzień przed meczem nie znało zamkniętych zapisów ani rezerwy.** `wyslij_przypomnienia()` (`129`) powstała przed `141` i mówiła organizatorowi „brakuje 11 (3/14)" na meczu, który sam zamknął słowami „gramy w tym składzie" — aplikacja kłóciła się z jego własną decyzją. Rezerwa była przy tym niewidzialna: „brakuje 11" przy dwóch osobach czekających na ławce to zgadywanka, nie informacja | zrobione (migracja `144`). Trzy warianty zamiast dwóch, dla obu bloków (organizator gra / nie gra): „zapisy zamknięte (N/M)" bez „brakuje"; „brakuje N (W/M) · K osób czeka na rezerwie"; „brakuje N (W/M)" bez zmian, gdy rezerwa pusta. Nowy pomocnik odmiany `odmien_czeka_na_rezerwie()`, wzorem `odmien_nie_oddalo()` z `131` |
| **S-2** | **„Powtórz mecz" po cichu gubi trzy ustawienia organizatora.** `repeatEvent()` przepisuje 32 z 35 pól `EventCreate` — pomija `requireApproval`, `reserveEnabled`, `goalkeeperSlotsReserved`, więc mecz z akceptacją zapisów wraca po powtórce OTWARTY. Piąty, szósty i siódmy przypadek tej samej rodziny (po `groupId`, `minPlayers`, `endTime`, `recurringEventId` — każde naprawiane osobno, po fakcie) | zrobione. Typ `ZrodloPowtorki` w `lib/events.ts` wymusza wymienienie każdego pola `EventCreate` w `repeatEvent()` — pominięcie przestaje się kompilować. Testy: `__tests__/events.test.ts` |
| **S-4** | **Okno odwołania meczu wie mniej niż okno edycji.** `handleCancel()` liczy odbiorców po swojemu zamiast przez `komuDojdzie()` — mówi „jeśli podała adres" zamiast dokładnego podziału z kolumny `ma_guest_email`, i liczy węższy zbiór (`regulars`+`reserves`) niż faktycznie powiadamia wyzwalacz `070` (wszyscy z kontem, w tym obserwujący i czekający na akceptację) | zrobione. Nowa `konsekwencjeOdwolania()` w `lib/zmianyMeczu.ts`, wołana przez `komuDojdzie()` — ta sama para co w oknie edycji. Testy: `__tests__/zmianyMeczu.test.ts` |
| **S-5** | **Wiadomość na czat nie mówi ani ilu brakuje, ani że można bez konta.** `eventShareText()` zawsze pokazuje „14 miejsc", nigdy „zostały 2 miejsca" — mimo że to dokładnie to, po co organizator wkleja link na grupę. Argument „zapisujesz się bez konta" (wyzwanie 1-2 ze strategii) nie pada wcale, choć jest uczciwy do złożenia zawsze tam, gdzie pasek dolny i tak pokazuje „Dołącz bez konta" | zrobione. `eventShareText()` przyjmuje opcjonalny `StanUdostepnienia`; bez niego zachowanie bez zmian. Testy: `__tests__/eventShare.test.ts` |
| **S-6** | **Dwa z trzech wejść „Powtórz" omijają panel „Mecz gotowy — wyślij link".** Tylko `PowtorzZHistorii.tsx` dodaje `?utworzono=1`; okno na stronie meczu i przycisk przy najbliższym meczu ekipy lądują na gołym adresie | zrobione — wszystkie wejścia dodają `?utworzono=1` (dziś trzy: `PowtorzZHistorii.tsx` usunięte 2026-09-13, patrz `O-40`) |
| **S-7** | **Trzy listy typów powiadomień rozjeżdżają się.** 11 typów wstawianych do bazy nie mają wiersza w ustawieniach push (nie da się ich wyciszyć), 7 nie mają ikony na dzwonku (szare „Powiadomienie"), `event_cancelled` jest martwym kluczem w mapie ikon — to typ dziennika aktywności, nie powiadomienia. Wróciło trzeci raz (po `R-9`/naprawie sześciu ikon w piątej rundzie) | zrobione. Mapa ikon wyjechała do `lib/ikonyPowiadomien.ts`; nowa bramka `typyPowiadomien.test.ts` czyta `supabase/migrations/*.sql` i porównuje trzy listy w obie strony (łapie też martwe klucze) |

Pełny opis i uzasadnienie każdego ustalenia, plan wdrożenia i szkic opisu PR-a
— w historii sesji; skrót nad tabelą trzyma się tego, co odróżnia to repo od
innych: dowód wykonany zapytaniami na bazie, nie tylko czytanie kodu.

**Uzupełnienie S-1 (2026-09-13) — zegar w bazie działał, widoczność nie.**
Zgłoszone wprost przy sprawdzaniu migracji `143`/`144` na produkcji: skoro
kolejka ma już zegar, to czy reszta rezerwy i organizator widzą, ile czasu
zostało graczowi z aktywną ofertą na kliknięcie „Wchodzę"? Nie widzieli —
badge „czeka na decyzję" w liście „Rezerwa — kolejka do zwolnionego miejsca"
(widocznej dla KAŻDEGO na stronie meczu, nie tylko dla samego zainteresowanego)
nie niósł żadnego terminu, mimo że własny baner rezerwowego liczy go od dawna.
Przy okazji wyszedł drugi, poważniejszy błąd w TEJ SAMEJ liście: numer „N."
przy każdym wierszu liczył się gołym indeksem z `.map()`, nie przez
`pozycjaWKolejce()` — czyli DOKŁADNIE ten sam bug, który dla własnego banera
rezerwowego naprawiono już wcześniej (bramkarz jedyny w swojej kolejce czytał
„4." zamiast „1.", bo liczyło się razem z kolejką do pola), tylko że tu wracał
w widoku, który widzi organizator i cała reszta rezerwy. Naprawione:
- numer liczy `pozycjaWKolejce()` (rola + kolejność po wygasłych ofertach),
  `null` (odpuścił na stałe) pokazuje kreskę zamiast zgadywanej liczby,
- badge „czeka na decyzję" dostał termin z nowego `terminOferty()`
  (`lib/kolejkaRezerwy.ts`), sformatowany przez `krotkiTermin()`
  (`lib/eventDates.ts`),
- nowy badge „nie zdążył(a)" dla `oferta_wygasla_at` bez aktywnej oferty ani
  świadomego odpuszczenia — stan „wrócił na koniec kolejki, ale zostaje
  w grze" nie miał dotąd ŻADNEGO odznaczenia w widoku listy, tylko treść
  powiadomienia, którego reszta rezerwy nie widzi.

Powiadomienia (`reserve_claim_offered`, `oferta_wygasla`) sprawdzone jako
działające — mają ikony w `lib/ikonyPowiadomien.ts`, wiersze w
`lib/ustawieniaPowiadomien.ts` (obie oznaczone `wazne: true`), push leci
generycznym mechanizmem z `102`/`109` bez żadnej listy dozwolonych typów,
a treść i moment wysyłki potwierdza `supabase/test/kolejka-zegar.sql` z PR-a
migracji `143`/`144` — nic tu nie wymagało naprawy.

Pełny opis w [domena.md](./domena.md#zwolnione-miejsce-oferta-nie-auto-awans).
Testy: `__tests__/kolejkaRezerwy.test.ts`, `__tests__/eventDates.test.ts`.

---

## Co zostaje bez zmian — i dlaczego

Ta lista chroni przed „poprawkami", które przepływ by pogorszyły.

1. **Brama logowania przed kreatorem** — decyzja właściciela, patrz wyżej.
2. **Trzy kroki zamiast jednego długiego formularza.** Spłaszczenie rozbiłoby model
   walidacji i obietnicę powtórzoną w landingu, FAQ i teście `landingContent.test.ts`.
3. **Brak auto-awansu z listy rezerwowej** —
   [świadoma decyzja produktowa](./domena.md#zwolnione-miejsce-oferta-nie-auto-awans).
4. **Domyślne wartości kreatora** — jutro, 18:00, 90 min, skład per sport.
5. **Koszt „za obiekt" jako tryb domyślny** wraz z przeliczaniem po zmianie liczby miejsc.
6. **Tytuł opcjonalny, opis za przełącznikiem.** Puste pole tekstowe samo w sobie sugeruje
   obowiązek — to już raz poprawiano.
7. **Domyślna widoczność `public`.** Publiczna półka potrzebuje podaży, a opis na karcie
   jest uczciwy („każdy może dołączyć"), z przełącznikiem akceptacji tuż pod spodem.
   **Odwrócone 2026-12-21** (decyzja właściciela, przegląd Lovable 21.12, 3.1): główna
   obietnica Bojo to „wyślij link ekipie”, a kto nie przeczytał kroku 3, wystawiał mecz
   dla znajomych obcym. Domyślnie `private`; publiczny wybiera się świadomie.
8. **`maxGoalkeepers = 2` bez kontrolki.**
9. **Ukrywanie dolnej nawigacji w kreatorze** (`HideBottomNav`) — nie zasłaniać „Dalej".
10. **Krok 3 bez pól wymaganych.** Podsumowanie ostrzega, nie blokuje.
11. **Trzy zabezpieczenia przed przypadkową publikacją** — patrz hot spot w fazie 4.
12. **Ekran-brama jako strona sprzedażowa** z rozmytym podglądem kreatora.
13. **Trasa `/d/[code]`** — żywa, żeby rozesłane linki działały.

### Odwrócone po audycie (2026-08-08)

Dwa ustalenia zostały cofnięte decyzją właściciela produktu po ręcznym przejściu
kreatora na telefonie. Zapisane tu, żeby dokument nie opisywał stanu, którego
w kodzie nie ma.

- **O-11 — „Czas na decyzję z rezerwy" wraca na stały widok kroku 2**, pod „Liczbę
  miejsc". Argument za odwróceniem: chowanie pola przed organizatorem, który go
  szuka, kosztuje więcej niż jedna kontrolka więcej na kroku. Sekcja „Więcej opcji"
  została w kodzie, ale po tej zmianie nie ma czego pokazać i się nie renderuje.
- **Selektor grupy wchodzi do kroku 3** (patrz niżej, pozycja skreślona w „Rozważone
  i odrzucone"). Wejście `?group=` pokrywało tylko organizatora, który zaczyna ze
  strony grupy — kto wchodzi z „Zorganizuj mecz", nie miał żadnego sposobu przypisać
  meczu do ekipy bez wracania do panelu po publikacji. Wiersz „Mecz w ramach ekipy"
  stoi pod kartami widoczności, nie jest trzecią kartą: przypisanie do grupy jest
  **ortogonalne** do public/private — mecz ekipy bywa publiczny.

### Rozważone i odrzucone

- **Czwarty krok kreatora na płatności** — rozbija „trzy kroki, dwie minuty".
- ~~**Selektor grupy wewnątrz kreatora**~~ — odwrócone 2026-08-08, patrz sekcja wyżej.
- **Automatyczne dopisywanie członków grupy do składu** — łamie regułę „nikt nie trafia do
  składu po cichu".
- **Trzeci poziom widoczności („widoczne dla grupy")** — istniejąca
  [luka wobec wizji](./wizja.md#3-luki), wymaga migracji i polityki RLS; poza przepływem
  organizatora.
- **Odmrażanie flag** (`SHOW_RECURRING`, `SHOW_GAME_ALERTS`, `SHOW_SMS_FEATURES`) — osobna
  decyzja produktowa, nie skutek uboczny audytu UX.
- **Onboarding profilu jako osobny kreator po rejestracji** — zastąpiony węższym O-4.

---

## Czego ten audyt nie sprawdził

1. **Zachowania realnych organizatorów.** Wszystkie wnioski pochodzą z czytania kodu.
   `analytics_events` (migracja `047`) zbiera zdarzenia, na które nikt nie patrzył — dopóki
   nie wiadomo, ilu ludzi odpada na którym kroku, kolejność napraw jest sądem, nie pomiarem.
2. **Czy brama logowania faktycznie kosztuje konwersję**, i ile. Decyzja o jej pozostawieniu
   jest produktowa; nie ma danych ani za, ani przeciw.
3. **Jak wygląda udostępniony link na realnych komunikatorach.** Format tekstu jest pokryty
   testami, ale to, co zrobi z nim WhatsApp, Messenger i Signal na różnych systemach,
   sprawdza się wyłącznie ręcznie, na urządzeniu.
