import { czyLiga, type OkresTurnieju } from '@/lib/rodzajTurnieju';

// Zakładka „Więcej” na stronie turnieju (dla gościa i gracza, nie dla
// zarządzających). Od 2026-12-03 (uwaga właściciela: „za bardzo jak strona
// główna”) krótka: dwa zdania i pod nimi animacja. Od 2026-12-05 animacja
// TURNIEJU w trzech perspektywach (`components/turnieje/animacja/`) zamiast
// animacji tworzenia meczu: kto ogląda turniej, widzi, jak wygląda jego własny.
export const TURNIEJ_WIECEJ = {
  // „O Bojo” (2026-12-10): „Więcej” obiecywało więcej o TYM turnieju,
  // a „organizuje Bojo” czytało się tak, jakby organizatorem było Bojo.
  etykietaZakladki: 'O Bojo',
  naglowek: 'Ten turniej działa na Bojo. Twój też może.',
  naglowekLigi: 'Ta liga działa na Bojo. Twoja też może.',
  opis: 'Zapisy drużyn, terminarz i wyniki na żywo w jednym miejscu. Zwykłe mecze też.',
  zorganizuj: { label: 'Zorganizuj turniej', href: '/turnieje/nowe' },
  mecz: { label: 'Zorganizuj mecz', href: '/wydarzenia/nowe' },
} as const;

// Pływający pasek na dole strony turnieju (wariant C, decyzja właściciela
// 2026-12-05). Gość i gracz, nie zarządzający; nie na zakładce „Więcej”,
// gdzie to samo zaproszenie stoi w treści.
export const TURNIEJ_PASEK = {
  tytul: 'Twój mecz też w Bojo?',
  // Not "w 2 minuty" (owner, 2026-12-11): creating takes two minutes,
  // gathering the squad does not.
  opis: 'Utwórz mecz i zbierz skład',
  przycisk: { label: 'Zorganizuj', href: '/wydarzenia/nowe' },
  zamknij: 'Zamknij zaproszenie do końca dnia',
} as const;

// A league says „liga”, not „turniej” (2026-12-11).
export function naglowekTurniejWiecej(okres?: OkresTurnieju | null): string {
  return czyLiga(okres) ? TURNIEJ_WIECEJ.naglowekLigi : TURNIEJ_WIECEJ.naglowek;
}
