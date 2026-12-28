'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { cosRozegrano, losuj, maTermin, noweId, potwierdzone, zastapDruzyne, type Druzyna, type StatusDruzyny } from '@/lib/rozgrywki';
import { withCount } from '@/lib/plural';
import { ETYKIETA, POLE } from '@/components/rezerwacje/styl';
import { CICHY, DRUGI, GLOWNY, LISTA, Naglowek, PoleLiczby, PoleTekstu, TEKST, type PropsZakladki } from './wspolne';

const STATUS: Record<StatusDruzyny, string> = { rozmowa: 'Rozmowa', zgloszona: 'Zgłoszona', potwierdzona: 'Potwierdzona', rezerwowa: 'Rezerwowa', wycofana: 'Wycofana' };
const KOLEJNOSC: StatusDruzyny[] = ['zgloszona', 'potwierdzona', 'rezerwowa', 'rozmowa', 'wycofana'];

export default function ZakladkaDruzyny({ r, zmien }: PropsZakladki) {
  const [nowe, setNowe] = useState('');
  const [otwarta, setOtwarta] = useState<string | null>(null);
  const [strzelec, setStrzelec] = useState('');
  const n = r.ustawienia.liczbaDruzyn;
  const gotowe = potwierdzone(r).length;
  const wylosowane = r.mecze.length > 0;
  const moznaLosowac = !cosRozegrano(r) && !r.mecze.some(maTermin);
  const ustaw = (id: string, z: Partial<Druzyna>) => zmien((x) => ({ ...x, druzyny: x.druzyny.map((d) => (d.id === id ? { ...d, ...z } : d)) }));

  function dodaj(e: React.FormEvent) {
    e.preventDefault();
    const nazwy = nowe.split('\n').map((s) => s.trim()).filter(Boolean);
    if (!nazwy.length) return;
    if (zmien((x) => {
      const juz = new Set(x.druzyny.map((d) => d.nazwa.toLowerCase()));
      const dubel = nazwy.find((v, i) => juz.has(v.toLowerCase()) || nazwy.findIndex((w) => w.toLowerCase() === v.toLowerCase()) !== i);
      if (dubel) throw new Error(`Drużyna „${dubel}” już jest na liście.`);
      return { ...x, druzyny: [...x.druzyny, ...nazwy.map((nazwa): Druzyna => ({ id: noweId(), nazwa, kapitan: '', kontakt: '', osoby: 0, status: 'rozmowa', uwagi: '' }))] };
    })) setNowe('');
  }

  return (
    <>
      <Naglowek obok={`${gotowe} z ${n} potwierdzonych`}>Losowanie</Naglowek>
      <p className={TEKST}>{wylosowane ? 'Grupy są wylosowane.' : gotowe === n ? 'Komplet. Można losować.' : gotowe < n ? `Brakuje ${n - gotowe}. Losowanie wymaga dokładnie ${n} potwierdzonych drużyn.` : `O ${gotowe - n} za dużo. Przenieś nadmiar na listę rezerwową.`}</p>
      {moznaLosowac && (
        <div className="mt-3 flex flex-wrap gap-3">
          <button disabled={gotowe !== n} onClick={() => zmien((x) => losuj(x))} className={wylosowane ? DRUGI : GLOWNY}>{wylosowane ? 'Losuj jeszcze raz' : 'Losuj grupy'}</button>
          {wylosowane && <button onClick={() => zmien((x) => ({ ...x, mecze: [], kolejnoscGrup: {}, druzyny: x.druzyny.map((d) => ({ ...d, grupa: undefined })) }))} className={DRUGI}>Cofnij losowanie</button>}
        </div>
      )}

      <Naglowek obok={withCount(r.druzyny.length, 'drużyna', 'drużyny', 'drużyn')}>Lista drużyn</Naglowek>
      <ul className={LISTA}>
        {KOLEJNOSC.flatMap((s) => r.druzyny.filter((d) => d.status === s)).map((d) => (
          <li key={d.id}>
            <button aria-expanded={otwarta === d.id} onClick={() => setOtwarta(otwarta === d.id ? null : d.id)} className="flex min-h-[52px] w-full items-center gap-3 px-1 py-2 text-left hover:bg-white/[0.03]">
              <span className="min-w-0 flex-1"><span className={clsx('block truncate font-semibold', d.status === 'wycofana' ? 'text-[#9dbfab] line-through' : 'text-white')}>{d.nazwa}</span>
                <span className={clsx(TEKST, 'block truncate')}>{[d.kapitan, d.osoby ? withCount(d.osoby, 'osoba', 'osoby', 'osób') : '', d.grupa && `grupa ${d.grupa}`].filter(Boolean).join(', ') || 'Bez kapitana'}</span></span>
              <span className={clsx('shrink-0 text-sm', d.status === 'potwierdzona' ? 'text-[#7ddba6]' : 'text-[#9dbfab]')}>{STATUS[d.status]}</span>
            </button>
            {otwarta === d.id && (
              <div className="grid gap-3 px-1 pb-5 pt-1 sm:grid-cols-2">
                <label><span className={ETYKIETA}>Nazwa</span><PoleTekstu etykieta="Nazwa" value={d.nazwa} maxLength={60} onZmiana={(v) => { if (v.trim()) ustaw(d.id, { nazwa: v.trim() }); }} /></label>
                <label><span className={ETYKIETA}>Status</span>
                  <select className={POLE} value={d.status} onChange={(e) => ustaw(d.id, { status: e.target.value as StatusDruzyny })}>
                    {/* A drawn team can only play on or withdraw. */}
                    {(d.grupa ? (['potwierdzona', 'wycofana'] as const) : KOLEJNOSC).map((s) => <option key={s} value={s}>{STATUS[s]}</option>)}
                  </select></label>
                <label><span className={ETYKIETA}>Kapitan</span><PoleTekstu etykieta="Kapitan" value={d.kapitan} onZmiana={(kapitan) => ustaw(d.id, { kapitan })} /></label>
                <label><span className={ETYKIETA}>Kontakt</span><PoleTekstu etykieta="Kontakt" value={d.kontakt} onZmiana={(kontakt) => ustaw(d.id, { kontakt })} /></label>
                <label><span className={ETYKIETA}>Osób z kontem w Bojo</span><PoleLiczby etykieta="Osób z kontem" value={d.osoby} onZmiana={(osoby) => ustaw(d.id, { osoby })} /></label>
                <label><span className={ETYKIETA}>Uwagi</span><PoleTekstu etykieta="Uwagi" value={d.uwagi} onZmiana={(uwagi) => ustaw(d.id, { uwagi })} /></label>
                {d.grupa && d.status === 'potwierdzona' && r.druzyny.some((x) => x.status === 'rezerwowa') && (
                  <label className="sm:col-span-2"><span className={ETYKIETA}>Zastąp drużyną rezerwową (przed pierwszym wynikiem)</span>
                    <select className={POLE} value="" onChange={(e) => { const nowa = e.target.value; if (nowa) zmien((x) => zastapDruzyne(x, d.id, nowa)); }}>
                      <option value="">Wybierz drużynę</option>
                      {r.druzyny.filter((x) => x.status === 'rezerwowa').map((x) => <option key={x.id} value={x.id}>{x.nazwa}</option>)}
                    </select></label>
                )}
                {!d.grupa && <button className={clsx(CICHY, 'justify-self-start')} onClick={() => zmien((x) => ({ ...x, druzyny: x.druzyny.filter((y) => y.id !== d.id) }))}>Usuń z listy</button>}
              </div>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={dodaj} className="mt-5">
        <label><span className={ETYKIETA}>Dodaj drużyny, każda w osobnej linii</span>
          <textarea rows={3} value={nowe} onChange={(e) => setNowe(e.target.value)} className={clsx(POLE, 'h-auto py-2.5')} /></label>
        <button className={clsx(r.druzyny.length ? DRUGI : GLOWNY, 'mt-3')}>Dodaj</button>
      </form>

      <Naglowek obok="Gracze bez drużyny, na brakujące miejsca">Wolni strzelcy</Naglowek>
      <ul className={LISTA}>
        {r.strzelcy.map((s) => {
          const zmienS = (z: Partial<typeof s>) => zmien((x) => ({ ...x, strzelcy: x.strzelcy.map((y) => (y.id === s.id ? { ...y, ...z } : y)) }));
          return (
            <li key={s.id} className="grid gap-2 py-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
              <PoleTekstu etykieta="Imię" value={s.imie} onZmiana={(imie) => zmienS({ imie })} />
              <PoleTekstu etykieta="Kontakt i uwagi" placeholder="Kontakt, pozycja, kiedy może" value={s.uwagi} onZmiana={(uwagi) => zmienS({ uwagi })} />
              <select aria-label="Drużyna" className={POLE} value={s.druzynaId ?? ''} onChange={(e) => zmienS({ druzynaId: e.target.value || undefined })}>
                <option value="">Wolny</option>
                {potwierdzone(r).map((d) => <option key={d.id} value={d.id}>{d.nazwa}</option>)}
              </select>
              <button className={CICHY} onClick={() => zmien((x) => ({ ...x, strzelcy: x.strzelcy.filter((y) => y.id !== s.id) }))}>Usuń</button>
            </li>
          );
        })}
      </ul>
      <form className="mt-4 flex gap-3" onSubmit={(e) => { e.preventDefault(); const imie = strzelec.trim(); if (imie && zmien((x) => ({ ...x, strzelcy: [...x.strzelcy, { id: noweId(), imie, kontakt: '', uwagi: '' }] }))) setStrzelec(''); }}>
        <input aria-label="Imię gracza" placeholder="Imię gracza" className={POLE} value={strzelec} onChange={(e) => setStrzelec(e.target.value)} />
        <button className={clsx(DRUGI, 'shrink-0')}>Dodaj</button>
      </form>
    </>
  );
}
