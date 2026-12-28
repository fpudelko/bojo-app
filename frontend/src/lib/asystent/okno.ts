import { useSyncExternalStore } from 'react';
import type { Field } from '@/types';
import type { MeczZRozmowy, TurniejZRozmowy } from './mecz';

/** A match on its way from the conversation to the wizard. */
export interface MeczDoKreatora {
  mecz: MeczZRozmowy;
  /** Venue already confirmed by a person in the chat. */
  boisko?: Field | null;
}

export interface TurniejDoKreatora {
  turniej: TurniejZRozmowy;
  boisko?: Field | null;
}

/** Module store, like `lib/licznikRozmow.ts`: the buttons live in headers of
 *  many screens, the panel in the layout, the receiver in the wizard. */
let otwarte = false;
let doKreatora: MeczDoKreatora | null = null;
let turniejDoKreatora: TurniejDoKreatora | null = null;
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

export function przekazDoKreatora(p: MeczDoKreatora): void {
  doKreatora = p;
  powiadom();
}
export function useMeczDoKreatora(): MeczDoKreatora | null {
  return useSyncExternalStore(subskrybuj, () => doKreatora, () => null);
}
export function odebranoWKreatorze(): void {
  doKreatora = null;
  powiadom();
}

export function przekazTurniej(p: TurniejDoKreatora): void {
  turniejDoKreatora = p;
  powiadom();
}
export function useTurniejDoKreatora(): TurniejDoKreatora | null {
  return useSyncExternalStore(subskrybuj, () => turniejDoKreatora, () => null);
}
export function odebranoTurniej(): void {
  turniejDoKreatora = null;
  powiadom();
}
