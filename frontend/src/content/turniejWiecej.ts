// Zakładka „Więcej” na stronie turnieju (dla gościa i gracza, nie dla
// zarządzających). Nagłówek, opis i przyciski bierzemy ze strony głównej
// (`LANDING_HERO`, `LANDING_CTA`), żeby obietnica Bojo brzmiała wszędzie tak
// samo; tu siedzi wyłącznie zdanie, które łączy turniej z resztą aplikacji.
export const TURNIEJ_WIECEJ = {
  etykietaZakladki: 'Więcej',
  wstep: 'Ten turniej prowadzi Bojo. Zwykłe mecze też.',
} as const;
