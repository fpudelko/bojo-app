// Zakładka „Więcej” na stronie turnieju (dla gościa i gracza, nie dla
// zarządzających). Od 2026-12-03 (uwaga właściciela: „za bardzo jak strona
// główna”) jasna i krótka: dwa zdania i pod nimi animacja tworzenia meczu.
export const TURNIEJ_WIECEJ = {
  etykietaZakladki: 'Więcej',
  naglowek: 'Ten turniej organizuje Bojo. Zwykłe mecze też.',
  opis: 'Dobieraj graczy albo dołączaj do otwartych meczów.',
  zorganizuj: { label: 'Zorganizuj mecz', href: '/wydarzenia/nowe' },
  dolacz: { label: 'Znajdź otwarty mecz', href: '/wydarzenia' },
} as const;
