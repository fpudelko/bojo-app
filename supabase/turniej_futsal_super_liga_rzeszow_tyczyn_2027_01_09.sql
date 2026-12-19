-- ============================================================================
-- turniej_futsal_super_liga_rzeszow_tyczyn_2027_01_09.sql
-- Jubileuszowy X Turniej Futsalu o Puchar Super Liga Rzeszów, kategoria OPEN.
-- Sobota 9.01.2027, hala gimnazjum w Tyczynie (ul. Grunwaldzka 31), 8:30-21:15.
-- 20 drużyn, 4 grupy po 5, ćwierćfinały, półfinały, mecz o 3. miejsce, finał.
-- ----------------------------------------------------------------------------
-- To NIE jest migracja ani seed testowy: zakłada PRAWDZIWY turniej.
-- URUCHOMIENIE: Supabase → SQL Editor (dev albo produkcja), całość naraz.
--
-- ŹRÓDŁA (wklejone przez właściciela 2026-12-19): post organizatora na
-- Facebooku (19 potwierdzonych drużyn), regulamin (DOCX od organizatora,
-- Daniel Moskal, SuperLiga6 Rzeszów) i harmonogram z miejscami w grupach.
--
-- DWA KROKI, JEDEN SKRYPT. Losowania grup jeszcze nie było, a harmonogram
-- mówi tylko o miejscach („A1 – A2”). Dlatego:
--   1. Teraz (v_losowanie puste): turniej, regulamin, ustawienia meczów
--      i 19 drużyn. Bez grup i bez meczów.
--   2. Po losowaniu: wpisz w v_losowanie 20 par „miejsce → nazwa drużyny”
--      i uruchom ponownie. Skrypt dopisze 20. drużynę (nazwa spoza listy),
--      założy grupy A-D i 48 meczów 1:1 z harmonogramu. Terminarz
--      przepisany, NIE generowany: NIE klikaj w panelu „Wygeneruj od nowa”.
--
-- HARMONOGRAM (jedno boisko):
--   Grupa A  08:30-10:45, grupa B 11:00-13:15, grupa C 13:30-15:45,
--   grupa D 16:00-18:15: mecze co 15 min (12 min gry + 3 min przerwy)
--   Ćwierćfinały 18:30 (1A–2B), 18:50 (1B–2A), 19:10 (1C–2D), 19:30 (1D–2C)
--   Półfinały 19:50 (zw. M41 – zw. M42), 20:10 (zw. M43 – zw. M44)
--   Mecz o 3. miejsce 20:30, finał 20:50, dekoracja 21:02-21:15
-- Ćwierćfinały nie mają drużyn, tylko miejsca z grup (175): gdy rozstrzygnie
-- się ostatni mecz grupy, `wypelnij_z_grupy()` sama wpisuje 1. i 2. miejsce.
-- Półfinały biorą zwycięzców, mecz o 3. miejsce przegranych (146).
--
-- Z REGULAMINU: mecz 1 x 12 min, 3/1/0 pkt, remis w fazie pucharowej:
-- 3 karne i dalej do nagłej śmierci (`karne_przy_remisie`), gra 4+1,
-- zgłoszenie do 12 osób. Kolejności w tabeli z regulaminu (punkty, mecz
-- bezpośredni, bilans, bramki, fair play, moneta) Bojo nie odtwarza co do
-- joty: fair play i moneta rozstrzyga organizator ręcznie (Panel → kolejność
-- grupy). Wpisowe: regulamin wspomina „bez zwrotu kwoty wpisowego”, ale
-- kwoty nie podaje, więc wpisowe bez kwoty (204).
--
-- MIEJSCE: hali nie ma w katalogu obiektów (2026-12-19), więc bez
-- `field_id`: nazwa, adres z regulaminu i miasto.
--
-- PONOWNE URUCHOMIENIE NICZEGO NIE KASUJE poza grupami i meczami: turniej
-- jest aktualizowany w miejscu (stały identyfikator i adres), drużyny
-- dopisywane tylko, gdy ich brak (po nazwie), więc składy, kapitanowie
-- i drużyny dodane w panelu zostają. ODMAWIA, gdy jakiś mecz już się zaczął.
--
-- WYMAGA: migracji 175 (miejsca z grup), 201 (tryb meczów, czas meczu),
-- 204 (wpisowe bez kwoty) i konta organizatora w auth.users (niżej).
-- ============================================================================

DO $$
DECLARE
  -- ── Do ustawienia ─────────────────────────────────────────────────────────
  v_email_organizatora text := 'franekks@gmail.com';
  v_widocznosc         text := 'publiczny';         -- albo 'na_link'
  v_status             text := 'zamkniete_zapisy';  -- 'zapisy' otwiera zgłoszenia w Bojo
  v_czas_meczu         int  := 12;
  v_przerwa            int  := 3;
  v_data               date := '2027-01-09';
  -- Wynik losowania: miejsce → nazwa drużyny, DOKŁADNIE tak jak w Bojo
  -- (wielkość liter bez znaczenia). Puste '{}' = losowania jeszcze nie było.
  -- Przykład: '{"A1": "MTU", "A2": "Emeryci", ..., "D5": "Bimber Boys"}'
  v_losowanie          jsonb := '{}';
  -- ──────────────────────────────────────────────────────────────────────────
  v_turniej uuid := md5('bojo-turniej-futsal-super-liga-rzeszow-tyczyn-2027-01-09')::uuid;
  v_org     uuid;
  v_arena   uuid;
  v_g       jsonb := '{}'::jsonb;   -- nazwa grupy → id
  v_d       jsonb := '{}'::jsonb;   -- miejsce (A1) → id drużyny
  v_m       jsonb := '{}'::jsonb;   -- numer meczu pucharowego → id
  v_id      uuid;
  v_nowe    text[] := '{}';
  r         record;
  i         int := 0;
  v_opis    text;
  v_regulamin text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name = 'turniej_mecze' AND column_name = 'zrodlo_a_grupa_id') THEN
    RAISE EXCEPTION 'Brak kolumny turniej_mecze.zrodlo_a_grupa_id: uruchom migrację 175.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name = 'turnieje' AND column_name = 'wpisowe_bez_kwoty') THEN
    RAISE EXCEPTION 'Brak kolumny turnieje.wpisowe_bez_kwoty: uruchom migrację 204.';
  END IF;

  SELECT id INTO v_org FROM auth.users WHERE email = v_email_organizatora;
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Brak konta % w auth.users: zaloguj się raz do Bojo i uruchom ponownie.', v_email_organizatora;
  END IF;

  -- `pilnuj_wlasnej_druzyny()` (145) cofa zmianę grupy i rozstawienie każdemu, kto
  -- nie zarządza turniejem, a w SQL Editorze `auth.uid()` jest puste. Na czas
  -- tej transakcji skrypt występuje jako organizator, tak jak PostgREST.
  PERFORM set_config('request.jwt.claim.sub', v_org::text, true);

  IF EXISTS (SELECT 1 FROM turniej_mecze WHERE turniej_id = v_turniej AND status <> 'zaplanowany') THEN
    RAISE EXCEPTION 'Turniej już się toczy (są rozpoczęte mecze). Skrypt niczego nie zmieni.';
  END IF;
  IF (SELECT count(*) FROM jsonb_object_keys(v_losowanie)) NOT IN (0, 20) THEN
    RAISE EXCEPTION 'Losowanie ma % miejsc, a powinno mieć 20 (A1-D5) albo 0.',
      (SELECT count(*) FROM jsonb_object_keys(v_losowanie));
  END IF;

  v_opis :=
    E'Jubileuszowy X Turniej Futsalu o Puchar Super Liga Rzeszów, kategoria OPEN. '
    'Organizator: SuperLiga6 Rzeszów.\n\n'
    '• 20 drużyn, 4 grupy po 5 zespołów, każdy z każdym\n'
    '• Mecze 1 x 12 minut, minimum 48 minut gry dla każdej drużyny\n'
    '• Puchary i medale za miejsca 1-3, puchar za 4. miejsce\n'
    '• Statuetki dla najlepszego zawodnika, strzelca i bramkarza\n'
    '• 4 vouchery Football Trip o łącznej wartości 2000 zł\n'
    '• Voucher na paintball od InterSkills dla każdej drużyny\n'
    '• Ciepły posiłek i woda dla zawodników\n'
    '• Planowana transmisja wideo na żywo i fotorelacja\n\n'
    'Harmonogram:\n'
    '• Grupa A: 8:30-10:45\n'
    '• Grupa B: 11:00-13:15\n'
    '• Grupa C: 13:30-15:45\n'
    '• Grupa D: 16:00-18:15\n'
    '• Ćwierćfinały: 18:30-19:30 (1A z 2B, 1B z 2A, 1C z 2D, 1D z 2C)\n'
    '• Półfinały: 19:50 i 20:10\n'
    '• Mecz o 3. miejsce: 20:30, finał: 20:50\n'
    '• Dekoracja: 21:02-21:15\n\n'
    'Listę zgłoszeniową i podpisany regulamin oddajecie organizatorowi 15 minut przed pierwszym meczem.\n\n'
    'W ramach Sportowej Soboty odbędzie się również II Turniej Steel Darta (komplet 40 zawodników).\n\n'
    'Patronat honorowy: Starosta Rzeszowski. Partner medialny: TVP3 Rzeszów.\n\n'
    'Kontakt: Daniel Moskal, 503 954 173.';

  v_regulamin :=
    E'REGULAMIN X TURNIEJU FUTSALU O PUCHAR SuperLiga6 Rzeszów, 09.01.2027\n\n'
    'ORGANIZATOR: SuperLiga reprezentowana przez koordynatora SuperLiga6 Rzeszów.\n\n'
    'CEL TURNIEJU: propagowanie zdrowego trybu życia, popularyzacja piłki nożnej jako formy aktywnego spędzania czasu wolnego, promocja piłki nożnej wśród mieszkańców, rywalizacja w myśl zasady fair play.\n\n'
    'TERMIN I MIEJSCE: hala gimnazjum w Tyczynie, ul. Grunwaldzka 31. Sobota 09.01.2027, 8:30-21:00.\n\n'
    'REGULAMIN\n'
    '1. Drużyny rozgrywają mecze w grupach pięciozespołowych 1 x 12 minut (ostatnia minuta zatrzymywana przy remisie lub różnicy 1 bramki), każdy z każdym. O wyższym miejscu w grupie decydują w kolejności: liczba punktów, bezpośredni mecz(e), bilans bramkowy, większa liczba strzelonych bramek, klasyfikacja fair play, losowanie przez podrzucenie monety przez sędziego. W fazie pucharowej przy remisie seria 3 rzutów karnych (po tej serii przy remisie do nagłej śmierci).\n'
    '2. Każdy zespół musi mieć jednolite stroje sportowe (koszulki) z numerem. Każdy zawodnik musi posiadać ochraniacze na golenie (sugerowane).\n'
    '3. Zawodnik w trakcie turnieju może reprezentować barwy tylko jednego zespołu.\n'
    '4. Do turnieju drużyna może zgłosić maksymalnie 12 zawodników (w tym trener, menedżer, kierownik).\n'
    '5. Listę zgłoszeniową i podpisany regulamin (na jednym podpisuje się każdy zawodnik) należy dostarczyć organizatorowi w dniu turnieju (15 minut przed 1. meczem).\n'
    '6. W turnieju mogą brać udział zawodnicy zrzeszeni w klubach piłkarskich III ligi i niższych klas w sezonie 2025/2026 oraz zawodnicy max. II ligi futsalu.\n'
    '7. Przed rozpoczęciem 1. meczu kapitanowie lub kierownicy drużyn zobowiązani są do czytelnego wypełnienia protokołu oraz stwierdzenia własnoręcznym podpisem prawdziwości danych.\n'
    '8. Kapitan lub kierownik może zwrócić się do sędziego o sprawdzenie tożsamości zawodników drużyny przeciwnej. Powyższa decyzja musi być zgłoszona sędziemu przed rozpoczęciem lub bezpośrednio po meczu.\n'
    '9. Zespoły grają w składach 5-osobowych (4 graczy w polu + bramkarz).\n'
    '10. Minimalna liczba zawodników, jaka może być dopuszczona do meczu, to 2 osoby; w przypadku braku minimalnej liczby zawodników sędzia odgwizduje walkowera.\n'
    '11. Zespół może dokonać nieograniczonej liczby zmian w trakcie każdego meczu, zmiany są lotne.\n'
    '12. Zmiany odbywają się w wyznaczonej strefie bezpośrednio przed ławką rezerwowych danej drużyny.\n'
    '13. Zmiana zawodników następuje zarówno, kiedy piłka jest w grze, jak i poza grą, z zachowaniem następujących warunków: zawodnik opuszczający boisko musi przekroczyć linię boczną w obrębie strefy zmian; zawodnik wchodzący na boisko musi uczynić to również w obrębie strefy zmian, ale nie wcześniej niż zawodnik schodzący; jeżeli zmiana zostanie przeprowadzona nieprawidłowo, to gra winna być przerwana, zawodnik wchodzący zostaje w pierwszej kolejności upomniany słownie, bez przerywania gry, a w przypadku powtórzenia się w drużynie takiej sytuacji zawodnik tej drużyny zostaje napomniany żółtą kartką (2 minuty kary), grę wznawia się rzutem wolnym pośrednim przyznawanym drużynie przeciwnej z miejsca, gdzie była piłka w chwili przerwania gry.\n'
    '14. Przepis o spalonym nie obowiązuje.\n'
    '15. W przypadku przekroczenia przez piłkę linii bramkowej w momencie, gdy sygnał syreny kończącej mecz już się zakończył, bramka nie zostaje uznana (nawet jeżeli strzał został oddany przed jej sygnałem).\n'
    '16. Bramkarz wprowadza piłkę do gry tylko poprzez wyrzut ręką, bez możliwości zdobycia bezpośrednio bramki. Bramkarz nie może ponownie zagrać piłki, zanim nie zostanie ona dotknięta przez innego zawodnika (tj. łapie piłkę w ręce, kładzie na ziemi i zagrywa nogą). Za przekroczenie tego przepisu sędzia dyktuje rzut wolny pośredni z linii pola karnego.\n'
    '17. Czas na wznowienie gry przez bramkarza wynosi 4 sekundy. Po przekroczeniu tego czasu sędzia dyktuje rzut wolny pośredni z linii pola karnego.\n'
    '18. W sytuacji, gdy żółtą kartką ukarany zostanie bramkarz, karę czasową może za niego odbyć inny zawodnik z pola. Jeżeli otrzyma czerwoną kartkę, schodzi z boiska, a w bramce zastępuje go drugi bramkarz lub zawodnik z pola.\n'
    '19. Drużyna w trakcie meczu może wycofać bramkarza. Zawodnik wchodzący musi posiadać inny kolor koszulki i obowiązują go te same przepisy co schodzącego bramkarza (w przypadku braku odpowiedniego stroju sędzia nie zezwala na zamianę).\n'
    '20. Rzut z autu wykonuje się nogą z linii bocznej boiska (wykonanie z boiska skutkuje rzutem z autu dla drużyny przeciwnej).\n'
    '21. Na wykonanie rzutu z autu i rzutu rożnego zawodnik ma 4 sekundy. Jeśli czas zostanie przekroczony w przypadku wykonywania rzutu rożnego, drużynie przeciwnej przyznany zostaje rzut od bramki. Jeżeli rzut z autu nie zostanie wykonany w ciągu 4 sekund, zostaje on powtórzony przez zawodnika drużyny przeciwnej.\n'
    '22. Z rzutu z autu nie można bezpośrednio zdobyć bramki.\n'
    '24. Rzuty wolne bezpośrednie (nie dotyczy rzutu karnego) są kumulowane: za popełnione 4. przewinienie w meczu wykonywany jest rzut karny przedłużony z 10 metrów (czarny punkt na parkiecie). Za każdy następny rzut wolny bezpośredni w danym meczu zamiast rzutu wolnego dyktowany jest rzut karny przedłużony.\n'
    '25. Zawodnik wykonujący rzut karny przedłużony musi być właściwie zidentyfikowany; pomiędzy piłką a bramką nie może się znajdować żaden zawodnik, za wyjątkiem bramkarza drużyny broniącej.\n'
    '26. W momencie przyznania przedłużonego rzutu karnego czas nie zostaje zatrzymywany.\n'
    '27. Przy rzucie wolnym, rzucie rożnym i rzucie z autu odległość zawodnika broniącego od piłki wynosi 5 m.\n'
    '28. Jeżeli w momencie wykonywania rzutu wolnego, rożnego i rzutu z autu zawodnik drużyny przeciwnej znajduje się bliżej piłki niż wymagana odległość, sędzia w pierwszej kolejności ostrzega go słownie oraz nakazuje powtórzenie stałego fragmentu gry. Przy kolejnej takiej próbie napomina go żółtą kartką i nakazuje powtórzenie rzutu z autu.\n'
    '29. Do sędziów zawodów zwraca się tylko kapitan zespołu w sprawach wymagających wyjaśnienia.\n'
    '30. Jeżeli piłka uderzy w sufit, grę wznawia się rzutem z autu przyznanym drużynie przeciwnej.\n'
    '31. Rzut z autu wykonywany jest najbliżej miejsca, gdzie piłka uderzyła w sufit.\n'
    '32. Zawody należy zweryfikować jako walkower (3-0) w przypadku: drużyny, która nie stawi się do zawodów w czasie 5 minut od ustalonej godziny spotkania; drużyny, w której wystąpi nieuprawniony zawodnik; drużyny, która przed zakończeniem meczu zejdzie z boiska; drużyny, której liczba graczy będzie mniejsza niż 2.\n'
    '33. W przypadku uzyskania korzystniejszego wyniku niż walkower utrzymuje się liczbę bramek strzelonych przez zespół zwycięski, natomiast anuluje się bramki strzelone przez drużynę, która przegrywa walkowerem.\n'
    '34. Rzut karny wykonuje się z odległości 6 m.\n'
    '35. Każdy mecz trwa 12 minut bez zmiany połów (ostatnia minuta przy remisie lub przewadze 1 bramki zatrzymywana).\n'
    '37. Czas zatrzymywany w trakcie meczu będzie tylko w następujących momentach: w wyniku kontuzji jednego z zawodników i zarządzeniu przez sędziego; w przypadkach losowych na wyraźną sugestię sędziego.\n'
    '38. Za zwycięstwo zespół otrzymuje 3 pkt, za remis 1 pkt, za przegraną 0 pkt.\n'
    '39. Sędzia może ukarać zawodnika żółtą (2 minuty kary) lub czerwoną kartką, również będącą konsekwencją drugiej żółtej kartki (4 minuty kary). Zawodnik wykluczony musi opuścić strefę techniczną.\n'
    '40. Zawodnik ukarany czerwoną kartką, będącą również konsekwencją drugiej żółtej, jest całkowicie wykluczony z gry w danym spotkaniu oraz zostaje odsunięty od gry w kolejnym meczu.\n'
    '41. Drużyna grająca w osłabieniu, mająca na boisku mniejszą liczbę graczy niż przeciwnik, może zostać uzupełniona o jednego zawodnika po stracie bramki (nie dotyczy czerwonej kartki).\n'
    '42. Za niesportowe zachowanie, np. obraźliwe gesty i słowa, zawodnik może zostać ukarany 2-minutową karą odsunięcia od gry (żółta kartka) bądź całkowicie wykluczony z gry (czerwona kartka). Taka kara może być udzielona również zawodnikowi odbywającemu karę czasową oraz zawodnikowi rezerwowemu. Dodatkowo osoba towarzysząca drużynie może zostać usunięta na trybuny.\n'
    '43. Jeżeli drużyny mają po równej liczbie zawodników i pada bramka, nie uzupełniają składu.\n'
    '44. Jeżeli drużyna grająca w osłabieniu strzeli bramkę, nie uzupełnia składu przed upływem 2 lub 4 minut od chwili wykluczenia zawodnika.\n'
    '45. Podczas meczu nadrzędną zasadą jest zasada fair play i wszyscy uczestnicy zawodów są zobowiązani do postępowania zgodnie z jej duchem.\n\n'
    'ZGŁOSZENIA: do 19.12.2026.\n\n'
    'NAGRODY: puchary i medale za zajęcie miejsc I, II, III; za IV miejsce puchar. Statuetki dla najlepszego zawodnika, strzelca i bramkarza oraz nagrody rzeczowe.\n\n'
    'POSTANOWIENIA KOŃCOWE\n'
    '• Zawodnicy biorą udział w rozgrywkach na własną odpowiedzialność. Superliga6.pl nie ponosi odpowiedzialności za ewentualne wypadki powstałe w trakcie rozgrywek.\n'
    '• Organizator zapewnia opiekę medyczną.\n'
    '• Wszystkich uczestników obowiązuje przestrzeganie regulaminu hali sportowej.\n'
    '• Za niesportowe zachowanie zawodników oraz osób towarzyszących odpowiada cała drużyna. Organizator zastrzega sobie prawo do wykluczenia danej drużyny z rozgrywek bez zwrotu kwoty wpisowego.\n'
    '• Sprawy sporne wynikłe w trakcie rozgrywek ostatecznie rozstrzyga przedstawiciel organizatora.\n'
    '• Wyniki, informacje, zdjęcia, wideo: www.rzeszow.superliga6.pl oraz www.facebook.com/Superli6a.\n\n'
    'Kapitanowie zespołów zobowiązują się do zapoznania zawodników oraz sztabów z postanowieniami regulaminu. Wszyscy uczestnicy przystępujący do turnieju potwierdzają zapoznanie się z powyższymi zasadami i zobowiązują się do ich przestrzegania.\n\n'
    'Kontakt do organizatora: Daniel Moskal, tel. 503 954 173.';

  -- ── Turniej: aktualizacja w miejscu albo założenie ───────────────────────
  IF EXISTS (SELECT 1 FROM turnieje WHERE id = v_turniej) THEN
    UPDATE turnieje SET
      organizator_id = v_org, nazwa = 'Jubileuszowy X Turniej Futsalu o Puchar Super Liga Rzeszów',
      sport = 'piłka nożna', format = 'grupy_puchar', status = v_status, widocznosc = v_widocznosc,
      miejsce_nazwa = 'Hala Sportowa w Tyczynie', miejsce_adres = 'ul. Grunwaldzka 31, Tyczyn', miasto = 'Tyczyn',
      data_startu = v_data, godzina_startu = '08:30',
      max_druzyn = 20, min_zawodnikow = 5, max_zawodnikow = 12, graczy_w_polu = 5,
      liczba_grup = 4, awansuje_z_grupy = 2, mecz_o_3_miejsce = true,
      czas_meczu_min = v_czas_meczu, przerwa_min = v_przerwa,
      punkty_za_wygrana = 3, punkty_za_remis = 1, karne_przy_remisie = true,
      wpisowe_grosz = 0, wpisowe_bez_kwoty = true, wymaga_akceptacji = true, tryb_meczow = 'reczny',
      opis = v_opis, regulamin = v_regulamin
    WHERE id = v_turniej;
  ELSE
    INSERT INTO turnieje (
      id, organizator_id, nazwa, sport, format, status, widocznosc,
      miejsce_nazwa, miejsce_adres, miasto, data_startu, godzina_startu,
      max_druzyn, min_zawodnikow, max_zawodnikow, graczy_w_polu,
      liczba_grup, awansuje_z_grupy, mecz_o_3_miejsce, czas_meczu_min, przerwa_min,
      punkty_za_wygrana, punkty_za_remis, karne_przy_remisie,
      wpisowe_grosz, wpisowe_bez_kwoty, wymaga_akceptacji, tryb_meczow, opis, regulamin
    ) VALUES (
      v_turniej, v_org, 'Jubileuszowy X Turniej Futsalu o Puchar Super Liga Rzeszów',
      'piłka nożna', 'grupy_puchar', v_status, v_widocznosc,
      'Hala Sportowa w Tyczynie', 'ul. Grunwaldzka 31, Tyczyn', 'Tyczyn', v_data, '08:30',
      20, 5, 12, 5,
      4, 2, true, v_czas_meczu, v_przerwa,
      3, 1, true,
      0, true, true, 'reczny', v_opis, v_regulamin
    );
  END IF;

  -- ── Drużyny: dopisane tylko te, których jeszcze nie ma (po nazwie) ───────
  FOR r IN SELECT nazwa FROM (VALUES
    ('Rycerze Pereza'), ('Lekko Chyceni'), ('KS Beerlovers'),
    ('21 Brygada Strzelców Podhalańskich'), ('HKS Grom Handzlówka'), ('MTU'),
    ('Galeria Mebli Alfa'), ('Jedność Niechobrz'), ('FC Sandukorba'),
    ('Mazi Team'), ('Serwis Kop'), ('Bimber Boys'), ('Secret Club'),
    ('Elsort San Kłyżów'), ('Emeryci'), ('PKP Rzeźnicy'), ('Projekt Wiśnia'),
    ('MPR'), ('FC Po Nalewce')
  ) AS t(nazwa)
  UNION ALL
  -- Nazwa z losowania spoza listy: 20. drużyna („ostatnie wolne miejsce”).
  SELECT value FROM jsonb_each_text(v_losowanie)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM turniej_druzyny
                    WHERE turniej_id = v_turniej AND lower(nazwa) = lower(r.nazwa)) THEN
      i := (SELECT coalesce(max(rozstawienie), 0) FROM turniej_druzyny WHERE turniej_id = v_turniej) + 1;
      INSERT INTO turniej_druzyny (turniej_id, nazwa, status, rozstawienie, dodana_recznie, regulamin_zaakceptowany_at)
      VALUES (v_turniej, r.nazwa, 'przyjeta', i, true, now());
      v_nowe := v_nowe || r.nazwa;
    END IF;
  END LOOP;

  -- ── Bez losowania: koniec, grupy i mecze zostają, jak są ─────────────────
  IF v_losowanie = '{}'::jsonb THEN
    RAISE NOTICE 'Gotowe: turniej %, regulamin i drużyny. Losowania jeszcze nie ma, więc bez meczów.', v_turniej;
    RETURN;
  END IF;

  IF cardinality(v_nowe) > 1 THEN
    RAISE EXCEPTION 'Losowanie dopisałoby % nowe drużyny (%), a wolne było jedno miejsce. Sprawdź pisownię nazw.',
      cardinality(v_nowe), array_to_string(v_nowe, ', ');
  END IF;
  IF EXISTS (
    SELECT 1 FROM (VALUES ('A'),('B'),('C'),('D')) g(n), generate_series(1, 5) s
     WHERE NOT v_losowanie ? (g.n || s)
  ) THEN
    RAISE EXCEPTION 'Losowanie musi mieć klucze A1-A5, B1-B5, C1-C5, D1-D5.';
  END IF;
  IF (SELECT count(DISTINCT lower(value)) FROM jsonb_each_text(v_losowanie)) <> 20 THEN
    RAISE EXCEPTION 'Ta sama drużyna stoi w losowaniu na dwóch miejscach.';
  END IF;

  -- ── Grupy i terminarz od nowa ────────────────────────────────────────────
  DELETE FROM turniej_mecze WHERE turniej_id = v_turniej;
  UPDATE turniej_druzyny SET grupa_id = NULL WHERE turniej_id = v_turniej;
  DELETE FROM turniej_grupy WHERE turniej_id = v_turniej;

  SELECT id INTO v_arena FROM turniej_areny WHERE turniej_id = v_turniej ORDER BY kolejnosc LIMIT 1;
  IF v_arena IS NULL THEN
    INSERT INTO turniej_areny (turniej_id, nazwa, kolejnosc) VALUES (v_turniej, 'Boisko 1', 1) RETURNING id INTO v_arena;
  END IF;

  FOR r IN SELECT * FROM (VALUES ('A'), ('B'), ('C'), ('D')) AS t(nazwa)
  LOOP
    INSERT INTO turniej_grupy (turniej_id, nazwa) VALUES (v_turniej, r.nazwa) RETURNING id INTO v_id;
    v_g := v_g || jsonb_build_object(r.nazwa, v_id);
  END LOOP;

  FOR r IN SELECT key AS miejsce, value AS nazwa FROM jsonb_each_text(v_losowanie)
  LOOP
    UPDATE turniej_druzyny
       SET grupa_id = (v_g ->> left(r.miejsce, 1))::uuid,
           rozstawienie = substr(r.miejsce, 2)::int,
           status = 'przyjeta'
     WHERE turniej_id = v_turniej AND lower(nazwa) = lower(r.nazwa)
    RETURNING id INTO v_id;
    v_d := v_d || jsonb_build_object(r.miejsce, v_id);
  END LOOP;

  -- Faza grupowa: numer, godzina, gospodarz, gość (harmonogram organizatora).
  FOR r IN
    SELECT g.n * 10 + m.nr - 10 AS numer,
           (time '08:30' + ((g.n - 1) * 10 + m.nr - 1) * interval '15 minutes') AS godz,
           g.nazwa AS grupa, g.nazwa || m.a AS a, g.nazwa || m.b AS b
      FROM (VALUES (1, 'A'), (2, 'B'), (3, 'C'), (4, 'D')) AS g(n, nazwa)
     CROSS JOIN (VALUES
       (1, 1, 2), (2, 3, 4), (3, 1, 5), (4, 2, 3), (5, 4, 5),
       (6, 1, 3), (7, 2, 4), (8, 3, 5), (9, 1, 4), (10, 2, 5)
     ) AS m(nr, a, b)
     ORDER BY 1
  LOOP
    INSERT INTO turniej_mecze (
      turniej_id, numer, faza, grupa_id, druzyna_a_id, druzyna_b_id, arena_id, zaplanowany_at
    ) VALUES (
      v_turniej, r.numer, 'grupa', (v_g ->> r.grupa)::uuid,
      (v_d ->> r.a)::uuid, (v_d ->> r.b)::uuid, v_arena,
      (v_data + r.godz) AT TIME ZONE 'Europe/Warsaw'
    );
  END LOOP;

  -- Ćwierćfinały: miejsca z grup.
  FOR r IN SELECT * FROM (VALUES
    (41, '18:30', 1, 'A', 1, 'B', 2),
    (42, '18:50', 2, 'B', 1, 'A', 2),
    (43, '19:10', 3, 'C', 1, 'D', 2),
    (44, '19:30', 4, 'D', 1, 'C', 2)
  ) AS t(numer, godz, poz, ga, ma, gb, mb)
  LOOP
    INSERT INTO turniej_mecze (
      turniej_id, numer, faza, pozycja_w_drabince, arena_id, zaplanowany_at, czas_gry_min,
      zrodlo_a_grupa_id, zrodlo_a_miejsce, zrodlo_b_grupa_id, zrodlo_b_miejsce
    ) VALUES (
      v_turniej, r.numer, 'cwierc', r.poz, v_arena,
      (v_data + r.godz::time) AT TIME ZONE 'Europe/Warsaw', v_czas_meczu,
      (v_g ->> r.ga)::uuid, r.ma, (v_g ->> r.gb)::uuid, r.mb
    ) RETURNING id INTO v_id;
    v_m := v_m || jsonb_build_object(r.numer::text, v_id);
  END LOOP;

  -- Półfinały, mecz o 3. miejsce, finał: z wyników meczów wcześniej.
  FOR r IN SELECT * FROM (VALUES
    (45, '19:50', 'polfinal',    1, 41, 'zwyciezca', 42, 'zwyciezca'),
    (46, '20:10', 'polfinal',    2, 43, 'zwyciezca', 44, 'zwyciezca'),
    (47, '20:30', 'o_3_miejsce', 1, 45, 'przegrany', 46, 'przegrany'),
    (48, '20:50', 'final',       1, 45, 'zwyciezca', 46, 'zwyciezca')
  ) AS t(numer, godz, faza, poz, za, ta, zb, tb)
  LOOP
    INSERT INTO turniej_mecze (
      turniej_id, numer, faza, pozycja_w_drabince, arena_id, zaplanowany_at, czas_gry_min,
      zrodlo_a_mecz_id, zrodlo_a_typ, zrodlo_b_mecz_id, zrodlo_b_typ
    ) VALUES (
      v_turniej, r.numer, r.faza, r.poz, v_arena,
      (v_data + r.godz::time) AT TIME ZONE 'Europe/Warsaw', v_czas_meczu,
      (v_m ->> r.za::text)::uuid, r.ta, (v_m ->> r.zb::text)::uuid, r.tb
    ) RETURNING id INTO v_id;
    v_m := v_m || jsonb_build_object(r.numer::text, v_id);
  END LOOP;

  -- ── Kontrola ─────────────────────────────────────────────────────────────
  IF (SELECT count(*) FROM turniej_mecze WHERE turniej_id = v_turniej) <> 48 THEN
    RAISE EXCEPTION 'Oczekiwano 48 meczów.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM turniej_druzyny d
     WHERE d.turniej_id = v_turniej AND d.grupa_id IS NOT NULL
       AND (SELECT count(*) FROM turniej_mecze x
             WHERE x.grupa_id = d.grupa_id AND (x.druzyna_a_id = d.id OR x.druzyna_b_id = d.id)) <> 4
  ) OR (SELECT count(*) FROM turniej_druzyny WHERE turniej_id = v_turniej AND grupa_id IS NOT NULL) <> 20 THEN
    RAISE EXCEPTION 'Któraś drużyna nie ma 4 meczów w grupie.';
  END IF;
  IF (SELECT count(DISTINCT zaplanowany_at) FROM turniej_mecze WHERE turniej_id = v_turniej) <> 48 THEN
    RAISE EXCEPTION 'Dwa mecze o tej samej godzinie.';
  END IF;
  IF EXISTS (SELECT 1 FROM turniej_druzyny WHERE turniej_id = v_turniej AND grupa_id IS NULL AND status = 'przyjeta') THEN
    RAISE NOTICE 'Uwaga: przyjęte drużyny poza losowaniem: %',
      (SELECT string_agg(nazwa, ', ') FROM turniej_druzyny WHERE turniej_id = v_turniej AND grupa_id IS NULL AND status = 'przyjeta');
  END IF;

  RAISE NOTICE 'Gotowe: turniej %, 20 drużyn w 4 grupach, 48 meczów.', v_turniej;
END $$;

-- Lista kontrolna po uruchomieniu:
SELECT m.numer AS nr,
       to_char(m.zaplanowany_at AT TIME ZONE 'Europe/Warsaw', 'HH24:MI') AS godz,
       coalesce('Grupa ' || g.nazwa, m.faza) AS etap,
       coalesce(a.nazwa, '?') || ' – ' || coalesce(b.nazwa, '?') AS mecz
  FROM turniej_mecze m
  LEFT JOIN turniej_grupy g ON g.id = m.grupa_id
  LEFT JOIN turniej_druzyny a ON a.id = m.druzyna_a_id
  LEFT JOIN turniej_druzyny b ON b.id = m.druzyna_b_id
 WHERE m.turniej_id = md5('bojo-turniej-futsal-super-liga-rzeszow-tyczyn-2027-01-09')::uuid
 ORDER BY m.numer;
