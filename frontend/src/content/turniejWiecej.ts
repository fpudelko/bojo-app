// Zakładka „Więcej” na stronie turnieju (dla gościa i gracza, nie dla
// zarządzających). Od 2026-12-03 (uwaga właściciela: „za bardzo jak strona
// główna”) jasna i krótka: dwa zdania i pod nimi animacja tworzenia meczu.
export const TURNIEJ_WIECEJ = {
  etykietaZakladki: 'Więcej',
  naglowek: 'Ten turniej organizuje Bojo. Zwykłe mecze też.',
  opis: 'Dobieraj graczy albo dołączaj do otwartych gier.',
  zorganizuj: { label: 'Zorganizuj mecz', href: '/wydarzenia/nowe' },
  dolacz: { label: 'Znajdź otwartą grę', href: '/wydarzenia' },
} as const;

// Pływający pasek na dole strony turnieju (wariant C, decyzja właściciela
// 2026-12-05). Gość i gracz, nie zarządzający; nie na zakładce „Więcej”,
// gdzie to samo zaproszenie stoi w treści.
export const TURNIEJ_PASEK = {
  tytul: 'Twój mecz też w Bojo?',
  opis: 'Zbierz ekipę w 2 minuty',
  przycisk: { label: 'Zorganizuj', href: '/wydarzenia/nowe' },
  zamknij: 'Zamknij zaproszenie do końca dnia',
} as const;
