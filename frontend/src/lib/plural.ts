// Polska odmiana rzeczownika przez liczbę.
//
// Powód istnienia: w trzech miejscach w kodzie stała reguła `n < 5`, która jest
// poprawna tylko dla 1-9. Dla 12, 13, 14 dawała formę "mecze" zamiast "meczów",
// a dla 22, 23, 24 odwrotnie. Reguła polska patrzy na ostatnią cyfrę ORAZ na
// przedostatnią: nastolatki (11-14) zawsze biorą formę mnogą dopełniaczową.
//
// Formę dopełniacza dla "mecz" ujednolicono 2026-09-15 na "meczów" (zgłoszone
// w przeglądzie). Słowniki dopuszczają obie, "meczów" jest tą dominującą —
// a mieszanie ich w jednej aplikacji czyta się jak literówka.

/**
 * Zwraca właściwą formę rzeczownika dla liczby `n`.
 *
 *   plural(1,  'mecz', 'mecze', 'meczów') → 'mecz'
 *   plural(3,  'mecz', 'mecze', 'meczów') → 'mecze'
 *   plural(13, 'mecz', 'mecze', 'meczów') → 'meczów'   ← tu psuła się reguła `n < 5`
 *   plural(22, 'mecz', 'mecze', 'meczów') → 'mecze'
 */
export function plural(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(Math.trunc(n));
  if (abs === 1) return one;

  const last = abs % 10;
  const lastTwo = abs % 100;

  // 11-14 to wyjątek: mimo końcówki 2/3/4 biorą formę "many".
  if (lastTwo >= 12 && lastTwo <= 14) return many;
  if (last >= 2 && last <= 4) return few;
  return many;
}

/**
 * Liczba zapisana po polsku: od 10 000 w górę grupy po trzy cyfry rozdziela
 * twarda spacja („17 797”), poniżej bez odstępu („1500”), jak w polskiej
 * normie i w `toLocaleString('pl-PL')`. Ręcznie, nie przez `Intl`: serwer
 * i przeglądarka muszą dać ten sam znak, inaczej rozjeżdża się hydracja.
 * Ułamki i liczby nieskończone zwraca bez zmian.
 */
export function liczba(n: number): string {
  if (!Number.isInteger(n) || Math.abs(n) < 10000) return String(n);
  const znak = n < 0 ? '-' : '';
  return znak + String(Math.abs(n)).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
}

/** To samo, ale z liczbą z przodu: withCount(3, 'mecz', 'mecze', 'meczów') → '3 mecze'. */
export function withCount(n: number, one: string, few: string, many: string): string {
  return `${liczba(n)} ${plural(n, one, few, many)}`;
}
