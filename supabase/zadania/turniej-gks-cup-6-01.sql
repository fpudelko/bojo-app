-- ============================================================================
-- JEDNORAZOWE ZADANIE: turniej „GKS Cup, Turniej Trzech Króli” (6.01.2027)
-- ============================================================================
--
-- II edycja GKS Cup, organizuje GKS Granica Bezledy (Dominik Ciesielski),
-- hala sportowa w Bezledach, 6 stycznia 2027. Turniej charytatywny: zbiórka
-- na Stowarzyszenie BarKot (pomoc kotom). Prowadzimy go w Bojo, tak jak
-- „Gramy dla Marysi” w Luboniu.
--
-- CO ROBI:
--   • zakłada turniej na koncie franekks@gmail.com (Bojo przygotowuje, potem
--     oddajemy organizację klubowi: Ustawienia → Ludzie przy turnieju →
--     dodaj Dominika e-mailem jako współorganizatora (178) → „Przekaż
--     organizację” (183); do tego czasu Dominik widzi wszystko jako
--     współorganizator),
--   • status „zapisy”, publiczny: na liście turniejów, pozostałe 3 drużyny
--     mogą się zgłosić same z linku (z akceptacją organizatora),
--   • wpisuje 7 drużyn już zapisanych, tak jak „Dodaj drużynę” w panelu
--     (przyjęte, bez składu i bez kapitana: kapitanowie przejmują drużyny
--     przez „Linki dla kapitanów”, 181).
--
-- CZEGO NIE ROBI: terminarza (powstaje w panelu, gdy będzie komplet 10 drużyn
-- i podział na grupy), okładki, sponsorów i zdjęć (upload w panelu, R2).
-- Nikt nie dostaje powiadomienia: drużyny nie mają jeszcze nikogo z kontem.
--
-- DO POTWIERDZENIA Z DOMINIKIEM (zmiana w panelu, nie w tym pliku):
--   godzina startu, czas meczu, ilu w polu, wpisowe, link do zbiórki BarKot
--   (pod kodem QR na ekranie na halę). Wartości niżej to założenia.
--
-- RĘCZNIE w Supabase (PRODUKCJA) → SQL Editor: część A (podgląd), potem B.
-- Część B drugi raz NIE założy duplikatu: zatrzyma się na istniejącym turnieju.
-- ============================================================================


-- ============================================================================
-- CZĘŚĆ A: PODGLĄD. Niczego nie zmienia.
-- ============================================================================

-- 1) Konto organizatora (ma wyjść 1 wiersz).
SELECT id, email FROM auth.users WHERE email = 'franekks@gmail.com';

-- 2) Czy turniej już istnieje (ma wyjść 0 wierszy).
SELECT id, nazwa, status FROM turnieje
 WHERE data_startu = DATE '2027-01-06' AND nazwa ILIKE '%GKS Cup%';

-- 3) Czy hala jest w katalogu obiektów (jeśli 1 wiersz, część B ją podepnie
--    i turniej dostanie pinezkę na mapie; jeśli 0, zostaje sama nazwa).
SELECT id, name, address, city, lat, lng FROM fields
 WHERE name ILIKE '%bezled%' OR address ILIKE '%bezled%' OR city ILIKE 'bezled%';


-- ============================================================================
-- CZĘŚĆ B: ZAPIS.
-- ============================================================================

DO $$
DECLARE
  v_org   uuid;
  v_field fields%ROWTYPE;
  v_ile   int;
  v_t     uuid;
  v_nazwa text;
BEGIN
  SELECT id INTO v_org FROM auth.users WHERE email = 'franekks@gmail.com';
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Brak konta franekks@gmail.com w auth.users.';
  END IF;

  IF EXISTS (SELECT 1 FROM turnieje
              WHERE data_startu = DATE '2027-01-06' AND nazwa ILIKE '%GKS Cup%') THEN
    RAISE EXCEPTION 'Turniej GKS Cup na 6.01.2027 już istnieje. Zmiany rób w panelu turnieju.';
  END IF;

  -- Hala z katalogu tylko wtedy, gdy trafienie jest jednoznaczne.
  SELECT count(*) INTO v_ile FROM fields
   WHERE name ILIKE '%bezled%' OR address ILIKE '%bezled%' OR city ILIKE 'bezled%';
  IF v_ile = 1 THEN
    SELECT * INTO v_field FROM fields
     WHERE name ILIKE '%bezled%' OR address ILIKE '%bezled%' OR city ILIKE 'bezled%';
  END IF;

  INSERT INTO turnieje (
    organizator_id, nazwa, sport, format, status, widocznosc,
    field_id, miejsce_nazwa, miejsce_adres, lat, lng, miasto,
    data_startu, godzina_startu,
    max_druzyn, min_zawodnikow, max_zawodnikow, graczy_w_polu,
    liczba_grup, awansuje_z_grupy, mecz_o_3_miejsce,
    czas_meczu_min, przerwa_min, karne_przy_remisie,
    wpisowe_grosz, wymaga_akceptacji,
    ekran_komunikat, opis
  ) VALUES (
    v_org,
    'GKS Cup: Turniej Trzech Króli',
    'piłka nożna',
    'grupy_puchar',              -- 2 grupy po 5, z każdej 2 do półfinałów
    'zapisy',
    'publiczny',
    v_field.id,
    'Hala sportowa w Bezledach',
    v_field.address,
    v_field.lat,
    v_field.lng,
    'Bezledy',
    DATE '2027-01-06',
    TIME '09:00',                -- ZAŁOŻENIE, potwierdzić z Dominikiem
    10,                          -- 7 zapisanych + 3 w drodze
    5, 12, 5,                    -- ZAŁOŻENIE: hala, 4 + bramkarz
    2, 2, true,                  -- 2 grupy, awans 2, mecz o 3. miejsce
    12, 2, true,                 -- ZAŁOŻENIE: mecz 12 min, zmiana 2 min
    0,                           -- ZAŁOŻENIE: bez wpisowego w Bojo
    true,                        -- nowe drużyny z linku czekają na akceptację
    'Gramy dla kotów! Podczas turnieju zbieramy środki dla Stowarzyszenia BarKot. Razem możemy więcej!',
    $opis$II edycja GKS Cup, Turniej Trzech Króli. Zarząd GKS Granica Bezledy serdecznie zaprasza!

📅 6 stycznia 2027 (święto Trzech Króli)
📍 Hala sportowa w Bezledach

Trzech Króli, jeden puchar i tylko jeden zwycięzca. Gramy w dwóch grupach, najlepsze drużyny awansują do półfinałów, na koniec mecz o 3. miejsce i finał.

GRAMY DLA KOTÓW 🐾
To turniej charytatywny: podczas wydarzenia zbieramy środki dla Stowarzyszenia BarKot, które pomaga potrzebującym kotom. Będą licytacje charytatywne, a karmę i akcesoria dla kotów można przynieść na halę.

Szukamy sponsorów i partnerów: sponsorów finansowych, firm, które przekażą vouchery i nagrody, przedmiotów na licytacje oraz darczyńców karmy i akcesoriów dla kotów. W zamian promujemy firmy w mediach społecznościowych GKS Granica Bezledy i podczas wydarzenia. Kontakt: wiadomość prywatna na profilu GKS Granica Bezledy na Facebooku.

W programie: granie na maxa, dobra atmosfera, królewska rywalizacja, puchary i nagrody, a po turnieju regeneracja we własnym gronie.

Terminarz, wyniki na żywo, tabele grup i drabinka pojawią się tutaj. Kapitanie, zapisz swoją drużynę i dodaj skład, żeby zawodnicy widzieli swoje mecze i gole.

Gramy dla kotów, razem możemy więcej!$opis$
  ) RETURNING id INTO v_t;

  -- Drużyny już zapisane (lista od Dominika, 2026-12-01). Kolejność =
  -- rozstawienie, do zmiany przy losowaniu grup.
  INSERT INTO turniej_druzyny (turniej_id, nazwa, status, dodana_recznie, rozstawienie)
  SELECT v_t, d.nazwa, 'przyjeta', true, d.n
    FROM unnest(ARRAY[
      'Granica Bezledy',
      'Tęcza Biskupiec Old Boys',
      'Orlęta II Reszel',
      'Szansa Reszel',
      'Jurand Barciany',
      'Reduta Bisztynek',
      'Krympuchy'
    ]) WITH ORDINALITY AS d(nazwa, n);

  SELECT a.slug INTO v_nazwa FROM adresy_z_nazwa a WHERE a.turniej_id = v_t;
  RAISE NOTICE 'Turniej % (adres: %), hala z katalogu: %',
    v_t, coalesce(v_nazwa, 'brak'), CASE WHEN v_field.id IS NULL THEN 'nie' ELSE v_field.name END;
END $$;


-- Kontrola i adresy do rozesłania.
SELECT t.id, t.nazwa, t.status, t.widocznosc, t.godzina_startu, t.field_id IS NOT NULL AS hala_z_katalogu,
       (SELECT count(*) FROM turniej_druzyny d WHERE d.turniej_id = t.id) AS druzyn,
       'https://bojo.pl/turnieje/' || coalesce(a.slug, t.id::text) AS strona,
       'https://bojo.pl/turnieje/' || t.id || '/panel'             AS panel,
       'https://bojo.pl/turnieje/' || t.id || '/ekran'             AS ekran_na_hale
  FROM turnieje t
  LEFT JOIN adresy_z_nazwa a ON a.turniej_id = t.id
 WHERE t.data_startu = DATE '2027-01-06' AND t.nazwa ILIKE '%GKS Cup%';
