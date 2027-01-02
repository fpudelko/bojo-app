// The screens live in the package, so an old app keeps talking to a new
// database. `frontend/public/aplikacja.json` says from which version it still
// works; below it the app shows one button, to the store.
import { ADRESY_API } from './stale';

export type Wymagania = Record<'ios' | 'android', { minimum: string; sklep: string }>;

export function zaStara(moja: string, minimum: string): boolean {
  const [a, b] = [moja, minimum].map((w) => w.split('.').map((n) => parseInt(n, 10) || 0));
  for (let i = 0; i < 3; i += 1) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) < (b[i] ?? 0);
  }
  return false;
}

/** Store address when an update is needed. No network or a broken file: the
 *  app opens as usual, this check must never be the thing that locks it. */
export async function adresAktualizacji(system: 'ios' | 'android', wersja: string): Promise<string | null> {
  try {
    const odp = await fetch(`${ADRESY_API[0]}/aplikacja.json`, { cache: 'no-store' });
    const w = ((await odp.json()) as Wymagania)[system];
    return w.sklep && zaStara(wersja, w.minimum) ? w.sklep : null;
  } catch { return null; }
}
