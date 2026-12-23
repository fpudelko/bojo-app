'use client';

// NIESTANDARDOWE ZASADY (2026-12-23, migracja 230): pole pod „Zasady gry”.
// Obiecuje odpowiedź, więc pokazuje też, co już wysłano i co odpisaliśmy:
// bez tego organizator nie wie, czy prośba dotarła, i wysyła ją drugi raz.
import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import Button from '@/components/ui/Button';
import { ZASADY_NIESTANDARDOWE as T } from '@/content/asystentTurnieju';
import { getProsbyOZasady, zglosZasadyTurnieju, type ProsbaOZasady } from '@/lib/zasadyNiestandardowe';
import { useToast } from '@/lib/toast';

/** Samo pole, także w kreatorze: tam prośba idzie razem z utworzeniem turnieju. */
export function PoleZasad({ id, wartosc, onChange }: { id: string; wartosc: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700 dark:text-slate-300">{T.tytul}</label>
      <p className="mb-1.5 text-xs text-slate-500 dark:text-slate-400">{T.opis}</p>
      <textarea
        id={id} value={wartosc} onChange={(e) => onChange(e.target.value)} rows={3} maxLength={1500} placeholder={T.podpowiedz}
        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100"
      />
    </div>
  );
}

export default function NiestandardoweZasady({ turniejId }: { turniejId: string }) {
  const { toast } = useToast();
  const [opis, setOpis] = useState('');
  const [wysylam, setWysylam] = useState(false);
  const [prosby, setProsby] = useState<ProsbaOZasady[]>([]);
  const wczytaj = useCallback(() => getProsbyOZasady(turniejId).then(setProsby).catch(() => undefined), [turniejId]);
  useEffect(() => { void wczytaj(); }, [wczytaj]);

  const wyslij = async () => {
    setWysylam(true);
    try {
      await zglosZasadyTurnieju(turniejId, opis);
      setOpis('');
      toast(T.wyslane);
      await wczytaj();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się wysłać', 'error');
    } finally {
      setWysylam(false);
    }
  };

  return (
    <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-700" data-niestandardowe-zasady>
      <PoleZasad id="niestandardowe-zasady" wartosc={opis} onChange={setOpis} />
      <Button variant="outline" onClick={() => void wyslij()} disabled={!opis.trim() || wysylam} className="inline-flex min-h-[44px] items-center gap-1.5">
        {wysylam && <Loader2 className="h-4 w-4 animate-spin" />} {T.przycisk}
      </Button>
      {prosby.length > 0 && (
        <ul className="space-y-2">
          {prosby.map((p) => (
            <li key={p.id} className="rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-600">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{p.odpowiedz ? T.odpisane : p.status === 'zamkniete' ? T.zamkniete : T.czeka}</p>
              <p className="mt-0.5 whitespace-pre-line break-words text-slate-600 dark:text-slate-300">{p.opis}</p>
              {p.odpowiedz && <p className="mt-2 whitespace-pre-line break-words border-t border-slate-100 pt-2 text-ink dark:border-slate-700">{p.odpowiedz}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
