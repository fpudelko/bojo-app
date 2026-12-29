'use client';

import { useEffect, useMemo, useState } from 'react';
import { Maximize2, Minus, Plus, Share2, X } from 'lucide-react';
import Link from 'next/link';
import RozmowaWydarzenia from '@/components/events/RozmowaWydarzenia';
import OknoPotwierdzenia from '@/components/ui/OknoPotwierdzenia';
import { withCount } from '@/lib/plural';
import {
  dopiszDoSkladu, ileBrakuje, odpowiedzNaSklad, oznaczRozmoweSkladu, rozmowaSkladu, ustawMiejscaSkladu, usunZeSkladu,
  type SkladSparingu, type ZawodnikSparingu,
} from '@/lib/sparingi';
import { DRUGI, POLE } from './czesci';

type Wykonaj = (akcja: () => Promise<void>, komunikat?: string) => Promise<void>;
const KROK = 'flex h-11 w-11 items-center justify-center rounded-full border border-slate-700 text-white disabled:opacity-30';
const CICHY = 'min-h-[44px] text-sm font-semibold text-primary-300 underline underline-offset-4 disabled:opacity-40';

/** "3 / 7": the only place that says how many people a team has, and only its own. */
export function LicznikSkladu({ sklad }: { sklad: SkladSparingu }) {
  const n = sklad.zawodnicy.length;
  return <span className="whitespace-nowrap font-display text-xl font-extrabold">{n}{sklad.miejsc !== null && <span className="text-slate-400"> / {sklad.miejsc}</span>}</span>;
}

/** My team's squad with its own chat. The other team never sees any of it. */
export default function SkladDruzyny({ id, sklad, aktywny, busy, wykonaj, wyslij, wypisz }: {
  id: string; sklad: SkladSparingu; aktywny: boolean; busy: boolean; wykonaj: Wykonaj;
  /** Left out when the page already has the big "Wyślij swoim" button. */
  wyslij?: () => void;
  /** Set for someone in this squad without an account. */
  wypisz?: () => void;
}) {
  const [zakladka, setZakladka] = useState<'sklad' | 'rozmowa'>('sklad');
  const [doUsuniecia, setDoUsuniecia] = useState<ZawodnikSparingu | null>(null);
  const [dopisuje, setDopisuje] = useState(false);
  const [imie, setImie] = useState('');
  const { jestemKapitanem, mojaOdpowiedz, zawodnicy } = sklad;
  const wSkladzie = jestemKapitanem || mojaOdpowiedz === 'gra';
  const pelny = sklad.miejsc !== null && ileBrakuje(sklad) === 0;

  const dopisz = async () => {
    await wykonaj(() => dopiszDoSkladu(id, imie.trim()));
    setImie('');
  };

  return (
    <section aria-label={`Skład ${sklad.nazwa}`} className="flex flex-col gap-3 rounded-[20px] border border-slate-700 bg-slate-800 p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="min-w-0 truncate font-semibold">{sklad.nazwa}</h2>
        <LicznikSkladu sklad={sklad} />
      </div>
      {wSkladzie && (
        <div role="tablist" className="grid grid-cols-2 gap-1 rounded-[14px] bg-slate-950 p-1">
          {([['sklad', 'Skład'], ['rozmowa', 'Rozmowa']] as const).map(([k, nazwa]) => (
            <button key={k} type="button" role="tab" aria-selected={zakladka === k} onClick={() => setZakladka(k)} className={`min-h-[44px] rounded-[10px] text-sm font-bold ${zakladka === k ? 'bg-primary-700 text-white' : 'text-slate-400'}`}>{nazwa}</button>
          ))}
        </div>
      )}

      {wSkladzie && zakladka === 'rozmowa' ? <Rozmowa id={id} /> : (
        <>
          {zawodnicy.length === 0 && <p className="text-sm text-slate-400">Nikt się jeszcze nie zapisał.</p>}
          <ol className="flex flex-col divide-y divide-slate-700">
            {zawodnicy.map((z, i) => (
              <li key={z.id} className="flex min-h-[52px] items-center gap-3">
                <span className="w-5 shrink-0 text-right text-sm text-slate-500">{i + 1}</span>
                <Osoba z={z} />
                {jestemKapitanem && aktywny && !z.kapitan && (
                  <button type="button" disabled={busy} onClick={() => setDoUsuniecia(z)} aria-label={`Usuń ze składu: ${z.imie}`} className="-mr-3 flex h-11 w-11 shrink-0 items-center justify-center text-slate-500"><X className="h-4 w-4" /></button>
                )}
              </li>
            ))}
          </ol>
          {sklad.nieGraja.length > 0 && <p className="text-[13px] text-slate-400">Nie mogą: {sklad.nieGraja.join(', ')}</p>}

          {aktywny && jestemKapitanem && (
            <>
              {!pelny && (dopisuje ? (
                <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void dopisz(); }}>
                  <input autoFocus aria-label="Imię" placeholder="Imię" value={imie} maxLength={60} onChange={(e) => setImie(e.target.value)} className={`${POLE} min-w-0 flex-1`} />
                  <button type="submit" disabled={busy || imie.trim().length < 2} className={DRUGI}>Dopisz</button>
                </form>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {wyslij && <button type="button" onClick={wyslij} className={`${DRUGI} flex-1 whitespace-nowrap !px-3`}><Share2 className="h-4 w-4" />Wyślij link swoim</button>}
                  <button type="button" onClick={() => setDopisuje(true)} className={`${DRUGI} flex-1 whitespace-nowrap !px-3`}>Dopisz bez konta</button>
                </div>
              ))}
              {sklad.miejsc !== null && (
                <div className="flex items-center justify-between gap-3 border-t border-slate-700 pt-3">
                  <span className="text-sm text-slate-300">Miejsca w składzie</span>
                  <span className="flex items-center gap-2">
                    <button type="button" aria-label="Mniej miejsc" disabled={busy || sklad.miejsc <= Math.max(1, zawodnicy.length)} onClick={() => void wykonaj(() => ustawMiejscaSkladu(id, sklad.miejsc! - 1))} className={KROK}><Minus className="h-4 w-4" /></button>
                    <span className="w-7 text-center font-bold">{sklad.miejsc}</span>
                    <button type="button" aria-label="Więcej miejsc" disabled={busy || sklad.miejsc >= 40} onClick={() => void wykonaj(() => ustawMiejscaSkladu(id, sklad.miejsc! + 1))} className={KROK}><Plus className="h-4 w-4" /></button>
                  </span>
                </div>
              )}
              <button type="button" disabled={busy || (mojaOdpowiedz !== 'gra' && pelny)} onClick={() => void wykonaj(() => odpowiedzNaSklad(id, mojaOdpowiedz !== 'gra', null))} className={`${CICHY} self-start`}>
                {mojaOdpowiedz === 'gra' ? 'Nie gram, tylko organizuję' : 'Jednak gram'}
              </button>
            </>
          )}
          {aktywny && !jestemKapitanem && (mojaOdpowiedz === 'gra' || wypisz) && (
            <button type="button" disabled={busy} onClick={wypisz ?? (() => void wykonaj(() => odpowiedzNaSklad(id, false, null), 'Nie jesteś już w składzie'))} className={`${CICHY} self-start`}>Wypisz się</button>
          )}
        </>
      )}

      {doUsuniecia && (
        <OknoPotwierdzenia
          open busy={busy} tytul={`Usunąć ze składu: ${doUsuniecia.imie}?`} potwierdzLabel="Usuń" anulujLabel="Jeszcze nie" wariant="destrukcyjny"
          konsekwencje={doUsuniecia.userId ? ['Ta osoba dostanie powiadomienie.'] : undefined}
          onAnuluj={() => setDoUsuniecia(null)}
          onPotwierdz={() => void wykonaj(() => usunZeSkladu(id, doUsuniecia.id)).then(() => setDoUsuniecia(null))}
        />
      )}
    </section>
  );
}

function Osoba({ z }: { z: ZawodnikSparingu }) {
  const tresc = (
    <>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-700 text-xs font-bold">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {z.avatar ? <img src={z.avatar} alt="" className="h-full w-full object-cover" /> : z.imie.slice(0, 1).toUpperCase()}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{z.imie}</span>
        {(z.kapitan || !z.userId) && <span className="block text-xs text-slate-400">{z.kapitan ? 'kapitan' : 'bez konta'}</span>}
      </span>
    </>
  );
  const klasy = 'flex min-w-0 flex-1 items-center gap-3 py-2';
  return z.userId ? <Link href={`/gracz/${z.userId}`} className={klasy}>{tresc}</Link> : <span className={klasy}>{tresc}</span>;
}

function Rozmowa({ id }: { id: string }) {
  const zrodlo = useMemo(() => rozmowaSkladu(id), [id]);
  useEffect(() => { oznaczRozmoweSkladu(id); return () => oznaczRozmoweSkladu(id); }, [id]);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-[13px] text-slate-400">Rywale jej nie widzą.</p>
        <Link href={`/rozmowy/sparing/${id}`} className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 text-sm font-semibold text-slate-300"><Maximize2 className="h-4 w-4" />Pełny ekran</Link>
      </div>
      <div className="h-[56svh] min-h-[320px]"><RozmowaWydarzenia eventId={id} zrodlo={zrodlo} podpowiedz="Napisz do składu…" /></div>
    </div>
  );
}

/** The captain's next move once there is a rival: fill the squad. */
export function BrakujeWSkladzie({ sklad, wyslij }: { sklad: SkladSparingu; wyslij: () => void }) {
  return (
    <section className="flex flex-col gap-3 rounded-[20px] border border-slate-700 bg-slate-800 p-4">
      <div>
        <h2 className="font-display text-2xl font-extrabold text-accent-500">Brakuje {withCount(ileBrakuje(sklad), 'osoby', 'osób', 'osób')}</h2>
        <p className="mt-1 text-sm text-slate-200">Kto wejdzie z tego linku, zapisze się do {sklad.nazwa}.</p>
      </div>
      <button type="button" onClick={wyslij} className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-[14px] bg-accent-500 px-6 text-[17px] font-bold text-[#1a1205] transition hover:bg-accent-400"><Share2 className="h-4 w-4" />Wyślij swoim</button>
    </section>
  );
}
