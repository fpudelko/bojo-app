import { useSyncExternalStore } from 'react';

/** Module store, like `lib/licznikRozmow.ts`: the buttons live in headers of
 *  many screens, the panel in the layout. */
let otwarte = false;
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
