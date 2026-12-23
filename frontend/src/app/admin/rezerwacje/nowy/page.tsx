'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Plus, Search, X } from 'lucide-react';
import { clsx } from 'clsx';
import Header from '@/components/layout/Header';
import Button from '@/components/ui/Button';
import MalowanieCennika from '@/components/rezerwacje/MalowanieCennika';
import PrzelacznikiWymagan from '@/components/rezerwacje/PrzelacznikiWymagan';
import { OPCJE_CZESCI } from '@/components/rezerwacje/UstawieniaPanelu';
import { FOKUS, POLE, POLE_BEZ_SZER } from '@/components/rezerwacje/styl';
import { siatkaNaCennik, type SiatkaCennika, type UstawieniaObiektu } from '@/lib/rezerwacjeObiektu';
import { szukajObiektuWKatalogu, uruchomRezerwacje, type ObiektZKatalogu } from '@/lib/rezerwacjeObiektuApi';

// A common shape to correct rather than an empty grid: afternoons cheaper,
// evenings dearer, weekends in between.
const START: SiatkaCennika = Array.from({ length: 7 }, (_, d) => Array.from({ length: 24 }, (_, h) =>
  (d > 4 ? (h >= 9 && h < 21 ? 15000 : null) : h >= 15 && h < 17 ? 12000 : h >= 17 && h < 22 ? 18000 : null)));

export default function NowyObiektPage() {
  const router = useRouter();
  const [fraza, setFraza] = useState('');
  const [wyniki, setWyniki] = useState<ObiektZKatalogu[] | null>(null);
  const [obiekt, setObiekt] = useState<ObiektZKatalogu | null>(null);
  const [boiska, setBoiska] = useState([{ nr: 1, nazwa: 'Boisko 1', czesci: 1 }]);
  const [siatka, setSiatka] = useState(START);
  const [u, setU] = useState<UstawieniaObiektu>({ wymagaTelefonu: true, wymagaEmail: true, wymagaKonta: false, autoPotwierdzanie: false });
  const [blad, setBlad] = useState('');
  const [wTrakcie, setWTrakcie] = useState(false);

  useEffect(() => {
    if (fraza.trim().length < 3) { setWyniki(null); return; }
    let aktualne = true;
    const t = setTimeout(() => {
      szukajObiektuWKatalogu(fraza).then((w) => { if (aktualne) setWyniki(w); }).catch((e) => { if (aktualne) setBlad(e instanceof Error ? e.message : 'Szukanie nie działa.'); });
    }, 300);
    return () => { aktualne = false; clearTimeout(t); };
  }, [fraza]);

  const zapisz = async () => {
    const lista = boiska.map((b) => ({ nazwa: b.nazwa.trim(), czesci: b.czesci }));
    if (!obiekt) return;
    if (lista.some((b) => !b.nazwa)) { setBlad('Każde boisko musi mieć nazwę.'); return; }
    if (siatkaNaCennik(siatka).length === 0) { setBlad('Zaznacz w cenniku choć jedną otwartą godzinę.'); return; }
    setBlad(''); setWTrakcie(true);
    try {
      await uruchomRezerwacje(obiekt.id, lista, siatkaNaCennik(siatka), u);
      router.push(`/admin/rezerwacje/${obiekt.id}`);
    } catch (e) {
      setBlad(e instanceof Error ? e.message : 'Nie udało się dodać obiektu.');
      setWTrakcie(false);
    }
  };
  const zmien = (nr: number, z: Partial<{ nazwa: string; czesci: number }>) => setBoiska((l) => l.map((b) => (b.nr === nr ? { ...b, ...z } : b)));

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Header />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <Link href="/admin/rezerwacje" className="inline-flex items-center gap-1.5 text-sm text-[#9dbfab] hover:text-white"><ArrowLeft className="h-4 w-4" aria-hidden="true" />Obiekty</Link>
        <h1 className="mt-2 text-3xl font-bold text-white">Dodaj obiekt</h1>

        {!obiekt ? (
          <div className="mt-6 max-w-xl">
            <label className="block"><span className="mb-1.5 block text-[15px] text-[#9dbfab]">Znajdź obiekt w katalogu Bojo</span>
              <span className="relative block"><Search className="absolute left-3.5 top-3.5 h-5 w-5 text-[#7fa18e]" aria-hidden="true" />
                <input autoFocus className={clsx(POLE, 'h-12 pl-11')} placeholder="Nazwa, ulica albo miasto" value={fraza} onChange={(e) => setFraza(e.target.value)} /></span>
            </label>
            {wyniki && wyniki.length > 0 && (
              <ul className="mt-3 divide-y divide-[#1d4a32] rounded-2xl bg-[#0b2a1a] px-4">
                {wyniki.map((w) => <li key={w.id}><button type="button" onClick={() => setObiekt(w)} className={clsx('block w-full rounded-lg py-3 text-left', FOKUS)}><span className="block font-semibold text-white">{w.nazwa}</span><span className="block text-sm text-[#9dbfab]">{w.adres}</span></button></li>)}
              </ul>
            )}
            {wyniki?.length === 0 && <p className="mt-4 text-[15px] text-[#9dbfab]">Nie ma go w katalogu. <Link href="/obiekt/nowe" className="font-semibold text-accent-500">Dodaj nowe miejsce</Link>, a potem wróć tutaj.</p>}
            {blad && <p role="alert" className="mt-4 text-sm text-red-300">{blad}</p>}
          </div>
        ) : (
          <>
            <div className="mt-6 flex items-center justify-between gap-4 rounded-2xl bg-[#0b2a1a] px-5 py-4">
              <div className="min-w-0"><p className="truncate text-lg font-semibold text-white">{obiekt.nazwa}</p><p className="truncate text-sm text-[#9dbfab]">{obiekt.adres}</p></div>
              <Button variant="outline" onClick={() => setObiekt(null)}>Zmień</Button>
            </div>
            <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:gap-14">
              <div className="space-y-10">
                <section><h2 className="mb-3 text-xl font-bold text-white">Boiska</h2>
                  <ul className="space-y-2">{boiska.map((b) => (
                    <li key={b.nr} className="flex gap-2">
                      <input aria-label="Nazwa boiska" className={clsx(POLE_BEZ_SZER, 'flex-1')} maxLength={40} value={b.nazwa} onChange={(e) => zmien(b.nr, { nazwa: e.target.value })} />
                      <select aria-label={`Podział: ${b.nazwa}`} className={clsx(POLE_BEZ_SZER, 'w-32 shrink-0')} value={b.czesci} onChange={(e) => zmien(b.nr, { czesci: Number(e.target.value) })}>{OPCJE_CZESCI.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
                      {boiska.length > 1 && <button type="button" aria-label={`Usuń: ${b.nazwa}`} onClick={() => setBoiska((l) => l.filter((x) => x.nr !== b.nr))} className={clsx('flex h-11 w-9 shrink-0 items-center justify-center rounded-xl text-[#9dbfab] hover:text-white', FOKUS)}><X className="h-[18px] w-[18px]" /></button>}
                    </li>
                  ))}</ul>
                  {boiska.length < 20 && <Button variant="outline" className="mt-3" onClick={() => setBoiska((l) => { const nr = Math.max(...l.map((b) => b.nr)) + 1; return [...l, { nr, nazwa: `Boisko ${nr}`, czesci: 1 }]; })}><Plus className="h-4 w-4" aria-hidden="true" />Dodaj boisko</Button>}
                </section>
                <section><h2 className="mb-1 text-xl font-bold text-white">Czego wymagać od rezerwującego</h2><PrzelacznikiWymagan u={u} onZmien={setU} /></section>
              </div>
              <section><h2 className="text-xl font-bold text-white">Cennik i godziny</h2>
                <p className="mb-4 mt-1 text-[15px] text-[#9dbfab]">Wspólny na start dla wszystkich boisk. Wybierz stawkę i przeciągnij po godzinach.</p>
                <MalowanieCennika siatka={siatka} onZmien={setSiatka} />
              </section>
            </div>
            <div className="mt-8 flex flex-wrap items-center justify-end gap-4 border-t border-[#1d4a32] pt-5">
              {blad && <p role="alert" className="text-sm text-red-300">{blad}</p>}
              <Button variant="accent" size="lg" isLoading={wTrakcie} onClick={() => void zapisz()}>Włącz grafik</Button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
