'use client';

import { useState } from 'react';
import clsx from 'clsx';
import PoleDaty from '@/components/ui/PoleDaty';
import TimeSelect from '@/components/ui/TimeSelect';
import { dodajGodziny, kalendarz, krotkaData, noweId, zajeteGodziny, zapasGodzin, type Obiekt, type StatusObiektu } from '@/lib/rozgrywki';
import { withCount } from '@/lib/plural';
import { ETYKIETA, POLE } from '@/components/rezerwacje/styl';
import { CICHY, DRUGI, GLOWNY, LISTA, Naglowek, PoleLiczby, PoleTekstu, TEKST, type PropsZakladki } from './wspolne';

const STATUS: Record<StatusObiektu, string> = { do_kontaktu: 'Do kontaktu', rozmowa: 'Rozmowa', tak: 'Tak', nie: 'Nie' };
const DNI = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];

export default function ZakladkaObiekty({ r, zmien, teraz }: PropsZakladki) {
  const [nazwa, setNazwa] = useState('');
  const [otwarty, setOtwarty] = useState<string | null>(null);
  const zajete = zajeteGodziny(r);
  const ustaw = (id: string, z: Partial<Obiekt>) => zmien((x) => ({ ...x, obiekty: x.obiekty.map((o) => (o.id === id ? { ...o, ...z } : o)) }));
  return (
    <>
      <Naglowek obok="Cel: półtorej wolnej godziny na mecz">Czy starczy godzin</Naglowek>
      <ul className={LISTA}>
        {zapasGodzin(r, teraz.data).map((z) => (
          <li key={z.okno.od} className="flex flex-wrap justify-between gap-x-4 px-1 py-3 text-[15px]">
            <span className="text-white">{z.okno.nazwa}</span>
            <span className={z.brakuje ? 'font-semibold text-white' : 'text-[#9dbfab]'}>{withCount(z.wolne, 'wolna', 'wolne', 'wolnych')} na {withCount(z.mecze, 'mecz', 'mecze', 'meczów')}{z.brakuje > 0 && `, brakuje ${z.brakuje}`}</span>
          </li>
        ))}
      </ul>
      <Naglowek obok="Godziny liczą się dopiero przy statusie „Tak”">Obiekty</Naglowek>
      <ul className={LISTA}>
        {r.obiekty.map((o) => {
          const godziny = r.godziny.filter((g) => g.obiektId === o.id).sort((a, b) => `${a.data}${a.od}`.localeCompare(`${b.data}${b.od}`));
          return (
            <li key={o.id}>
              <button aria-expanded={otwarty === o.id} onClick={() => setOtwarty(otwarty === o.id ? null : o.id)} className="flex min-h-[52px] w-full items-center gap-3 px-1 py-2 text-left hover:bg-white/[0.03]">
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold text-white">{o.nazwa}</span><span className={TEKST}>{withCount(godziny.length, 'godzina', 'godziny', 'godzin')} w puli{o.cenaZl ? `, ${o.cenaZl} zł/h` : ''}</span></span>
                <span className={clsx('shrink-0 text-sm', o.status === 'tak' ? 'text-[#7ddba6]' : 'text-[#9dbfab]')}>{STATUS[o.status]}</span>
              </button>
              {otwarty === o.id && (
                <div className="px-1 pb-6 pt-1">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label><span className={ETYKIETA}>Nazwa</span><PoleTekstu etykieta="Nazwa" value={o.nazwa} onZmiana={(v) => { if (v.trim()) ustaw(o.id, { nazwa: v.trim() }); }} /></label>
                    <label><span className={ETYKIETA}>Status</span><select className={POLE} value={o.status} onChange={(e) => ustaw(o.id, { status: e.target.value as StatusObiektu })}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                    <label><span className={ETYKIETA}>Kontakt</span><PoleTekstu etykieta="Kontakt" value={o.kontakt} onZmiana={(kontakt) => ustaw(o.id, { kontakt })} /></label>
                    <label><span className={ETYKIETA}>Cena za godzinę (zł), 0 = za darmo</span><PoleLiczby etykieta="Cena za godzinę" value={o.cenaZl} onZmiana={(cenaZl) => ustaw(o.id, { cenaZl })} /></label>
                    <label className="sm:col-span-2"><span className={ETYKIETA}>Uwagi</span><PoleTekstu etykieta="Uwagi" value={o.uwagi} onZmiana={(uwagi) => ustaw(o.id, { uwagi })} /></label>
                  </div>
                  <DodajGodziny r={r} zmien={zmien} teraz={teraz} obiektId={o.id} />
                  {godziny.length > 0 && (
                    <ul className="mt-4 flex flex-wrap gap-2">
                      {godziny.map((g) => zajete.has(g.id)
                        ? <li key={g.id} className="inline-flex h-11 items-center rounded-lg bg-primary-700 px-3 text-sm text-white">{krotkaData(g.data)} {g.od}, mecz</li>
                        : <li key={g.id}><button aria-label={`Usuń ${krotkaData(g.data)} ${g.od}`} onClick={() => zmien((x) => ({ ...x, godziny: x.godziny.filter((y) => y.id !== g.id) }))} className="h-11 rounded-lg border border-[#2a5f43] px-3 text-sm text-[#b3cfbf] hover:border-red-400 hover:text-red-200">{krotkaData(g.data)} {g.od} <span aria-hidden="true">×</span></button></li>)}
                    </ul>
                  )}
                  {!godziny.some((g) => zajete.has(g.id)) && <button className={clsx(CICHY, 'mt-3')} onClick={() => zmien((x) => ({ ...x, obiekty: x.obiekty.filter((y) => y.id !== o.id), godziny: x.godziny.filter((g) => g.obiektId !== o.id) }))}>Usuń obiekt</button>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <form className="mt-4 flex gap-3" onSubmit={(e) => {
        e.preventDefault();
        const v = nazwa.trim();
        const id = noweId();
        if (v && zmien((x) => ({ ...x, obiekty: [...x.obiekty, { id, nazwa: v, kontakt: '', status: 'do_kontaktu', cenaZl: 0, uwagi: '' }] }))) { setNazwa(''); setOtwarty(id); }
      }}>
        <input aria-label="Nazwa obiektu" placeholder="Nazwa obiektu" className={POLE} value={nazwa} onChange={(e) => setNazwa(e.target.value)} />
        <button className={clsx(r.obiekty.length ? DRUGI : GLOWNY, 'shrink-0')}>Dodaj</button>
      </form>
    </>
  );
}

function DodajGodziny({ r, zmien, obiektId }: PropsZakladki & { obiektId: string }) {
  const okna = kalendarz(r.ustawienia);
  const [dzien, setDzien] = useState(2);
  const [od, setOd] = useState('19:00');
  const [ile, setIle] = useState(2);
  const [odDnia, setOdDnia] = useState(okna[0].od);
  const [doDnia, setDoDnia] = useState(okna[okna.length - 2].do);
  return (
    <fieldset className="mt-5 grid grid-cols-2 gap-3 border-t border-[#1d4a32] pt-4 sm:grid-cols-3">
      <legend className="sr-only">Dodaj godziny do puli</legend>
      <label className="col-span-2 sm:col-span-1"><span className={ETYKIETA}>Co tydzień w</span><select className={POLE} value={dzien} onChange={(e) => setDzien(Number(e.target.value))}>{DNI.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select></label>
      <div><span className={ETYKIETA}>Od</span><TimeSelect value={od} onChange={setOd} /></div>
      <label><span className={ETYKIETA}>Ile godzin</span><select className={POLE} value={ile} onChange={(e) => setIle(Number(e.target.value))}>{[1, 2, 3, 4, 5, 6].map((n) => <option key={n}>{n}</option>)}</select></label>
      <label className="col-span-2 sm:col-span-1"><span className={ETYKIETA}>Od dnia</span><PoleDaty className={POLE} value={odDnia} onChange={(e) => e.target.value && setOdDnia(e.target.value)} /></label>
      <label className="col-span-2 sm:col-span-1"><span className={ETYKIETA}>Do dnia</span><PoleDaty className={POLE} value={doDnia} onChange={(e) => e.target.value && setDoDnia(e.target.value)} /></label>
      <button type="button" onClick={() => zmien((x) => dodajGodziny(x, { obiektId, dzien, od, ile, odDnia, doDnia }))} className={clsx(DRUGI, 'col-span-2 self-end sm:col-span-1')}>Dodaj godziny do puli</button>
    </fieldset>
  );
}
