// Drabinka pucharowa — pionowa lista rund na telefonie (jedna kolumna, jak
// wszędzie w tej apce, patrz AGENTS.md „Mobile-first bezwzględnie"), kolumny
// obok siebie od `md:`. ŚWIADOMIE bez rysowanych linii łączących mecze —
// przybliżenie przez wyrównanie w pionie (`justify-around` w każdej kolumnie)
// wystarcza do odczytania drzewka i nie wymaga liczenia współrzędnych SVG
// z pozycji DOM (kruche przy zmianie szerokości ekranu). Możliwe do dołożenia
// później, jeśli okaże się, że czytelność bez linii nie wystarcza.
import { FAZA_LABEL } from '@/lib/turniejEtykiety';
import KartaMeczu from './KartaMeczu';
import type { TurniejGrupa, TurniejMecz } from '@/types';
import { czyWolnyLos } from '@/lib/turniejWynik';

export interface DrabinkaProps {
  mecze: readonly TurniejMecz[];
  druzynyPoId: Map<string, string>;
  meczePoId: Map<string, TurniejMecz>;
  arenyPoId: Map<string, string>;
  grupyPoId?: ReadonlyMap<string, TurniejGrupa>;
  onKlikMeczu?: (meczId: string) => void;
}

export default function Drabinka({ mecze, druzynyPoId, meczePoId, arenyPoId, grupyPoId, onKlikMeczu }: DrabinkaProps) {
  const rundy = new Map<number, TurniejMecz[]>();
  // Mecze o dalsze miejsca (227) nie są rundą drabinki: stoją pod nią.
  const oMiejsca = mecze.filter((m) => m.faza === 'o_miejsce').sort((a, b) => a.numer - b.numer);
  for (const m of mecze) {
    if (m.faza === 'o_miejsce') continue;
    const k = m.kolejka ?? 1;
    if (!rundy.has(k)) rundy.set(k, []);
    rundy.get(k)!.push(m);
  }
  const numeryRund = Array.from(rundy.keys()).sort((a, b) => a - b);

  if (numeryRund.length === 0 && oMiejsca.length === 0) {
    return <p className="py-10 text-center text-sm text-slate-400">Drabinka jeszcze nie jest wygenerowana.</p>;
  }

  const karta = (m: TurniejMecz) => (
    <KartaMeczu
      key={m.id}
      mecz={m}
      druzynyPoId={druzynyPoId}
      meczePoId={meczePoId}
      arenyPoId={arenyPoId}
      grupyPoId={grupyPoId}
      przygaszona={czyWolnyLos(m)}
      onClick={onKlikMeczu ? () => onKlikMeczu(m.id) : undefined}
    />
  );

  return (
    <div className="space-y-6">
    <div className="space-y-6 md:flex md:gap-4 md:space-y-0 md:overflow-x-auto md:pb-2">
      {numeryRund.map((numer) => {
        const meczeRundy = [...rundy.get(numer)!].sort((a, b) =>
          // Finał u góry kolumny i w jej nagłówku, choć gra się go po meczu o 3. miejsce.
          Number(a.faza === 'o_3_miejsce') - Number(b.faza === 'o_3_miejsce') || a.numer - b.numer);
        const faza = meczeRundy[0]?.faza;
        return (
          <div key={numer} className="space-y-2 md:flex md:w-64 md:shrink-0 md:flex-col md:justify-around md:space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              {faza ? FAZA_LABEL[faza] : `Runda ${numer}`}
            </h3>
            {meczeRundy.map(karta)}
          </div>
        );
      })}
    </div>
    {oMiejsca.length > 0 && (
      <section className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Mecze o miejsca</h3>
        <div className="grid gap-2 md:grid-cols-3 md:gap-4">{oMiejsca.map(karta)}</div>
      </section>
    )}
    </div>
  );
}
