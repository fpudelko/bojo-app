// Zakładka „Więcej” na stronie turnieju (dla gościa i gracza, nie dla
// zarządzających). Od 2026-12-03 (uwaga właściciela: „za bardzo jak strona
// główna”) krótka: dwa zdania i pod nimi animacja. Od 2026-12-05 animacja
// TURNIEJU w trzech perspektywach (`components/turnieje/animacja/`) zamiast
// animacji tworzenia meczu: kto ogląda turniej, widzi, jak wygląda jego własny.
export const TURNIEJ_WIECEJ = {
  etykietaZakladki: 'Więcej',
  naglowek: 'Ten turniej organizuje Bojo. Twój też może.',
  opis: 'Zapisy drużyn, terminarz i wyniki na żywo w jednym miejscu. Zwykłe mecze też.',
  zorganizuj: { label: 'Zorganizuj turniej', href: '/turnieje/nowe' },
  mecz: { label: 'Zorganizuj mecz', href: '/wydarzenia/nowe' },
} as const;
