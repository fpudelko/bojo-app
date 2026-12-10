'use client';

import { useEffect, useLayoutEffect } from 'react';

/**
 * LAST VIEW FIRST, FRESH DATA RIGHT AFTER (2026-12-08, owner: "długo się
 * ładują turnieje, mecze a nawet ekipy, przy każdym przełączeniu").
 *
 * A tab screen (Mecze, Turnieje, Ekipy) keeps its last answer here. Coming
 * back to the tab draws that answer at once and the query runs in the
 * background, replacing it when it lands. Two layers:
 * - memory (`Map`): switching tabs inside the app, no parsing at all;
 * - `sessionStorage`: a reload or a fresh visit in the same browser tab.
 *
 * Only for lists the user sees as "mine"; values go through JSON, so no
 * `Map`/`Set`/`Date` inside (store arrays and ISO strings).
 */
const PAMIEC = new Map<string, unknown>();
const PREFIKS = 'bojo:ekran:';

export function czytajPamiec<T>(klucz: string): T | undefined {
  if (PAMIEC.has(klucz)) return PAMIEC.get(klucz) as T;
  try {
    const zapis = window.sessionStorage.getItem(PREFIKS + klucz);
    if (zapis) {
      const wartosc = JSON.parse(zapis) as T;
      PAMIEC.set(klucz, wartosc);
      return wartosc;
    }
  } catch { /* private mode or broken JSON: wait for the query */ }
  return undefined;
}

export function zapiszPamiec<T>(klucz: string, wartosc: T): void {
  PAMIEC.set(klucz, wartosc);
  try { window.sessionStorage.setItem(PREFIKS + klucz, JSON.stringify(wartosc)); } catch { /* full storage */ }
}

/** Tests only. */
/** Test hook: drop only the in-memory copy, as a page reload does. */
export function zapomnijRam(): void { PAMIEC.clear(); }

/** Forget every saved screen (memory and this tab's storage): on sign-out. */
export function wyczyscPamiec(): void {
  PAMIEC.clear();
  try {
    const ss = window.sessionStorage;
    for (let i = ss.length - 1; i >= 0; i--) {
      const k = ss.key(i);
      if (k?.startsWith(PREFIKS)) ss.removeItem(k);
    }
  } catch { /* no storage */ }
}

/**
 * The signed-in user's id read straight from supabase-js storage, without
 * waiting for `getSession()`. On a fresh load `useAuth()` reports "loading"
 * until that promise settles (a token refresh is a network round trip), and
 * the screens used to wait for it before even looking at their cache. Queries
 * started with this id are safe: supabase-js itself waits for the session
 * before sending them, and RLS decides what comes back.
 */
export function uidZSesji(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith('sb-') || !k.endsWith('-auth-token')) continue;
      const id = JSON.parse(window.localStorage.getItem(k) ?? 'null')?.user?.id;
      if (typeof id === 'string') return id;
    }
  } catch { /* no storage */ }
  return null;
}

/**
 * Runs before the browser paints, so a cached view replaces "Ładuję…" without
 * a flash. Plain `useEffect` on the server (no layout there, and no warning).
 * Reading the cache in `useState` instead would make the first client render
 * differ from the server HTML and break hydration (React #418).
 */
export const usePrzedMalowaniem = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
