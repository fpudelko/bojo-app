import { test, expect, type Page } from '@playwright/test';

/**
 * Asystent AI: karta ogłoszenia w kreatorze i okno rozmowy.
 *
 * Odpowiedź modelu jest podstawiona w sieci (`/api/asystent`), reszta drogi
 * jest prawdziwa: pytanie, wybór boiska, przekazanie do kreatora, wypełnione
 * pola. To, co model naprawdę odpowiada, sprawdza się na żywych ogłoszeniach,
 * nie tutaj.
 */

const ID = '00000000-0000-0000-0000-000000000001';
const SESJA = {
  access_token: 'fake-token',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  refresh_token: 'fake-refresh',
  user: {
    id: ID, aud: 'authenticated', role: 'authenticated', email: 'test@example.com',
    email_confirmed_at: '2025-01-01T10:00:00.000Z',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: { display_name: 'Jan Testowy' },
    created_at: '2025-01-01T10:00:00.000Z', updated_at: '2025-01-01T10:00:00.000Z',
  },
};
const boisko = (id: string, name: string) => ({
  id, name, address: 'Rolna 5, Poznań', city: 'Poznań', lat: 52.38, lng: 16.91, sport: ['piłka nożna'], map_visibility: 'public',
});
const BOISKA = [
  boisko('11111111-1111-4111-8111-111111111111', 'Orlik Rolna'),
  boisko('22222222-2222-4222-8222-222222222222', 'Boisko SP 5 Rolna'),
];
const DATA = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
const MECZ = {
  sport: 'siatkówka', data: DATA, godzina: '20:30', miejsce: 'orlik Rolna Poznań', gracze: 12, cenaOdOsobyZl: 15,
};

async function wejdz(page: Page, { admin = true, odpowiedzi = [] as object[] } = {}) {
  const zapytania: Array<{ wiadomosci: { rola: string; tekst: string }[]; mecz?: unknown; boisko?: string }> = [];
  await page.addInitScript((sesja) => {
    localStorage.setItem('bojo_cookie_consent_v1', '1');
    localStorage.setItem('sb-placeholder-auth-token', JSON.stringify(sesja));
  }, SESJA);
  await page.route('**/auth/v1/**', (r) => r.fulfill({ json: SESJA }));
  await page.route('**/rest/v1/**', (r) => {
    if ((r.request().headers()['accept'] ?? '').includes('pgrst.object')) {
      return r.fulfill({ json: { id: ID, display_name: 'Jan Testowy', is_admin: admin } });
    }
    const u = r.request().url();
    if (u.includes('/profiles')) return r.fulfill({ json: [{ id: ID, display_name: 'Jan Testowy', is_admin: admin }] });
    if (u.includes('/fields')) return r.fulfill({ json: BOISKA });
    return r.fulfill({ headers: { 'content-range': '0-0/0' }, json: [] });
  });
  await page.route('**/api/asystent', (r) => {
    zapytania.push(r.request().postDataJSON());
    const o = odpowiedzi.shift();
    return o
      ? r.fulfill({ json: { przyciski: [], link: null, mecz: null, turniej: null, zostalo: 20, ...o } })
      : r.fulfill({ status: 502, json: { blad: 'Asystent jest teraz niedostępny.' } });
  });
  return zapytania;
}

test('ogłoszenie wypełnia kreator, a boisko wybiera człowiek', async ({ page }) => {
  await wejdz(page, { odpowiedzi: [{ odpowiedz: 'Gotowe.', mecz: MECZ }] });
  await page.goto('/wydarzenia/nowe');
  await page.getByRole('button', { name: 'Masz już ogłoszenie?' }).click();
  await page.getByLabel('Treść ogłoszenia').fill('Siatkówka w czwartek 20:30 na Rolnej, 12 osób, 15 zł');
  await page.getByRole('button', { name: 'Wypełnij za mnie' }).click();

  const pasek = page.locator('[data-z-ogloszenia]');
  await expect(pasek).toContainText('Formularz wypełniony za Ciebie. Zmień, co chcesz. Nic jeszcze nie powstało.');
  await expect(page.getByLabel('Wybierz sport')).toHaveValue('siatkówka');
  await expect(page.locator('input[type="date"]').first()).toHaveValue(DATA);
  await expect(page.getByLabel('Godzina')).toHaveValue('20');
  await expect(page.getByLabel('Minuta')).toHaveValue('30');
  await pasek.getByRole('button', { name: /Orlik Rolna/ }).click();
  await expect(pasek).toContainText('Miejsce: Orlik Rolna');
  await page.getByRole('button', { name: /^Dalej/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Gdzie gracie?' })).toBeVisible();
  await expect(page.getByText('Orlik Rolna').last()).toBeVisible();
});

test('awaria asystenta zostawia tekst i zwykły formularz', async ({ page }) => {
  await wejdz(page);
  await page.goto('/wydarzenia/nowe');
  await page.getByRole('button', { name: 'Masz już ogłoszenie?' }).click();
  await page.getByLabel('Treść ogłoszenia').fill('Gramy jutro o 18');
  await page.getByRole('button', { name: 'Wypełnij za mnie' }).click();
  await expect(page.locator('[data-karta-ogloszenia]')).toContainText('niedostępny');
  await expect(page.getByLabel('Treść ogłoszenia')).toHaveValue('Gramy jutro o 18');
  await expect(page.getByRole('button', { name: /^Dalej/ }).first()).toBeEnabled();
});

test('rozmowa: dopytanie, boisko, karta meczu, kreator', async ({ page }) => {
  const zapytania = await wejdz(page, {
    odpowiedzi: [
      { odpowiedz: 'O której gracie?', przyciski: ['18:00', '20:30'], mecz: { ...MECZ, godzina: undefined } },
      { odpowiedz: 'Mecz jest gotowy do sprawdzenia.', mecz: MECZ },
    ],
  });
  await page.goto('/moje-gry');
  await page.locator('[data-asystent-otworz]').filter({ visible: true }).click();
  const okno = page.locator('[data-okno-asystenta]');
  await expect(okno.getByRole('heading', { name: 'Napisz, co mam zrobić' })).toBeVisible();
  await expect(okno.getByRole('button', { name: /Utwórz mecz/ })).toBeInViewport({ ratio: 1 });
  await expect(okno.getByText('Ja przygotowuję, Ty zatwierdzasz.')).toBeInViewport();
  if (process.env.ZRZUTY_ASYSTENTA) await page.screenshot({ path: `${process.env.ZRZUTY_ASYSTENTA}/start-${test.info().project.name}.png` });
  await okno.getByLabel('Wiadomość do Bojo').fill('Siatkówka w czwartek na Rolnej');
  await okno.getByRole('button', { name: 'Wyślij' }).click();
  await okno.getByRole('button', { name: '20:30' }).click();
  await okno.getByRole('button', { name: /Orlik Rolna/ }).click();
  await expect(okno.locator('[data-karta-meczu]')).toContainText('Orlik Rolna');
  expect(zapytania[1].wiadomosci.map((w) => w.tekst)).toEqual(['Siatkówka w czwartek na Rolnej', 'O której gracie?', '20:30']);
  expect(zapytania[1].mecz).toMatchObject({ sport: 'siatkówka' });
  if (process.env.ZRZUTY_ASYSTENTA) await page.screenshot({ path: `${process.env.ZRZUTY_ASYSTENTA}/okno-${test.info().project.name}.png` });

  await okno.getByRole('button', { name: 'Sprawdź i utwórz' }).click();
  await expect(page).toHaveURL(/\/wydarzenia\/nowe/);
  await expect(page.locator('[data-z-ogloszenia]')).toContainText('Miejsce: Orlik Rolna');
  await expect(page.getByLabel('Godzina')).toHaveValue('20');
  await expect(page.getByLabel('Minuta')).toHaveValue('30');
  // Telefon: okno schodzi z drogi. Komputer: zostaje obok, a formularz jest klikalny.
  if (test.info().project.name === 'telefon') await expect(okno).toBeHidden();
  else await expect(okno).toBeVisible();
  if (process.env.ZRZUTY_ASYSTENTA) await page.screenshot({ path: `${process.env.ZRZUTY_ASYSTENTA}/kreator-${test.info().project.name}.png` });
  await page.getByRole('button', { name: /^Dalej/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Gdzie gracie?' })).toBeVisible();
});

test('bez roli admina nie ma ani przycisku, ani karty', async ({ page }) => {
  await wejdz(page, { admin: false });
  await page.goto('/wydarzenia/nowe');
  await expect(page.getByRole('button', { name: /^Dalej/ }).first()).toBeVisible();
  await expect(page.locator('[data-karta-ogloszenia]')).toHaveCount(0);
  await expect(page.locator('[data-asystent-otworz]')).toHaveCount(0);
});

test('tytuły ekranów mieszczą się w jednej linii obok ikon', async ({ page }) => {
  await wejdz(page);
  await page.setViewportSize({ width: 360, height: 800 });
  for (const [adres, tytul] of [['/turnieje', 'Turnieje i ligi'], ['/moje-gry', 'Moje mecze']]) {
    await page.goto(adres);
    const h1 = page.getByRole('heading', { level: 1, name: tytul }).filter({ visible: true });
    await expect(h1).toBeVisible();
    await expect(page.locator('[data-asystent-otworz]').filter({ visible: true })).toBeVisible();
    expect((await h1.boundingBox())!.height, tytul).toBeLessThan(40);
  }
});

const TURNIEJ = {
  nazwa: 'Kejbi Cup', sport: 'siatkówka', data: DATA, godzina: '09:00', miejsce: 'orlik Rolna Poznań', format: 'liga', maxDruzyn: 7, czasMeczuMin: 11, wpisoweZl: 150,
};

test('turniej z rozmowy trafia do formularza turnieju, a tworzy go człowiek', async ({ page }) => {
  await wejdz(page, { odpowiedzi: [{ odpowiedz: 'Turniej jest gotowy do sprawdzenia.', turniej: TURNIEJ }] });
  await page.goto('/moje-gry');
  await page.locator('[data-asystent-otworz]').filter({ visible: true }).click();
  const okno = page.locator('[data-okno-asystenta]');
  await okno.getByRole('button', { name: /Utwórz turniej/ }).click();
  await okno.getByRole('button', { name: /Orlik Rolna/ }).click();
  await expect(okno.locator('[data-karta-meczu]')).toContainText('7 drużyn, każdy z każdym');
  if (process.env.ZRZUTY_ASYSTENTA) await page.screenshot({ path: `${process.env.ZRZUTY_ASYSTENTA}/turniej-${test.info().project.name}.png` });
  await okno.getByRole('button', { name: 'Sprawdź i utwórz' }).click();

  await expect(page).toHaveURL(/\/turnieje\/nowe/);
  await expect(page.locator('[data-z-ogloszenia]')).toContainText('Miejsce: Orlik Rolna');
  await expect(page.getByPlaceholder('np. Orlik Cup 2026')).toHaveValue('Kejbi Cup');
  await expect(page.getByLabel('Data startu')).toHaveValue(DATA);
  // Pola wypełnione w zwiniętej sekcji muszą być widoczne.
  await expect(page.locator('[data-zasady-opcjonalne]')).toHaveAttribute('open', '');
  await expect(page.getByRole('button', { name: 'Utwórz turniej', exact: true })).toBeEnabled();
  if (process.env.ZRZUTY_ASYSTENTA) await page.screenshot({ path: `${process.env.ZRZUTY_ASYSTENTA}/form-${test.info().project.name}.png` });
});

test('ogłoszenie o turnieju wklejone w kreatorze meczu przechodzi do turnieju', async ({ page }) => {
  await wejdz(page, { odpowiedzi: [{ odpowiedz: 'Gotowe.', turniej: { ...TURNIEJ, nazwa: undefined } }] });
  await page.goto('/wydarzenia/nowe');
  await page.getByRole('button', { name: 'Masz już ogłoszenie?' }).click();
  await page.getByLabel('Treść ogłoszenia').fill('Turniej siatkówki, 7 drużyn, każdy z każdym, 9:00');
  await page.getByRole('button', { name: 'Wypełnij za mnie' }).click();
  await expect(page).toHaveURL(/\/turnieje\/nowe/);
  await expect(page.locator('[data-z-ogloszenia]')).toContainText('Brakuje: nazwy.');
});
