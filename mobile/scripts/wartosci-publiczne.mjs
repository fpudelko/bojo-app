// Writes `.env` with the public values bojo.pl already sends to every browser
// (Supabase address and anon key, map token, media address), so that building the
// app needs no set-up. Environment variables win: that is how to aim at the dev
// database. Nothing secret can come out of here: it reads only the public site.
//   node scripts/wartosci-publiczne.mjs
import { writeFileSync } from 'node:fs';

const STRONA = 'https://www.bojo.pl';
const SZUKANE = {
  NEXT_PUBLIC_SUPABASE_URL: /https:\/\/[a-z]{20}\.supabase\.co/,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: /eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+|sb_publishable_[\w-]+/,
  NEXT_PUBLIC_R2_PUBLIC_URL: /https:\/\/pub-[a-z0-9]+\.r2\.dev/,
  NEXT_PUBLIC_MAPBOX_TOKEN: /pk\.eyJ[\w-]+\.[\w-]+/,
};
const WYMAGANE = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'];

const tekst = async (adres) => {
  const r = await fetch(STRONA + adres);
  if (!r.ok) throw new Error(`${adres}: ${r.status}`);
  return r.text();
};
const wynik = Object.fromEntries(Object.keys(SZUKANE).map((n) => [n, process.env[n] || '']));
if (WYMAGANE.some((n) => !wynik[n])) {
  // Each value sits only in the screens that use it: the map token in the creator,
  // the media address on a tournament page (any id will do).
  const strony = await Promise.all(
    ['/logowanie', '/wydarzenia/nowe', '/turnieje/00000000-0000-0000-0000-000000000000'].map(tekst));
  const pliki = new Set(strony.flatMap((s) => s.match(/\/_next\/static\/chunks\/[^"\\ ]+?\.js/g) ?? []));
  const kod = [...strony, ...await Promise.all([...pliki].map(tekst))].join('\n');
  for (const [n, wzor] of Object.entries(SZUKANE)) wynik[n] ||= kod.match(wzor)?.[0] ?? '';
}
for (const n of WYMAGANE) if (!wynik[n]) throw new Error(`Nie ma ${n} na ${STRONA}. Podaj ją w zmiennej środowiskowej.`);

const klucz = wynik.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (klucz.startsWith('eyJ')) {
  const { role } = JSON.parse(Buffer.from(klucz.split('.')[1], 'base64url').toString());
  if (role !== 'anon') throw new Error(`Klucz ma rolę „${role}”, a do aplikacji wolno włożyć tylko „anon”.`);
}
writeFileSync(new URL('../.env', import.meta.url), Object.entries(wynik).map(([n, w]) => `${n}=${w}\n`).join(''));
for (const [n, w] of Object.entries(wynik)) console.log(`${w ? '✓' : '–'} ${n}`);
