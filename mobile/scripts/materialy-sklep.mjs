// Store graphics in `sklep/`: phone screenshots with a caption, the Google
// banner and icon. Real screens of the built app on the local database with
// invented people. How to run: docs/aplikacje-sklepy.md.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const require = createRequire(import.meta.url);
const { chromium } = require('../../frontend/node_modules/@playwright/test');
const TU = fileURLToPath(new URL('..', import.meta.url));
const id = (n) => require('node:crypto').createHash('md5').update(`bojo-nagranie-${n}`).digest('hex').replace(/(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');

// Captions: what the person gets, in their words, readable on a thumbnail.
const EKRANY = [
  ['sklad', 'Widzisz, kto gra', `/wydarzenia/${id(Number(process.env.MECZ_SKLAD ?? 1))}`],
  ['druzyny', 'Równe drużyny w kilka sekund', `/wydarzenia/${id(Number(process.env.MECZ_DRUZYNY ?? 2))}`],
  ['rozliczenie', 'Wiesz, kto zapłacił', `/wydarzenia/${id(Number(process.env.MECZ_ROZLICZENIE ?? 5))}?tab=rozliczenia`],
  ['ekipa', 'Cała ekipa w jednym miejscu', `/grupy/${process.env.EKIPA}`],
  ['turniej', 'Turniej z tabelą na żywo', `/turnieje/${process.env.TURNIEJ}?tab=tabela`],
];
/** Store sizes in pixels: App Store 6.9", Google Play (at most 2:1). */
const ROZMIARY = { iphone: [1320, 2868], android: [1080, 2160] };

mkdirSync(`${TU}sklep`, { recursive: true });
const serwer = await preview({ preview: { port: 4189, strictPort: true }, logLevel: 'error' });
const b = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM });
const k = await b.newContext({ viewport: { width: 402, height: 860 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, timezoneId: 'Europe/Warsaw', locale: 'pl-PL' });
await k.addInitScript(() => localStorage.setItem('bojo_cookie_consent_v1', '1'));
const p = await k.newPage();
await p.goto('http://localhost:4189/logowanie');
await p.locator('input[type=email]').fill(process.env.KONTO);
await p.locator('input[type=password]').fill(process.env.HASLO_TESTOWE);
await p.getByRole('button', { name: /^zaloguj/i }).first().click();
await p.waitForURL(/moje-gry/);
await p.evaluate(() => {
  const s = Object.keys(localStorage).map((x) => localStorage.getItem(x)).find((x) => x?.includes('access_token'));
  if (s) localStorage.setItem(`bojo:onboarding-rola:${JSON.parse(s).user.id}`, '1');
});
const zrzuty = {};
for (const [nazwa, , adres] of EKRANY) {
  await p.goto(`http://localhost:4189${adres}`);
  await p.waitForTimeout(3500);
  await p.getByRole('button', { name: 'Zamknij' }).filter({ visible: true }).first().click({ timeout: 500 }).catch(() => {});
  const y = Number(process.env[`Y_${nazwa.toUpperCase()}`] ?? 0);
  if (y) { await p.evaluate((d) => window.scrollTo(0, d), y); await p.waitForTimeout(400); }
  zrzuty[nazwa] = (await p.screenshot()).toString('base64');
}

const font = readFileSync(`${TU}../frontend/public/fonts/bricolage-latin.woff2`).toString('base64');
const fontExt = readFileSync(`${TU}../frontend/public/fonts/bricolage-latin-ext.woff2`).toString('base64');
const STYL = `<style>
@font-face{font-family:B;font-weight:200 800;src:url(data:font/woff2;base64,${font})}
@font-face{font-family:B;font-weight:200 800;unicode-range:U+0100-02FF,U+1E00-1EFF;src:url(data:font/woff2;base64,${fontExt})}
*{margin:0;box-sizing:border-box}body{background:#15663E;color:#fff;font-family:B;overflow:hidden}</style>`;
const plotno = await b.newPage();
async function rysuj(plik, [w, h], tresc) {
  await plotno.setViewportSize({ width: w, height: h });
  await plotno.setContent(STYL + tresc);
  await plotno.evaluate(() => document.fonts.ready);
  await plotno.screenshot({ path: `${TU}sklep/${plik}.${plik.startsWith('google') ? 'png' : 'jpg'}`, ...(plik.startsWith('google') ? {} : { type: 'jpeg', quality: 90 }) });
}
let nr = 0;
for (const [nazwa, napis] of EKRANY) {
  nr += 1;
  for (const [system, [w, h]] of Object.entries(ROZMIARY)) {
    await rysuj(`${system}-${nr}-${nazwa}`, [w, h], `<div style="height:${h}px;display:flex;flex-direction:column;align-items:center">
      <h1 style="font-size:${w * 0.088}px;line-height:1.05;font-weight:800;letter-spacing:-.03em;text-align:center;padding:${h * 0.045}px ${w * 0.07}px ${h * 0.035}px;text-wrap:balance">${napis}</h1>
      <div style="width:${w * 0.86}px;border:${w * 0.012}px solid #04140c;border-bottom:0;border-radius:${w * 0.09}px ${w * 0.09}px 0 0;overflow:hidden;flex:1;background:#061d12;padding-top:${w * 0.05}px">
        <img style="width:100%;display:block" src="data:image/png;base64,${zrzuty[nazwa]}"></div></div>`);
  }
}
const logo = readFileSync(`${TU}../frontend/src/components/Logo.tsx`, 'utf8').match(/LOGO_SVG_STRING = `([^`]+)`/)[1];
const znak = (bok) => `<div style="width:${bok}px;height:${bok}px">${logo.replace('<svg', '<svg width="100%" height="100%"')}</div>`;
await rysuj('google-ikona', [512, 512], znak(512));
await rysuj('google-baner', [1024, 500], `<div style="height:500px;background:#061d12;display:flex;align-items:center;justify-content:center;gap:48px">
  <div style="border-radius:48px;overflow:hidden">${znak(220)}</div>
  <h1 style="font-size:84px;line-height:1;font-weight:800;letter-spacing:-.03em">Zbierz ekipę<br>na mecz</h1></div>`);
await b.close();
await serwer.close();
console.log('✓ mobile/sklep');
process.exit(0);
