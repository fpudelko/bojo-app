'use client';

import { useEffect, useState } from 'react';
import type L from 'leaflet';

/**
 * From 1024 px (Tailwind `lg`) the search screens show the list and the map
 * side by side, with no "Lista | Mapa" switch (owner, 2026-12-18). The list
 * can be collapsed so the map takes the whole width; the choice is shared by
 * both search screens and remembered in this browser.
 */
export const MEDIA_LISTA_OBOK_MAPY = '(min-width: 1024px)';
const KLUCZ = 'bojo-szukaj-lista-zwinieta';

export function useListaObokMapy() {
  // false on the server and in the first client render: no hydration mismatch.
  const [szeroki, ustawSzeroki] = useState(false);
  const [zwinieta, ustawZwinieta] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia?.(MEDIA_LISTA_OBOK_MAPY);
    if (!mq) return;
    const sync = () => ustawSzeroki(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    try { ustawZwinieta(localStorage.getItem(KLUCZ) === '1'); } catch { /* private mode */ }
  }, []);

  const przelacz = () => ustawZwinieta((z) => {
    const nowa = !z;
    try { localStorage.setItem(KLUCZ, nowa ? '1' : '0'); } catch { /* private mode */ }
    return nowa;
  });

  return { szeroki, zwinieta, przelacz };
}

/**
 * Leaflet measures its container once. When the list next to it collapses or
 * comes back, the container changes width without a window resize, and
 * without `invalidateSize()` the tiles stay cut to the old size.
 */
export function useMapaDopasowanaDoRozmiaru(map: L.Map | null) {
  useEffect(() => {
    if (!map || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);
}
