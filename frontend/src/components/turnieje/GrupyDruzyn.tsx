'use client';

// Podział na grupy w panelu organizatora. Domyślnie TYLKO DO OGLĄDANIA
// (2026-12-28, zgłoszenie właściciela: „boję się coś kliknąć, żeby nie
// zepsuć”). Twenty live selects made a finished draw look one tap away from
// being broken, so moving teams and redrawing need an explicit edit mode.
import { useState } from 'react';
import Button from '@/components/ui/Button';
import { nazwaGrupyPelna, odmienDruzyny } from '@/lib/turniejEtykiety';
import type { TurniejDruzyna, TurniejGrupa } from '@/types';

export default function GrupyDruzyn({
  grupy, druzyny, rozegrano, maTerminarz, liczbaGrup, onLiczbaGrup, onPrzenies, onLosuj, onUstawRecznie,
}: {
  grupy: TurniejGrupa[];
  druzyny: TurniejDruzyna[];
  /** Po pierwszym rozegranym meczu grup nie da się zmienić. */
  rozegrano: boolean;
  maTerminarz: boolean;
  liczbaGrup: number;
  onLiczbaGrup: (n: number | null) => void;
  /** Zwraca `true`, gdy zapis się udał. */
  onPrzenies: (d: TurniejDruzyna, grupaId: string) => Promise<boolean>;
  onLosuj: () => void;
  onUstawRecznie: () => void;
}) {
  const [edycja, setEdycja] = useState(false);
  const [zapisuje, setZapisuje] = useState(false);
  const [ostatnie, setOstatnie] = useState<{ id: string; nazwa: string; z: string; doNazwa: string } | null>(null);
  const zmienia = edycja && !rozegrano;

  const przenies = async (d: TurniejDruzyna, grupaId: string) => {
    const stara = grupy.find((g) => g.id === d.grupaId);
    const nowa = grupy.find((g) => g.id === grupaId);
    setZapisuje(true);
    const ok = await onPrzenies(d, grupaId);
    setZapisuje(false);
    if (ok) setOstatnie(stara && nowa ? { id: d.id, nazwa: d.nazwa, z: stara.id, doNazwa: nazwaGrupyPelna(nowa.nazwa) } : null);
  };

  const cofnij = async () => {
    const d = ostatnie && druzyny.find((x) => x.id === ostatnie.id);
    if (!d || !ostatnie) return;
    setZapisuje(true);
    const ok = await onPrzenies(d, ostatnie.z);
    setZapisuje(false);
    if (ok) setOstatnie(null);
  };

  const bloki = [
    ...grupy.map((g) => ({ klucz: g.id, nazwa: nazwaGrupyPelna(g.nazwa), druzyny: druzyny.filter((d) => d.grupaId === g.id), bez: false })),
    { klucz: 'bez', nazwa: 'Bez grupy', druzyny: druzyny.filter((d) => !d.grupaId || !grupy.some((g) => g.id === d.grupaId)), bez: true },
  ].filter((g) => !g.bez || g.druzyny.length > 0);

  return (
    <>
      <div className="flex items-center gap-3">
        <h2 className="min-w-0 flex-1 text-sm font-semibold text-ink">Podział na grupy</h2>
        {!rozegrano && (
          <Button size="sm" variant={edycja ? 'primary' : 'outline'} onClick={() => { setEdycja(!edycja); setOstatnie(null); }} className="min-h-[44px] shrink-0">
            {edycja ? 'Gotowe' : 'Zmień podział'}
          </Button>
        )}
      </div>
      {zmienia && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Wybierz nową grupę przy drużynie. Zapisuje się od razu, a ostatnie przeniesienie możesz cofnąć.
          {maTerminarz && ' Po zmianie grup wygeneruj terminarz od nowa.'}
        </p>
      )}
      {bloki.map((g) => (
        <div key={g.klucz} className={`rounded-xl border p-3 ${g.bez ? 'border-amber-100 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/30' : 'border-slate-100 dark:border-slate-700'}`}>
          <p className={`text-xs font-semibold ${g.bez ? 'text-amber-700 dark:text-amber-300' : 'text-slate-500 dark:text-slate-300'}`}>
            {g.nazwa} · {odmienDruzyny(g.druzyny.length)}
          </p>
          {g.druzyny.length === 0 && <p className="mt-1 text-sm text-slate-500">Pusta</p>}
          <ul className="mt-1 divide-y divide-slate-100 dark:divide-slate-700">
            {g.druzyny.map((d) => (
              <li key={d.id} className={`flex items-center gap-2 py-1 ${zmienia ? 'min-h-[44px]' : 'min-h-[32px]'}`}>
                <span className="min-w-0 flex-1 break-words text-sm font-medium text-ink">{d.nazwa}</span>
                {/* A team without a group is waiting for a decision, so its
                    select is visible outside edit mode too. */}
                {(zmienia || (g.bez && !rozegrano)) && (
                  <select
                    value={g.bez ? '' : g.klucz}
                    disabled={zapisuje}
                    onChange={(e) => e.target.value && przenies(d, e.target.value)}
                    aria-label={`Grupa drużyny ${d.nazwa}`}
                    className="min-h-[40px] shrink-0 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium disabled:opacity-50 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100"
                  >
                    {g.bez && <option value="">Wybierz…</option>}
                    {grupy.map((x) => <option key={x.id} value={x.id}>Grupa {x.nazwa}</option>)}
                  </select>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {rozegrano && <p className="text-xs text-slate-500">Rozegrano już mecze, więc grup nie da się zmienić.</p>}
      {zmienia && (
        <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-700">
          <h3 className="text-sm font-semibold text-ink">Podziel wszystkich od nowa</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">Zastąpi cały obecny podział. Zanim coś się zmieni, Bojo zapyta o potwierdzenie.</p>
          {/* Liczba grup także PO losowaniu (2026-12-20): zły podział (5 grup
              zamiast 4) ma się dać poprawić, nie tylko powtórzyć. */}
          <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <span className="shrink-0">Ile grup</span>
            <input
              type="number"
              min={1}
              value={liczbaGrup}
              onChange={(e) => onLiczbaGrup(e.target.value === '' ? null : Number(e.target.value))}
              onBlur={() => onLiczbaGrup(Math.max(1, liczbaGrup))}
              className="w-20 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-ink dark:border-slate-600 dark:bg-slate-700"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" className="min-h-[44px]" onClick={() => { setOstatnie(null); onLosuj(); }}>Losuj ponownie</Button>
            <Button size="sm" variant="outline" className="min-h-[44px]" onClick={() => { setOstatnie(null); onUstawRecznie(); }}>Ustaw ręcznie od nowa</Button>
          </div>
        </div>
      )}
      {/* Sticky: the moved team jumps to another block, so an undo at the end
          of a long card would be off screen. Offset clears the bottom nav. */}
      {zmienia && ostatnie && (
        <div role="status" className="sticky bottom-24 z-10 flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-600 dark:bg-slate-700 md:bottom-4">
          <span className="min-w-0 flex-1 break-words text-sm text-ink">{ostatnie.nazwa}: teraz {ostatnie.doNazwa}</span>
          <button type="button" onClick={cofnij} disabled={zapisuje} className="min-h-[44px] shrink-0 px-2 text-sm font-semibold text-primary-600 disabled:opacity-50 dark:text-primary-300">Cofnij</button>
        </div>
      )}
    </>
  );
}
