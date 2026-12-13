/**
 * Ile kolumn ma siatka miejsc (kółek) na liczniku meczu.
 *
 * Kółka mają stały rozmiar (24 px, na najwęższym telefonie zwężają się same,
 * `minmax(0, 1.5rem)`), a rzędy są WYRÓWNANE: 14 miejsc to dwa rzędy po 7,
 * nie 10 + 4. Najwyżej 10 w rzędzie, czyli mecz 5 na 5 dalej mieści się
 * w jednym (10 × 24 px + 9 × 4 px = 276 px na karcie 360-pikselowego
 * telefonu). Zgłoszone przez właściciela 2026-12-13: dziesięć kolumn
 * rozciągniętych na całą szerokość karty zajmowało pół ekranu.
 */
export const MAKS_SLOTOW_W_RZEDZIE = 10;

export function kolumnySlotow(liczbaMiejsc: number): number {
  if (!Number.isFinite(liczbaMiejsc) || liczbaMiejsc <= 0) return 1;
  const rzedy = Math.ceil(liczbaMiejsc / MAKS_SLOTOW_W_RZEDZIE);
  return Math.ceil(liczbaMiejsc / rzedy);
}
