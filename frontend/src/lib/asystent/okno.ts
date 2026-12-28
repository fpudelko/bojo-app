import { useSyncExternalStore } from 'react';
import type { MeczZRozmowy } from './mecz';

/** Module store, like `lib/licznikRozmow.ts`: the buttons live in headers of
 *  many screens, the panel in the layout, the receiver in the wizard. */
let otwarte = false;
let doKreatora: MeczZRozmowy | null = null;
const sluchacze = new Set<() => void>();
const powiadom = () => sluchacze.forEach((f) => f());
const subskrybuj = (f: () => void) => {
  sluchacze.add(f);
  return () => { sluchacze.delete(f); };
};

export function ustawOknoAsystenta(v: boolean): void {
  if (v === otwarte) return;
  otwarte = v;
  powiadom();
}
export function useOknoAsystenta(): boolean {
  return useSyncExternalStore(subskrybuj, () => otwarte, () => false);
}

/** Only for a place missing from the catalogue: it needs a pin on the map. */
export function przekazDoKreatora(p: MeczZRozmowy): void {
  doKreatora = p;
  powiadom();
}
export function useMeczDoKreatora(): MeczZRozmowy | null {
  return useSyncExternalStore(subskrybuj, () => doKreatora, () => null);
}
export function odebranoWKreatorze(): void {
  doKreatora = null;
  powiadom();
}
