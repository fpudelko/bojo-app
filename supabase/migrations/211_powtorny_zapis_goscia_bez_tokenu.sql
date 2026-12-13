-- 211 — powtórzony zapis gościa nie oddaje cudzego tokenu
--
-- DLACZEGO. `dolacz_do_meczu_jako_goscie()` od `085` przy adresie, który już
-- jest na liście meczu, zwracała ISTNIEJĄCY `claim_token` tego wpisu. Miało to
-- chronić przed duplikatem przy podwójnym dotknięciu „Zapisz się”, ale token
-- jest sekretem na okaziciela (`127`, `128`): kto go ma, ten wypisuje gościa
-- albo przejmuje jego wpis na własne konto. Do zdobycia cudzego tokenu
-- wystarczały więc link do meczu i e-mail kolegi z grupowego czatu, a front
-- zapamiętywał token na urządzeniu i od razu pokazywał „Mój zapis”.
-- Zgłoszone w przeglądzie z 12.12.2026 (A4.13, docs/audyt-lovable-2026-12.md, S1).
--
-- Ta sama odpowiedź mówiła też (`has_account`), czy podany adres ma konto
-- w Bojo, i to bez zakładania żadnego wpisu (S2).
--
-- CO ROBI. Ciało z `198` (ostatnia definicja), zmienione tylko w gałęziach
-- „adres już jest na liście”:
--   • token nie wraca; zamiast niego właściciel adresu dostaje mail „zapis”
--     z linkiem do swojego wpisu (ten sam co po pierwszym zapisie, więc bez
--     zmian w funkcji brzegowej `powiadom-goscia`). Kto zgubił link na nowym
--     telefonie, odzyskuje go ze skrzynki, czyli tam, gdzie dowodem jest
--     dostęp do adresu, a nie jego znajomość;
--   • `has_account` w tych gałęziach jest zawsze `false`.
-- Podwójne dotknięcie dalej nie tworzy duplikatu: drugie wywołanie trafia
-- w tę samą gałąź i niczego nie wstawia.
--
-- CZEGO NIE ZMIENIA (świadomie):
--   • `already_joined = true` nadal mówi, że adres jest na liście TEGO meczu.
--     Bez tego nie da się uczciwie odpowiedzieć osobie, która zapisuje się
--     drugi raz, a skład meczu (imiona) jest i tak publiczny.
--   • `has_account` przy ŚWIEŻYM wpisie zostaje: steruje oknem po zapisie
--     (logowanie zamiast rejestracji). Sprawdzenie adresu tą drogą zostawia
--     wpis widoczny dla organizatora i wysyła mail na sprawdzany adres.
--
-- Kształt wyniku bez zmian, więc CREATE OR REPLACE bez DROP; stary frontend
-- dostaje pusty token i pokazuje okno „Ten zapis już jest na liście”.
-- Migracja jest IDEMPOTENTNA.

CREATE OR REPLACE FUNCTION dolacz_do_meczu_jako_goscie(
  p_event_id UUID,
  p_imie TEXT,
  p_email TEXT,
  p_bramkarz BOOLEAN DEFAULT false,
  p_metoda_platnosci TEXT DEFAULT NULL,
  p_karta_sportowa BOOLEAN DEFAULT false,
  p_dostawca_karty TEXT DEFAULT NULL,
  p_telefon TEXT DEFAULT NULL
)
RETURNS TABLE (claim_token UUID, event_id UUID, already_joined BOOLEAN, has_account BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rezerwa boolean;
  v_pending boolean;
  v_wymaga_akceptacji boolean;
  v_imie_clean text := TRIM(BOTH ' ' FROM p_imie);
  v_email_clean text := TRIM(BOTH ' ' FROM p_email);
  v_telefon_clean text := nullif(btrim(coalesce(p_telefon, '')), '');
  v_istniejacy_wpis uuid;
  v_istniejacy_token uuid;
  v_ma_wpis boolean;
  v_ma_konto boolean;
BEGIN
  IF v_imie_clean = '' OR LENGTH(v_imie_clean) > 80 THEN
    RAISE EXCEPTION 'Nieprawidłowe imię';
  END IF;

  IF v_email_clean IS NULL OR v_email_clean = '' THEN
    RAISE EXCEPTION 'Podaj adres e-mail';
  END IF;
  IF NOT (v_email_clean LIKE '%@%.%') THEN
    RAISE EXCEPTION 'Nieprawidłowy adres e-mail';
  END IF;
  IF LENGTH(v_email_clean) > 100 THEN
    RAISE EXCEPTION 'Adres e-mail jest za długi';
  END IF;
  IF v_telefon_clean IS NOT NULL AND NOT telefon_poprawny(v_telefon_clean) THEN
    RAISE EXCEPTION 'Nieprawidłowy numer telefonu';
  END IF;

  SELECT require_approval INTO v_wymaga_akceptacji FROM events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nie ma takiego meczu';
  END IF;
  IF EXISTS (SELECT 1 FROM events WHERE id = p_event_id AND status = 'cancelled') THEN
    RAISE EXCEPTION 'Mecz został odwołany';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM auth.users u WHERE lower(u.email) = lower(v_email_clean)
  ) INTO v_ma_konto;

  SELECT ep.id, ep.claim_token, true
    INTO v_istniejacy_wpis, v_istniejacy_token, v_ma_wpis
    FROM event_participants ep
   WHERE ep.event_id = p_event_id
     AND ep.guest_email IS NOT NULL
     AND lower(ep.guest_email) = lower(v_email_clean)
   ORDER BY (ep.claim_token IS NULL) DESC, ep.created_at
   LIMIT 1;

  -- Powtórzony adres: token NIE wraca do pytającego (patrz nagłówek). Link
  -- dostaje właściciel adresu, mailem; `wyslij_mail_do_goscia()` sama pomija
  -- wpis już przejęty przez konto i pilnuje limitu jednego maila dziennie
  -- (`maile_wyslane`, unikalne po uczestniku, powodzie i dniu).
  IF v_ma_wpis THEN
    IF v_istniejacy_token IS NOT NULL THEN
      PERFORM wyslij_mail_do_goscia(v_istniejacy_wpis, 'zapis');
    END IF;
    RETURN QUERY SELECT NULL::uuid, p_event_id, true, false;
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1
      FROM auth.users u
      JOIN event_participants ep ON ep.user_id = u.id AND ep.event_id = p_event_id
     WHERE lower(u.email) = lower(v_email_clean)
  ) THEN
    RETURN QUERY SELECT NULL::uuid, p_event_id, true, false;
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM events
              WHERE id = p_event_id AND coalesce(zapisy_zamkniete, false)) THEN
    RAISE EXCEPTION 'Zapisy na ten mecz są zamknięte';
  END IF;

  PERFORM sync_reserve_claim(p_event_id);

  v_pending := coalesce(v_wymaga_akceptacji, false);
  v_rezerwa := CASE WHEN v_pending THEN false
                    ELSE czy_na_rezerwe(p_event_id, p_bramkarz) END;

  RETURN QUERY INSERT INTO event_participants (
    event_id,
    user_id,
    name,
    is_guest,
    guest_email,
    guest_phone,
    is_reserve,
    is_goalkeeper,
    payment_method,
    has_sports_card,
    sports_card_provider,
    pending_approval
  ) VALUES (
    p_event_id,
    NULL,
    v_imie_clean,
    true,
    v_email_clean,
    v_telefon_clean,
    v_rezerwa,
    p_bramkarz,
    p_metoda_platnosci,
    p_karta_sportowa,
    CASE WHEN p_karta_sportowa THEN p_dostawca_karty ELSE NULL END,
    v_pending
  )
  RETURNING event_participants.claim_token, p_event_id, false, v_ma_konto;
END;
$$;

GRANT EXECUTE ON FUNCTION dolacz_do_meczu_jako_goscie(UUID, TEXT, TEXT, BOOLEAN, TEXT, BOOLEAN, TEXT, TEXT)
  TO anon, authenticated;
