'use client';

import clsx from 'clsx';
import { ArrowUp } from 'lucide-react';
import { blokadaZmiany, NAZWA_RUNDY, policz, type MeczPoliczony, type Runda } from '@/lib/rozgrywki';
import { Naglowek, TEKST, type PropsZakladki } from './wspolne';

const PUCHAR: Runda[] = ['R16', 'QF', 'SF', 'M3', 'F'];

export default function ZakladkaTabele({ r, zmien }: PropsZakladki) {
  const { tabele, mecze } = policz(r);
  if (!tabele.length) return <p className={TEKST}>Tabele pojawią się po losowaniu grup w zakładce Drużyny.</p>;

  const wyzej = (grupa: string, kolejnosc: string[], i: number) => zmien((x) => {
    const blokada = blokadaZmiany(x, { grupa });
    if (blokada) throw new Error(blokada);
    const nowa = [...kolejnosc];
    [nowa[i - 1], nowa[i]] = [nowa[i], nowa[i - 1]];
    return { ...x, kolejnoscGrup: { ...x.kolejnoscGrup, [grupa]: nowa } };
  });

  return (
    <>
      <Naglowek obok="Awansują po dwie najlepsze">Grupy</Naglowek>
      <div className="grid gap-x-8 gap-y-8 md:grid-cols-2">
        {tabele.map((t) => (
          <section key={t.grupa} className="min-w-0">
            <table className="w-full table-fixed text-[15px]">
              <caption className="pb-1 text-left font-semibold text-white">Grupa {t.grupa}</caption>
              <thead><tr className={clsx(TEKST, 'text-right')}><th className="w-1/2 text-left font-medium">Drużyna</th><th className="font-medium"><abbr title="Mecze" className="no-underline">M</abbr></th><th className="font-medium">Bramki</th><th className="font-medium">Pkt</th></tr></thead>
              <tbody>
                {t.wiersze.map((w, i) => (
                  <tr key={w.druzynaId} className="border-t border-[#1d4a32] text-right tabular-nums text-[#b3cfbf]">
                    <td className={clsx('truncate py-2.5 text-left', i < 2 && 'font-semibold text-white')}>{i + 1}. {w.nazwa}</td><td>{w.mecze}</td><td>{w.bramkiZdobyte}:{w.bramkiStracone}</td><td className="font-bold text-white">{w.punkty}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(t.remisOAwans || !!r.kolejnoscGrup[t.grupa]?.length) && (
              <div className="mt-3">
                <p className="text-sm text-white">{t.remisOAwans ? 'Remis we wszystkich kryteriach. Rozstrzygnij go (mecz bezpośredni, losowanie) i ustaw kolejność:' : 'Kolejność ustawiona ręcznie.'}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {t.wiersze.slice(1).map((w, i) => <button key={w.druzynaId} onClick={() => wyzej(t.grupa, t.wiersze.map((x) => x.druzynaId), i + 1)} className="inline-flex h-11 max-w-full items-center gap-1.5 rounded-lg border border-[#2a5f43] px-3 text-sm text-white hover:bg-white/[0.05]"><ArrowUp className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="truncate">{w.nazwa} wyżej</span></button>)}
                  {t.remisOAwans && <button onClick={() => zmien((x) => ({ ...x, kolejnoscGrup: { ...x.kolejnoscGrup, [t.grupa]: t.wiersze.map((w) => w.druzynaId) } }))} className="h-11 rounded-lg border border-[#2a5f43] px-3 text-sm text-white hover:bg-white/[0.05]">Zostaw tę kolejność</button>}
                  {!t.remisOAwans && <button onClick={() => zmien((x) => { const b = blokadaZmiany(x, { grupa: t.grupa }); if (b) throw new Error(b); return { ...x, kolejnoscGrup: { ...x.kolejnoscGrup, [t.grupa]: [] } }; })} className="h-11 px-3 text-sm font-semibold text-[#9dbfab] hover:text-white">Przywróć liczoną</button>}
                </div>
              </div>
            )}
          </section>
        ))}
      </div>
      {PUCHAR.map((runda) => {
        const w = mecze.filter((m) => m.runda === runda);
        return w.length > 0 && (
          <section key={runda}><Naglowek>{NAZWA_RUNDY[runda]}</Naglowek>
            <ul className="grid gap-x-8 sm:grid-cols-2">{w.map((m) => <li key={m.id} className="border-t border-[#1d4a32] py-2.5 text-[15px]"><Wiersz m={m} strona="a" /><Wiersz m={m} strona="b" /></li>)}</ul>
          </section>
        );
      })}
    </>
  );
}

function Wiersz({ m, strona }: { m: MeczPoliczony; strona: 'a' | 'b' }) {
  const d = strona === 'a' ? m.druzynaA : m.druzynaB;
  const karne = strona === 'a' ? m.wynik?.karneA : m.wynik?.karneB;
  return (
    <span className={clsx('flex justify-between gap-3', d && m.zwyciezca === d.id ? 'font-bold text-white' : 'text-[#b3cfbf]')}>
      <span className="min-w-0 truncate">{strona === 'a' ? m.opisA : m.opisB}</span>
      {m.bramki && <span className="shrink-0 tabular-nums">{m.bramki[strona]}{karne !== undefined && ` (${karne})`}</span>}
    </span>
  );
}
