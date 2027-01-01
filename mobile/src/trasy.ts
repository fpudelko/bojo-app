// Route table built from the website's `src/app/**/page.tsx`, so a new screen on
// the website is a new screen in the app without anyone remembering about it.
import type { ComponentType } from 'react';

export type Parametry = Record<string, string>;
type Strona = ComponentType<{ params: Parametry; searchParams: Parametry }>;
export interface Trasa { wzor: string[]; wczytaj: () => Promise<{ default: Strona }> }

// Left to the browser: admin, SEO pages, print and TV screens, venue owners.
const PLIKI = import.meta.glob<{ default: Strona }>([
  '../../frontend/src/app/**/page.tsx',
  '!../../frontend/src/app/page.tsx',
  '!../../frontend/src/app/{admin,makiety,tv,widget,obiekt,boiska,organizuj-turniej,o-bojo,dlaczego-bojo,kalkulator-kosztow-boiska,rezerwacje}/**',
  '!../../frontend/src/app/boisko/*/rezerwuj/**',
  '!../../frontend/src/app/\\[sport\\]/**',
  '!../../frontend/src/app/turnieje/*/{plakat,raport,instrukcja,ekran}/**',
]);

export function wzorZPliku(plik: string): string[] {
  return plik.replace(/^.*\/src\/app\//, '').replace(/\/?page\.tsx$/, '').split('/');
}

const zmienny = (s: string) => s.startsWith('[');

/** Static segments win over dynamic ones, as in Next. */
export function kolejnosc(a: string[], b: string[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
    if (zmienny(a[i]) !== zmienny(b[i])) return zmienny(a[i]) ? 1 : -1;
  }
  return 0;
}

export function pasuje(wzor: string[], sciezka: string): Parametry | null {
  const seg = sciezka.split('/').filter(Boolean);
  if (seg.length !== wzor.length) return null;
  const p: Parametry = {};
  for (let i = 0; i < wzor.length; i += 1) {
    if (zmienny(wzor[i])) {
      try { p[wzor[i].slice(1, -1)] = decodeURIComponent(seg[i]); } catch { return null; }
    } else if (wzor[i] !== seg[i]) return null;
  }
  return p;
}

export const TRASY: Trasa[] = Object.entries(PLIKI)
  .map(([plik, wczytaj]) => ({ wzor: wzorZPliku(plik), wczytaj }))
  .sort((a, b) => kolejnosc(a.wzor, b.wzor));

export function znajdzTrase(sciezka: string): { trasa: Trasa; params: Parametry } | null {
  for (const trasa of TRASY) {
    const params = pasuje(trasa.wzor, sciezka);
    if (params) return { trasa, params };
  }
  return null;
}

/** Whether the app has this screen. `/ligi/*` are tournaments (middleware). */
export function jestWAplikacji(sciezka: string): boolean {
  return sciezka === '/' || znajdzTrase(sciezka.replace(/^\/ligi(?=\/|$)/, '/turnieje')) !== null;
}
