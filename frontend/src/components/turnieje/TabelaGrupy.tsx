// Tabela ligowa/grupowa — czysta prezentacja `WierszTabeli[]` już posortowanych
// przez `posortujTabele()` (lib/turniejTabela.ts). Kolumny skrócone (M/Z/R/P/B/Pkt,
// w siatkówce S i MP zamiast B)
// z pełnym opisem w `title`, żeby zmieściła się na najmniejszym telefonie bez
// przewijania w bok.
import Link from 'next/link';
import type { WierszTabeli } from '@/types';
import { miejscaWTabeli, type WynikFormy } from '@/lib/turniejTabela';
import FormaDruzyny from './FormaDruzyny';

export interface TabelaGrupyProps {
  /** Adres ekranu drużyny: nazwa w tabeli staje się odnośnikiem (2026-11-28).
   *  Bez tej funkcji nazwa jest zwykłym tekstem (np. na ekranie na halę). */
  hrefDruzyny?: (druzynaId: string) => string;
  wiersze: readonly WierszTabeli[];
  /** Drużyna zalogowanego: obwódka wiersza i nazwa w kolorze marki, bez napisu (2026-11-25). */
  mojaDruzynaId?: string;
  /**
   * Ile pierwszych miejsc awansuje — podświetla wiersz i dokłada pionowy pasek
   * przy pozycji.
   *
   * SAM ZNACZNIK NIE WYSTARCZA: tło mówi „te wiersze są inne" i zostawia
   * czytającego z pytaniem, czym inne. Podpis dokłada WYWOŁUJĄCY, raz pod
   * kompletem tabel (`opisAwansu()` w `lib/turniejTabela.ts`) — powtórzony przy
   * każdej grupie czytałby się jak informacja o tej jednej grupie.
   */
  awansujeZGrupy?: number;
  /**
   * Same M, B i Pkt (panel organizatora na komputerze, 2026-11-21): tabele
   * wszystkich grup stoją tam w wąskiej kolumnie obok terminarza, a o awansie
   * decydują punkty i bilans. Z/R/P są na stronie turnieju.
   */
  kompakt?: boolean;
  /** Zdanie organizatora pod tabelą (179), np. jak rozstrzygnięto remis. */
  komentarz?: string;
  /** Siatkówka (200): zamiast bilansu bramek bilans setów i małe punkty,
   *  bo to one rozstrzygają kolejność przy równych punktach. */
  setowy?: boolean;
  /** Ostatnie mecze drużyny jako W/R/P (`formaDruzyn()`), pod nazwą w wierszu.
   *  Pod nazwą, nie w osobnej kolumnie: na 360 px tabela już ledwo się mieści. */
  forma?: ReadonlyMap<string, readonly WynikFormy[]>;
}

export default function TabelaGrupy({ wiersze, awansujeZGrupy, kompakt, komentarz, mojaDruzynaId, hrefDruzyny, setowy, forma }: TabelaGrupyProps) {
  if (wiersze.length === 0) {
    return <p className="py-6 text-center text-sm text-slate-400">Jeszcze żaden mecz nie został rozegrany.</p>;
  }

  // BEFORE THE FIRST RESULT (audit 2026-12-10): a grid of zeros with
  // M/Z/R/P/B/Pkt looked like a broken table to someone who does not read
  // tables, and the positions 1-4 ranked nothing. Until a match counts, the
  // group is just its teams.
  if (wiersze.every((w) => w.mecze === 0)) {
    return (
      <div className="space-y-1.5" data-tabela-przed-startem>
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-100 bg-white text-sm dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-800">
          {wiersze.map((w) => (
            <li key={w.druzynaId} className={`px-3 py-2.5 ${w.druzynaId === mojaDruzynaId ? 'font-bold text-primary-600' : 'font-medium text-ink'}`}>
              {hrefDruzyny ? <Link href={hrefDruzyny(w.druzynaId)} className="hover:underline">{w.nazwa}</Link> : w.nazwa}
            </li>
          ))}
        </ul>
        <p className="text-xs text-slate-500 dark:text-slate-400">Tabela pojawi się po pierwszym wyniku.</p>
        {komentarz && <p className="text-xs text-slate-500 dark:text-slate-400">{komentarz}</p>}
      </div>
    );
  }

  // Znacznik ma sens tylko wtedy, gdy KTOŚ ODPADA. Przy grupie trzyosobowej,
  // z której awansuje trójka, podświetlenie całej tabeli nie niesie informacji.
  const miejscaAwansu = awansujeZGrupy && awansujeZGrupy < wiersze.length ? awansujeZGrupy : 0;
  const awansuje = (i: number) => i < miejscaAwansu;
  // Remis: to samo miejsce dla drużyn z identycznym bilansem (2026-11-21).
  const miejsca = miejscaWTabeli(wiersze);
  const exAequo = miejsca.some((m, i) => i > 0 && m === miejsca[i - 1]);

  return (
    <div className="space-y-1.5">
    <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-100 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-300">
            <th className="px-2 py-2 text-left font-medium">#</th>
            <th className="px-2 py-2 text-left font-medium">Drużyna</th>
            <th className="px-1.5 py-2 text-center font-medium" title="Mecze">M</th>
            {!kompakt && <th className="px-1.5 py-2 text-center font-medium" title="Zwycięstwa">Z</th>}
            {!kompakt && <th className="px-1.5 py-2 text-center font-medium" title="Remisy">R</th>}
            {!kompakt && <th className="px-1.5 py-2 text-center font-medium" title="Porażki">P</th>}
            {setowy ? (
              <>
                <th className="px-1.5 py-2 text-center font-medium" title="Sety wygrane i przegrane">S</th>
                <th className="px-1.5 py-2 text-center font-medium" title="Małe punkty: zdobyte i stracone">MP</th>
              </>
            ) : (
              <th className="px-1.5 py-2 text-center font-medium" title="Bilans bramek">B</th>
            )}
            <th className="px-2 py-2 text-center font-medium" title="Punkty">Pkt</th>
          </tr>
        </thead>
        <tbody>
          {wiersze.map((w, i) => (
            <tr
              key={w.druzynaId}
              className={[
                'border-b border-slate-50 dark:border-slate-700/60 last:border-0',
                awansuje(i) ? 'bg-primary-50/50 dark:bg-primary-950/20' : '',
                w.druzynaId === mojaDruzynaId ? 'outline outline-2 -outline-offset-2 outline-primary-500' : '',
              ].join(' ')}
            >
              <td
                className={[
                  'px-2 py-2 text-slate-400',
                  // Pasek przy numerze pozycji, nie obwódka wiersza: `border` na
                  // `<tr>` nie rysuje się przy `border-collapse`, a pasek działa
                  // też dla kogoś, kto nie odróżnia bladego tła od białego.
                  awansuje(i) ? 'border-l-[3px] border-primary-600 font-semibold text-primary-700 dark:text-primary-400' : '',
                ].join(' ')}
              >
                {miejsca[i]}
              </td>
              <td className={`min-w-0 ${kompakt ? '' : 'max-w-[9rem]'} break-words px-2 py-2.5 leading-5 ${w.druzynaId === mojaDruzynaId ? 'font-bold text-primary-800 dark:text-primary-300' : 'font-medium text-ink'}`}>
                {hrefDruzyny ? (
                  <Link prefetch={false} href={hrefDruzyny(w.druzynaId)} className="underline decoration-slate-300 decoration-dotted underline-offset-4 hover:text-primary-700 dark:decoration-slate-600">
                    {w.nazwa}
                  </Link>
                ) : w.nazwa}
                {w.rozstrzygnietyRecznie && <span className="ml-1 text-xs text-slate-400" title="Pozycja ustawiona ręcznie">*</span>}
                {!kompakt && forma?.get(w.druzynaId)?.length ? (
                  <span className="mt-1 block"><FormaDruzyny forma={forma.get(w.druzynaId)!} /></span>
                ) : null}
              </td>
              <td className="px-1.5 py-2 text-center text-slate-600 dark:text-slate-300">{w.mecze}</td>
              {!kompakt && <td className="px-1.5 py-2 text-center text-slate-600 dark:text-slate-300">{w.wygrane}</td>}
              {!kompakt && <td className="px-1.5 py-2 text-center text-slate-600 dark:text-slate-300">{w.remisy}</td>}
              {!kompakt && <td className="px-1.5 py-2 text-center text-slate-600 dark:text-slate-300">{w.przegrane}</td>}
              <td className="px-1.5 py-2 text-center text-slate-600 dark:text-slate-300">
                {w.bramkiZdobyte}:{w.bramkiStracone}
              </td>
              {setowy && (
                <td className="whitespace-nowrap px-1.5 py-2 text-center text-slate-600 dark:text-slate-300">
                  {w.malePunktyZdobyte}:{w.malePunktyStracone}
                </td>
              )}
              <td className="px-2 py-2 text-center font-semibold text-ink">{w.punkty}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
      {exAequo && (
        <p className="px-1 text-xs text-slate-500 dark:text-slate-400">
          Ten sam numer miejsca: drużyny ex aequo ({setowy ? 'te same punkty, sety i małe punkty' : 'te same punkty, bilans i bramki'}). Kolejność może ustalić organizator.
        </p>
      )}
      {komentarz && (
        <p className="whitespace-pre-wrap px-1 text-sm text-slate-600 dark:text-slate-300">{komentarz}</p>
      )}
    </div>
  );
}
