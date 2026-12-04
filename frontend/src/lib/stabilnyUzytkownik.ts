import type { User } from '@supabase/supabase-js';

/**
 * Zwraca POPRZEDNI obiekt użytkownika, gdy nowy niesie dokładnie to samo.
 *
 * Supabase oddaje świeży obiekt `user` przy każdym zdarzeniu: `getSession()`
 * na starcie, zaraz po nim `INITIAL_SESSION`, potem `TOKEN_REFRESHED`
 * i `SIGNED_IN` przy powrocie do karty. Dla Reacta to za każdym razem „inny
 * użytkownik”, więc każdy efekt z `[user]` w zależnościach pobierał dane od
 * nowa. Zmierzone 2026-12-04 na `/moje-gry`: 69 zapytań przy jednym wejściu,
 * prawie każde dwa razy. Zmiana treści (imię, awatar po `updateUser`) dalej
 * daje nowy obiekt, więc nic się nie zatrzymuje na starych danych.
 */
export function stabilnyUzytkownik(poprzedni: User | null, nowy: User | null): User | null {
  if (!poprzedni || !nowy || poprzedni.id !== nowy.id) return nowy;
  return JSON.stringify(poprzedni) === JSON.stringify(nowy) ? poprzedni : nowy;
}
