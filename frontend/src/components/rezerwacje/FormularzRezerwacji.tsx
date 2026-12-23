'use client';

import { useState } from 'react';
import { clsx } from 'clsx';
import Button from '@/components/ui/Button';
import PoleDaty from '@/components/ui/PoleDaty';
import {
  cenaTerminu, dodajDni, formatDnia, naMinuty, zMinut, zlKrotko,
  type NowaRezerwacja, type PanelObiektuDane, type RezerwacjaObiektu, type WynikDodania, type ZmianaRezerwacji,
} from '@/lib/rezerwacjeObiektu';
import type { Termin } from './SiatkaGrafiku';
import { ETYKIETA, FOKUS, POLE } from './styl';

const GODZINY = Array.from({ length: 49 }, (_, i) => zMinut(i * 30));
const POWTARZANIE = [[null, 'Nie'], [7, 'Co tydzień'], [1, 'Codziennie']] as const;

function Wybor<T extends string | number | null>({ opcje, wartosc, onZmien, etykieta }: {
  opcje: readonly (readonly [T, string])[]; wartosc: T; onZmien: (v: T) => void; etykieta: string;
}) {
  return (
    <div role="radiogroup" aria-label={etykieta} className="flex gap-1 rounded-xl bg-[#04150d] p-1">
      {opcje.map(([v, napis]) => (
        <button key={String(v)} type="button" role="radio" aria-checked={v === wartosc} onClick={() => onZmien(v)}
          className={clsx('h-9 flex-1 whitespace-nowrap rounded-lg px-2 text-sm font-medium transition-colors', FOKUS, v === wartosc ? 'bg-[#2a5f43] text-white' : 'text-[#9dbfab] hover:text-white')}>
          {napis}
        </button>
      ))}
    </div>
  );
}

/**
 * New booking or edit. The slot itself (`termin`) lives in the parent and is
 * shared with the grid: dragging another hour moves the form, changing the
 * hour here moves the outline, and the typed name survives both.
 */
export default function FormularzRezerwacji({ dane, termin, onTermin, edytowana, onDodaj, onZmien, onAnuluj }: {
  dane: PanelObiektuDane; termin: Termin; onTermin: (t: Termin) => void; edytowana?: RezerwacjaObiektu;
  onDodaj: (n: NowaRezerwacja, pomin: boolean) => Promise<WynikDodania>;
  onZmien: (id: string, z: ZmianaRezerwacji) => Promise<void>; onAnuluj: () => void;
}) {
  const [rodzaj, setRodzaj] = useState<'rezerwacja' | 'blokada'>(edytowana?.rodzaj ?? 'rezerwacja');
  const [nazwa, setNazwa] = useState(edytowana?.nazwa ?? '');
  const [telefon, setTelefon] = useState(edytowana?.telefon ?? '');
  const [email, setEmail] = useState(edytowana?.email ?? '');
  const [notatka, setNotatka] = useState(edytowana?.notatka ?? '');
  const [cena, setCena] = useState(edytowana && edytowana.rodzaj !== 'blokada' ? String(edytowana.cenaGrosze / 100).replace('.', ',') : '');
  const [coIle, setCoIle] = useState<1 | 7 | null>(null);
  const [doDnia, setDoDnia] = useState('');
  const [zajete, setZajete] = useState<string[]>([]);
  const [blad, setBlad] = useState('');
  const [wTrakcie, setWTrakcie] = useState(false);

  const boisko = dane.boiska.find((b) => b.id === termin.boiskoId);
  const zCennika = cenaTerminu(dane.cennik, termin.boiskoId, termin.data, termin.od, termin.do, termin.czesc ? boisko?.czesci : 1);
  const blokada = rodzaj === 'blokada';
  const ostatni = doDnia || dodajDni(termin.data, coIle === 1 ? 6 : 84);
  const zmienTermin = (z: Partial<Termin>) => { setZajete([]); setBlad(''); onTermin({ ...termin, ...z }); };

  const zapisz = async (pomin: boolean) => {
    const imie = nazwa.trim() || (blokada ? 'Zablokowane' : '');
    if (!imie) { setBlad('Wpisz, kto rezerwuje.'); return; }
    const kwota = cena.trim() === '' ? null : Math.round(Number(cena.replace(',', '.').replace(/\s/g, '')) * 100);
    if (kwota !== null && (!Number.isFinite(kwota) || kwota < 0)) { setBlad('Cena musi być liczbą.'); return; }
    setBlad(''); setWTrakcie(true);
    try {
      if (edytowana) {
        await onZmien(edytowana.id, {
          ...termin, nazwa: imie, telefon: telefon.trim() || null, email: email.trim() || null, notatka: notatka.trim() || null,
          cenaGrosze: blokada ? 0 : kwota ?? zCennika ?? 0,
        });
      } else {
        const w = await onDodaj({ ...termin, rodzaj, nazwa: imie, telefon, email, notatka, cenaGrosze: blokada ? 0 : kwota, coIleDni: coIle, doDnia: coIle ? ostatni : null }, pomin);
        if (w.dodane === 0) setZajete(w.zajete);
      }
    } catch (e) {
      setBlad(e instanceof Error ? e.message : 'Nie udało się zapisać.');
    } finally {
      setWTrakcie(false);
    }
  };

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void zapisz(false); }}>
      <h2 className="text-xl font-bold text-white">{edytowana ? 'Zmień rezerwację' : 'Nowa rezerwacja'}</h2>
      {!edytowana && <Wybor etykieta="Rodzaj" opcje={[['rezerwacja', 'Rezerwacja'], ['blokada', 'Blokada']]} wartosc={rodzaj} onZmien={setRodzaj} />}

      <div className="grid grid-cols-2 gap-3">
        <label className="col-span-2"><span className={ETYKIETA}>Boisko</span>
          <select aria-label="Boisko" className={POLE} value={termin.boiskoId} onChange={(e) => zmienTermin({ boiskoId: e.target.value, czesc: null })}>
            {dane.boiska.map((b) => <option key={b.id} value={b.id}>{b.nazwa}</option>)}
          </select>
        </label>
        <label className="col-span-2"><span className={ETYKIETA}>Dzień</span>
          <PoleDaty className={POLE} value={termin.data} onChange={(e) => e.target.value && zmienTermin({ data: e.target.value })} aria-label="Dzień" />
        </label>
        <label><span className={ETYKIETA}>Od</span>
          <select aria-label="Od" className={POLE} value={termin.od} onChange={(e) => {
            const dl = naMinuty(termin.do) - naMinuty(termin.od);
            zmienTermin({ od: e.target.value, do: zMinut(Math.min(1440, naMinuty(e.target.value) + dl)) });
          }}>{GODZINY.slice(0, -1).map((g) => <option key={g}>{g}</option>)}</select>
        </label>
        <label><span className={ETYKIETA}>Do</span>
          <select aria-label="Do" className={POLE} value={termin.do} onChange={(e) => zmienTermin({ do: e.target.value })}>
            {GODZINY.filter((g) => g > termin.od).map((g) => <option key={g}>{g}</option>)}
          </select>
        </label>
      </div>
      {boisko && boisko.czesci > 1 && (
        <Wybor etykieta="Część boiska" wartosc={termin.czesc} onZmien={(czesc) => zmienTermin({ czesc })}
          opcje={[[null, 'Całe'], ...Array.from({ length: boisko.czesci }, (_, i) => [i + 1, boisko.czesci === 2 ? `Połowa ${'AB'[i]}` : `Część ${i + 1}`] as const)]} />
      )}

      <label className="block"><span className={ETYKIETA}>{blokada ? 'Powód' : 'Kto rezerwuje'}</span>
        <input className={POLE} value={nazwa} maxLength={80} autoComplete="off" onChange={(e) => setNazwa(e.target.value)}
          placeholder={blokada ? 'np. naprawa oświetlenia' : 'Imię lub nazwa ekipy'} />
      </label>
      {!blokada && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <label><span className={ETYKIETA}>Telefon</span><input className={POLE} type="tel" value={telefon} maxLength={30} autoComplete="off" onChange={(e) => setTelefon(e.target.value)} /></label>
            <label><span className={ETYKIETA}>E-mail</span><input className={POLE} type="email" value={email} maxLength={200} autoComplete="off" onChange={(e) => setEmail(e.target.value)} /></label>
          </div>
          <label className="block"><span className={ETYKIETA}>Cena w zł</span>
            <input className={POLE} inputMode="decimal" value={cena} onChange={(e) => setCena(e.target.value)} placeholder={zCennika === null ? '0' : String(zCennika / 100).replace('.', ',')} />
            <span className="mt-1 block text-[13px] text-[#9dbfab]">
              {zCennika === null ? 'Poza godzinami z cennika, wpisz cenę ręcznie.' : cena.trim() === '' ? 'Policzona z cennika.' : `Z cennika wychodzi ${zlKrotko(zCennika)}.`}
            </span>
          </label>
        </>
      )}
      <label className="block"><span className={ETYKIETA}>Notatka</span>
        <textarea className={clsx(POLE, 'h-auto py-2.5')} rows={2} maxLength={500} value={notatka} onChange={(e) => setNotatka(e.target.value)} />
      </label>

      {!edytowana && (
        <div>
          <span className={ETYKIETA}>Powtarzaj</span>
          <Wybor etykieta="Powtarzaj" opcje={POWTARZANIE} wartosc={coIle} onZmien={(v) => { setCoIle(v); setZajete([]); }} />
          {coIle && (
            <label className="mt-3 block"><span className={ETYKIETA}>Do dnia</span>
              <PoleDaty className={POLE} value={ostatni} min={termin.data} max={dodajDni(termin.data, 366)} onChange={(e) => { setDoDnia(e.target.value); setZajete([]); }} aria-label="Do dnia" />
            </label>
          )}
        </div>
      )}

      {zajete.length > 0 && (
        <div role="alert" className="rounded-xl border border-[#2a5f43] bg-[#0f3321] p-3 text-sm text-white">
          <p className="font-semibold">{coIle ? 'Część terminów jest zajęta' : 'Ten termin jest już zajęty.'}</p>
          {coIle && (
            <>
              <p className="mt-1 text-[#cfe3d7]">{zajete.slice(0, 6).map((d) => formatDnia(d, { day: 'numeric', month: 'short' })).join(', ')}{zajete.length > 6 && ` i jeszcze ${zajete.length - 6}`}</p>
              <Button variant="outline" size="sm" className="mt-3 w-full" isLoading={wTrakcie} onClick={() => void zapisz(true)}>Pomiń je i dodaj pozostałe</Button>
            </>
          )}
        </div>
      )}
      {blad && <p role="alert" className="text-sm text-red-300">{blad}</p>}

      <div className="sticky -bottom-5 z-10 -mx-5 flex gap-2 border-t border-[#1d4a32] bg-[#0b2a1a] px-5 py-4">
        <Button variant="outline" className="h-11" onClick={onAnuluj}>Anuluj</Button>
        <Button type="submit" variant="accent" className="h-11 flex-1" isLoading={wTrakcie}>
          {edytowana ? 'Zapisz zmiany' : blokada ? 'Zablokuj termin' : 'Zapisz rezerwację'}
        </Button>
      </div>
    </form>
  );
}
