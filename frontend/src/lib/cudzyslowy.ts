/**
 * Polskie cudzysłowy w nazwach obiektów: `"Orlik" w dzielnicy Wilanów`
 * → `„Orlik” w dzielnicy Wilanów`.
 *
 * Nazwy boisk przychodzą z OpenStreetMap z prostym `"` albo angielskim `“…”`,
 * a ta sama nazwa raz stała w tytule strony z prostymi, raz na liście
 * z polskimi (przegląd bojo.pl 2026-12-18). Zamieniamy przy WYŚWIETLANIU,
 * w mapperach wierszy; dane w bazie zostają, jak przyszły z importu, więc
 * kolejny import niczego nie rozjedzie. Adres strony się nie zmienia:
 * `slugify()` i tak wycina każdy cudzysłów.
 *
 * Zamieniamy tylko PARY. Pojedynczy znak (cal, sekunda, literówka) zostaje.
 */
export function polskieCudzyslowy(tekst: string): string;
export function polskieCudzyslowy(tekst: string | null | undefined): string | null | undefined;
export function polskieCudzyslowy(tekst: string | null | undefined): string | null | undefined {
  if (!tekst) return tekst;
  return tekst.replace(/["“]([^"“”\n]+)["”]/g, '„$1”');
}
