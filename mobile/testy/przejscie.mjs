// Walks the built app in a phone-sized browser against the local stack:
//   ../scripts/stos-bez-dockera.sh && npm run build && node testy/przejscie.mjs [screenshot dir]
// Native features are out of reach here; they need a real phone.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { preview } from 'vite';

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('../../frontend/node_modules/@playwright/test'); } catch { playwright = require('playwright'); }
const { chromium, devices } = playwright;

const KATALOG = process.argv[2];
if (KATALOG) mkdirSync(KATALOG, { recursive: true });
const serwer = await preview({ preview: { port: 4188, strictPort: true }, logLevel: 'error' });
const BAZA = 'http://localhost:4188';
const przegladarka = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM });
const strona = await (await przegladarka.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined })).newPage();
strona.setDefaultTimeout(8000);

const bledy = [];
strona.on('pageerror', (e) => bledy.push(`${strona.url()}: ${e.message}`));
// The website's own API is not part of the local stack.
await strona.route(/^https:\/\/(www\.)?bojo\.pl\//, (r) => r.fulfill({ status: 204 }));

let padlo = 0;
async function krok(nazwa, f) {
  try { await f(); console.log(`✓ ${nazwa}`); } catch (e) {
    padlo += 1;
    console.log(`✗ ${nazwa}\n  ${strona.url()}\n  ${String(e.message).split('\n').slice(0, 3).join('\n  ')}`);
  }
  if (KATALOG) await strona.screenshot({ path: `${KATALOG}/${nazwa.replace(/[^\p{L}\d]+/gu, '-')}.png` });
}
const widac = (tekst) => strona.getByText(tekst).filter({ visible: true }).first().waitFor();
const sciezka = (wzor) => strona.waitForURL((u) => wzor.test(u.pathname + u.search));

await krok('start bez konta', async () => {
  await strona.goto(BAZA);
  await widac('Zobacz mecze bez konta');
});
await krok('mecze bez logowania', async () => {
  await strona.getByText('Zobacz mecze bez konta').click();
  await sciezka(/^\/mapa/);
  await strona.locator('.leaflet-container, [data-lista-meczow], a[href^="/wydarzenia/"]').first().waitFor();
});
await krok('wstecz wraca na start', async () => { await strona.goBack(); await widac('Mam już konto'); });
await krok('logowanie mailem', async () => {
  await strona.getByText('Mam już konto').click();
  await strona.locator('input[type=email]').fill('test1@example.com');
  await strona.locator('input[type=password]').fill(process.env.HASLO_TESTOWE ?? '');
  await strona.locator('form button[type=submit]').click();
  await sciezka(/^\/moje-gry/);
  await strona.locator('[data-pasek-dolny]').waitFor();
});
const okno = strona.getByRole('button', { name: /pomiń|zamknij|później/i }).first();
if (await okno.isVisible().catch(() => false)) await okno.click();

let mecz = '';
await krok('strona meczu', async () => {
  const link = strona.locator('a[href^="/wydarzenia/"]:not([href*="nowe"])').filter({ visible: true }).first();
  mecz = (await link.getAttribute('href')).split('?')[0];
  await link.click();
  await sciezka(/^\/wydarzenia\/./);
  await widac(/Skład/);
});
await krok('wstecz wraca do moich gier', async () => { await strona.goBack(); await sciezka(/^\/moje-gry/); });
await krok('mecz otwarty wprost z adresu', async () => { await strona.goto(BAZA + mecz); await widac(/Skład/); });
await krok('sesja przetrwala przeladowanie', async () => {
  await strona.goto(`${BAZA}/profil`);
  await widac('Usuń konto');
});
for (const [nazwa, adres, tekst] of [
  ['kreator meczu', '/wydarzenia/nowe', /sport|mecz/i],
  ['ekipy', '/grupy', /Dołącz kodem|Nowa ekipa|Załóż ekipę/],
  ['rozmowy', '/rozmowy', /rozmow/i],
  ['turnieje', '/turnieje', /turniej/i],
  ['regulamin', '/regulamin', 'Postanowienia ogólne'],
  ['stary adres przekierowuje', '/cykliczne', /mecz/i],
  ['adres spoza aplikacji', '/boiska/pilka-nozna', 'Otwórz bojo.pl'],
]) await krok(nazwa, async () => { await strona.goto(BAZA + adres); await widac(tekst); });

console.log(bledy.length ? `\nBłędy JS:\n  ${[...new Set(bledy)].join('\n  ')}` : '\nBez błędów JS.');
await przegladarka.close();
await serwer.close();
process.exit(padlo || bledy.length ? 1 : 0);
