import { test, expect, type Page } from '@playwright/test';

/**
 * ZAKŁADKA „WIĘCEJ” NA STRONIE TURNIEJU (2026-12-03).
 *
 * Gość, który wszedł z linku do turnieju, dostaje w ostatniej zakładce
 * animację turnieju (trzy perspektywy) i przyciski „Zorganizuj turniej” oraz
 * „Zorganizuj mecz”. Sprawdzamy, że zakładka istnieje,
 * że telefon z animacją ma realny rozmiar (poza `.ha-kolumna` strony głównej
 * `.ha-slot` od 768 px tracił szerokość) i że „Zorganizuj mecz” da się kliknąć.
 *
 * Atrapa siedzi WYŁĄCZNIE w sieci (`page.route`), wzorem
 * `turniej-galeria.klikalnosc.spec.ts`.
 */

const ID = '66666666-6666-4666-8666-666666666666';

const TURNIEJ = {
  id: ID,
  organizator_id: '33333333-3333-4333-8333-333333333333',
  nazwa: 'Turniej z zakładką Więcej',
  sport: 'piłka nożna',
  format: 'liga',
  data_konca: '2030-09-01', // over a week = a league: tabs „Zakładki ligi”, QR /ligi/… (2026-12-25)
  status: 'zapisy',
  widocznosc: 'publiczny',
  data_startu: '2030-06-01',
  godzina_startu: '10:00',
  max_druzyn: 8,
  min_zawodnikow: 5,
  max_zawodnikow: 10,
  awansuje_z_grupy: 2,
  mecz_o_3_miejsce: false,
  czas_meczu_min: 15,
  przerwa_min: 5,
  punkty_za_wygrana: 3,
  punkty_za_remis: 1,
  karne_przy_remisie: true,
  wpisowe_grosz: 0,
  wymaga_akceptacji: false,
  created_at: '2030-01-01T00:00:00Z',
  // Link na ekranie (180): okno kodów QR dokłada wtedy kartę „Zbiórka”.
  ekran_link: 'https://zrzutka.pl/przyklad-zbiorki',
  ekran_link_opis: 'Wesprzyj zbiórkę dla Amelii',
};

async function atrapaTurnieju(page: Page) {
  await page.route('**/rest/v1/**', (route) => {
    const url = route.request().url();
    const obiekt = (route.request().headers()['accept'] ?? '').includes('pgrst.object');
    const lista = (wiersze: unknown[]) => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify(wiersze),
    });
    if (url.includes('/rest/v1/turnieje?')) {
      return obiekt
        ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TURNIEJ) })
        : lista([TURNIEJ]);
    }
    if (obiekt) {
      return route.fulfill({
        status: 406, contentType: 'application/json',
        body: '{"code":"PGRST116","details":"The result contains 0 rows","message":"JSON object requested, multiple (or no) rows returned"}',
      });
    }
    return lista([]);
  });
}

test.describe('turniej — zakładka „Więcej” dla gościa', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      try { localStorage.setItem('bojo_cookie_consent_v1', '1'); } catch { /* tryb prywatny */ }
    });
    await atrapaTurnieju(page);
  });

  test('zakładka prowadzi do animacji i przycisku „Zorganizuj mecz”', async ({ page }) => {
    await page.goto(`/turnieje/${ID}?tab=info`);

    const zakladki = page.getByRole('navigation', { name: 'Zakładki ligi' });
    const link = zakladki.getByRole('link', { name: 'O Bojo' });
    await link.click();
    // Miękkie przejście czeka na metadane z serwera, który na atrapie kluczy
    // nie ma bazy: bywa wolne, stąd dłuższy czas.
    await expect(page).toHaveURL(/tab=wiecej/, { timeout: 20_000 });

    await expect(page.getByRole('heading', { name: /Ta liga działa na Bojo/ })).toBeVisible();

    const telefon = page.locator('.ha-slot');
    await telefon.scrollIntoViewIfNeeded();
    await expect(telefon).toHaveAttribute('data-gotowy', '1');
    const box = await telefon.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(150);
    expect(box?.height ?? 0).toBeGreaterThan(300);

    // Animacja turnieju (2026-12-05): przełącznik perspektywy przeskakuje
    // do pierwszego rozdziału kapitana i zaznacza się jako wciśnięty.
    const kapitan = page.getByRole('button', { name: 'Kapitan', exact: true });
    await kapitan.click();
    await expect(kapitan).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#t-k1')).toHaveClass(/\bon\b/);

    await page.getByRole('link', { name: 'Zorganizuj mecz' }).click();
    await expect(page).toHaveURL(/\/wydarzenia\/nowe|\/logowanie/, { timeout: 20_000 });
  });

  // Since the audit of 2026-12-10 a guest has the QR under "Udostępnij", not
  // next to the name (that stays for those running the tournament).
  test('kod QR z „Udostępnij” powiększa się, prowadzi do turnieju i przesuwa się do zbiórki', async ({ page }) => {
    await page.goto(`/turnieje/${ID}?tab=info`);
    await expect(page.getByRole('button', { name: 'Pokaż kody QR turnieju' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Udostępnij' }).click();
    await page.getByRole('menuitem', { name: 'Pokaż kod QR' }).click();
    const okno = page.getByRole('dialog', { name: `Kody QR: ${TURNIEJ.nazwa}` });
    await expect(okno).toBeVisible();
    await expect(okno.getByRole('img', { name: /Kod QR/ }).first()).toBeVisible();
    await expect(okno.getByText(`/ligi/${ID}`)).toBeVisible();
    // Okno ma przykrywać ekran, nie samą ramkę nagłówka (portal).
    const box = await okno.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThan(400);
    // Gość widzi dwie karty: turniej i zbiórkę. Kapitan i gracze są dla
    // zarządzających i zawodników drużyny.
    await expect(okno.getByRole('tab')).toHaveText(['Turniej', 'Zbiórka']);
    await okno.getByRole('tab', { name: 'Zbiórka' }).click();
    await expect(okno.getByRole('tab', { name: 'Zbiórka' })).toHaveAttribute('aria-selected', 'true');
    await expect(okno.getByText('zrzutka.pl/przyklad-zbiorki')).toBeInViewport();
    await okno.getByRole('button', { name: 'Zamknij' }).last().click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});
