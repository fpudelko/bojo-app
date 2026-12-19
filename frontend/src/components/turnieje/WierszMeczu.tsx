// Mecz turnieju w JEDNYM wierszu, przyszły i rozegrany tak samo (decyzja
// właściciela z 2026-11-21): znacznik grupy albo fazy, mała data nad większą
// godziną, drużyny, wynik albo „vs”, a boisko tylko wtedy, gdy turniej ma
// ich kilka. Wszystko inne (strzelcy, przebieg, kartki) jest na stronie
// meczu: wiersz jest do niej odnośnikiem.
//
// Wcześniej były dwa wzory: trzywierszowa karta dla meczów przed nami
// i rozwijany wiersz dla wyników. Lista trzydziestu meczów turnieju czytała
// się jak dwa różne ekrany sklejone w jeden.
import Link from 'next/link';
import { MapPin } from 'lucide-react';
import { czyZalegly, terminMeczuNaKarcie, znacznikFazy } from '@/lib/turniejEtykiety';
import { chwilaWPolsce } from '@/lib/czasPolski';
import { czyWolnyLos, opisSetow, podpisPunktow, punktyTabeliZaMecz, stronaZwyciezcy } from '@/lib/turniejWynik';
import { nazwaSlotu } from './KartaMeczu';
import type { TurniejGrupa, TurniejMecz } from '@/types';

export default function WierszMeczu({
  mecz, href, druzynyPoId, meczePoId, arenyPoId, grupyPoId, pokazBoisko, mojaDruzynaId, bezWyniku, punktacja,
}: {
  mecz: TurniejMecz;
  href: string;
  druzynyPoId: Map<string, string>;
  meczePoId: Map<string, TurniejMecz>;
  arenyPoId: ReadonlyMap<string, string>;
  grupyPoId?: ReadonlyMap<string, TurniejGrupa>;
  /** Boisko tylko przy kilku boiskach: przy jednym powtarzałoby się przy każdym meczu. */
  pokazBoisko: boolean;
  /** Drużyna zalogowanego (2026-11-25): mecz z nią ma tło i obwódkę w kolorze
   *  marki, a jej nazwa jest pogrubiona. Bez napisu „Twój mecz”: kolor i waga
   *  pisma wystarczą, a napis zjadłby miejsce na nazwy drużyn. */
  mojaDruzynaId?: string;
  /** Turniej bez wyników (201): zamiast wyniku „vs”, bez wyróżnienia zwycięzcy.
   *  Godzina zostaje także po meczu, bo terminarz jest tu jedyną treścią. */
  bezWyniku?: boolean;
  /** Punktacja turnieju: przy meczu grupy albo ligi „3 pkt / 1 pkt / 0 pkt”
   *  obok drużyny (Lipnica 19.12). Bez niej wiersz punktów nie pokazuje. */
  punktacja?: { punktyZaWygrana: number; punktyZaRemis: number };
}) {
  const wolnyLos = czyWolnyLos(mecz);
  const nazwaA = wolnyLos && !mecz.druzynaAId ? 'awans bez gry' : nazwaSlotu(mecz, 'a', druzynyPoId, meczePoId, grupyPoId);
  const nazwaB = wolnyLos && !mecz.druzynaBId ? 'awans bez gry' : nazwaSlotu(mecz, 'b', druzynyPoId, meczePoId, grupyPoId);
  const naZywo = mecz.status === 'trwa';
  const rozegrany = !wolnyLos && (mecz.status === 'zakonczony' || mecz.status === 'walkower');
  const zwyciezca = rozegrany && !bezWyniku ? stronaZwyciezcy(mecz) : null;
  const moja = (strona: 'a' | 'b') => !!mojaDruzynaId && (strona === 'a' ? mecz.druzynaAId : mecz.druzynaBId) === mojaDruzynaId;
  const naszMecz = moja('a') || moja('b');
  const ton = (strona: 'a' | 'b') =>
    moja(strona) ? 'font-bold text-primary-800 dark:text-primary-300'
      : zwyciezca === strona ? 'font-semibold text-ink' : zwyciezca ? 'text-slate-500 dark:text-slate-400' : 'text-ink';
  const termin = mecz.zaplanowanyAt ? terminMeczuNaKarcie(mecz.zaplanowanyAt) : null;
  // Mała data w jednej linijce nad godziną: „28.11” albo „Dziś”, „Jutro”.
  const krotkaData = mecz.zaplanowanyAt && termin
    ? (/^(Dziś|Jutro|Wczoraj)$/.test(termin.dzien)
        ? termin.dzien
        : chwilaWPolsce(mecz.zaplanowanyAt).data.slice(5).split('-').reverse().join('.'))
    : null;
  // League (2026-12-11): a postponed match has no date, an overdue one is
  // still "zaplanowany" a week after its day. The time column says so instead
  // of a bare "19:00" that already passed.
  const ligowy = mecz.faza === 'liga';
  const bezTerminu = ligowy && mecz.status === 'zaplanowany' && !mecz.zaplanowanyAt;
  const zalegly = ligowy && czyZalegly(mecz);
  const boisko = pokazBoisko && mecz.arenaId ? arenyPoId.get(mecz.arenaId) : undefined;
  const karne = mecz.karneA !== undefined && mecz.karneB !== undefined ? `k. ${mecz.karneA}:${mecz.karneB}` : null;
  const sety = !bezWyniku && (rozegrany || naZywo) ? opisSetow(mecz.sety) : null;
  const punkty = !bezWyniku && punktacja ? punktyTabeliZaMecz(mecz, punktacja) : null;

  return (
    <Link prefetch={false}
      href={href}
      className={[
        'flex min-h-[52px] items-center gap-2 rounded-xl px-2.5 py-1.5',
        naszMecz
          ? 'bg-primary-50 ring-2 ring-primary-300 dark:bg-primary-950/40 dark:ring-primary-700'
          : 'bg-white ring-1 ring-slate-100 dark:bg-slate-800 dark:ring-slate-700',
        // Lewa krawędź jak na karcie meczu: zielona przed meczem i na żywo,
        // szara po meczu. Oko trafia na to, co jeszcze przed nami.
        rozegrany || wolnyLos ? 'border-l-4 border-l-slate-300 dark:border-l-slate-600' : 'border-l-4 border-l-primary-600',
        wolnyLos ? 'opacity-60' : '',
      ].join(' ')}
    >
      {znacznikFazy(mecz, grupyPoId) && (
        <span className="flex h-6 min-w-[1.5rem] shrink-0 items-center justify-center rounded-md bg-slate-100 px-1 text-[11px] font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
          {znacznikFazy(mecz, grupyPoId)}
        </span>
      )}
      <span className="w-11 shrink-0 text-center leading-tight">
        {naZywo ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary-700 dark:text-primary-300">
            <span className="h-1.5 w-1.5 rounded-full bg-primary-600" /> żywo
          </span>
        ) : bezTerminu ? (
          <span className="block text-[10px] leading-tight text-slate-500 dark:text-slate-400">bez terminu</span>
        ) : termin ? (
          <>
            <span className="block whitespace-nowrap text-[10px] text-slate-500 dark:text-slate-400">{krotkaData}</span>
            {zalegly ? (
              <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400">zaległy</span>
            ) : (
              <span className={`block text-sm font-bold ${rozegrany ? 'text-slate-500 dark:text-slate-400' : 'text-ink'}`}>{termin.godzina}</span>
            )}
          </>
        ) : null}
      </span>
      {/* Two full names, one under the other (second review 2026-12-10):
          side by side they were cut to "Wtorkowi Ama..." on a phone, and on
          tournament day a player looks for their team by name. */}
      <span className="min-w-0 flex-1 py-0.5">
        {(['a', 'b'] as const).map((strona) => (
          <span key={strona} className="flex items-baseline gap-2">
            <span className={`min-w-0 flex-1 break-words text-sm leading-snug ${ton(strona)}`}>{strona === 'a' ? nazwaA : nazwaB}</span>
            {punkty && (
              <span className="shrink-0 rounded-md bg-slate-100 px-1.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-200" data-punkty-za-mecz>
                {podpisPunktow(strona === 'a' ? punkty.a : punkty.b)}
              </span>
            )}
            {(rozegrany || naZywo) && !bezWyniku && (
              <span className={`shrink-0 font-mono text-sm font-bold ${ton(strona)}`}>{strona === 'a' ? mecz.wynikA : mecz.wynikB}</span>
            )}
          </span>
        ))}
        {karne && !bezWyniku && <span className="block text-right font-mono text-[9px] leading-tight text-slate-500">{karne}</span>}
        {/* Small points (set scores) under the result. */}
        {sety && <span className="block text-right font-mono text-[11px] leading-tight text-slate-500 dark:text-slate-400" data-male-punkty>{sety}</span>}
      </span>
      {boisko && (
        <span className="inline-flex max-w-[4.5rem] shrink-0 items-center gap-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
          <MapPin className="h-3 w-3 shrink-0" /><span className="truncate">{boisko}</span>
        </span>
      )}
    </Link>
  );
}
