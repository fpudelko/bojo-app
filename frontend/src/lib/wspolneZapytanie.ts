// JEDNO ZAPYTANIE DLA KILKU CZYTELNIKÓW NARAZ (2026-12-07).
//
// Liczniki dolnego paska liczą się z kilku funkcji, które pod spodem pytają
// bazę o TO SAMO: „Mecze” (`policzNadchodzaceMoje`) i rozmowy meczów
// (`wszystkieRozmowyMeczow`) obie wołają `getMyActiveEventIds()`, a kropka
// i dymek „nowa gra w ekipie” obie `getGroupEventsForNew()`. Przy każdym
// przeliczeniu leciały więc po dwa identyczne zapytania.
//
// Tu wynik żyje przez czas zapytania i chwilę po nim (domyślnie 1 s), czyli
// dokładnie tyle, ile trwa jedno przeliczenie. To nie jest pamięć podręczna:
// po sekundzie każde wołanie pyta bazę na świeżo, więc zapis na mecz czy
// wejście do ekipy widać w następnym przeliczeniu jak dotąd.

const wpisy = new Map<string, { obietnica: Promise<unknown>; wazneDo: number }>();

export function wspolneNaChwile<T>(klucz: string, pobierz: () => Promise<T>, poZakonczeniuMs = 1000): Promise<T> {
  const teraz = Date.now();
  const wpis = wpisy.get(klucz);
  if (wpis && wpis.wazneDo > teraz) return wpis.obietnica as Promise<T>;
  const obietnica = pobierz();
  const nowy = { obietnica, wazneDo: Number.POSITIVE_INFINITY };
  wpisy.set(klucz, nowy);
  obietnica.then(
    () => { nowy.wazneDo = Date.now() + poZakonczeniuMs; },
    // Błąd nie zostaje: następne wołanie spróbuje od nowa.
    () => { if (wpisy.get(klucz) === nowy) wpisy.delete(klucz); },
  );
  return obietnica;
}

/** Dla testów: każdy test zaczyna bez wyników poprzedniego. */
export function wyczyscWspolne(): void {
  wpisy.clear();
}
