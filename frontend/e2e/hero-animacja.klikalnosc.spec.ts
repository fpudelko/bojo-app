import { test, expect, type Page } from '@playwright/test';
import { datyHero } from '../src/lib/datyHero';
import { LANDING_ANIMACJA, LANDING_HERO, LANDING_POKAZ } from '../src/components/home/landing/content';

/**
 * ANIMACJA NA PIERWSZYM EKRANIE STRONY GŁÓWNEJ (hero).
 *
 * (Od 2026-12-04 telefon stoi w sekcji POD pierwszym ekranem, `LandingPokaz`.)
 * Nagłówek, opis i przyciski są STAŁE, a pod telefonem stoi pięć pasków
 * rozdziałów, które trzeba dać się kliknąć. Test pilnuje rzeczy, których nie
 * widzi ani `tsc`, ani Vitest, a które psuły się przy przenoszeniu makiety:
 *  - paski faktycznie przełączają rozdział (a nie tylko wyglądają),
 *  - nic nie jest ucięte ani zasłonięte,
 *  - daty w telefonie liczą się od dziś (makieta miała „01.10.2026” wpisane
 *    na sztywno),
 *  - hydracja nie rzuca błędu (React #418/#423 renderuje wtedy CAŁĄ stronę od nowa),
 *  - dawne przyciski „Pauza” i „Od początku” nie wróciły.
 */

const R = LANDING_ANIMACJA.rozdzialy;

async function otworz(page: Page, ograniczonyRuch = false) {
  // `test.use({ reducedMotion })` nie ustawia emulacji; działa tylko to wywołanie.
  // Z ograniczonym ruchem animacja ma lecieć TAK SAMO (decyzja właściciela
  // 2026-12-03): telefony w trybie oszczędzania baterii zgłaszają je same.
  if (ograniczonyRuch) await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    try { localStorage.setItem('bojo_cookie_consent_v1', '1'); } catch { /* tryb prywatny */ }
  });
  await page.route('**/rest/v1/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': '0-0/0' }, body: '[]' }));
  await page.goto('/');
  await expect(page.locator('.ha[data-gotowy="1"]')).toBeAttached();
}

const paski = (page: Page) => page.getByRole('group', { name: LANDING_ANIMACJA.paskiGrupa }).getByRole('button');

test.describe('hero: stałe elementy', () => {
  test('nagłówek, przyciski i rząd zaufania są na miejscu, bez Pauzy i „Od początku”', async ({ page }) => {
    await otworz(page);
    // Od 2026-12-05 pierwszy ekran to „Zorganizuj mecz w dwie minuty.”, a telefon
    // z animacją stoi sekcję niżej pod nagłówkiem LANDING_POKAZ.h2. Nazwa
    // dostępna ze spacją między wersami: bez niej czytnik czytał „meczw dwie”.
    await expect(page.getByRole('heading', { level: 1, name: 'Zorganizuj mecz w dwie minuty.' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: LANDING_POKAZ.h2 })).toBeAttached();
    await expect(page.getByRole('link', { name: 'Zorganizuj mecz' }).first()).toHaveAttribute('href', '/wydarzenia/nowe');
    // Second review 2026-12-10: tiles with numbers replaced the lone link.
    await expect(page.getByRole('region', { name: 'Co się dzieje w Bojo' })).toBeVisible();
    await expect(page.getByRole('link', { name: /albo przejrzyj otwarte mecze/ })).toHaveCount(0);
    for (const t of LANDING_HERO.trust) await expect(page.getByText(t, { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /pauza|od początku|wznów/i })).toHaveCount(0);
  });

  // Dwa wersy z `LANDING_HERO.h1`: rozmiar czcionki jest dobrany tak, żeby
  // „Zorganizuj mecz” nie łamało się na telefonie ani na komputerze.
  test('nagłówek ma dokładnie dwie linie', async ({ page }) => {
    await otworz(page);
    const linie = await page.locator('h1').evaluate((h) => Math.round(h.getBoundingClientRect().height / parseFloat(getComputedStyle(h).lineHeight)));
    expect(linie).toBe(2);
  });

  test('hydracja bez błędów (React #418/#423/#425)', async ({ page }) => {
    const bledy: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') bledy.push(m.text()); });
    page.on('pageerror', (e) => bledy.push(String(e)));
    await otworz(page);
    await page.waitForTimeout(1500);
    const hydracja = bledy.filter((b) => /hydrat|#418|#423|#425|did not match/i.test(b));
    expect(hydracja).toEqual([]);
  });
});

test.describe('hero: rozmiar telefonu na komputerze', () => {
  test('telefon ma realny rozmiar i mieści się na ekranie razem z paskami', async ({ page, isMobile }) => {
    test.skip(isMobile, 'układ dwukolumnowy jest od 768 px');
    await page.setViewportSize({ width: 1600, height: 1000 });
    await otworz(page);
    await page.locator('.ha-slot').scrollIntoViewIfNeeded();
    const { gora, dol, szer } = await page.evaluate(() => {
      const slot = document.querySelector('.ha-slot')!.getBoundingClientRect();
      return {
        gora: slot.top,
        dol: document.querySelector('[role=group]')!.getBoundingClientRect().bottom,
        szer: slot.width,
      };
    });
    expect(szer).toBeGreaterThan(280);
    expect(dol - gora).toBeLessThanOrEqual(1000);
  });
});

test.describe('hero: paski rozdziałów', () => {
  test('jest ich pięć i każdy ma czytelną nazwę', async ({ page }) => {
    await otworz(page);
    await expect(paski(page)).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await expect(paski(page).nth(i)).toHaveAccessibleName(`${LANDING_ANIMACJA.paskiPrzycisk} ${R[i].nazwa}`);
    }
  });

  test('paski da się kliknąć: rozdział się przełącza, podpis pasuje, nic nie jest ucięte', async ({ page }) => {
    await otworz(page);
    await page.locator('.ha-slot').scrollIntoViewIfNeeded();
    const podpis = page.locator('div.truncate.text-center');
    for (const i of [2, 4, 1, 0, 3]) {
      await paski(page).nth(i).click();
      await expect(paski(page).nth(i)).toHaveAttribute('aria-current', 'step');
      // Podpis pierwszej klatki każdego rozdziału to jeden ze zdefiniowanych.
      await expect(podpis).toHaveText(new RegExp(Object.values(LANDING_ANIMACJA.podpisy).map((p) => p.replace(/[?.]/g, '\\$&')).join('|')));
      const uciety = await podpis.evaluate((e) => e.scrollWidth > e.clientWidth);
      expect(uciety, `podpis rozdziału ${i + 1} ucięty`).toBe(false);
    }
  });

  test('pasek jest dość duży do trafienia palcem (min. 44 x 24 px)', async ({ page }) => {
    await otworz(page);
    const box = await paski(page).first().boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(24);
  });
});

test.describe('hero: plakietka nad nagłówkiem', () => {
  // Obie siatki nazw (telefon i komputer) są w DOM naraz, tylko jedna widoczna
  // przez breakpoint — jak przy liście na /wydarzenia (patrz AGENTS.md),
  // `filter({ visible: true })` odróżnia aktywną kopię od ukrytej.
  test('na komputerze zmienia się z rozdziałem', async ({ page, isMobile }) => {
    test.skip(isMobile, 'na komputerze plakietka śledzi klik w pasek — telefon ma osobny test niżej');
    await otworz(page);
    await page.locator('.ha-slot').scrollIntoViewIfNeeded();
    await paski(page).nth(3).click();
    const nazwa = page.getByText(R[3].nazwa, { exact: true }).filter({ visible: true });
    await expect(nazwa).toBeVisible();
  });

  test('na telefonie zmienia się sama, niezależnie od pasków', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'własny zegar plakietki działa tylko w układzie telefonu (md:hidden)');
    await otworz(page);
    // Podpis pod telefonem pokazuje te same nazwy rozdziałów — zawężamy do
    // samej plakietki (`aria-live="off"`), żeby nie złapać obu naraz.
    const plakietka = page.locator('span[aria-live="off"]');
    await expect(plakietka.getByText(R[0].nazwa, { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(plakietka.getByText(R[1].nazwa, { exact: true }).filter({ visible: true })).toBeVisible();
  });
});

test.describe('hero: ograniczony ruch', () => {
  test('animacja i tak rusza od rozdziału 1, a plakietka się zmienia', async ({ page }) => {
    await otworz(page, true);
    await page.locator('.ha-slot').scrollIntoViewIfNeeded();
    // Rusza sama: palec (`.finger.on`) pojawia się bez żadnego kliknięcia.
    await expect(page.locator('.ha .finger.on')).toBeAttached({ timeout: 10_000 });
    await expect(paski(page).nth(0)).toHaveAttribute('aria-current', 'step');
    await paski(page).nth(2).click();
    await expect(paski(page).nth(2)).toHaveAttribute('aria-current', 'step');
  });

  test('daty w kreatorze liczą się od dziś, nie są wpisane na sztywno', async ({ page }) => {
    await otworz(page, true);
    await page.locator('.ha-slot').scrollIntoViewIfNeeded();
    await paski(page).nth(0).click();
    const d = datyHero();
    await expect(page.locator('.ha #w1-dh')).toHaveText(d.celOpis);
    await expect(page.locator('.ha #w1-date .v')).toHaveText(d.cel);
    // Data meczu jest w tekście podsumowania przed publikacją.
    await expect(page.locator('.ha #s-w3')).toContainText(`${d.celDluga} · 18:00–19:30`);
  });

  test('profil organizatora w telefonie ma inicjał M, a nie J', async ({ page }) => {
    await otworz(page, true);
    await page.locator('.ha-slot').scrollIntoViewIfNeeded();
    await paski(page).nth(0).click();
    const inicjaly = await page.locator('.ha .ab .av').allTextContents();
    expect(inicjaly.length).toBeGreaterThan(0);
    expect(new Set(inicjaly)).toEqual(new Set(['M']));
  });
});
