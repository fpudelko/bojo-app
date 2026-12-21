import { test, expect } from '@playwright/test';

/**
 * „UTWÓRZ TURNIEJ" NIE LEŻY POD BANEREM COOKIES.
 *
 * Audyt 7 (2026-11-11, telefon 360 × 800): przycisk na dole kreatora turnieju
 * przykrywał baner „Informacja o cookies" razem z dolnym menu, więc dotyk
 * trafiał w baner. Baner jest `fixed`, a strona nie rezerwowała na niego
 * miejsca. Dziś `CookieBanner` wystawia swoją wysokość w `--cookie-h`,
 * a `<body>` dostaje tyle dopełnienia (`globals.css`).
 *
 * Test NIE ustawia zgody na cookies, w przeciwieństwie do reszty pakietu.
 *
 * Od 2026-12-21 (przegląd Lovable 21.12, 3.3) baner w ogóle nie pokazuje się
 * zalogowanemu, a kreator turnieju jest tylko dla zalogowanych. Test pilnuje
 * więc obu rzeczy naraz: banera nie ma mimo braku zgody, a przycisk na samym
 * dole jest cały widoczny i dotykalny.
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

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });

test('przycisk „Utwórz turniej" jest dotykalny, a zalogowany nie dostaje banera cookies', async ({ page }) => {
  await page.addInitScript((sesja) => {
    try { localStorage.setItem('sb-placeholder-auth-token', JSON.stringify(sesja)); } catch { /* tryb prywatny */ }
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
      status: 200, contentType: 'application/json', headers: { 'content-range': '0-0/0' }, body: '[]',
    });
  });

  await page.goto('/turnieje/nowe');
  const przycisk = page.getByRole('button', { name: 'Utwórz turniej' });
  await expect(przycisk).toBeVisible({ timeout: 15_000 });

  // Przewinięcie za pierwszy ekran pokazywało baner gościowi; zalogowanemu nie.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(2_500);
  await expect(page.getByRole('dialog', { name: 'Informacja o cookies' })).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));

  const pudelkoPrzycisku = await przycisk.boundingBox();
  expect(pudelkoPrzycisku).not.toBeNull();
  expect(pudelkoPrzycisku!.height).toBeGreaterThanOrEqual(44);

  // Środek przycisku należy do przycisku, nie do banera ani menu.
  const trafia = await przycisk.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const cel = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!cel && el.contains(cel);
  });
  expect(trafia).toBe(true);
});
