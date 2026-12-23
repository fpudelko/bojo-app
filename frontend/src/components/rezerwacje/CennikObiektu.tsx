'use client';

import { useState } from 'react';
import { clsx } from 'clsx';
import Button from '@/components/ui/Button';
import { useToast } from '@/lib/toast';
import { cennikNaSiatke, siatkaNaCennik, type PanelObiektuDane, type SiatkaCennika, type ZrodloGrafiku } from '@/lib/rezerwacjeObiektu';
import MalowanieCennika from './MalowanieCennika';
import { FOKUS } from './styl';

export default function CennikObiektu({ dane, zrodlo, onZapisano }: { dane: PanelObiektuDane; zrodlo: ZrodloGrafiku; onZapisano: () => Promise<void> }) {
  const { toast } = useToast();
  const zBazy = (id: string) => cennikNaSiatke(dane.cennik.filter((p) => p.boiskoId === id));
  const [boiskoId, setBoiskoId] = useState(dane.boiska[0]?.id ?? '');
  // Unsaved edits per court, so switching tabs does not lose them.
  const [szkice, setSzkice] = useState<Record<string, SiatkaCennika>>({});
  const [wTrakcie, setWTrakcie] = useState(false);
  const siatka = szkice[boiskoId] ?? zBazy(boiskoId);
  const zmienione = Object.keys(szkice);

  const zapisz = async (wszystkie: boolean) => {
    setWTrakcie(true);
    try {
      if (wszystkie) await zrodlo.zapiszCennik(dane.boiska.map((b) => b.id), siatkaNaCennik(siatka));
      else for (const id of zmienione) await zrodlo.zapiszCennik([id], siatkaNaCennik(szkice[id]));
      await onZapisano();
      setSzkice({});
      toast(wszystkie ? 'Cennik zapisany na wszystkich boiskach' : 'Cennik zapisany');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Nie udało się zapisać cennika', 'error');
    } finally {
      setWTrakcie(false);
    }
  };

  if (!boiskoId) return <p className="p-6 text-[#9dbfab]">Dodaj pierwsze boisko w ustawieniach.</p>;
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-4xl px-4 py-5 lg:px-8">
        <h1 className="text-[28px] font-bold text-white">Cennik i godziny</h1>
        <p className="mt-1.5 max-w-[62ch] text-[15px] text-[#9dbfab]">Wybierz stawkę za godzinę i przeciągnij po godzinach. Zakreskowane godziny są zamknięte. Przyjęte już rezerwacje zachowują starą cenę.</p>
        <div className="my-5 flex flex-wrap items-center gap-2 border-b border-[#1d4a32] pb-4">
          <div role="tablist" aria-label="Boisko" className="flex flex-wrap gap-1">
            {dane.boiska.map((b) => (
              <button key={b.id} type="button" role="tab" aria-selected={b.id === boiskoId} onClick={() => setBoiskoId(b.id)}
                className={clsx('h-10 rounded-lg px-3.5 text-sm font-semibold', FOKUS, b.id === boiskoId ? 'bg-[#f2f7f4] text-[#061d12]' : 'text-[#9dbfab] hover:bg-white/[0.06]')}>
                {b.nazwa}{szkice[b.id] && <span className="font-normal"> (zmienione)</span>}
              </button>
            ))}
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            {dane.boiska.length > 1 && <Button variant="outline" className="h-10" disabled={wTrakcie} onClick={() => void zapisz(true)}>Ustaw na wszystkich boiskach</Button>}
            <Button variant="accent" className="h-10" disabled={zmienione.length === 0} isLoading={wTrakcie} onClick={() => void zapisz(false)}>Zapisz cennik</Button>
          </div>
        </div>
        <MalowanieCennika key={boiskoId} siatka={siatka} onZmien={(s) => setSzkice((x) => ({ ...x, [boiskoId]: s }))} />
      </div>
    </div>
  );
}
