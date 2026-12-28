'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import Header from '@/components/layout/Header';
import PoleDaty from '@/components/ui/PoleDaty';
import { terazWPolsce } from '@/lib/czasPolski';
import { dodajDni, dzienTygodnia, najblizszyPoniedzialek, noweRozgrywki } from '@/lib/rozgrywki';
import { listaRozgrywek, zalozRozgrywki, type RozgrywkiNaLiscie } from '@/lib/rozgrywkiApi';
import { ETYKIETA, POLE } from '@/components/rezerwacje/styl';

export default function RozgrywkiPage() {
  const router = useRouter();
  const [lista, setLista] = useState<RozgrywkiNaLiscie[] | null>(null);
  const [nazwa, setNazwa] = useState('');
  const [start, setStart] = useState(() => najblizszyPoniedzialek(dodajDni(terazWPolsce().data, 98)));
  const [blad, setBlad] = useState('');
  const [trwa, setTrwa] = useState(false);
  const pokazBlad = (e: unknown) => setBlad(e instanceof Error ? e.message : 'Coś poszło nie tak.');
  useEffect(() => { listaRozgrywek().then(setLista).catch(pokazBlad); }, []);

  async function zaloz(e: React.FormEvent) {
    e.preventDefault();
    setBlad('');
    if (!nazwa.trim()) { setBlad('Wpisz nazwę.'); return; }
    if (dzienTygodnia(start) !== 1) { setBlad('Rozgrywki zaczynają się w poniedziałek.'); return; }
    setTrwa(true);
    try { router.push(`/admin/rozgrywki/${await zalozRozgrywki(nazwa, noweRozgrywki(start))}`); }
    catch (err) { pokazBlad(err); setTrwa(false); }
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Header />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-28 pt-8">
        <h1 className="text-3xl font-bold text-white">Rozgrywki robocze</h1>
        <p className="mt-1.5 text-[15px] text-[#9dbfab]">Widzisz je tylko Ty. Inni administratorzy też nie.</p>
        {blad && <p role="alert" className="mt-6 text-red-300">{blad}</p>}
        {lista && lista.length > 0 && (
          <ul className="mt-8 divide-y divide-[#1d4a32] border-y border-[#1d4a32]">
            {lista.map((r) => (
              <li key={r.id}><Link href={`/admin/rozgrywki/${r.id}`} className="flex items-center justify-between gap-4 px-1 py-4 hover:bg-white/[0.03]">
                <span className="min-w-0 truncate text-lg font-semibold text-white">{r.nazwa}</span>
                <ArrowRight className="h-5 w-5 shrink-0 text-[#9dbfab]" aria-hidden="true" />
              </Link></li>
            ))}
          </ul>
        )}
        <form onSubmit={zaloz} className="mt-8 grid gap-4 sm:grid-cols-2">
          <label><span className={ETYKIETA}>Nazwa</span><input className={POLE} value={nazwa} maxLength={80} onChange={(e) => setNazwa(e.target.value)} /></label>
          <label><span className={ETYKIETA}>Pierwszy dzień (poniedziałek)</span><PoleDaty className={POLE} value={start} onChange={(e) => setStart(e.target.value)} /></label>
          <button disabled={trwa} className="h-11 rounded-xl bg-accent-500 px-5 text-sm font-bold text-[#1a1205] hover:bg-accent-400 disabled:opacity-60 sm:justify-self-start">Załóż rozgrywki</button>
        </form>
        <Link href="/admin/rozgrywki/pokaz" className="mt-10 inline-flex items-center gap-1.5 font-semibold text-accent-500">Zobacz przykład w połowie sezonu <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
        <p className="mt-1 text-sm text-[#9dbfab]">Zmyślone drużyny. Można klikać wszystko, nic się nie zapisuje.</p>
      </main>
    </div>
  );
}
