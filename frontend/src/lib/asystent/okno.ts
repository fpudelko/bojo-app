import { useSyncExternalStore } from 'react';

/** Module store, like `lib/licznikRozmow.ts`: the buttons live in headers of
 *  many screens, the panel in the layout. */
let otwarte = false;
/** What the person came for: to create something, or to ask. Changes the
 *  opening screen only; either conversation can do both. */
export type TrybAsystenta = 'nowy' | 'pytanie';
let tryb: TrybAsystenta = 'nowy';
const sluchacze = new Set<() => void>();
const powiadom = () => sluchacze.forEach((f) => f());
const subskrybuj = (f: () => void) => {
  sluchacze.add(f);
  return () => { sluchacze.delete(f); };
};

export function ustawOknoAsystenta(v: boolean, nowyTryb: TrybAsystenta = tryb): void {
  if (v === otwarte && nowyTryb === tryb) return;
  otwarte = v;
  tryb = nowyTryb;
  powiadom();
}
export function useOknoAsystenta(): boolean {
  return useSyncExternalStore(subskrybuj, () => otwarte, () => false);
}
export function useTrybAsystenta(): TrybAsystenta {
  return useSyncExternalStore(subskrybuj, () => tryb, () => 'nowy');
}
