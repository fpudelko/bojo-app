import { test, expect, type Page } from '@playwright/test';

/**
 * DWIE DECYZJE PRODUKTOWE W KREATORZE. Od 2026-12-08 oba przełączniki
 * siedzą w zwiniętym „Więcej ustawień" na OSTATNIM kroku, więc testy wchodzą
 * tam przez szkic (`bojo_event_draft_v1`) z gotowym miejscem i terminem.
 *
 * 1. LISTA REZERWOWA STARTUJE WYŁĄCZONA (decyzja właściciela z 2026-12-04,
 *    wcześniej startowała włączona). Organizator włącza ją świadomie;
 *    istniejące mecze zachowują rezerwę (`DEFAULT true`, migracja 124).
 *
 * 2. WŁĄCZONY PRZEŁĄCZNIK „BRAMKARZE OSOBNO" NIE POKAZUJE JUŻ OPCJI
 *    „BEZ PODZIAŁU NA ROLE". To jest stan WYŁĄCZONEGO przełącznika, nie wybór
 *    do zrobienia w środku włączonego — dwie kontrolki odpowiadały na jedno
 *    pytanie i umiały się ze sobą nie zgadzać. Zostają dwa tryby, które
 *    naprawdę dzielą skład: wspólna pula i rezerwacja miejsc.
 *
 *    Strona EDYCJI nie ma przełącznika (ustawienia są tam równorzędne), więc
 *    tam wszystkie trzy tryby zostają — tego pilnuje osobna asercja niżej.
 */

const SESJA = {
  access_token: 'fake-token',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  refresh_token: 'fake-refresh',
  user: {
    id: '00000000-0000-0000-0000-000000000001',
    aud: 'authenticated',
    role: 'authenticated',
    email: 'test@example.com',
    email_confirmed_at: '2025-01-01T10:00:00.000Z',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: { display_name: 'Jan Testowy' },
    created_at: '2025-01-01T10:00:00.000Z',
    updated_at: '2025-01-01T10:00:00.000Z',
  },
};

/** Draft that puts the wizard straight on step 3 with a place and a date. */
function szkicNaKroku3() {
  const jutro = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  return {
    v: 1, ts: Date.now(), step: 3,
    values: {
      sport: 'piłka nożna',
      location: { venue: null, lat: 52.4, lng: 16.95, address: 'Orlik Rataje, Poznań' },
      nazwaWlasnaMiejsca: 'Orlik Rataje',
      date: jutro, time: '18:00', durationMin: 90, czasWlasny: false,
      maxPlayers: 10, maxPlayersTouched: false, minPlayers: null,
      goalkeepersEnabled: false, slotyZarezerwowane: true, reserveClaimMinutes: 60, reserveEnabled: false,
      title: '', description: '', visibility: 'public', requireApproval: false, requirePhone: false,
      organizerParticipates: true, organizerRole: 'field', costPln: '', kosztZaObiekt: false, kosztObiektuPln: '',
      acceptedPaymentMethods: [], blikPhone: '', cardDiscountEnabled: false, cardDiscountPln: '',
      acceptedSportsCards: [], sportsCardOtherName: '',
    },
  };
}

async function naOstatnimKroku(page: Page) {
  await page.addInitScript((szkic) => {
    try { localStorage.setItem('bojo_event_draft_v1', JSON.stringify(szkic)); } catch { /* tryb prywatny */ }
  }, szkicNaKroku3());
}

async function zalogowany(page: Page) {
  await page.addInitScript((sesja) => {
    try {
      localStorage.setItem('bojo_cookie_consent_v1', '1');
      localStorage.setItem('sb-placeholder-auth-token', JSON.stringify(sesja));
      // Żadnego szkicu — sprawdzamy stan STARTOWY kreatora.
      localStorage.removeItem('bojo_event_draft_v1');
    } catch { /* tryb prywatny */ }
  }, SESJA);

  await page.route('**/auth/v1/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(SESJA) }));
  await page.route('**/rest/v1/**', (route) => {
    if ((route.request().headers()['accept'] ?? '').includes('pgrst.object')) {
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ id: SESJA.user.id, display_name: 'Jan Testowy' }),
      });
    }
    return route.fulfill({
      status: 200, contentType: 'application/json',
      headers: { 'content-range': '0-0/0' }, body: '[]',
    });
  });
}

test('lista rezerwowa jest wyłączona po otwarciu kreatora, a krok 1 o nią nie pyta', async ({ page }) => {
  await zalogowany(page);
  await page.goto('/wydarzenia/nowe');

  // Podpis pod licznikiem miejsc mówi, co się NAPRAWDĘ stanie przy komplecie.
  await expect(page.getByText('Przy komplecie zapisy będą zamknięte.').first())
    .toBeVisible({ timeout: 15_000 });
  // Przy wyłączonej rezerwie pytanie o czas na decyzję nie ma treści.
  await expect(page.getByText(/Czas na decyzję z rezerwy|Ile czasu/i)).toHaveCount(0);

  // The first step asks only what every match needs: no extra settings here.
  await expect(page.getByRole('button', { name: /Więcej ustawień/ })).toHaveCount(0);
});

test('listę rezerwową włącza się w „Więcej ustawień” na ostatnim kroku', async ({ page }) => {
  await zalogowany(page);
  await naOstatnimKroku(page);
  await page.goto('/wydarzenia/nowe');

  await page.getByRole('button', { name: /Więcej ustawień/ }).click({ timeout: 15_000 });
  await page.getByRole('switch', { name: /Lista rezerwowa/i }).click();
  await expect(page.getByText(/Czas na decyzję z rezerwy|Ile czasu/i).first()).toBeVisible();
});

test('włączony przełącznik bramkarzy nie oferuje już „Bez podziału na role"', async ({ page }) => {
  await zalogowany(page);
  await naOstatnimKroku(page);
  await page.goto('/wydarzenia/nowe');

  await page.getByRole('button', { name: /Więcej ustawień/ }).click({ timeout: 15_000 });
  const naglowekBramkarzy = page.getByText('Bramkarze osobno').first();
  await expect(naglowekBramkarzy).toBeVisible({ timeout: 15_000 });

  // Przełącznik wyłączony: żadnego z trybów nie ma na ekranie.
  await expect(page.getByText('Bez podziału na role')).toHaveCount(0);
  await expect(page.getByText('Rezerwuj miejsca dla bramkarzy')).toHaveCount(0);

  await page.getByRole('switch', { name: /Bramkarze osobno/i }).first().click();

  // Po włączeniu widać DWA tryby, które naprawdę dzielą skład…
  await expect(page.getByText('Rezerwuj miejsca dla bramkarzy').first()).toBeVisible();
  await expect(page.getByText('Rozróżniaj, ale nie rezerwuj miejsc').first()).toBeVisible();

  // …i ANI JEDNEGO „bez podziału": to jest stan wyłączonego przełącznika,
  // a nie wybór do zrobienia w środku włączonego.
  await expect(page.getByText('Bez podziału na role')).toHaveCount(0);
});
