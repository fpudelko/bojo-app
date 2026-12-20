// Normalizacja tekstu pod wyszukiwanie.
//
// Powód istnienia: filtrowanie na /wydarzenia robiło `includes` na surowym
// stringu, więc wpisanie "pilka" nie znajdowało "piłka nożna", a "zlota"
// nie znajdowało "Złota". Na telefonie z klawiaturą bez polskich znaków
// (albo po prostu w pośpiechu) to znaczyło "brak wyników" na pełnej liście.

/**
 * Składa tekst do postaci porównywalnej: małe litery, bez polskich ogonków,
 * ze spacjami zachowanymi.
 *
 *   foldText('Piłka Nożna')  → 'pilka nozna'
 *   foldText('Żółć')         → 'zolc'
 *
 * Ta sama technika co `slugify()` w lib/utils.ts (`ł` trzeba podmienić ręcznie,
 * bo w przeciwieństwie do ą/ę/ó nie rozkłada się przez NFD na literę + znak
 * diakrytyczny), ale bez zamiany spacji na myślniki — tu porównujemy frazy,
 * nie budujemy adresu URL.
 */
export function foldText(s: string): string {
  return s
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Czy `haystack` zawiera `needle`, ignorując wielkość liter i ogonki. */
export function foldedIncludes(haystack: string | null | undefined, needle: string): boolean {
  if (!haystack) return false;
  return foldText(haystack).includes(needle);
}

/** Edit distance with swapped neighbours counted as one typo (optimal string
 *  alignment): "Poznna" → "Poznan" is one slip of the finger, not two. */
function odleglosc(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const koszt = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + koszt);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

/**
 * „Chodziło Ci o Poznań?” — the closest known place name for a search that
 * found nothing (Lovable audit F5: "Poznna" ended on "Nic nie pasuje do
 * filtrów", as if there were no matches in Poznań at all).
 *
 * Compares whole words of each candidate, so "Orlik Malta" is found by
 * "malat". One typo per four letters, never for queries under four letters
 * (two letters are one typo away from half the dictionary). Returns the
 * candidate as written (with Polish letters), or `null`.
 */
export function podpowiedzLiterowki(zapytanie: string, kandydaci: ReadonlyArray<string | null | undefined>): string | null {
  const q = foldText(zapytanie);
  if (q.length < 4) return null;
  const limit = Math.max(1, Math.floor(q.length / 4));
  let najlepszy: { nazwa: string; d: number } | null = null;
  for (const k of kandydaci) {
    if (!k) continue;
    const slowa = [foldText(k), ...foldText(k).split(' ')];
    for (const s of slowa) {
      if (!s || s === q) continue;
      const d = odleglosc(q, s);
      if (d <= limit && (!najlepszy || d < najlepszy.d)) {
        // Suggest the word the query resembles, written as in the data.
        const oryginal = s === foldText(k) ? k : k.split(/\s+/).find((x: string) => foldText(x) === s) ?? k;
        najlepszy = { nazwa: oryginal, d };
      }
    }
  }
  return najlepszy?.nazwa ?? null;
}
