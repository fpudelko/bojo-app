'use client';

// Dane wspólnej strony cyklu (2026-12-28): do tej pory zmieniał je tylko
// skrypt SQL. Otwiera i zapisuje organizator cyklu albo admin (RLS z 223).
import { useState } from 'react';
import { Pencil } from 'lucide-react';
import Button from '@/components/ui/Button';
import { useToast } from '@/lib/toast';
import { bladDanychCyklu, zapiszDaneCyklu, type DaneCyklu } from '@/lib/turniejCykle';
import type { TurniejCykl } from '@/types';

const inputCls = 'mt-1 min-h-[44px] w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-base text-white placeholder:text-slate-500';

export default function EdycjaCyklu({ cykl, onZapisano }: { cykl: TurniejCykl; onZapisano: (dane: Partial<TurniejCykl>) => void }) {
  const { toast } = useToast();
  const [dane, setDane] = useState<DaneCyklu | null>(null);
  const [blad, setBlad] = useState<string | null>(null);
  const [zapisuje, setZapisuje] = useState(false);

  if (!dane) {
    return (
      <button
        type="button"
        onClick={() => {
          setBlad(null);
          setDane({
            nazwa: cykl.nazwa,
            opis: cykl.opis ?? '',
            miejsceNazwa: cykl.miejsceNazwa ?? '',
            miejsceAdres: cykl.miejsceAdres ?? '',
            miasto: cykl.miasto ?? '',
            telefonZgloszen: cykl.telefonZgloszen ?? '',
          });
        }}
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-600 px-3 text-sm font-medium text-slate-200 hover:bg-slate-700"
      >
        <Pencil className="h-4 w-4" aria-hidden /> Edytuj nazwę, opis, miejsce i telefon
      </button>
    );
  }

  const zapisz = async () => {
    const problem = bladDanychCyklu(dane);
    setBlad(problem);
    if (problem || zapisuje) return;
    setZapisuje(true);
    try {
      onZapisano(await zapiszDaneCyklu(cykl.id, dane));
      setDane(null);
      toast('Zapisane');
    } catch (e) {
      setBlad(e instanceof Error ? e.message : 'Nie udało się zapisać');
    } finally {
      setZapisuje(false);
    }
  };
  const pole = (klucz: keyof DaneCyklu) => ({
    value: dane[klucz],
    onChange: (e: { target: { value: string } }) => setDane({ ...dane, [klucz]: e.target.value }),
    className: inputCls,
  });
  const etykieta = 'block text-sm font-medium text-slate-300';

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); void zapisz(); }} className="space-y-3">
      <label className={etykieta}>Nazwa<input {...pole('nazwa')} maxLength={80} /></label>
      <label className={etykieta}>Miasto<input {...pole('miasto')} maxLength={80} placeholder="np. Jaktorów" /></label>
      <label className={etykieta}>Miejsce<input {...pole('miejsceNazwa')} maxLength={120} placeholder="np. Hala sportowa" /></label>
      <label className={etykieta}>Adres<input {...pole('miejsceAdres')} maxLength={160} placeholder="ulica i numer, do nawigacji" /></label>
      <label className={etykieta}>Telefon do zgłoszeń<input {...pole('telefonZgloszen')} type="tel" inputMode="tel" maxLength={30} placeholder="puste = nie pokazuj" /></label>
      <p className="!mt-1 text-xs text-slate-400">Numer widzi każdy, kto otworzy tę stronę.</p>
      <label className={etykieta}>Opis<textarea {...pole('opis')} rows={6} maxLength={4000} /></label>
      <p className="text-xs text-slate-400">Link do strony się nie zmieni. Miejsce i opis każdej kategorii ustawiasz osobno w jej panelu.</p>
      {blad && <p role="alert" className="text-sm text-red-400">{blad}</p>}
      <div className="flex gap-2">
        <Button type="submit" className="flex-1" disabled={zapisuje}>{zapisuje ? 'Zapisuję…' : 'Zapisz'}</Button>
        <Button type="button" variant="secondary" disabled={zapisuje} onClick={() => setDane(null)}>Anuluj</Button>
      </div>
    </form>
  );
}
