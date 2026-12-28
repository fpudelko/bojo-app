import { test, expect } from '@playwright/test';

// Zgłoszone 2026-12-28: na węższym telefonie „Lista | Mapa” spadała do
// drugiego wiersza pod „Mecze | Obiekty”.
for (const szerokosc of [320, 360, 379, 380, 390]) {
  test(`przełączniki Szukaj w jednym wierszu, ${szerokosc} px`, async ({ page }, info) => {
    test.skip(!info.project.name.includes('telefon'), 'układ telefonu');
    await page.setViewportSize({ width: szerokosc, height: 740 });
    await page.goto('/mapa?gry=1');
    const mapa = page.getByRole('radio', { name: 'Mapa' });
    const mecze = page.getByRole('radio', { name: 'Mecze' });
    await expect(mapa).toBeVisible({ timeout: 15_000 });
    const [a, b] = [(await mecze.boundingBox())!, (await mapa.boundingBox())!];
    expect(Math.abs(a.y + a.height / 2 - b.y - b.height / 2)).toBeLessThan(4);
    expect(b.x + b.width).toBeLessThanOrEqual(szerokosc);
    await mapa.click();
    await expect(mapa).toHaveAttribute('aria-checked', 'true');
  });
}
