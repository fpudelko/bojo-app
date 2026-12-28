// Proposed tournament format: groups of three that meet once, for one evening.
// First goes to the last 16, second to a play-off (again in threes), third is out.
// Pure functions; place, dates and money live in the database (migration 234).
import { supabase } from './supabase';

export type Wynik = [number, number];
export interface MiejsceWieczoru { druzyna: number; punkty: number; roznica: number; bramki: number }

/** Who plays whom. The loser of match one plays match two, so the last match
 *  usually still matters. After a draw a lot decides; here the second team. */
export function kolejnoscMeczow(ile: 2 | 3, pierwszy: Wynik): [number, number][] {
  if (ile === 2) return [[0, 1]];
  const przegrany = pierwszy[0] >= pierwszy[1] ? 1 : 0;
  return [[0, 1], [przegrany, 2], [1 - przegrany, 2]];
}

export function policzWieczor(ile: 2 | 3, wyniki: Wynik[]): { tabela: MiejsceWieczoru[]; remis: boolean } {
  const t = Array.from({ length: ile }, (_, druzyna): MiejsceWieczoru => ({ druzyna, punkty: 0, roznica: 0, bramki: 0 }));
  kolejnoscMeczow(ile, wyniki[0]).forEach(([a, b], k) => {
    const [x, y] = wyniki[k];
    t[a].bramki += x; t[b].bramki += y;
    t[a].roznica += x - y; t[b].roznica += y - x;
    t[a].punkty += x > y ? 3 : x === y ? 1 : 0;
    t[b].punkty += y > x ? 3 : x === y ? 1 : 0;
  });
  const cmp = (a: MiejsceWieczoru, b: MiejsceWieczoru) => b.punkty - a.punkty || b.roznica - a.roznica || b.bramki - a.bramki;
  t.sort(cmp);
  return { tabela: t, remis: t.some((x, i) => i > 0 && cmp(t[i - 1], x) === 0) };
}

export interface DrogaDruzyny { nazwa: string; kroki: string[]; wieczory: number }

/** A made-up season for 36 teams, three per group, already in finishing order. */
export function zmyslonySezon(nazwy: string[]): DrogaDruzyny[] {
  const d = nazwy.map((nazwa): DrogaDruzyny => ({ nazwa, kroki: [], wieczory: 0 }));
  const krok = (i: number, tekst: string, nowyWieczor = true) => { d[i].kroki.push(tekst); if (nowyWieczor) d[i].wieczory += 1; };
  const grupy = Array.from({ length: 12 }, (_, g) => [g * 3, g * 3 + 1, g * 3 + 2]);
  grupy.forEach((g, i) => g.forEach((t, m) => krok(t, `Grupa ${LITERY[i]}: ${['1. miejsce, awans prosto do 1/8', '2. miejsce, baraż', '3. miejsce, koniec gry'][m]}`)));
  const zBarazy = [0, 1, 2, 3].map((k) => {
    const trojka = [grupy[k][1], grupy[k + 4][1], grupy[k + 8][1]];
    const w = (k * 2 + 1) % 3;
    trojka.forEach((t, i) => krok(t, `Baraże: ${i === w ? 'zwycięstwo, awans do 1/8' : 'bez awansu, koniec gry'}`));
    return trojka[w];
  });
  const puchar = (pary: number[], runda: string, nowyWieczor = true) => {
    const dalej: number[] = [];
    for (let i = 0; i < pary.length; i += 2) {
      const a = (i * 7 + pary.length) % 4 === 0 ? 0 : 1;
      const [w, p] = [pary[i + a], pary[i + 1 - a]];
      krok(w, `${runda}: wygrana, rywal ${nazwy[p]}`, nowyWieczor);
      krok(p, `${runda}: porażka, rywal ${nazwy[w]}`, nowyWieczor);
      dalej.push(w);
    }
    return dalej;
  };
  const pierwsi = grupy.map((g) => g[0]);
  const szesnastka = [0, 1, 2, 3].flatMap((i) => [pierwsi[i], zBarazy[(i + 1) % 4]]).concat([4, 5, 6, 7].flatMap((i) => [pierwsi[i], pierwsi[i + 4]]));
  const polfinal = puchar(puchar(szesnastka, '1/8 finału'), 'Ćwierćfinał');
  const final = puchar(polfinal, 'Półfinał');
  puchar(polfinal.filter((t) => !final.includes(t)), 'Mecz o 3. miejsce', false);
  krok(puchar(final, 'Finał', false)[0], 'Mistrz turnieju', false);
  return d;
}
export const LITERY = 'ABCDEFGHIJKL';

export interface TrescTurnieju {
  tytul: string; podtytul: string; haslo: string;
  etapy: { kiedy: string; co: string }[];
  koszty: { ile: string; co: string }[];
  kosztyOpis: string;
  pytania: string[];
}
export const BEZ_SZCZEGOLOW: TrescTurnieju = { tytul: 'Turniej Bojo', podtytul: '', haslo: '', etapy: [], koszty: [], kosztyOpis: '', pytania: [] };

/** `null` when nobody has put the details in yet. */
export async function trescTurnieju(): Promise<TrescTurnieju | null> {
  const { data, error } = await supabase.from('strony_robocze').select('tresc').eq('klucz', 'turniej').maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { ...BEZ_SZCZEGOLOW, ...(data.tresc as Partial<TrescTurnieju>) } : null;
}
