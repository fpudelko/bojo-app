/**
 * Where every knockout match sits in the drawn bracket (2026-12-23).
 *
 * Columns come from the PHASE, not from `kolejka`: a hand-made schedule gives
 * the semi-finals, the third-place match and the final one round number, and
 * all four used to land in a single narrow "Półfinał" column.
 * Rows come from "winner of match X" links, so a match always stands between
 * the two that feed it. No DOM measuring: a cell in column c spans 2^c rows,
 * which puts its feeders at 25% and 75% of its own height.
 */
import type { MeczFaza, TurniejMecz } from '@/types';

const FAZY: readonly MeczFaza[] = ['1/32', '1/16', '1/8', 'cwierc', 'polfinal', 'final'];

export interface PoleDrabinki {
  mecz: TurniejMecz;
  /** From 0. */
  kolumna: number;
  /** First row, from 0. */
  wiersz: number;
  rozpietosc: number;
  /** A line comes in from the feeder of side A (upper) / B (lower). */
  liniaA: boolean;
  liniaB: boolean;
  /** A line goes out to the next round. */
  liniaDalej: boolean;
}

export interface UkladDrabinki {
  rundy: MeczFaza[];
  liczbaWierszy: number;
  pola: PoleDrabinki[];
  /** Third-place and other matches of the losers: outside the tree. */
  oMiejsca: TurniejMecz[];
}

export function ulozDrabinke(mecze: readonly TurniejMecz[]): UkladDrabinki {
  const poNumerze = [...mecze].sort((a, b) => a.numer - b.numer);
  const pozaDrzewem = (m: TurniejMecz) =>
    !FAZY.includes(m.faza) || m.zrodloATyp === 'przegrany' || m.zrodloBTyp === 'przegrany';
  const oMiejsca = poNumerze.filter(pozaDrzewem);
  const glowne = poNumerze.filter((m) => !pozaDrzewem(m));
  const rundy = FAZY.filter((f) => glowne.some((m) => m.faza === f));
  const kolumna = (m: TurniejMecz) => rundy.indexOf(m.faza);
  const poId = new Map(glowne.map((m) => [m.id, m]));

  const zasilajacy = (m: TurniejMecz, id: string | undefined) => {
    const z = id ? poId.get(id) : undefined;
    return z && kolumna(z) === kolumna(m) - 1 ? z : undefined;
  };

  const pola: PoleDrabinki[] = [];
  const ulozone = new Set<string>();
  let liczbaWierszy = 0;

  const zajete = (k: number, od: number, ile: number) =>
    pola.some((p) => p.kolumna === k && p.wiersz < od + ile && od < p.wiersz + p.rozpietosc);

  const postaw = (m: TurniejMecz, wiersz: number, liniaDalej: boolean) => {
    const k = kolumna(m);
    const rozpietosc = 2 ** k;
    ulozone.add(m.id);
    const pole: PoleDrabinki = { mecz: m, kolumna: k, wiersz, rozpietosc, liniaA: false, liniaB: false, liniaDalej };
    pola.push(pole);
    liczbaWierszy = Math.max(liczbaWierszy, wiersz + rozpietosc);
    const a = zasilajacy(m, m.zrodloAMeczId);
    if (a && !ulozone.has(a.id)) {
      pole.liniaA = true;
      postaw(a, wiersz, true);
    }
    const b = zasilajacy(m, m.zrodloBMeczId);
    if (b && !ulozone.has(b.id)) {
      pole.liniaB = true;
      postaw(b, wiersz + rozpietosc / 2, true);
    }
  };

  // From the final backwards. A match nobody links to (the organiser typed the
  // teams in) takes the first free place in its column and gets NO line: the
  // drawing must not invent who plays the winner.
  for (let k = rundy.length - 1; k >= 0; k--) {
    for (const m of glowne) {
      if (kolumna(m) !== k || ulozone.has(m.id)) continue;
      let wiersz = 0;
      while (zajete(k, wiersz, 2 ** k)) wiersz += 2 ** k;
      postaw(m, wiersz, false);
    }
  }

  pola.sort((x, y) => x.kolumna - y.kolumna || x.wiersz - y.wiersz);
  return { rundy, liczbaWierszy, pola, oMiejsca };
}
