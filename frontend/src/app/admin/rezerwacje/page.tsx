'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Plus } from 'lucide-react';
import Header from '@/components/layout/Header';
import { obiektyZRezerwacjami, type ObiektNaLiscie } from '@/lib/rezerwacjeObiektuApi';
import { plural } from '@/lib/plural';

export default function RezerwacjeObiektowPage() {
  const [obiekty, setObiekty] = useState<ObiektNaLiscie[] | null>(null);
  const [blad, setBlad] = useState('');
  useEffect(() => { obiektyZRezerwacjami().then(setObiekty).catch((e) => setBlad(e instanceof Error ? e.message : 'Nie udało się wczytać obiektów.')); }, []);

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Header />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-white">Rezerwacje obiektów</h1>
            <p className="mt-1.5 text-[15px] text-[#9dbfab]">Widzą to tylko administratorzy Bojo.</p>
          </div>
          <Link href="/admin/rezerwacje/nowy" className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent-500 px-4 text-sm font-bold text-[#1a1205] hover:bg-accent-400"><Plus className="h-4 w-4" aria-hidden="true" />Dodaj obiekt</Link>
        </div>

        <Link href="/admin/rezerwacje/pokaz" className="group mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-primary-700 p-6 transition-colors hover:bg-[#1a7a4b]">
          <span><span className="block font-display text-xl font-bold text-white">Obiekt pokazowy</span>
            <span className="mt-1 block max-w-[60ch] text-[15px] text-[#d8f5e4]">Pełny grafik na przykładowych danych, do pokazania na spotkaniu z obiektem. Można klikać wszystko, nic się nie zapisuje.</span></span>
          <ArrowRight className="h-6 w-6 text-white transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </Link>

        {blad && <p role="alert" className="mt-8 text-red-300">{blad}</p>}
        {obiekty?.length === 0 && <p className="mt-8 text-[15px] text-[#9dbfab]">Żaden obiekt nie ma jeszcze włączonych rezerwacji.</p>}
        {obiekty && obiekty.length > 0 && (
          <ul className="mt-8 divide-y divide-[#1d4a32] border-y border-[#1d4a32]">
            {obiekty.map((o) => (
              <li key={o.id}><Link href={`/admin/rezerwacje/${o.id}`} className="flex items-center justify-between gap-4 px-1 py-4 hover:bg-white/[0.03]">
                <span className="min-w-0"><span className="block truncate text-lg font-semibold text-white">{o.nazwa}</span><span className="block truncate text-sm text-[#9dbfab]">{o.adres}</span></span>
                <span className="shrink-0 text-sm text-[#9dbfab]">{o.boiska} {plural(o.boiska, 'boisko', 'boiska', 'boisk')}</span>
              </Link></li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
