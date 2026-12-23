/** Sekcje jednego ekranu Ustawień turnieju, w kolejności na ekranie. Klucz idzie do adresu (`?tab=ustawienia&sekcja=zapisy`). */
export const SEKCJE_USTAWIEN = [
  'zapisy', 'termin', 'druzyny', 'wpisowe', 'zasady', 'boiska', 'ludzie', 'widocznosc', 'dzien', 'usun',
] as const;
export type SekcjaUstawien = (typeof SEKCJE_USTAWIEN)[number];

export function czySekcja(x: string | null | undefined): x is SekcjaUstawien {
  return !!x && (SEKCJE_USTAWIEN as readonly string[]).includes(x);
}
