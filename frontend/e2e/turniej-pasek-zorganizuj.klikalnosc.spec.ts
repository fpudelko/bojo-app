import { test, expect, type Page } from '@playwright/test';

/**
 * PŁYWAJĄCY PASEK „Twój mecz też w Bojo?” NA STRONIE TURNIEJU (2026-12-05).
 *
 * Gość widzi go na dole każdej zakładki poza „Więcej” (tam to samo
 * zaproszenie stoi w treści). Przycisk „Zorganizuj” da się kliknąć (pasek
 * jest `fixed`, a pod nim leży dolna nawigacja), a krzyżyk chowa pasek
 * do końca dnia, także po odświeżeniu strony.
 */

const ID = '77777777-7777-4777-8777-777777777777';

const TURNIEJ = {
  id: ID,
  organizator_id: '33333333-3333-4333-8333-333333333333',
  nazwa: 'Turniej z paskiem',
  sport: 'piłka nożna',
  format: 'liga',
  status: 'zamkniete_zapisy', // during 'zapisy' the bar stays hidden (2026-12-07)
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
};

async function atrapaTurnieju(page: Page, turniej: Record<string, unknown> = TURNIEJ) {
  await page.route('**/rest/v1/**', (route) => {
    const url = route.request().url();
    const obiekt = (route.request().headers()['accept'] ?? '').includes('pgrst.object');
    const lista = (wiersze: unknown[]) => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify(wiersze),
    });
    if (url.includes('/rest/v1/turnieje?')) {
      return obiekt
        ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(turniej) })
        : lista([turniej]);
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

test.describe('turniej: pasek „Zorganizuj mecz” dla gościa', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      try { localStorage.setItem('bojo_cookie_consent_v1', '1'); } catch { /* tryb prywatny */ }
    });
    await atrapaTurnieju(page);
  });

  // Since the audit of 2026-12-10 the bar waits for the schedule: not on the
  // first screen (Info), where the guest does not know the tournament yet.
  test('pasek jest przy terminarzu, nie ma go na Info ani na Więcej, krzyżyk chowa go na dziś', async ({ page }) => {
    // Pięć wejść na stronę, każde czeka na metadane z serwera bez bazy.
    test.setTimeout(150_000);
    await page.goto(`/turnieje/${ID}?tab=info`);
    const pasek = page.locator('[data-pasek-zorganizuj]');
    await expect(page.getByRole('navigation', { name: 'Zakładki turnieju' })).toBeVisible({ timeout: 20_000 });
    await expect(pasek).toHaveCount(0);

    await page.goto(`/turnieje/${ID}?tab=mecze`);
    // The bar waits until the reader reaches the end of the list (second review).
    await expect(page.getByRole('navigation', { name: 'Zakładki turnieju' })).toBeVisible({ timeout: 20_000 });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(pasek).toBeVisible({ timeout: 20_000 });

    const przycisk = pasek.getByRole('link', { name: 'Zorganizuj' });
    await expect(przycisk).toHaveAttribute('href', '/wydarzenia/nowe');
    await przycisk.click({ trial: true });

    await page.goto(`/turnieje/${ID}?tab=wiecej`);
    await expect(page.getByRole('heading', { name: /Ten turniej działa na Bojo/ })).toBeVisible({ timeout: 20_000 });
    await expect(pasek).toHaveCount(0);

    await page.goto(`/turnieje/${ID}?tab=mecze`);
    // The bar waits until the reader reaches the end of the list (second review).
    await expect(page.getByRole('navigation', { name: 'Zakładki turnieju' })).toBeVisible({ timeout: 20_000 });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(pasek).toBeVisible({ timeout: 20_000 });
    await pasek.getByRole('button', { name: /Zamknij zaproszenie/ }).click();
    await expect(pasek).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('navigation', { name: 'Zakładki turnieju' })).toBeVisible({ timeout: 20_000 });
    await expect(pasek).toHaveCount(0);
  });

  test('po zakończeniu turnieju paska nie ma (zostaje karta pod wynikami)', async ({ page }) => {
    // Decyzja właściciela 2026-12-07: po turnieju gość nie dostaje trzech
    // zaproszeń naraz; to samo mówi karta „Podobało się? Zagraj znowu.”.
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await atrapaTurnieju(page, { ...TURNIEJ, status: 'zakonczony' });
    await page.goto(`/turnieje/${ID}?tab=info`);
    await expect(page.getByRole('navigation', { name: 'Zakładki turnieju' })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('[data-pasek-zorganizuj]')).toHaveCount(0);
  });
});
