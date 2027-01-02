import { test, expect, type Locator, type Page } from '@playwright/test';

/**
 * Asystent AI: rozmowa, z której powstaje mecz, sparing albo turniej.
 *
 * Odpowiedź modelu jest podstawiona w sieci (`/api/asystent`), reszta drogi
 * jest prawdziwa: pytania, wybór boiska, prywatny czy publiczny, zapis do bazy
 * po kliknięciu. To, co model naprawdę odpowiada, sprawdza się na żywych
 * opisach, nie tutaj.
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

async function wejdz(page: Page, { konto = true, zgoda = true, odpowiedzi = [] as object[] } = {}) {
  const zapytania: Array<{ wiadomosci: { rola: string; tekst: string }[]; mecz?: unknown; boisko?: string }> = [];
  /** Rows sent to `events`, `turnieje` and `zapisz_sparing()`: what really gets created. */
  const zapisy: Record<string, unknown>[] = [];
  await page.addInitScript(([sesja, klucz]) => {
    localStorage.setItem('bojo_cookie_consent_v1', '1');
    if (klucz) localStorage.setItem(klucz, '1');
    if (sesja) localStorage.setItem('sb-placeholder-auth-token', JSON.stringify(sesja));
  }, [konto ? SESJA : null, zgoda ? `bojo_zgoda_asystent_v1:${ID}` : null] as const);
  await page.route('**/auth/v1/**', (r) => r.fulfill({ json: SESJA }));
  await page.route('**/rest/v1/**', (r) => {
    if (r.request().method() === 'POST' && /\/rest\/v1\/((events|turnieje)\?|rpc\/zapisz_sparing)/.test(r.request().url())) zapisy.push(r.request().postDataJSON());
    if ((r.request().headers()['accept'] ?? '').includes('pgrst.object')) {
      return r.fulfill({ json: { id: ID, display_name: 'Jan Testowy', is_admin: false } });
    }
    const u = r.request().url();
    if (u.includes('/profiles')) return r.fulfill({ json: [{ id: ID, display_name: 'Jan Testowy', is_admin: false }] });
    if (u.includes('/rpc/zapisz_sparing')) return r.fulfill({ json: ID });
    if (u.includes('/fields')) return r.fulfill({ json: BOISKA });
    return r.fulfill({ headers: { 'content-range': '0-0/0' }, json: [] });
  });
  // The finished page is rendered by a server that has no database here and
  // retries for 14 s. The address is what these tests check.
  await page.route(new RegExp(`/(wydarzenia|turnieje|sparingi)/${ID}`), (r) => r.fulfill({ contentType: 'text/html', body: '<h1>Gotowe</h1>' }));
  await page.route('**/api/asystent', (r) => {
    zapytania.push(r.request().postDataJSON());
    const o = odpowiedzi.shift();
    return o
      ? r.fulfill({ json: { przyciski: [], link: null, mecz: null, turniej: null, sparing: null, zostalo: 20, ...o } })
      : r.fulfill({ status: 502, json: { blad: 'Asystent jest teraz niedostępny.' } });
  });
  return { zapytania, zapisy };
}

async function otworz(page: Page) {
  await page.goto('/moje-gry');
  await page.locator('[data-nowy-z-asystentem]').filter({ visible: true }).click();
  return page.locator('[data-okno-asystenta]');
}
async function napisz(okno: Locator, tekst: string) {
  await okno.getByLabel('Wiadomość do Bojo').fill(tekst);
  await okno.getByRole('button', { name: 'Wyślij' }).click();
}
const zrzut = async (page: Page, nazwa: string) => {
  if (process.env.ZRZUTY_ASYSTENTA) await page.screenshot({ path: `${process.env.ZRZUTY_ASYSTENTA}/${nazwa}-${test.info().project.name}.png` });
};

test('rozmowa: dopytanie, boisko, prywatny czy publiczny, mecz utworzony', async ({ page }) => {
  const { zapytania, zapisy } = await wejdz(page, {
    odpowiedzi: [
      { odpowiedz: 'O której gracie?', przyciski: ['18:00', '20:30'], mecz: { ...MECZ, godzina: undefined } },
      { odpowiedz: 'Dobrze, 20:30.', mecz: MECZ },
    ],
  });
  const okno = await otworz(page);
  await expect(okno.getByRole('heading', { name: 'Mecz, sparing, turniej' })).toBeVisible();
  await expect(okno.getByText('Podaj szczegóły, ja go utworzę.')).toBeInViewport({ ratio: 1 });
  await expect(okno.locator('[data-przyklad-asystenta]')).toBeInViewport({ ratio: 1 });
  await zrzut(page, 'start');
  await napisz(okno, 'Siatkówka w czwartek na Rolnej');
  // Jedno pytanie naraz: dopóki brakuje godziny, aplikacja nie pyta o boisko.
  await expect(okno.getByRole('button', { name: '20:30' })).toBeVisible();
  await expect(okno.locator('[data-wybor-boiska]')).toHaveCount(0);
  await okno.getByRole('button', { name: '20:30' }).click();
  await okno.getByRole('button', { name: /Orlik Rolna/ }).click();
  expect(zapytania[1].wiadomosci.map((w) => w.tekst)).toEqual(['Siatkówka w czwartek na Rolnej', 'O której gracie?', '20:30']);
  expect(zapytania[1].mecz).toMatchObject({ sport: 'siatkówka' });

  await expect(okno.getByText('Mecz prywatny czy publiczny?')).toBeVisible();
  await expect(okno.locator('[data-karta-meczu]')).toHaveCount(0);
  await zrzut(page, 'widocznosc');
  await okno.getByRole('button', { name: /^Prywatny/ }).click();
  const karta = okno.locator('[data-karta-meczu]');
  await expect(karta).toContainText('Orlik Rolna');
  await expect(karta).toContainText('12 miejsc, 15 zł od osoby');
  await expect(karta).toContainText('Prywatny, tylko z linku');
  await zrzut(page, 'okno');

  expect(zapisy).toEqual([]);
  await karta.getByRole('button', { name: 'Utwórz mecz' }).click();
  await expect(page).toHaveURL(new RegExp(`/wydarzenia/${ID}`));
  await expect(okno).toBeHidden();
  expect(zapisy).toHaveLength(1);
  expect(zapisy[0]).toMatchObject({
    sport: 'siatkówka', event_date: DATA, event_time: '20:30', end_time: '22:00', max_players: 12, visibility: 'private',
    field_name: 'Orlik Rolna', cost_grosz: 1500, accepted_payment_methods: ['gotowka'],
  });
});

test('miejsce spoza katalogu: mapa w oknie i powrót do rozmowy, bez formularza', async ({ page }) => {
  const { zapisy } = await wejdz(page, { odpowiedzi: [{ odpowiedz: 'Dobrze.', mecz: { ...MECZ, miejsce: 'łąka za szkołą' } }] });
  await page.route('**/api/geocode**', (r) => r.fulfill({ json: { display_name: 'Polna, Jeżyce, Poznań, województwo wielkopolskie, 60-535, Polska' } }));
  const okno = await otworz(page);
  await napisz(okno, 'Siatkówka w czwartek 20:30, łąka za szkołą, 12 osób');
  await okno.getByRole('button', { name: 'Wskażę na mapie' }).click();
  const mapa = okno.locator('[data-mapa-asystenta]');
  await expect(mapa.getByRole('button', { name: 'Wybierz to miejsce' })).toBeDisabled();
  // Powrót bez wyboru niczego nie gubi.
  await mapa.getByRole('button', { name: 'Wróć do rozmowy' }).click();
  await okno.getByRole('button', { name: 'Wskażę na mapie' }).click();
  await mapa.locator('.leaflet-container').click({ position: { x: 60, y: 220 } });
  await expect(mapa.getByText(/Polna/)).toBeVisible();
  await expect(mapa.getByLabel('Nazwa miejsca')).toHaveValue('łąka za szkołą');
  await zrzut(page, 'mapa');
  await mapa.getByRole('button', { name: 'Wybierz to miejsce' }).click();
  await expect(mapa).toHaveCount(0);
  await expect(page).toHaveURL(/\/moje-gry/);
  await okno.getByRole('button', { name: /^Prywatny/ }).click();
  await expect(okno.locator('[data-karta-meczu]')).toContainText('łąka za szkołą');
  await okno.getByRole('button', { name: 'Utwórz mecz' }).click();
  await expect(page).toHaveURL(new RegExp(`/wydarzenia/${ID}`));
  expect(zapisy[0]).toMatchObject({ field_id: null, custom_location_name: 'łąka za szkołą', visibility: 'private' });
  expect(zapisy[0].lat).toEqual(expect.any(Number));
});

test('plus „Nowy” otwiera asystenta, a formularz jest o jedno dotknięcie dalej', async ({ page }) => {
  await wejdz(page);
  await page.goto('/moje-gry');
  await page.locator('[data-nowy-z-asystentem]').filter({ visible: true }).click();
  const okno = page.locator('[data-okno-asystenta]');
  await expect(okno.getByText('Wolisz formularz?')).toBeInViewport({ ratio: 1 });
  await zrzut(page, 'plus');
  await okno.getByRole('link', { name: 'Turniej' }).click();
  await expect(page).toHaveURL(/\/turnieje\/nowe/);
  await expect(okno).toBeHidden();
});

test('znak zapytania podsuwa pytania, bez przykładu tworzenia', async ({ page }) => {
  const { zapytania } = await wejdz(page, { odpowiedzi: [{ odpowiedz: 'Bojo nie wpuszcza rezerwowych automatycznie. Powiadom pierwszą osobę z kolejki na stronie meczu.' }] });
  await page.goto('/moje-gry');
  await page.locator('[data-asystent-otworz]').filter({ visible: true }).click();
  const okno = page.locator('[data-okno-asystenta]');
  await expect(okno.getByRole('heading', { name: 'Zapytaj o Bojo' })).toBeVisible();
  await expect(okno.locator('[data-przyklad-asystenta]')).toHaveCount(0);
  await expect(okno.getByText('Wolisz formularz?')).toHaveCount(0);
  await zrzut(page, 'pytania');
  await okno.getByRole('button', { name: 'Ktoś się wypisał, co z rezerwą?' }).click();
  await expect(okno.getByText(/nie wpuszcza rezerwowych/)).toBeVisible();
  await zrzut(page, 'pytanie-odp');
  expect(zapytania[0].wiadomosci).toEqual([{ rola: 'user', tekst: 'Ktoś się wypisał, co z rezerwą?' }]);
  // Plus po samych pytaniach zaczyna od przykładu tworzenia.
  await okno.getByRole('button', { name: 'Zamknij' }).click();
  await page.locator('[data-nowy-z-asystentem]').filter({ visible: true }).click();
  await expect(okno.locator('[data-przyklad-asystenta]')).toBeVisible();
});

test('na stronie ekipy plus tworzy mecz tej ekipy', async ({ page }) => {
  const EKIPA = '33333333-3333-4333-8333-333333333333';
  const { zapytania, zapisy } = await wejdz(page, { odpowiedzi: [{ odpowiedz: 'Dobrze.', mecz: MECZ }] });
  await page.route('**/rest/v1/groups?*', (r) => {
    const g = { id: EKIPA, name: 'Czwartkowa', sport: 'siatkówka', join_code: 'ABC', created_at: '2025-01-01T10:00:00Z', field_name: 'Orlik Rolna', group_members: [] };
    return r.fulfill({ json: (r.request().headers()['accept'] ?? '').includes('pgrst.object') ? g : [g] });
  });
  await page.goto(`/wydarzenia/nowe?group=${EKIPA}`);
  await page.locator('[data-wejscie-asystenta]').click();
  const okno = page.locator('[data-okno-asystenta]');
  await expect(okno.getByRole('link', { name: 'Mecz', exact: true })).toHaveAttribute('href', new RegExp(EKIPA));
  await napisz(okno, 'Czwartek 20:30, 12 osób');
  await okno.getByRole('button', { name: /Orlik Rolna/ }).click();
  await expect(okno.getByText('Tylko dla ekipy Czwartkowa i osób z linkiem')).toBeVisible();
  await okno.getByRole('button', { name: /^Prywatny/ }).click();
  await expect(okno.locator('[data-karta-meczu]')).toContainText('Mecz ekipy Czwartkowa');
  await okno.getByRole('button', { name: 'Utwórz mecz' }).click();
  await expect(page).toHaveURL(new RegExp(`/wydarzenia/${ID}`));
  expect(zapytania[0]).toMatchObject({ ekipa: { sport: 'siatkówka' } });
  expect(zapisy[0]).toMatchObject({ group_id: EKIPA });
});

test('przed zgodą nic nie wychodzi do modelu, po zgodzie od razu można pisać', async ({ page }) => {
  const { zapytania } = await wejdz(page, { zgoda: false });
  const okno = await otworz(page);
  await expect(okno.getByText(/Anthropic/)).toBeVisible();
  await expect(okno.getByLabel('Wiadomość do Bojo')).toBeHidden();
  await okno.getByRole('button', { name: 'Nie teraz' }).click();
  await expect(okno).toHaveCount(0);
  await page.locator('[data-nowy-z-asystentem]').filter({ visible: true }).click();
  await okno.getByRole('button', { name: 'Zgadzam się' }).click();
  await expect(okno.getByLabel('Wiadomość do Bojo')).toBeVisible();
  await expect(okno.locator('[data-przyklad-asystenta]')).toBeVisible();
  expect(zapytania).toHaveLength(0);
});

test('awaria asystenta oddaje tekst i niczego nie tworzy', async ({ page }) => {
  const { zapisy } = await wejdz(page);
  await page.goto('/wydarzenia/nowe');
  await zrzut(page, 'formularz');
  await page.locator('[data-wejscie-asystenta]').click();
  const okno = page.locator('[data-okno-asystenta]');
  await napisz(okno, 'Gramy jutro o 18');
  await expect(okno.getByRole('alert')).toContainText('niedostępny');
  await expect(okno.getByLabel('Wiadomość do Bojo')).toHaveValue('Gramy jutro o 18');
  expect(zapisy).toEqual([]);
});

// Klawiatury nie da się tu otworzyć, więc podstawiamy to, co zgłasza iPhone:
// widoczny obszar niższy niż ekran, z paskiem adresu pływającym pod nim.
test('klawiatura na telefonie: pole nad nią, strona nie prześwituje', async ({ page }) => {
  test.skip(test.info().project.name !== 'telefon', 'tylko telefon');
  await wejdz(page, { odpowiedzi: [{ odpowiedz: 'O której gracie?' }] });
  const okno = await otworz(page);
  const pole = okno.getByLabel('Wiadomość do Bojo');
  await pole.click();
  await page.evaluate(() => {
    Object.defineProperty(window.visualViewport!, 'height', { configurable: true, get: () => 420 });
    window.visualViewport!.dispatchEvent(new Event('resize'));
  });
  await expect(okno.locator('[data-przyklad-asystenta]')).toHaveCount(0);
  await expect(okno.getByText('Podaj szczegóły, ja go utworzę.')).toBeVisible();
  await pole.pressSequentially('Turniej 16 stycznia od 9, hala w Pawłowicach, 7 drużyn, każdy z każdym');
  const ramka = (await pole.boundingBox())!;
  expect(ramka.height).toBeGreaterThan(60);
  expect(ramka.y + ramka.height).toBeLessThanOrEqual(420);
  expect(ramka.y + ramka.height).toBeGreaterThan(390);
  const podSpodem = await page.evaluate(() => [430, window.innerHeight - 2].map(
    (y) => !!document.elementFromPoint(window.innerWidth / 2, y)?.closest('[data-okno-asystenta]')));
  expect(podSpodem).toEqual([true, true]);
  if (process.env.ZRZUTY_ASYSTENTA) await page.screenshot({ path: `${process.env.ZRZUTY_ASYSTENTA}/klawiatura.png` });
  await okno.getByRole('button', { name: 'Wyślij' }).click();
  await expect(okno.getByText('O której gracie?')).toBeVisible();
  await expect(pole).not.toBeFocused();
});

test('bez konta nie ma asystenta, a plus prowadzi do formularza', async ({ page }) => {
  await wejdz(page, { konto: false });
  await page.goto('/wydarzenia');
  await expect(page.getByRole('link', { name: 'Zaloguj' }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.locator('[data-asystent-otworz]')).toHaveCount(0);
  await expect(page.locator('[data-nowy-z-asystentem]')).toHaveCount(0);
  await page.goto('/wydarzenia/nowe');
  await expect(page.locator('[data-wejscie-asystenta]')).toHaveCount(0);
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

test('turniej z rozmowy powstaje po kliknięciu, zawsze po pytaniu o widoczność', async ({ page }) => {
  const { zapisy } = await wejdz(page, { odpowiedzi: [{ odpowiedz: 'Mam wszystko o turnieju.', turniej: TURNIEJ }] });
  const okno = await otworz(page);
  await napisz(okno, 'Turniej Kejbi Cup, 7 drużyn, każdy z każdym');
  await okno.getByRole('button', { name: /Zostaw samą nazwę/ }).click();
  await okno.getByRole('button', { name: /^Publiczny/ }).click();
  const karta = okno.locator('[data-karta-meczu]');
  await expect(karta).toContainText('7 drużyn, każdy z każdym');
  await expect(karta).toContainText('Publiczny');
  await zrzut(page, 'turniej');
  expect(zapisy).toEqual([]);
  await karta.getByRole('button', { name: 'Utwórz turniej' }).click();
  await expect(page).toHaveURL(new RegExp(`/turnieje/${ID}`));
  expect(zapisy).toHaveLength(1);
  expect(zapisy[0]).toMatchObject({ nazwa: 'Kejbi Cup', format: 'liga', max_druzyn: 7, widocznosc: 'publiczny', czas_meczu_min: 11, wpisowe_grosz: 15000 });
});

test('sparing z rozmowy: nazwa drużyny, numer kapitana i zapis po kliknięciu', async ({ page }) => {
  const { zapisy } = await wejdz(page, {
    odpowiedzi: [{ odpowiedz: 'Jak nazywa się wasza drużyna?', sparing: { sport: 'piłka nożna', naStrone: 7, data: DATA, godzina: '20:00', miejsce: 'orlik Rolna Poznań' } }],
  });
  await page.route('**/rest/v1/groups?*', (r) => r.fulfill({
    json: [{ id: ID, name: 'FC Winogrady', sport: 'piłka nożna', join_code: 'ABC', created_at: '2025-01-01T10:00:00Z', group_members: [] }],
  }));
  await page.route('**/rest/v1/group_members?*', (r) => r.fulfill({ json: [{ group_id: ID, user_id: ID, groups: { id: ID, name: 'FC Winogrady' } }] }));
  const okno = await otworz(page);
  await napisz(okno, 'Szukamy rywala na czwartek 20, orlik na Rolnej, 7 na 7');
  await expect(okno.getByRole('heading', { name: 'Nowy sparing' })).toBeVisible();
  await okno.getByRole('button', { name: 'FC Winogrady' }).click();
  await okno.getByRole('button', { name: /Orlik Rolna/ }).click();
  await expect(okno.getByText('Sparing prywatny czy publiczny?')).toBeVisible();
  await okno.getByRole('button', { name: /^Publiczny/ }).click();
  const karta = okno.locator('[data-karta-meczu]');
  await expect(karta).toContainText('FC Winogrady szuka rywala');
  await expect(karta).toContainText('7 na 7');
  await zrzut(page, 'sparing');
  // Bez numeru kapitana ogłoszenie nie wychodzi, tak samo jak w formularzu.
  await karta.getByRole('button', { name: 'Opublikuj sparing' }).click();
  await expect(karta.getByRole('alert')).toHaveText('Podaj numer telefonu.');
  expect(zapisy).toEqual([]);
  await karta.getByLabel('Twój numer telefonu').fill('600 100 200');
  await karta.getByRole('button', { name: 'Opublikuj sparing' }).click();
  await expect(page).toHaveURL(new RegExp(`/sparingi/${ID}`));
  expect(zapisy).toHaveLength(1);
  expect(JSON.stringify(zapisy[0])).toContain('FC Winogrady');
});

test('sparing bez terminu: aplikacja pyta o miejscowość zamiast o boisko', async ({ page }) => {
  const { zapisy } = await wejdz(page, {
    odpowiedzi: [{ odpowiedz: 'Mam wszystko.', sparing: { druzyna: 'FC Winogrady', sport: 'piłka nożna', naStrone: 7, doUstalenia: true, kiedy: 'weekendy', miejsce: 'Poznań', publiczny: true } }],
  });
  await page.route('**/api/geocode**', (r) => r.fulfill({ json: [{ nazwa: 'Poznań', kontekst: 'wielkopolskie', lat: 52.4, lng: 16.9 }] }));
  const okno = await otworz(page);
  await napisz(okno, 'Szukamy sparingu w weekendy, okolice Poznania');
  await expect(okno.locator('[data-wybor-boiska]')).toHaveCount(0);
  await okno.locator('[data-wybor-okolicy]').getByRole('button', { name: /Poznań/ }).click();
  await expect(okno.locator('[data-karta-meczu]')).toContainText('Poznań i 15 km wokół');
  await expect(okno.locator('[data-karta-meczu]')).toContainText('Koszt na pół');
  await zrzut(page, 'sparing-okolica');
  expect(zapisy).toEqual([]);
});
