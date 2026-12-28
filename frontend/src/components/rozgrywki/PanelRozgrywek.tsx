'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import clsx from 'clsx';
import Header from '@/components/layout/Header';
import EkranLadowania from '@/components/ui/EkranLadowania';
import OknoPotwierdzenia from '@/components/ui/OknoPotwierdzenia';
import { terazWPolsce } from '@/lib/czasPolski';
import { wczytajDokument, type Rozgrywki } from '@/lib/rozgrywki';
import { KonfliktZapisu, usunRozgrywki, type ZrodloRozgrywek } from '@/lib/rozgrywkiApi';
import { FOKUS } from '@/components/rezerwacje/styl';
import ZakladkaDzis from './ZakladkaDzis';
import ZakladkaDruzyny from './ZakladkaDruzyny';
import ZakladkaObiekty from './ZakladkaObiekty';
import ZakladkaMecze from './ZakladkaMecze';
import ZakladkaTabele from './ZakladkaTabele';
import ZakladkaPlan from './ZakladkaPlan';
import { CICHY, DRUGI } from './wspolne';

const ZAKLADKI = [['dzis', 'Na dziś'], ['druzyny', 'Drużyny'], ['obiekty', 'Obiekty'], ['mecze', 'Mecze'], ['tabele', 'Tabele'], ['plan', 'Plan i koszty']] as const;
export type Zakladka = (typeof ZAKLADKI)[number][0];
const STAN = { ok: 'Zapisano', czeka: 'Zapisuję…', blad: 'Nie zapisano', konflikt: 'Nie zapisano' };

/** `id` is missing in the made-up example: nothing to delete there. */
export default function PanelRozgrywek({ zrodlo, id }: { zrodlo: ZrodloRozgrywek; id?: string }) {
  const router = useRouter();
  const [r, setR] = useState<Rozgrywki | null>(null);
  const [nazwa, setNazwa] = useState('');
  const [zakladka, setZakladka] = useState<Zakladka>('dzis');
  const [mecz, setMecz] = useState<string | undefined>();
  const [blad, setBlad] = useState('');
  const [stan, setStan] = useState<keyof typeof STAN>('ok');
  const [usuwanie, setUsuwanie] = useState(false);
  const [teraz, setTeraz] = useState(() => terazWPolsce());
  const najnowsze = useRef<Rozgrywki | null>(null);
  const wersja = useRef(0);
  const zapisuje = useRef(false);
  const stanRef = useRef(stan);
  stanRef.current = stan;

  useEffect(() => {
    let aktualne = true;
    zrodlo.wczytaj().then((w) => {
      if (!aktualne) return;
      const dane = wczytajDokument(w.dane, terazWPolsce().data);
      najnowsze.current = dane; wersja.current = w.wersja;
      setNazwa(w.nazwa); setR(dane);
    }).catch((e) => { if (aktualne) setBlad(e instanceof Error ? e.message : 'Nie udało się wczytać.'); });
    const zegar = setInterval(() => setTeraz(terazWPolsce()), 60000);
    const straz = (e: BeforeUnloadEvent) => { if (stanRef.current !== 'ok') e.preventDefault(); };
    window.addEventListener('beforeunload', straz);
    return () => { aktualne = false; clearInterval(zegar); window.removeEventListener('beforeunload', straz); };
  }, [zrodlo]);

  // One request at a time, always with the newest document: two parallel
  // saves would fight over the version number.
  const zapisz = useCallback(async () => {
    if (zapisuje.current) return;
    zapisuje.current = true;
    setStan('czeka');
    try {
      let wyslane: Rozgrywki | null = null;
      while (wyslane !== najnowsze.current) {
        wyslane = najnowsze.current;
        wersja.current = await zrodlo.zapisz(wyslane, wersja.current);
      }
      setStan('ok');
    } catch (e) {
      setStan(e instanceof KonfliktZapisu ? 'konflikt' : 'blad');
      setBlad(e instanceof KonfliktZapisu ? e.message : 'Nie udało się zapisać. Sprawdź internet i spróbuj ponownie.');
    } finally { zapisuje.current = false; }
  }, [zrodlo]);

  const zmien = useCallback((f: (x: Rozgrywki) => Rozgrywki): boolean => {
    // After a conflict every further change would be lost, so none is taken.
    if (!najnowsze.current || stanRef.current === 'konflikt') return false;
    try {
      const nowe = f(najnowsze.current);
      najnowsze.current = nowe;
      setR(nowe); setBlad('');
      void zapisz();
      return true;
    } catch (e) { setBlad(e instanceof Error ? e.message : 'Nie udało się zmienić.'); return false; }
  }, [zapisz]);

  const idz = (z: Zakladka, meczId?: string) => { setMecz(meczId); setZakladka(z); setBlad(''); window.scrollTo({ top: 0 }); };

  if (!r) return <div className="flex min-h-screen flex-col bg-canvas"><Header />{blad ? <p role="alert" className="p-8 text-red-300">{blad}</p> : <EkranLadowania />}</div>;
  const props = { r, zmien, teraz };
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Header />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-32 pt-6">
        <Link href="/admin/rozgrywki" className={CICHY}>Rozgrywki robocze</Link>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h1 className="min-w-0 break-words text-3xl font-bold text-white">{nazwa}</h1>
          <span className={clsx('text-sm', stan === 'ok' || stan === 'czeka' ? 'text-[#9dbfab]' : 'text-red-300')} aria-live="polite">{id ? STAN[stan] : 'Przykład, nic się nie zapisuje'}</span>
        </div>
        <div role="tablist" className="-mx-4 mt-4 flex overflow-x-auto border-b border-[#1d4a32] px-4">
          {ZAKLADKI.map(([k, tekst]) => (
            <button key={k} role="tab" aria-selected={zakladka === k} onClick={() => idz(k)}
              className={clsx('h-12 shrink-0 border-b-2 px-3 text-[15px] font-semibold', FOKUS, zakladka === k ? 'border-accent-500 text-white' : 'border-transparent text-[#9dbfab] hover:text-white')}>{tekst}</button>
          ))}
        </div>
        {blad && (
          <div role="alert" className="sticky top-16 z-10 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-red-950 px-4 py-3 text-[15px] text-red-100">
            <span className="min-w-0">{blad}</span>
            {stan === 'blad' && <button onClick={() => { setBlad(''); void zapisz(); }} className={DRUGI}>Spróbuj ponownie</button>}
            {stan === 'konflikt' && <button onClick={() => { stanRef.current = 'ok'; window.location.reload(); }} className={DRUGI}>Odśwież</button>}
          </div>
        )}
        <div className="mt-6">
          {zakladka === 'dzis' && <ZakladkaDzis {...props} idz={idz} />}
          {zakladka === 'druzyny' && <ZakladkaDruzyny {...props} />}
          {zakladka === 'obiekty' && <ZakladkaObiekty {...props} />}
          {zakladka === 'mecze' && <ZakladkaMecze {...props} otworz={mecz} />}
          {zakladka === 'tabele' && <ZakladkaTabele {...props} />}
          {zakladka === 'plan' && <ZakladkaPlan {...props} usun={id ? () => setUsuwanie(true) : undefined} />}
        </div>
      </main>
      {usuwanie && id && (
        <OknoPotwierdzenia open tytul={`Usunąć „${nazwa}”?`} opis="Znikną drużyny, kontakty, terminy i wyniki. Tego nie da się cofnąć." potwierdzLabel="Usuń rozgrywki" wariant="destrukcyjny" wpiszAby={nazwa}
          onAnuluj={() => setUsuwanie(false)} onPotwierdz={async () => { try { await usunRozgrywki(id); router.replace('/admin/rozgrywki'); } catch (e) { setUsuwanie(false); setBlad(e instanceof Error ? e.message : 'Nie udało się usunąć.'); } }} />
      )}
    </div>
  );
}
