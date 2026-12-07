// PAMIĘĆ DANYCH TURNIEJU MIĘDZY EKRANAMI (2026-12-07, „za każdym razem
// zaciąga na nowo przy przechodzeniu po zakładkach”).
//
// Strona turnieju, panel („Prowadź”, „Ustawienia”), mecz i drużyna to cztery
// osobne trasy. Każda przy wejściu startowała z pustym stanem: ekran „Ładuję…”
// i od zera te same zapytania (turniej, drużyny, mecze, grupy, areny), choć
// sekundę wcześniej poprzedni ekran miał je w pamięci. Turniej na 8 drużyn to
// kilkadziesiąt wierszy, więc czekanie nie wynikało z ilości danych, tylko
// z rund do bazy powtarzanych przy KAŻDYM przejściu.
//
// Zasada: nieaktualne, ale natychmiast. Każdy odczyt z `lib/turnie*` zapisuje
// tu swój wynik; ekran wchodzi od razu z tym, co już widziano, i w tle pyta
// bazę o świeży stan (dokładnie tak jak wcześniej, tylko bez zasłony).
// Pamięć żyje w karcie przeglądarki do przeładowania, na serwerze jest pusta
// (odczyty i tak idą wyłącznie z efektów po montażu), więc pierwszy render po
// przeładowaniu jest taki sam po obu stronach i nie psuje hydracji.
//
// Wylogowanie czyści całość (`lib/auth.tsx`): składy drużyn i role w turnieju
// widzi tylko zalogowany.

const pamiec = new Map<string, unknown>();
/** Kilkanaście turniejów w jednej karcie to dużo; starsze wypadają. */
const LIMIT = 400;

export const kluczTurnieju = {
  turniej: (id: string) => `turniej:${id}`,
  druzyny: (turniejId: string) => `druzyny:${turniejId}`,
  druzynyZeSkladem: (turniejId: string) => `druzyny+sklad:${turniejId}`,
  druzyna: (druzynaId: string) => `druzyna:${druzynaId}`,
  mecze: (turniejId: string) => `mecze:${turniejId}`,
  mecz: (meczId: string) => `mecz:${meczId}`,
  grupy: (turniejId: string) => `grupy:${turniejId}`,
  areny: (turniejId: string) => `areny:${turniejId}`,
  przerwy: (turniejId: string) => `przerwy:${turniejId}`,
  zdarzenia: (turniejId: string) => `zdarzenia:${turniejId}`,
  zdarzeniaMeczu: (meczId: string) => `zdarzenia-meczu:${meczId}`,
  osoby: (turniejId: string) => `osoby:${turniejId}`,
  mojaOsoba: (turniejId: string, userId: string) => `moja-osoba:${turniejId}:${userId}`,
  mojaDruzyna: (turniejId: string, userId: string) => `moja-druzyna:${turniejId}:${userId}`,
  prowadziMecz: (meczId: string) => `prowadzi:${meczId}`,
  blik: (turniejId: string) => `blik:${turniejId}`,
  ogloszenia: (turniejId: string) => `ogloszenia:${turniejId}`,
  zdjecia: (turniejId: string) => `zdjecia:${turniejId}`,
  sponsorzy: (turniejId: string) => `sponsorzy:${turniejId}`,
  organizator: (turniejId: string) => `organizator:${turniejId}`,
  admin: (userId: string) => `admin:${userId}`,
} as const;

/** Ostatnio widziana wartość albo `undefined`, gdy jeszcze jej nie pobrano
 *  (`null` to zapamiętana odpowiedź „nie ma”). Na serwerze zawsze `undefined`. */
export function zPamieci<T>(klucz: string): T | undefined {
  if (typeof window === 'undefined') return undefined;
  return pamiec.get(klucz) as T | undefined;
}

/** Zapisuje wynik odczytu i oddaje go dalej: `return zapamietaj(klucz, wynik)`. */
export function zapamietaj<T>(klucz: string, wartosc: T): T {
  if (typeof window === 'undefined') return wartosc;
  pamiec.delete(klucz); // na koniec kolejki: najstarsze wypadają pierwsze
  pamiec.set(klucz, wartosc);
  if (pamiec.size > LIMIT) {
    const najstarszy = pamiec.keys().next().value;
    if (najstarszy !== undefined) pamiec.delete(najstarszy);
  }
  return wartosc;
}

export function wyczyscPamiecTurniejow(): void {
  pamiec.clear();
}
