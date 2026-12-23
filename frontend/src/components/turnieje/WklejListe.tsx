'use client';

// „WKLEJ LISTĘ” drużyn albo zawodników. Podgląd liczy się na bieżąco i mówi,
// co zostanie pominięte: nic nie znika po cichu.
import { useState } from 'react';
import Button from '@/components/ui/Button';
import { rozbijListe } from '@/lib/wklejonaLista';
import { useToast } from '@/lib/toast';

export default function WklejListe({ czego, przyklad, istniejace, wolnychMiejsc, maxZnakow, minZnakow, odmien, onDodaj, onAnuluj }: {
  /** Dopełniacz do etykiety: „drużyn”, „zawodników”. */
  czego: string;
  przyklad: string;
  istniejace: readonly string[];
  wolnychMiejsc?: number;
  maxZnakow: number;
  minZnakow?: number;
  odmien: (n: number) => string;
  onDodaj: (nazwy: string[]) => Promise<void>;
  onAnuluj: () => void;
}) {
  const { toast } = useToast();
  const [tekst, setTekst] = useState('');
  const [zapisuje, setZapisuje] = useState(false);
  const w = rozbijListe(tekst, { istniejace, maxZnakow, minZnakow, wolnychMiejsc });
  const uwagi = [
    w.powtorzone.length > 0 && `Pominięte, bo się powtarzają: ${w.powtorzone.join(', ')}`,
    w.ponadLimit.length > 0 && `Nie zmieszczą się (limit miejsc): ${w.ponadLimit.join(', ')}`,
    w.zaDlugie.length > 0 && `Za długie, limit to ${maxZnakow} znaków: ${w.zaDlugie.map((x) => `${x.slice(0, 24)}…`).join(', ')}`,
    w.zaKrotkie.length > 0 && `Za krótkie: ${w.zaKrotkie.join(', ')}`,
  ].filter(Boolean) as string[];
  const dodaj = async () => {
    setZapisuje(true);
    try { await onDodaj(w.nowe); setTekst(''); onAnuluj(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Nie udało się dodać listy', 'error'); }
    finally { setZapisuje(false); }
  };
  return (
    <div className="space-y-2" data-wklej-liste>
      <label className="block text-sm text-slate-600 dark:text-slate-300">
        Lista {czego}, każda pozycja w nowej linii. Numery z przodu usuniemy.
        <textarea
          autoFocus rows={6} value={tekst} onChange={(e) => setTekst(e.target.value)} placeholder={przyklad}
          className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base text-ink placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-700"
        />
      </label>
      {uwagi.map((u) => <p key={u} className="break-words text-xs text-slate-600 dark:text-slate-300">{u}</p>)}
      <div className="flex gap-2">
        <Button onClick={dodaj} disabled={w.nowe.length === 0} isLoading={zapisuje} className="min-h-[44px] flex-1">
          {w.nowe.length > 0 ? `Dodaj ${odmien(w.nowe.length)}` : 'Dodaj'}
        </Button>
        <Button variant="ghost" onClick={onAnuluj} disabled={zapisuje} className="min-h-[44px]">Anuluj</Button>
      </div>
    </div>
  );
}
