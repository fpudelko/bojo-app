'use client';

import { useState } from 'react';
import { ArrowLeft, MapPin } from 'lucide-react';
import UnifiedLocationPicker, { type LocationResult } from '@/components/map/UnifiedLocationPicker';
import { nazwaZAdresu } from '@/lib/utils';
import type { MiejsceZRozmowy } from '@/lib/asystent/utworz';

/** The map laid over the conversation: pick a place and come straight back.
 *  The person never leaves for the form just because a pitch is not on our list. */
export default function MapaAsystenta({ sport, nazwaZRozmowy, onWybierz, onWstecz }: {
  sport?: string;
  nazwaZRozmowy?: string;
  onWybierz: (m: MiejsceZRozmowy) => void;
  onWstecz: () => void;
}) {
  const [wybor, setWybor] = useState<LocationResult>({ venue: null, lat: null, lng: null, address: '' });
  const [nazwa, setNazwa] = useState(nazwaZRozmowy ?? '');
  const jest = wybor.lat !== null && wybor.lng !== null;

  const zatwierdz = () => {
    if (wybor.venue) onWybierz(wybor.venue);
    else if (wybor.lat !== null && wybor.lng !== null) {
      onWybierz({ name: nazwa.trim() || nazwaZAdresu(wybor.address) || 'Miejsce na mapie', address: wybor.address, lat: wybor.lat, lng: wybor.lng });
    }
  };

  return (
    <div className="absolute inset-0 z-10 flex flex-col bg-canvas" data-mapa-asystenta>
      <header className="flex items-center gap-1 border-b border-slate-700 py-2 pl-2 pr-4">
        <button type="button" onClick={onWstecz} aria-label="Wróć do rozmowy" className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:text-white">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h2 className="min-w-0 flex-1 truncate font-display text-lg font-bold text-white">Wskaż miejsce na mapie</h2>
      </header>
      <div className="min-h-0 flex-1 overflow-hidden">
        <UnifiedLocationPicker sport={sport} value={wybor} onChange={setWybor} />
      </div>
      <div className="space-y-2 border-t border-slate-700 px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        {!jest && <p className="text-sm text-slate-500">Dotknij boiska albo dowolnego punktu na mapie.</p>}
        {jest && (
          <p className="flex items-center gap-2 text-sm text-slate-700">
            <MapPin className="h-4 w-4 shrink-0 text-accent-500" />
            <span className="min-w-0 truncate">{wybor.venue ? `${wybor.venue.name}, ${wybor.venue.address}` : wybor.address}</span>
          </p>
        )}
        {jest && !wybor.venue && (
          <input
            value={nazwa}
            onChange={(e) => setNazwa(e.target.value)}
            maxLength={100}
            aria-label="Nazwa miejsca"
            placeholder="Nazwa, np. Boisko przy szkole"
            className="min-h-[48px] w-full rounded-xl border border-slate-600 bg-slate-800 px-3 text-base text-white outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-primary-500"
          />
        )}
        <button
          type="button"
          onClick={zatwierdz}
          disabled={!jest}
          className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-accent-500 px-4 text-[15px] font-bold text-[#1a1205] transition-colors hover:bg-accent-400 disabled:opacity-40"
        >
          Wybierz to miejsce
        </button>
      </div>
    </div>
  );
}
