import { useSyncExternalStore } from 'react';

/**
 * Unread-messages count shared between the bottom bar (which already loads
 * every conversation of the signed-in user, `BottomNav`) and the "Rozmowy"
 * bubble next to the bell (`PrzyciskRozmow`). One source, so the bubble can
 * never show a different number than the `/rozmowy` screen, and no second
 * query on every screen (owner's decision 2026-12-05: Rozmowy left the bottom
 * bar for Turnieje).
 */
let wartosc = 0;
const sluchacze = new Set<() => void>();

export function ustawLicznikRozmow(n: number): void {
  if (n === wartosc) return;
  wartosc = n;
  sluchacze.forEach((f) => f());
}

function subskrybuj(f: () => void): () => void {
  sluchacze.add(f);
  return () => { sluchacze.delete(f); };
}

export function useLicznikRozmow(): number {
  return useSyncExternalStore(subskrybuj, () => wartosc, () => 0);
}
