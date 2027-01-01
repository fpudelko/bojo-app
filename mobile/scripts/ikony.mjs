// App icons and splash screens from the logo in `frontend/src/components/Logo.tsx`.
// After a logo change: node scripts/ikony.mjs && npx capacitor-assets generate
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const TU = fileURLToPath(new URL('..', import.meta.url));
const logo = readFileSync(`${TU}../frontend/src/components/Logo.tsx`, 'utf8').match(/LOGO_SVG_STRING = `([^`]+)`/)[1];
const srodek = logo.replace(/^<svg[^>]*>|<\/svg>$/g, '').replace(/<rect[^>]*\/>/, '');
const ZIELEN = '#15663E';
const TLO = '#061d12';
const svg = (bok, tlo, skala, tresc = srodek) => {
  const m = (110 - 110 * skala) / 2;
  return Buffer.from(`<svg width="${bok}" height="${bok}" viewBox="0 0 110 110" xmlns="http://www.w3.org/2000/svg">`
    + `${tlo ? `<rect width="110" height="110" fill="${tlo}"/>` : ''}<g transform="translate(${m} ${m}) scale(${skala})">${tresc}</g></svg>`);
};
const zapisz = (nazwa, dane, bezAlfy) => {
  const o = sharp(dane, { density: 300 });
  return (bezAlfy ? o.flatten({ background: ZIELEN }) : o).png().toFile(`${TU}assets/${nazwa}.png`);
};
const caly = logo.replace(/^<svg[^>]*>|<\/svg>$/g, '');
await Promise.all([
  // Apple rejects an icon with transparency and rounds the corners itself.
  zapisz('icon-only', svg(1024, ZIELEN, 1), true),
  zapisz('icon-foreground', svg(1024, null, 1, srodek.replace(/<g stroke.*?<\/g>/, ''))),
  zapisz('icon-background', svg(1024, ZIELEN, 1, srodek.match(/<g stroke.*?<\/g>/)[0]), true),
  zapisz('splash', svg(2732, TLO, 0.12, caly)),
  zapisz('splash-dark', svg(2732, TLO, 0.12, caly)),
]);
