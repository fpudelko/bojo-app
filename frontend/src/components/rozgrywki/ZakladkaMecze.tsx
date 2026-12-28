'use client';

import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import PoleDaty from '@/components/ui/PoleDaty';
import TimeSelect from '@/components/ui/TimeSelect';
import { biezaceOkno, kalendarz, krotkaData, oknoRundy, policz, wiadomoscDoKapitanow, wolneGodziny, zmienMecz, type MeczPoliczony, type OknoRundy } from '@/lib/rozgrywki';
import { ETYKIETA, POLE, POLE_BEZ_SZER } from '@/components/rezerwacje/styl';
import { CICHY, DRUGI, GLOWNY, LISTA, TEKST, type PropsZakladki } from './wspolne';

export default function ZakladkaMecze({ r, zmien, teraz, otworz }: PropsZakladki & { otworz?: string }) {
  const okna = kalendarz(r.ustawienia);
  const { mecze } = policz(r);
  const cel = mecze.find((m) => m.id === otworz);
  const [okno, setOkno] = useState<OknoRundy>(() => (cel ? oknoRundy(r.ustawienia, cel.runda) : biezaceOkno(r.ustawienia, teraz.data) ?? okna[okna.length - 1]));
  const [otwarty, setOtwarty] = useState<string | null>(otworz ?? null);
  const wiersz = useRef<HTMLLIElement>(null);
  useEffect(() => { if (otworz) wiersz.current?.scrollIntoView({ block: 'center' }); }, [otworz]);

  if (!mecze.length) return <p className={TEKST}>Mecze pojawią się po losowaniu grup w zakładce Drużyny.</p>;
  return (
    <>
      <label><span className={ETYKIETA}>Runda</span>
        <select className={POLE} value={okno.od} onChange={(e) => { setOkno(okna.find((o) => o.od === e.target.value)!); setOtwarty(null); }}>
          {okna.map((o) => { const w = mecze.filter((m) => o.rundy.includes(m.runda)); return <option key={o.od} value={o.od}>{o.nazwa} ({w.filter((m) => m.rozstrzygniety).length} z {w.length})</option>; })}
        </select></label>
      <p className={clsx(TEKST, 'mb-4 mt-2')}>{okno.od === okno.do ? `Wszystko ${krotkaData(okno.od)}.` : `Grają od ${krotkaData(okno.od)} do ${krotkaData(okno.do)}. Termin wybierają do ${krotkaData(okno.wyborDo)}.`}</p>
      <ul className={LISTA}>
        {mecze.filter((m) => okno.rundy.includes(m.runda)).map((m) => (
          <li key={m.id} ref={m.id === otworz ? wiersz : undefined}>
            <button aria-expanded={otwarty === m.id} onClick={() => setOtwarty(otwarty === m.id ? null : m.id)} className="grid min-h-[56px] w-full grid-cols-[1.75rem_1fr_auto] items-center gap-2 px-1 py-2 text-left hover:bg-white/[0.03]">
              <span className={TEKST}>{m.grupa ?? ''}</span>
              <span className="min-w-0 text-[15px] text-white"><span className={clsx('block truncate', m.zwyciezca && m.zwyciezca === m.druzynaA?.id && 'font-bold')}>{m.opisA}</span><span className={clsx('block truncate', m.zwyciezca && m.zwyciezca === m.druzynaB?.id && 'font-bold')}>{m.opisB}</span></span>
              <StanMeczu m={m} />
            </button>
            {otwarty === m.id && <Szczegoly key={m.id} m={m} r={r} zmien={zmien} teraz={teraz} />}
          </li>
        ))}
      </ul>
    </>
  );
}

function StanMeczu({ m }: { m: MeczPoliczony }) {
  if (m.nieodbyty) return <span className={TEKST}>nie odbył się</span>;
  if (m.rozstrzygniety && m.bramki) {
    const karne = m.wynik && m.bramki.a === m.bramki.b && m.wynik.karneA !== undefined;
    return <span className="text-right"><span className="block text-lg font-bold tabular-nums text-white">{m.bramki.a}:{m.bramki.b}</span>
      {(m.walkowerDla || m.walkowerZWycofania) && <span className={TEKST}>walkower</span>}{karne && <span className={TEKST}>karne {m.wynik!.karneA}:{m.wynik!.karneB}</span>}</span>;
  }
  return <span className={clsx(TEKST, 'text-right tabular-nums')}>{m.termin ? <>{krotkaData(m.termin.data)}<span className="block">{m.termin.od}</span></> : 'bez terminu'}</span>;
}

function Szczegoly({ m, r, zmien, teraz }: PropsZakladki & { m: MeczPoliczony }) {
  const okno = oknoRundy(r.ustawienia, m.runda);
  const wolne = wolneGodziny(r, okno.od, okno.do);
  const obiekt = (id: string) => r.obiekty.find((o) => o.id === id)?.nazwa ?? '';
  const [wlasny, setWlasny] = useState(!!m.wlasnyTermin);
  const [t, setT] = useState(m.wlasnyTermin ?? { data: okno.od > teraz.data ? okno.od : teraz.data > okno.do ? okno.do : teraz.data, od: '19:00', miejsce: '' });
  const [w, setW] = useState({ a: m.wynik ? String(m.wynik.a) : '', b: m.wynik ? String(m.wynik.b) : '', ka: String(m.wynik?.karneA ?? ''), kb: String(m.wynik?.karneB ?? '') });
  const [kopia, setKopia] = useState<'' | 'ok' | 'recznie'>('');
  const liczba = (s: string) => (/^\d{1,2}$/.test(s.trim()) ? Number(s) : null);
  const remis = !m.grupa && w.a !== '' && w.a === w.b;
  const znane = !!m.druzynaA && !!m.druzynaB;
  const wiadomosc = znane && !m.rozstrzygniety ? wiadomoscDoKapitanow(r, m.id, teraz.data) : '';
  const czysty = { wynik: undefined, walkowerDla: undefined, nieodbyty: undefined };

  function zapiszWynik() {
    zmien((x) => {
      const [a, b] = [liczba(w.a), liczba(w.b)];
      if (a === null || b === null) throw new Error('Wpisz bramki obu drużyn.');
      const [ka, kb] = [liczba(w.ka), liczba(w.kb)];
      return zmienMecz(x, m.id, { ...czysty, wynik: { a, b, ...(remis && ka !== null && kb !== null ? { karneA: ka, karneB: kb } : {}) } });
    });
  }
  const bramki = (k: keyof typeof w, etykieta: string) => <input aria-label={etykieta} inputMode="numeric" value={w[k]} onChange={(e) => setW({ ...w, [k]: e.target.value })} className={clsx(POLE_BEZ_SZER, 'w-16 text-center text-lg font-bold')} />;

  return (
    <div className="grid gap-6 px-1 pb-6 pt-2 md:grid-cols-2">
      <div>
        <h3 className="mb-2 font-semibold text-white">Termin</h3>
        <select aria-label="Godzina z puli" className={POLE} value={wlasny ? 'wlasny' : m.godzinaId ?? ''}
          onChange={(e) => { const v = e.target.value; if (v === 'wlasny') { setWlasny(true); return; } setWlasny(false); zmien((x) => zmienMecz(x, m.id, { godzinaId: v || undefined, wlasnyTermin: undefined })); }}>
          <option value="">Bez terminu</option>
          {m.godzinaId && m.termin && <option value={m.godzinaId}>{krotkaData(m.termin.data)} {m.termin.od}, {m.termin.miejsce}</option>}
          {wolne.map((g) => <option key={g.id} value={g.id}>{krotkaData(g.data)} {g.od}, {obiekt(g.obiektId)}</option>)}
          <option value="wlasny">Inne miejsce lub godzina</option>
        </select>
        {wlasny && (
          <div className="mt-3 grid grid-cols-2 gap-3">
            <PoleDaty className={clsx(POLE, 'col-span-2')} value={t.data} onChange={(e) => e.target.value && setT({ ...t, data: e.target.value })} />
            <TimeSelect value={t.od} onChange={(od) => setT({ ...t, od })} />
            <input aria-label="Miejsce" placeholder="Miejsce" className={POLE} value={t.miejsce} onChange={(e) => setT({ ...t, miejsce: e.target.value })} />
            <button className={clsx(DRUGI, 'col-span-2')} onClick={() => zmien((x) => { if (!t.miejsce.trim()) throw new Error('Wpisz miejsce meczu.'); return zmienMecz(x, m.id, { godzinaId: undefined, wlasnyTermin: { ...t, miejsce: t.miejsce.trim() } }); })}>Zapisz termin</button>
          </div>
        )}
        {wiadomosc && (
          <div className="mt-3">
            <button className={DRUGI} onClick={() => { navigator.clipboard?.writeText(wiadomosc).then(() => setKopia('ok'), () => setKopia('recznie')) ?? setKopia('recznie'); }}>{kopia === 'ok' ? 'Skopiowano' : 'Kopiuj wiadomość do kapitanów'}</button>
            {kopia === 'recznie' && <textarea readOnly rows={6} aria-label="Wiadomość do kapitanów" value={wiadomosc} onFocus={(e) => e.currentTarget.select()} className={clsx(POLE, 'mt-3 h-auto py-2.5')} />}
          </div>
        )}
      </div>
      <div>
        <h3 className="mb-2 font-semibold text-white">Wynik</h3>
        {!znane ? <p className={TEKST}>Najpierw muszą się rozstrzygnąć wcześniejsze mecze.</p> : (
          <>
            <div className="flex flex-wrap items-center gap-3">{bramki('a', `Bramki: ${m.opisA}`)}<span className="text-white">:</span>{bramki('b', `Bramki: ${m.opisB}`)}<button className={GLOWNY} onClick={zapiszWynik}>Zapisz wynik</button></div>
            {remis && <div className="mt-3 flex items-center gap-3"><span className={TEKST}>Karne</span>{bramki('ka', `Karne: ${m.opisA}`)}<span className="text-white">:</span>{bramki('kb', `Karne: ${m.opisB}`)}</div>}
            <div className="mt-3 flex flex-col items-start">
              <button className={CICHY} onClick={() => zmien((x) => zmienMecz(x, m.id, { ...czysty, walkowerDla: 'a' }))}>Walkower dla: {m.opisA}</button>
              <button className={CICHY} onClick={() => zmien((x) => zmienMecz(x, m.id, { ...czysty, walkowerDla: 'b' }))}>Walkower dla: {m.opisB}</button>
              {m.grupa && <button className={CICHY} onClick={() => zmien((x) => zmienMecz(x, m.id, { ...czysty, nieodbyty: true }))}>Żadna drużyna nie przyszła, bez punktów</button>}
              {(m.wynik || m.walkowerDla || (m.nieodbyty && r.mecze.find((x) => x.id === m.id)?.nieodbyty)) && <button className={CICHY} onClick={() => { if (zmien((x) => zmienMecz(x, m.id, czysty))) setW({ a: '', b: '', ka: '', kb: '' }); }}>Wyczyść wynik</button>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
