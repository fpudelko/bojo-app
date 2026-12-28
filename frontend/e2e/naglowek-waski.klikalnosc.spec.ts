import { test, expect } from '@playwright/test';

// 2026-12-28: przy 320 px przycisk logowania wychodził 12 px za ekran.
for (const szerokosc of [320, 360]) {
  test(`„Zaloguj” w nagłówku mieści się w ekranie, ${szerokosc} px`, async ({ page }, info) => {
    test.skip(!info.project.name.includes('telefon'), 'układ telefonu');
    await page.setViewportSize({ width: szerokosc, height: 740 });
    await page.goto('/turnieje');
    const przycisk = page.locator('header').getByRole('link', { name: 'Zaloguj', exact: true });
    await expect(przycisk).toBeVisible({ timeout: 15_000 });
    const r = (await przycisk.boundingBox())!;
    expect(r.x + r.width).toBeLessThanOrEqual(szerokosc - 8);
    await przycisk.click();
    await expect(page).toHaveURL(/\/logowanie/);
  });
}
