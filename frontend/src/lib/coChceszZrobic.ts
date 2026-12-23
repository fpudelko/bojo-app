/**
 * „CO CHCESZ ZROBIĆ?” (2026-12-23): organizator pisze własnymi słowami,
 * aplikacja prowadzi w to miejsce albo robi to od razu. Zwykły słownik ze
 * słowami, których ludzie używają, bez AI: działa natychmiast i bez sieci,
 * a frazy bez wyniku trafiają do statystyk i mówią, czego brakuje.
 *
 * Silnik nic nie wie o turniejach: słownik jest w `content/akcjeTurnieju.ts`,
 * więc mecz albo ekipa dostaną to samo pole z własną listą czynności.
 */
export interface Czynnosc<K = unknown> {
  id: string;
  /** Czasownik na początku: „Zmień godzinę startu”. */
  nazwa: string;
  /** Gdzie to jest albo co się stanie; pod nazwą, małym drukiem. */
  gdzie: string;
  /** Słowa, którymi ludzie o to pytają (bez odmiany, liczą się początki). */
  slowa: string;
  cel: K;
}

/** Bez ogonków i wielkości liter. `ł` nie rozkłada się w NFD, stąd osobno. */
export function uprosc(s: string): string {
  return s.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

// Słowa bez treści: „jak zmienić godzinę” ma znaleźć to samo co „godzina”.
const PUSTE = new Set(['jak', 'gdzie', 'chce', 'chcialbym', 'moge', 'mozna', 'co', 'do', 'na', 'w', 'z', 'i', 'o', 'sie', 'to', 'dla', 'od', 'za', 'po', 'mi', 'a', 'czy', 'jest', 'sa', 'ustawic', 'zrobic', 'ktos', 'kogos', 'nie', 'ma', 'turniej', 'turnieju', 'turnieje', 'liga', 'ligi']);

// Czasowniki, które pasują do połowy listy: „dodać sędziego” to pytanie
// o sędziego, nie o dodawanie. Liczą się, ale rzeczownik wygrywa.
const OGOLNE = new Set(['dodac', 'dodaj', 'zmienic', 'zmien', 'wpisac', 'wpisz', 'wyslac', 'wyslij', 'usunac', 'usun', 'zobaczyc', 'pokazac', 'nowy', 'nowa', 'inny']);

function trafienie(szukane: string, slowo: string): number {
  if (slowo === szukane) return 3;
  if (slowo.startsWith(szukane)) return 2;
  // Polska odmiana zmienia końcówki, nie początki („sędziego” i „sędzia”).
  let wspolne = 0;
  while (wspolne < szukane.length && szukane[wspolne] === slowo[wspolne]) wspolne += 1;
  const prog = Math.min(5, Math.max(4, Math.min(szukane.length, slowo.length) - 1));
  return wspolne >= prog ? 1 : 0;
}

export function szukajCzynnosci<K>(fraza: string, czynnosci: readonly Czynnosc<K>[], ile = 5): Czynnosc<K>[] {
  const wszystkie = uprosc(fraza).split(' ').filter(Boolean);
  const tresc = wszystkie.filter((s) => !PUSTE.has(s));
  const szukane = tresc.length > 0 ? tresc : wszystkie;
  if (szukane.length === 0) return [];
  return czynnosci
    .map((c, i) => {
      const wNazwie = uprosc(c.nazwa).split(' ');
      const wSlowach = uprosc(c.slowa).split(' ');
      let trafione = 0;
      let punkty = 0;
      for (const s of szukane) {
        // Słownik i nazwa ważą tyle samo, nazwa rozstrzyga remisy.
        const waga = OGOLNE.has(s) ? 0.1 : 1;
        const p = Math.max(
          ...wNazwie.map((x) => trafienie(s, x) * 1.1),
          ...wSlowach.map((x) => trafienie(s, x)),
        );
        if (p > 0) { trafione += waga; punkty += p * waga; }
      }
      return { c, i, wynik: trafione * 10 + punkty };
    })
    .filter((x) => x.wynik > 0)
    .sort((a, b) => b.wynik - a.wynik || a.i - b.i)
    .slice(0, ile)
    .map((x) => x.c);
}
