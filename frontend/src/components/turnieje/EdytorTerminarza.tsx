'use client';

// Układ terminarza z cofaniem i paskiem zapisu. Używany dwa razy: dla podglądu
// generatora i dla terminarza zapisanego w bazie. Kopia robocza należy do
// RODZICA (`szkic`): zmiana podzakładki panelu nie może zgubić przestawionych meczów.
import { useEffect, useMemo, useState } from 'react';
import { Undo2 } from 'lucide-react';
import Button from '@/components/ui/Button';
import UkladTerminarza, { type StronaDruzyny, type UkladTerminarzaProps } from './UkladTerminarza';
import PrzerwyDruzyn from './PrzerwyDruzyn';
import { czyRuchomy, zmianyUkladu, type MeczUkladu } from '@/lib/ukladMeczow';
import { czyFazaPucharowa } from '@/lib/zegarMeczu';
import type { MiejsceWDrabince } from '@/lib/turniejFormat';
import { withCount } from '@/lib/plural';
import type { TurniejPrzerwa } from '@/types';

interface Stan<M> { mecze: readonly M[]; przerwy: readonly TurniejPrzerwa[] }
export interface SzkicUkladu<M> { robocze: Stan<M>; historia: readonly Stan<M>[] }

/** Pierwsza runda drabinki: znane drużyny, nic nie czeka na inny mecz. */
const czyParaZLosowania = (m: MeczUkladu) =>
  czyFazaPucharowa(m.faza) && !m.zrodloAMeczId && !m.zrodloBMeczId && !m.zrodloAGrupaId && !m.zrodloBGrupaId;

export interface EdytorTerminarzaProps<M extends MeczUkladu> extends Omit<UkladTerminarzaProps<M>, 'onZmiana' | 'wyrozniona' | 'druzynaDoZamiany'> {
  /** `podglad`: zapis zawsze możliwy. `zapisany`: pasek dopiero po zmianie. */
  tryb: 'podglad' | 'zapisany';
  onZapisz: (stan: { mecze: M[]; przerwy: TurniejPrzerwa[]; zmienionePrzerwy: TurniejPrzerwa[]; powiadom: boolean }) => Promise<void>;
  onAnuluj?: () => void;
  szkic: SzkicUkladu<M> | null;
  onSzkic: (s: SzkicUkladu<M> | null) => void;
  /** Podgląd drabinki: dwie drużyny pierwszej rundy zamieniają się miejscami. */
  zamienDruzyny?: (mecze: readonly M[], a: MiejsceWDrabince, b: MiejsceWDrabince) => M[];
}

export default function EdytorTerminarza<M extends MeczUkladu>(p: EdytorTerminarzaProps<M>) {
  const { mecze, przerwy, tryb, szkic, onSzkic, zamienDruzyny } = p;
  const robocze = szkic?.robocze ?? null;
  const historia = szkic?.historia ?? [];
  const [doZamiany, setDoZamiany] = useState<MiejsceWDrabince | null>(null);
  const [zapisuje, setZapisuje] = useState(false);
  const [powiadom, setPowiadom] = useState(false);
  const [wyrozniona, setWyrozniona] = useState<string | null>(null);
  const stan: Stan<M> = robocze ?? { mecze, przerwy };

  const zmiany = useMemo(() => (robocze ? zmianyUkladu(mecze, robocze.mecze) : []), [robocze, mecze]);
  const zmienionePrzerwy = robocze
    ? robocze.przerwy.filter((x) => { const s = przerwy.find((y) => y.id === x.id); return !!s && (s.odAt !== x.odAt || s.doAt !== x.doAt); })
    : [];
  const brudny = zmiany.length > 0 || zmienionePrzerwy.length > 0;
  const pasek = tryb === 'podglad' || brudny;

  useEffect(() => {
    if (!brudny) return;
    const ostrzez = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', ostrzez);
    return () => window.removeEventListener('beforeunload', ostrzez);
  }, [brudny]);

  const cofnij = () => {
    const poprzedni = historia[historia.length - 1];
    if (!poprzedni) return;
    // Cofnięcie do stanu z bazy zamyka szkic: panel znów się odświeża.
    if (historia.length === 1 && tryb === 'zapisany') onSzkic(null);
    else onSzkic({ robocze: poprzedni, historia: historia.slice(0, -1) });
  };
  const zmien = (m: readonly M[], pr: readonly TurniejPrzerwa[]) =>
    onSzkic({ robocze: { mecze: m, przerwy: pr }, historia: [...historia, stan].slice(-50) });
  const odrzuc = () => { onSzkic(null); p.onAnuluj?.(); };
  const zapisz = async () => {
    setZapisuje(true);
    try {
      await p.onZapisz({ mecze: [...stan.mecze], przerwy: [...stan.przerwy], zmienionePrzerwy, powiadom });
      onSzkic(null);
      setPowiadom(false);
    } catch { /* komunikat pokazuje rodzic, kopia robocza zostaje */
    } finally {
      setZapisuje(false);
    }
  };

  const druzynaDoZamiany = zamienDruzyny && ((m: M, strona: StronaDruzyny) => {
    if (!czyParaZLosowania(m) || !(strona === 'a' ? m.druzynaAId : m.druzynaBId)) return null;
    const zaznaczona = doZamiany?.meczId === m.id && doZamiany.strona === strona;
    return {
      zaznaczona,
      onClick: () => {
        if (doZamiany && !zaznaczona) zmien(zamienDruzyny(stan.mecze, doZamiany, { meczId: m.id, strona }), stan.przerwy);
        setDoZamiany(doZamiany ? null : { meczId: m.id, strona });
      },
    };
  });

  return (
    <div className={pasek ? 'pb-28' : ''} style={pasek ? ({ '--pasek-terminarza': tryb === 'zapisany' ? '104px' : '68px' } as React.CSSProperties) : undefined}>
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
        <div className="lg:order-2">
          <PrzerwyDruzyn mecze={stan.mecze} czasy={p.czasy} nazwaDruzyny={p.nazwaDruzyny} wyrozniona={wyrozniona} onWyroznij={setWyrozniona} />
        </div>
        <div className="min-w-0 space-y-2 lg:order-1">
          {stan.mecze.some(czyRuchomy) && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Przeciągnij mecz za uchwyt po prawej: na inny mecz, żeby je zamienić, albo między mecze, żeby go wstawić. Możesz też dotknąć dwóch meczów po kolei.
            </p>
          )}
          {zamienDruzyny && stan.mecze.some(czyParaZLosowania) && (
            <p className="text-xs text-slate-500 dark:text-slate-400">Chcesz inne pary? Dotknij nazw dwóch drużyn w pierwszej rundzie, a zamienią się miejscami.</p>
          )}
          <UkladTerminarza
            {...p}
            mecze={stan.mecze}
            przerwy={stan.przerwy}
            wyrozniona={wyrozniona}
            onZmiana={zmien}
            druzynaDoZamiany={druzynaDoZamiany}
          />
        </div>
      </div>
      {pasek && (
        <div
          data-pasek-terminarza
          className="fixed inset-x-0 z-[1210] border-t border-slate-200 bg-white/95 shadow-[0_-2px_16px_rgba(0,0,0,0.08)] backdrop-blur dark:border-slate-700 dark:bg-slate-800/95"
          style={{ bottom: 'var(--bottom-nav-h)' }}
        >
          <div className="mx-auto max-w-2xl px-4 py-3">
            {tryb === 'zapisany' && (
              <label className="flex min-h-[36px] cursor-pointer items-center gap-2 pb-1 text-sm text-slate-700 dark:text-slate-200">
                <input type="checkbox" checked={powiadom} onChange={(e) => setPowiadom(e.target.checked)} className="h-5 w-5 rounded border-slate-300 text-primary-600" />
                Powiadom drużyny o nowych godzinach
              </label>
            )}
            <div className="flex gap-2">
              <Button variant="outline" onClick={odrzuc} disabled={zapisuje} className="shrink-0">{tryb === 'podglad' ? 'Anuluj' : 'Odrzuć'}</Button>
              <Button variant="outline" onClick={cofnij} disabled={zapisuje || historia.length === 0} className="shrink-0" aria-label="Cofnij ostatnią zmianę" title="Cofnij ostatnią zmianę">
                <Undo2 className="h-4 w-4" aria-hidden /><span className="hidden sm:inline">Cofnij</span>
              </Button>
              <Button onClick={zapisz} disabled={zapisuje} className="flex-1">
                {zapisuje ? 'Zapisuję…' : tryb === 'podglad' ? 'Zapisz terminarz' : `Zapisz (${withCount(zmiany.length, 'mecz', 'mecze', 'meczów')})`}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
