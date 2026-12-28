'use client';

// JAK UŁOŻYĆ MECZE: karta przed wygenerowaniem terminarza i, zwinięta, nad
// podglądem (2026-12-28, prośba właściciela). Na wierzchu są trzy rzeczy, które
// zmienia prawie każdy: sposób, czas meczu z przerwą i godzina końca. Życzenia
// drużyn, mecz otwarcia i drużyny jednego klubu siedzą pod „Więcej”.
import { useMemo } from 'react';
import { ChevronDown, Plus, X } from 'lucide-react';
import {
  dostepneSposoby, zmiescDo, paryKlubowe, ulozTerminarz, type OpcjeUkladania, type SposobUkladania, type ZyczenieDruzyny,
} from '@/lib/sposobyUkladania';
import { koniecUkladu } from '@/lib/ukladMeczow';
import { chwilaWPolsce, instantZCzasuPolskiego } from '@/lib/czasPolski';
import { nazwaGrupyPelna } from '@/lib/turniejEtykiety';
import type { NowyMecz } from '@/lib/turniejFormat';
import type { Turniej, TurniejGrupa, TurniejPrzerwa } from '@/types';

export interface WyborUkladania {
  sposob: SposobUkladania;
  czasMeczuMin: number;
  czasMeczuPucharMin?: number;
  przerwaMin: number;
  /** HH:MM albo pusto. */
  skonczycDo: string;
  pierwszaGrupa: string;
  otwarcieA: string;
  otwarcieB: string;
  klubowe: boolean;
  zyczenia: ZyczenieDruzyny[];
}

export interface DruzynaDoUkladania { id: string; nazwa: string; grupaId?: string }

export function domyslnyWybor(t: Turniej): WyborUkladania {
  const wieleDni = !!t.dataKonca && t.dataKonca > t.dataStartu;
  return {
    sposob: wieleDni ? 'na_zmiane' : 'rowno',
    czasMeczuMin: t.czasMeczuMin, czasMeczuPucharMin: t.czasMeczuPucharMin, przerwaMin: t.przerwaMin,
    skonczycDo: '', pierwszaGrupa: '', otwarcieA: '', otwarcieB: '', klubowe: false, zyczenia: [],
  };
}

export function opcjeZWyboru(
  w: WyborUkladania, t: Turniej, arenyId: readonly string[], przerwy: readonly TurniejPrzerwa[], druzyny: readonly DruzynaDoUkladania[],
): OpcjeUkladania {
  return {
    sposob: w.sposob, arenyId, przerwy,
    // Start w czasie POLSKIM, nie w strefie urządzenia organizatora.
    startAt: instantZCzasuPolskiego(t.dataStartu, t.godzinaStartu),
    czasMeczuMin: w.czasMeczuMin, czasMeczuPucharMin: w.czasMeczuPucharMin, przerwaMin: w.przerwaMin,
    pierwszaGrupa: w.pierwszaGrupa || undefined,
    otwarcie: w.otwarcieA && w.otwarcieB ? { a: w.otwarcieA, b: w.otwarcieB } : undefined,
    derby: w.klubowe ? paryKlubowe(druzyny) : [],
    zyczenia: w.zyczenia.filter((z) => z.druzynaId && (z.od || z.do)),
  };
}

const OPISY: Record<SposobUkladania, { nazwa: string; opis: (grupy: boolean) => string }> = {
  rowno: { nazwa: 'Równe przerwy', opis: () => 'Każda drużyna odpoczywa podobnie długo, nikt nie gra dwa razy pod rząd, jeśli się da.' },
  grupami: { nazwa: 'Grupa po grupie', opis: () => 'Najpierw cała jedna grupa, potem następna. Kolejne grupy mogą przyjechać później.' },
  na_zmiane: { nazwa: 'Kolejka po kolejce', opis: (g) => (g ? 'Grupy grają na zmianę: pierwsza kolejka wszystkich grup, potem druga.' : 'Najpierw każda drużyna zagra raz, potem drugi raz i tak dalej.') },
  zwarcie: { nazwa: 'Najkrócej w hali', opis: () => 'Mecze drużyny blisko siebie, żeby każdy spędził na miejscu jak najmniej czasu.' },
};

const pole = 'w-full min-w-0 appearance-none rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-800 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 sm:text-sm';
const podpis = 'mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300';
const godzina = (iso: string) => chwilaWPolsce(iso).godzina.slice(0, 5);

export default function UstawieniaUkladania({ turniej, grupy, druzyny, arenyId, przerwy, szacunek, wartosc, onZmiana }: {
  turniej: Turniej;
  grupy: readonly TurniejGrupa[];
  druzyny: readonly DruzynaDoUkladania[];
  arenyId: readonly string[];
  przerwy: readonly TurniejPrzerwa[];
  /** Mecze do ułożenia: z nich liczy się godzina końca. */
  szacunek: readonly NowyMecz[];
  wartosc: WyborUkladania;
  onZmiana: (w: WyborUkladania) => void;
}) {
  const w = wartosc;
  const zmien = (z: Partial<WyborUkladania>) => onZmiana({ ...w, ...z });
  const sposoby = dostepneSposoby(turniej.format, grupy.length);
  const maGrupy = sposoby.includes('grupami');
  const pary = useMemo(() => paryKlubowe(druzyny), [druzyny]);
  const nazwa = (id: string) => druzyny.find((d) => d.id === id)?.nazwa ?? '';
  const wieleDni = !!turniej.dataKonca && turniej.dataKonca > turniej.dataStartu;
  const pucharOsobno = w.czasMeczuPucharMin !== undefined;

  const { koniec, plan } = useMemo(() => {
    if (szacunek.length === 0) return { koniec: undefined, plan: undefined };
    const o = opcjeZWyboru(w, turniej, arenyId, przerwy, druzyny);
    const k = koniecUkladu(ulozTerminarz(szacunek, { ...o, szukaj: false }), o);
    return { koniec: k, plan: w.skonczycDo ? zmiescDo(szacunek, o, instantZCzasuPolskiego(turniej.dataStartu, w.skonczycDo)) : undefined };
  }, [szacunek, w, turniej, arenyId, przerwy, druzyny]);

  // Mecz otwarcia: rywal tylko z tej samej grupy, bo tylko taki mecz istnieje.
  const rywale = druzyny.filter((d) => d.id !== w.otwarcieA && d.grupaId === druzyny.find((x) => x.id === w.otwarcieA)?.grupaId);
  const ileWiecej = (w.otwarcieA && w.otwarcieB ? 1 : 0) + (w.klubowe ? 1 : 0) + (w.pierwszaGrupa ? 1 : 0) + w.zyczenia.filter((z) => z.druzynaId && (z.od || z.do)).length;

  return (
    <div className="space-y-5" data-ustawienia-ukladania>
      {sposoby.length > 0 && (
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-ink">Jak ułożyć mecze?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {sposoby.map((s) => (
              <label
                key={s}
                className={`flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border p-3 ${w.sposob === s ? 'border-primary-600 bg-primary-50 dark:bg-primary-950/40' : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800'}`}
              >
                <input type="radio" name="sposob-ukladania" value={s} checked={w.sposob === s} onChange={() => zmien({ sposob: s })} className="mt-0.5 h-4 w-4 shrink-0 accent-primary-600" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink">{OPISY[s].nazwa}</span>
                  <span className="mt-0.5 block text-xs leading-snug text-slate-600 dark:text-slate-300">{OPISY[s].opis(maGrupy)}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div className={`grid gap-3 ${pucharOsobno ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3'}`}>
        <PoleMinut id="uklad-czas" etykieta="Czas meczu (min)" wartosc={w.czasMeczuMin} min={1} onZmiana={(n) => zmien({ czasMeczuMin: n })} />
        {pucharOsobno && <PoleMinut id="uklad-czas-puchar" etykieta="Mecz pucharowy (min)" wartosc={w.czasMeczuPucharMin!} min={1} onZmiana={(n) => zmien({ czasMeczuPucharMin: n })} />}
        <PoleMinut id="uklad-przerwa" etykieta="Między meczami (min)" wartosc={w.przerwaMin} min={0} onZmiana={(n) => zmien({ przerwaMin: n })} />
        {!wieleDni && (
          <div className={`min-w-0 ${pucharOsobno ? '' : 'col-span-2 sm:col-span-1'}`}>
            <label htmlFor="uklad-koniec" className={podpis}>Skończyć do (opcjonalnie)</label>
            <input id="uklad-koniec" type="time" value={w.skonczycDo} onChange={(e) => zmien({ skonczycDo: e.target.value })} className={pole} />
          </div>
        )}
      </div>

      {koniec && (
        <div className="rounded-xl bg-slate-100 px-3.5 py-3 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200" data-koniec-ukladu>
          <p>Ostatni mecz skończy się <strong className="tabular-nums text-ink">o {godzina(koniec)}</strong>{plan?.miesciSie ? `, więc zdążysz przed ${w.skonczycDo}.` : '.'}</p>
          {plan && !plan.miesciSie && (plan.mozliwe ? (
            <>
              <p className="mt-2">Żeby skończyć do {w.skonczycDo}, wybierz krótsze mecze:</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {plan.propozycje.map((p) => (
                  <button
                    key={`${p.czasMeczuMin}-${p.przerwaMin}`}
                    type="button"
                    onClick={() => zmien({ czasMeczuMin: p.czasMeczuMin, przerwaMin: p.przerwaMin, czasMeczuPucharMin: p.czasMeczuPucharMin })}
                    className="min-h-[44px] rounded-xl border border-primary-600 bg-white px-3 py-1.5 text-left text-sm font-medium text-primary-700 dark:bg-slate-900 dark:text-primary-300"
                  >
                    {p.czasMeczuMin} min gry i {p.przerwaMin} min przerwy
                    <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">koniec o {godzina(p.koniecAt)}</span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p className="mt-2">Do {w.skonczycDo} się nie zmieści, nawet z meczami po 5 minut. Pomoże drugie boisko albo wcześniejszy start.</p>
          ))}
        </div>
      )}

      {sposoby.length > 0 && (
        <details className="group rounded-xl border border-slate-200 dark:border-slate-700">
          <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-2 px-3.5 text-sm font-medium text-slate-700 dark:text-slate-200 [&::-webkit-details-marker]:hidden">
            <span className="flex-1">Życzenia drużyn i mecz otwarcia{ileWiecej > 0 ? ` (${ileWiecej})` : ''}</span>
            <ChevronDown className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <div className="space-y-5 border-t border-slate-100 p-3.5 dark:border-slate-700">
            {maGrupy && (w.sposob === 'grupami' || w.sposob === 'na_zmiane') && (
              <div>
                <label htmlFor="uklad-pierwsza-grupa" className={podpis}>Która grupa zaczyna?</label>
                <select id="uklad-pierwsza-grupa" value={w.pierwszaGrupa} onChange={(e) => zmien({ pierwszaGrupa: e.target.value })} className={pole}>
                  <option value="">Po kolei</option>
                  {grupy.map((g) => <option key={g.id} value={g.id}>{nazwaGrupyPelna(g.nazwa)}</option>)}
                </select>
              </div>
            )}

            <fieldset>
              <legend className={podpis}>Mecz otwarcia</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                <select aria-label="Pierwsza drużyna meczu otwarcia" value={w.otwarcieA} onChange={(e) => zmien({ otwarcieA: e.target.value, otwarcieB: '' })} className={pole}>
                  <option value="">Dowolny</option>
                  {druzyny.map((d) => <option key={d.id} value={d.id}>{d.nazwa}</option>)}
                </select>
                {w.otwarcieA && (
                  <select aria-label="Druga drużyna meczu otwarcia" value={w.otwarcieB} onChange={(e) => zmien({ otwarcieB: e.target.value })} className={pole}>
                    <option value="">Wybierz rywala</option>
                    {rywale.map((d) => <option key={d.id} value={d.id}>{d.nazwa}</option>)}
                  </select>
                )}
              </div>
            </fieldset>

            {pary.length > 0 && (
              <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
                <input type="checkbox" checked={w.klubowe} onChange={(e) => zmien({ klubowe: e.target.checked })} className="mt-0.5 h-5 w-5 shrink-0 rounded accent-primary-600" />
                <span className="text-sm text-slate-700 dark:text-slate-200">
                  Drużyny jednego klubu grają ze sobą na początku
                  <span className="block text-xs text-slate-500 dark:text-slate-400">{pary.map(([a, b]) => `${nazwa(a)} i ${nazwa(b)}`).join(', ')}</span>
                </span>
              </label>
            )}

            <div className="space-y-2">
              <p className={podpis}>Drużyna przyjeżdża później albo wyjeżdża wcześniej</p>
              {w.zyczenia.map((z, i) => {
                const zmienZ = (x: Partial<ZyczenieDruzyny>) => zmien({ zyczenia: w.zyczenia.map((y, j) => (j === i ? { ...y, ...x } : y)) });
                return (
                  <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-end gap-2 rounded-xl bg-slate-50 p-2.5 dark:bg-slate-900 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_2.75rem]">
                    <select aria-label="Drużyna" value={z.druzynaId} onChange={(e) => zmienZ({ druzynaId: e.target.value })} className={`${pole} col-span-3 sm:col-span-1`}>
                      <option value="">Wybierz drużynę</option>
                      {druzyny.map((d) => <option key={d.id} value={d.id}>{d.nazwa}</option>)}
                    </select>
                    <label className="min-w-0 text-xs text-slate-600 dark:text-slate-300">Gra od<input type="time" value={z.od ?? ''} onChange={(e) => zmienZ({ od: e.target.value || undefined })} className={`${pole} mt-1`} /></label>
                    <label className="min-w-0 text-xs text-slate-600 dark:text-slate-300">Kończy do<input type="time" value={z.do ?? ''} onChange={(e) => zmienZ({ do: e.target.value || undefined })} className={`${pole} mt-1`} /></label>
                    <button type="button" aria-label="Usuń życzenie" onClick={() => zmien({ zyczenia: w.zyczenia.filter((_, j) => j !== i) })} className="flex h-11 w-11 items-center justify-center text-slate-400 hover:text-ink"><X className="h-4 w-4" aria-hidden /></button>
                  </div>
                );
              })}
              <button type="button" onClick={() => zmien({ zyczenia: [...w.zyczenia, { druzynaId: '' }] })} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-primary-600">
                <Plus className="h-4 w-4" aria-hidden /> Dodaj drużynę
              </button>
            </div>
          </div>
        </details>
      )}
    </div>
  );
}

function PoleMinut({ id, etykieta, wartosc, min, onZmiana }: { id: string; etykieta: string; wartosc: number; min: number; onZmiana: (n: number) => void }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={podpis}>{etykieta}</label>
      {/* Niekontrolowane: pole da się wyczyścić i wpisać od nowa, a układ
          zmienia się dopiero po poprawnej liczbie. `key` wczytuje propozycję. */}
      <input
        key={wartosc}
        id={id} type="number" inputMode="numeric" min={min} max={180} defaultValue={wartosc}
        onBlur={(e) => { const n = Number(e.target.value); if (e.target.value !== '' && Number.isInteger(n) && n >= min && n <= 180) { if (n !== wartosc) onZmiana(n); } else e.target.value = String(wartosc); }}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        className={pole}
      />
    </div>
  );
}
