'use client';

// REMIS NA CZELE KLASYFIKACJI STRZELCÓW (213, uwaga właściciela 2026-12-14):
// organizator wskazuje jednego króla, z opcjonalnym dopiskiem „dlaczego on”.
// Bez wskazania podium pokazuje królów ex aequo, patrz `krolStrzelcow()`.
import { useEffect, useState } from 'react';
import type { WpisKlasyfikacji } from '@/types';

const MAKS = 200;

export default function RozstrzygnijKrolaStrzelcow({ kandydaci, gole, wskazanyId, uzasadnienie, onZapisz }: {
  kandydaci: readonly WpisKlasyfikacji[];
  gole: number;
  wskazanyId?: string;
  uzasadnienie?: string;
  onZapisz: (zawodnikId: string | null, uzasadnienie: string | null) => Promise<void>;
}) {
  const [tekst, setTekst] = useState(uzasadnienie ?? '');
  useEffect(() => setTekst(uzasadnienie ?? ''), [uzasadnienie]);
  const wybrany = wskazanyId && kandydaci.some((k) => k.zawodnikId === wskazanyId) ? wskazanyId : '';

  return (
    <div className="space-y-2" data-krol-strzelcow-remis>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
          👟 Król strzelców: remis, {kandydaci.length} zawodników po {gole}
        </span>
        <select
          value={wybrany}
          onChange={(e) => void onZapisz(e.target.value || null, e.target.value ? (tekst.trim() || null) : null)}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-ink dark:border-slate-600 dark:bg-slate-700"
        >
          <option value="">Ex aequo (wszyscy)</option>
          {kandydaci.map((k) => (
            <option key={k.zawodnikId} value={k.zawodnikId}>{k.imie} ({k.druzynaNazwa})</option>
          ))}
        </select>
      </label>
      {wybrany && (
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
            Dlaczego on? (opcjonalnie, widać na podium)
          </span>
          <input
            type="text"
            value={tekst}
            maxLength={MAKS}
            placeholder="np. gol w finale"
            onChange={(e) => setTekst(e.target.value)}
            onBlur={() => {
              if (tekst.trim() !== (uzasadnienie ?? '')) void onZapisz(wybrany, tekst.trim() || null);
            }}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-ink dark:border-slate-600 dark:bg-slate-700"
          />
        </label>
      )}
    </div>
  );
}
