'use client';

// Krok „Gdzie gracie?” w kreatorze meczu zaczyna od listy, nie od mapy
// (przegląd Lovable 21.12, P4). Kolejność: pole szukania, ostatnio używane
// miejsca, boiska w pobliżu, a na dole „Nie ma na liście? Wskaż na mapie”.
//
// O lokalizację NIE pytamy sami przy wejściu w krok: odrzuconej zgody nie da
// się cofnąć inaczej niż w ustawieniach przeglądarki (`pozycjaBezPytania`).
// Środek listy to więc: pozycja, gdy zgoda już jest; inaczej ostatnie boisko;
// inaczej przycisk „Pokaż boiska koło mnie”, który pyta dopiero po dotknięciu.

import { useEffect, useState } from 'react';
import { ChevronRight, Clock, Loader2, LocateFixed, Map as MapIcon, Search } from 'lucide-react';
import type { Field } from '@/types';
import { searchExplorerFields } from '@/lib/api';
import { getCurrentLocation, geoErrorMessage, pozycjaBezPytania } from '@/lib/geo';
import { opisOdleglosci, pobierzBoiskaWPoblizu, type BoiskoWPoblizu } from '@/lib/boiskaWPoblizu';
import type { OstatnieBoisko } from '@/lib/lastVenue';
import { skrocAdres } from '@/lib/utils';

interface Props {
  sport?: string;
  ostatnie: OstatnieBoisko[];
  onWybierz: (field: Field) => void;
  onWybierzOstatnie: (b: OstatnieBoisko) => void;
  onMapa: () => void;
}

function Wiersz({ tytul, podpis, onClick, ikona }: { tytul: string; podpis?: string; onClick: () => void; ikona?: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 px-3 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-700/50"
    >
      {ikona}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-ink">{tytul}</span>
        {podpis && <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{podpis}</span>}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
    </button>
  );
}

export default function WyborMiejscaLista({ sport, ostatnie, onWybierz, onWybierzOstatnie, onMapa }: Props) {
  const [szukaj, setSzukaj] = useState('');
  const [znalezione, setZnalezione] = useState<Field[] | null>(null);
  const [szukanieWToku, setSzukanieWToku] = useState(false);
  const [wPoblizu, setWPoblizu] = useState<BoiskoWPoblizu[] | null>(null);
  const [srodek, setSrodek] = useState<'ja' | 'ostatnie' | null>(null);
  const [pytamOPozycje, setPytamOPozycje] = useState(false);
  const [bladPozycji, setBladPozycji] = useState<string | null>(null);

  const idsOstatnich = ostatnie.map((b) => b.id);

  // Lista „w pobliżu”: pozycja bez pytania albo okolica ostatniego boiska.
  useEffect(() => {
    let anulowane = false;
    (async () => {
      const pozycja = await pozycjaBezPytania();
      const punkt = pozycja ?? (ostatnie[0] ? { lat: ostatnie[0].lat, lng: ostatnie[0].lng } : null);
      if (!punkt || anulowane) return;
      setSrodek(pozycja ? 'ja' : 'ostatnie');
      const lista = await pobierzBoiskaWPoblizu(punkt, sport, idsOstatnich).catch(() => []);
      if (!anulowane) setWPoblizu(lista);
    })();
    return () => { anulowane = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sport]);

  useEffect(() => {
    const q = szukaj.trim();
    if (q.length < 2) { setZnalezione(null); setSzukanieWToku(false); return; }
    let anulowane = false;
    setSzukanieWToku(true);
    const t = setTimeout(() => {
      searchExplorerFields(q)
        .then((fs) => {
          if (anulowane) return;
          // Obiekty z wybranym sportem wyżej, reszta niżej: nic nie znika.
          const posortowane = [...fs].sort((a, b) =>
            (sport && b.sport?.includes(sport) ? 1 : 0) - (sport && a.sport?.includes(sport) ? 1 : 0));
          setZnalezione(posortowane.slice(0, 6));
          setSzukanieWToku(false);
        })
        .catch(() => { if (!anulowane) { setZnalezione([]); setSzukanieWToku(false); } });
    }, 300);
    return () => { anulowane = true; clearTimeout(t); };
  }, [szukaj, sport]);

  const pokazKoloMnie = async () => {
    setPytamOPozycje(true);
    setBladPozycji(null);
    const wynik = await getCurrentLocation();
    if (!wynik.ok) {
      setBladPozycji(geoErrorMessage(wynik.kind));
      setPytamOPozycje(false);
      return;
    }
    const lista = await pobierzBoiskaWPoblizu({ lat: wynik.lat, lng: wynik.lng }, sport, idsOstatnich).catch(() => []);
    setSrodek('ja');
    setWPoblizu(lista);
    setPytamOPozycje(false);
  };

  const szukam = szukaj.trim().length >= 2;

  return (
    <div data-wybor-miejsca-lista>
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={szukaj}
          onChange={(e) => setSzukaj(e.target.value)}
          placeholder="Nazwa boiska, ulica albo miasto"
          aria-label="Szukaj boiska"
          className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-9 pr-3 text-[15px] text-ink outline-none focus:ring-2 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-700"
        />
      </label>

      {szukam ? (
        <div className="mt-3">
          {szukanieWToku && znalezione === null && (
            <p className="flex items-center gap-2 px-1 text-xs text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Szukam…</p>
          )}
          {znalezione && znalezione.length > 0 && (
            <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-700 dark:border-slate-700">
              {znalezione.map((f) => (
                <Wiersz key={f.id} tytul={f.name} podpis={skrocAdres(f.address)} onClick={() => onWybierz(f)} />
              ))}
            </div>
          )}
          {znalezione && znalezione.length === 0 && !szukanieWToku && (
            <p className="px-1 text-sm text-slate-500 dark:text-slate-400">
              Nie ma takiego boiska w katalogu. Wskaż je na mapie albo wpisz tam adres.
            </p>
          )}
        </div>
      ) : (
        <>
          {ostatnie.length > 0 && (
            <div className="mt-4">
              <p className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Ostatnio</p>
              <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-700 dark:border-slate-700" data-ostatnie-miejsca>
                {ostatnie.map((b) => (
                  <Wiersz
                    key={b.id}
                    tytul={b.name}
                    podpis={skrocAdres(b.address)}
                    onClick={() => onWybierzOstatnie(b)}
                    ikona={<Clock className="h-4 w-4 shrink-0 text-slate-400" />}
                  />
                ))}
              </div>
            </div>
          )}

          <div className="mt-4">
            <p className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
              {srodek === 'ostatnie' ? 'W pobliżu ostatniego boiska' : 'Boiska w pobliżu'}
            </p>
            {wPoblizu && wPoblizu.length > 0 ? (
              <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-700 dark:border-slate-700" data-boiska-w-poblizu>
                {wPoblizu.map(({ field, odlegloscKm }) => (
                  <Wiersz
                    key={field.id}
                    tytul={field.name}
                    podpis={`${skrocAdres(field.address)}${srodek === 'ja' ? ` · ${opisOdleglosci(odlegloscKm)}` : ''}`}
                    onClick={() => onWybierz(field)}
                  />
                ))}
              </div>
            ) : wPoblizu && wPoblizu.length === 0 ? (
              <p className="px-1 text-sm text-slate-500 dark:text-slate-400">W okolicy nie ma boisk w katalogu. Wpisz nazwę albo wskaż miejsce na mapie.</p>
            ) : null}
            {srodek !== 'ja' && (
              <button
                type="button"
                onClick={pokazKoloMnie}
                disabled={pytamOPozycje}
                className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 text-sm font-semibold text-ink transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-600 dark:hover:bg-slate-700"
              >
                {pytamOPozycje ? <Loader2 className="h-4 w-4 animate-spin" /> : <LocateFixed className="h-4 w-4" />}
                Pokaż boiska koło mnie
              </button>
            )}
            {bladPozycji && <p className="mt-2 px-1 text-xs text-slate-500 dark:text-slate-400">{bladPozycji}</p>}
          </div>
        </>
      )}

      <button
        type="button"
        onClick={onMapa}
        className="mt-4 flex w-full items-center justify-center gap-1.5 py-2 text-sm font-semibold text-primary-700 hover:underline dark:text-primary-400"
        data-wskaz-na-mapie
      >
        <MapIcon className="h-4 w-4" /> Nie ma na liście? Wskaż na mapie
      </button>
    </div>
  );
}
