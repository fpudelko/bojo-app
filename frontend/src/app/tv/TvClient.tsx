'use client';

// Lista turniejów do wyświetlenia na telewizorze: publiczne, które trwają
// albo grają dziś. Duże pola, bo wybiera się je pilotem (strzałki + OK):
// każde pole to zwykły link, więc przeglądarka telewizora sama przenosi na
// nie fokus. Turniej prywatny otwiera się z linku organizatora, nie stąd.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getTurniejePubliczne } from '@/lib/turnieje';
import { terazWPolsce } from '@/lib/czasPolski';
import { miejsceTurnieju } from '@/lib/turniejEtykiety';
import type { Turniej } from '@/types';

export default function TvClient() {
  const [lista, setLista] = useState<Turniej[] | null>(null);

  useEffect(() => {
    let aktualne = true;
    const dzis = terazWPolsce().data;
    getTurniejePubliczne(50)
      .then((t) => {
        if (!aktualne) return;
        setLista(t.filter((x) => x.status === 'trwa' || (x.dataStartu === dzis && x.status !== 'zakonczony')));
      })
      .catch(() => { if (aktualne) setLista([]); });
    return () => { aktualne = false; };
  }, []);

  return (
    <main className="min-h-screen bg-slate-950 px-[4vw] py-[5vh] text-white">
      <p className="text-[2.2vw] font-bold text-primary-400">bojo.pl</p>
      <h1 className="mt-[1vh] text-[4vw] font-bold leading-tight">Tablica turnieju na telewizorze</h1>
      <p className="mt-[1vh] text-[1.8vw] text-slate-400">Wybierz turniej pilotem i naciśnij OK.</p>
      <div className="mt-[4vh] space-y-[2vh]">
        {lista === null && <p className="text-[2vw] text-slate-400">Ładuję…</p>}
        {lista !== null && lista.length === 0 && (
          <p className="text-[2vw] text-slate-300">
            Dziś nie trwa żaden publiczny turniej. Tablicę turnieju prywatnego otworzysz z linku od organizatora.
          </p>
        )}
        {lista?.map((t) => (
          <Link
            key={t.id}
            prefetch={false}
            href={`/turnieje/${t.id}/ekran`}
            className="block rounded-[1.2vw] bg-slate-800 px-[2.5vw] py-[2.5vh] outline-none ring-primary-400 focus:bg-slate-700 focus:ring-[0.4vw] hover:bg-slate-700"
          >
            <span className="block text-[2.6vw] font-semibold">{t.nazwa}</span>
            <span className="block text-[1.6vw] text-slate-400">
              {t.status === 'trwa' ? 'Trwa teraz' : 'Dziś'}{miejsceTurnieju(t) ? ` · ${miejsceTurnieju(t)}` : ''}
            </span>
          </Link>
        ))}
      </div>
    </main>
  );
}
