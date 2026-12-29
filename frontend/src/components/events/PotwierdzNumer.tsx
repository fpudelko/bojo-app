'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Button from '@/components/ui/Button';
import { WARSTWA } from '@/lib/warstwy';
import { useBlokadaPrzewijania } from '@/lib/blokadaPrzewijania';
import { potwierdzenieGoscia, sprawdzKod, stanKodu, wyslijKod, zapamietajPotwierdzenie } from '@/lib/kodTelefonu';

/** `potwierdzenie` dostaje tylko gość; konto pamięta baza. */
export type WynikPotwierdzenia = { ok: true; potwierdzenie: string | null } | { ok: false };

interface Pytanie {
  eventId: string | null;
  numer: string;
  id: string;
  za: number;
  koniec: (w: WynikPotwierdzenia) => void;
}

/** A match has an organiser who can add the person by hand, a sparing (`null`) does not. */
const wyjscie = (eventId: string | null) => (eventId ? ' albo poproś organizatora, żeby Cię dopisał.' : '.');

/**
 * „Potwierdź numer kodem" jako jedno pytanie: `await potwierdz(mecz, numer)`
 * (`null` zamiast meczu: kapitan w sparingu).
 * Wraca od razu, gdy kod nie jest potrzebny (kody wyłączone, numer już
 * potwierdzony, awaria bramki). Rzuca zdanie do pokazania przy numerze.
 */
export function usePotwierdzenieNumeru() {
  const [pytanie, setPytanie] = useState<Pytanie | null>(null);

  const potwierdz = useCallback(async (eventId: string | null, numer: string): Promise<WynikPotwierdzenia> => {
    const w = await wyslijKod(eventId, numer);
    if (w.stan === 'zly_numer') throw new Error(`Kod wysyłamy tylko na polskie numery komórkowe. Podaj taki numer${wyjscie(eventId)}`);
    if (w.stan === 'limit') throw new Error(`Za dużo prób z kodem. Spróbuj później${wyjscie(eventId)}`);
    if (w.stan !== 'wyslany') return { ok: true, potwierdzenie: potwierdzenieGoscia(numer) };
    return new Promise((koniec) => setPytanie({ eventId, numer, id: w.id, za: w.za, koniec }));
  }, []);

  const okno = pytanie && (
    <OknoKodu
      pytanie={pytanie}
      onKoniec={(w) => { setPytanie(null); pytanie.koniec(w); }}
    />
  );
  return { potwierdz, okno };
}

function OknoKodu({ pytanie, onKoniec }: { pytanie: Pytanie; onKoniec: (w: WynikPotwierdzenia) => void }) {
  const [id, setId] = useState(pytanie.id);
  const [za, setZa] = useState(pytanie.za);
  const [kod, setKod] = useState('');
  const [blad, setBlad] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const koniec = useRef(onKoniec);
  koniec.current = onKoniec;
  const { eventId, numer } = pytanie;
  useBlokadaPrzewijania(true);

  useEffect(() => {
    if (za <= 0) return;
    const t = setTimeout(() => setZa((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [za]);

  // Bramka nie działa → nie każemy czekać na SMS, który nie przyjdzie.
  useEffect(() => {
    let anulowane = false;
    let t: ReturnType<typeof setTimeout>;
    const pytaj = async () => {
      const stan = await stanKodu(id).catch(() => 'w_drodze' as const);
      if (anulowane || stan === 'wyslany') return;
      if (stan === 'awaria') { koniec.current({ ok: true, potwierdzenie: null }); return; }
      t = setTimeout(pytaj, 3000);
    };
    t = setTimeout(pytaj, 2000);
    return () => { anulowane = true; clearTimeout(t); };
  }, [id]);

  const sprawdz = async (wartosc: string) => {
    if (busy || wartosc.length !== 6) return;
    setBusy(true);
    setBlad(null);
    try {
      const w = await sprawdzKod(id, wartosc);
      if (w.stan === 'ok') {
        if (w.potwierdzenie) zapamietajPotwierdzenie(numer, w.potwierdzenie);
        onKoniec({ ok: true, potwierdzenie: w.potwierdzenie ?? null });
        return;
      }
      setKod('');
      setBlad(w.stan === 'zly' ? 'To nie ten kod. Sprawdź SMS i wpisz go jeszcze raz.' : 'Ten kod już nie działa. Wyślij nowy.');
    } catch (e) {
      setBlad(e instanceof Error ? e.message : 'Nie udało się sprawdzić kodu.');
    }
    setBusy(false);
  };

  const ponow = async () => {
    setBusy(true);
    setBlad(null);
    setKod('');
    const w = await wyslijKod(eventId, numer).catch(() => ({ stan: 'limit' as const }));
    setBusy(false);
    if (w.stan === 'wyslany') { setId(w.id); setZa(w.za); return; }
    if (w.stan === 'limit') { setBlad(`Na dziś to już wszystkie kody na ten numer. ${eventId ? 'Poproś organizatora, żeby Cię dopisał.' : 'Spróbuj jutro.'}`); return; }
    onKoniec({ ok: true, potwierdzenie: potwierdzenieGoscia(numer) });
  };

  return (
    <div className={`fixed inset-0 ${WARSTWA.modal} flex items-end justify-center bg-black/50 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:items-center`}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="tytul-kodu"
        onSubmit={(e) => { e.preventDefault(); void sprawdz(kod); }}
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl dark:bg-slate-800"
      >
        <h2 id="tytul-kodu" className="font-display text-lg font-bold text-ink">Wpisz kod z SMS-a</h2>
        <p className="mt-1 text-sm text-slate-500">
          Wysłaliśmy 6 cyfr na numer <span className="whitespace-nowrap font-semibold text-ink">{numer}</span>. Potwierdzasz go tylko raz.
        </p>
        <input
          autoFocus
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-label="Kod z SMS-a"
          value={kod}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '').slice(0, 6);
            setKod(v);
            setBlad(null);
            if (v.length === 6) void sprawdz(v);
          }}
          className="mt-4 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-center font-mono text-2xl tracking-[0.4em] text-ink outline-none focus:ring-2 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-700"
        />
        {blad && <p role="alert" className="mt-2 text-sm text-red-600">{blad}</p>}
        <Button type="submit" variant="accent" isLoading={busy} disabled={kod.length !== 6} className="mt-4 w-full">
          Potwierdź numer
        </Button>
        <div className="mt-3 flex items-center justify-between gap-3 text-sm">
          <button type="button" onClick={() => onKoniec({ ok: false })} className="py-2 font-medium text-slate-500 hover:underline">
            Zmień numer
          </button>
          {za > 0 ? (
            <span className="py-2 text-right text-slate-400">Nowy kod za {za} s</span>
          ) : (
            <button type="button" disabled={busy} onClick={() => void ponow()} className="py-2 font-medium text-primary-700 hover:underline">
              Wyślij nowy kod
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
