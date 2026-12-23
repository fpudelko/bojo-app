import { test, expect, type Page } from '@playwright/test';

/**
 * THE HOME PAGE HAS ROOM AT EVERY WIDTH (owner, 2026-12-21: "Tak nie powinno
 * być nigdy").
 *
 * At 768 px the hero switched to two columns and the 480 px match board left
 * the headline about 130 px: one word per line, and the board lay over the
 * text. The same breakpoint squeezed "Koniec liczenia w wątku." into a third
 * of the screen. Nobody saw it, because every check ran on a phone (360-412)
 * or a computer (1280). This walks the widths in between.
 *
 * Rules, at each width: the headlines get at least `MIN_TEKST` px, and no
 * visible match board overlaps the hero text. The page has no horizontal
 * scroll either.
 */

const SZEROKOSCI = [360, 480, 640, 768, 820, 900, 1000, 1023, 1024, 1100, 1180, 1280, 1440];
const MIN_TEKST = 280;

async function prostokat(page: Page, selektor: string) {
  const el = page.locator(selektor).filter({ visible: true }).first();
  return el.boundingBox();
}

test.beforeEach(async ({ page }, testInfo) => {
  // Widths are set below, so one project is enough.
  test.skip(testInfo.project.name !== 'komputer', 'widths are set per test');
  await page.addInitScript(() => {
    try { localStorage.setItem('bojo_cookie_consent_v1', '1'); } catch { /* private mode */ }
  });
});

for (const w of SZEROKOSCI) {
  test(`strona główna przy ${w} px: nagłówki mają miejsce, tablica nie wchodzi na tekst`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto('/');

    const h1 = await prostokat(page, 'h1');
    expect(h1, 'hero headline').not.toBeNull();
    expect(h1!.width, `h1 at ${w}px`).toBeGreaterThanOrEqual(Math.min(MIN_TEKST, w - 40));

    // Every visible board must stay clear of the headline and the lead.
    const lead = await prostokat(page, 'h1 + p');
    const tablice = page.locator('[data-tablica-hero]').filter({ visible: true });
    for (let i = 0; i < await tablice.count(); i++) {
      const t = (await tablice.nth(i).boundingBox())!;
      for (const [nazwa, r] of [['h1', h1!], ['lead', lead!]] as const) {
        const naklada = t.x < r.x + r.width && r.x < t.x + t.width && t.y < r.y + r.height && r.y < t.y + t.height;
        expect(naklada, `board over ${nazwa} at ${w}px`).toBe(false);
      }
    }

    const watek = page.getByRole('heading', { name: /Koniec liczenia/ });
    await watek.scrollIntoViewIfNeeded();
    const hw = (await watek.boundingBox())!;
    expect(hw.width, `"Koniec liczenia" at ${w}px`).toBeGreaterThanOrEqual(Math.min(MIN_TEKST, w - 40));

    const przewijanie = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(przewijanie, `horizontal scroll at ${w}px`).toBeLessThanOrEqual(0);
  });
}
