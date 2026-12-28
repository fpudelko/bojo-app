'use client';

import { useState } from 'react';
import { ChevronDown, ClipboardPaste, Loader2 } from 'lucide-react';
import { clsx } from 'clsx';
import { useAdmin } from '@/lib/admin';
import { zapytajBojo } from '@/lib/asystent/klient';
import { przekazDoKreatora } from '@/lib/asystent/okno';
import { MAKS_ZNAKOW_WIADOMOSCI } from '@/lib/asystent/mecz';

/** "Masz już ogłoszenie?": one folded row above the wizard. Fills the form
 *  directly; what the ad leaves out is asked by the form itself. */
export default function KartaOgloszenia() {
  const admin = useAdmin();
  const [otwarta, setOtwarta] = useState(false);
  const [tekst, setTekst] = useState('');
  const [czekam, setCzekam] = useState(false);
  const [blad, setBlad] = useState<string | null>(null);
  if (!admin) return null;

  const wypelnij = async () => {
    setCzekam(true);
    setBlad(null);
    try {
      const odp = await zapytajBojo({ wiadomosci: [{ rola: 'user', tekst: `Załóż mecz z tego ogłoszenia:\n${tekst.trim()}` }] });
      if (odp.mecz) {
        przekazDoKreatora({ mecz: odp.mecz });
        setOtwarta(false);
        setTekst('');
      } else {
        setBlad('Nie znalazłem w tym tekście meczu. Dopisz dzień, godzinę i miejsce albo wypełnij formularz niżej.');
      }
    } catch (e) {
      setBlad(e instanceof Error ? e.message : 'Coś poszło nie tak. Spróbuj jeszcze raz.');
    } finally {
      setCzekam(false);
    }
  };

  return (
    <div className="mb-5 rounded-2xl border border-slate-700 bg-slate-800" data-karta-ogloszenia>
      <button
        type="button"
        onClick={() => setOtwarta((v) => !v)}
        aria-expanded={otwarta}
        className="flex min-h-[52px] w-full items-center gap-3 px-4 text-left"
      >
        <ClipboardPaste className="h-5 w-5 shrink-0 text-slate-500" />
        <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-white">Masz już ogłoszenie?</span>
        <ChevronDown className={clsx('h-4 w-4 shrink-0 text-slate-500 transition-transform', otwarta && 'rotate-180')} />
      </button>
      {otwarta && (
        <div className="px-4 pb-4">
          <textarea
            value={tekst}
            onChange={(e) => setTekst(e.target.value)}
            rows={5}
            // Room for the instruction added before the text.
            maxLength={MAKS_ZNAKOW_WIADOMOSCI - 100}
            aria-label="Treść ogłoszenia"
            placeholder="Wklej wiadomość z grupy, np. „Gramy w czwartek o 20, orlik na Rolnej, 15 zł, potrzeba 14 osób”"
            className="w-full resize-none rounded-xl border border-slate-600 bg-canvas px-3 py-3 text-base text-white outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-primary-500"
          />
          <button
            type="button"
            onClick={() => void wypelnij()}
            disabled={czekam || tekst.trim().length < 10}
            className="mt-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-accent-500 px-4 text-[15px] font-bold text-accent-500 disabled:opacity-40"
          >
            {czekam && <Loader2 className="h-4 w-4 animate-spin" />}
            {czekam ? 'Czytam ogłoszenie…' : 'Wypełnij za mnie'}
          </button>
          {blad && <p role="alert" className="mt-2 text-sm text-red-400">{blad}</p>}
          <p className="mt-2 text-xs text-slate-500">Tekst czyta asystent AI, może się pomylić. Mecz powstanie dopiero, gdy sam go opublikujesz.</p>
        </div>
      )}
    </div>
  );
}
