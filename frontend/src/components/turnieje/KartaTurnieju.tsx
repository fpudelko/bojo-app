'use client';

// Karta turnieju na listach: `/turnieje` i sekcja „Twoje turnieje” na
// `/moje-gry` (od 2026-11-22). `rola` dopisuje, skąd turniej jest „mój”.
import Link from 'next/link';
import { czyTurniejProbny, type RolaWTurnieju } from '@/lib/turnieje';
import { stanTurnieju, etykietaTerminuKrotka, etykietaTerminuTurnieju, miejsceTurnieju } from '@/lib/turniejEtykiety';
import { czyLiga, sciezkaTurnieju } from '@/lib/rodzajTurnieju';
import { sportEmoji } from '@/lib/sports';
import type { Turniej } from '@/types';

export const ETYKIETA_ROLI: Record<RolaWTurnieju, string> = {
  organizujesz: 'Organizujesz',
  wspolorganizujesz: 'Współorganizujesz',
  prowadzisz: 'Prowadzisz mecze',
  grasz: 'Grasz w drużynie',
  obserwujesz: 'Obserwujesz',
};

export default function KartaTurnieju({ t, rola, druzyna }: { t: Turniej; rola?: RolaWTurnieju; druzyna?: string }) {
  // Stan liczony z terminarza. Lista pokazywała CZTERY turnieje z identyczną
  // plakietką „Trwa" — w tym jeden sprzed tygodnia i jeden, w którym został
  // sam finał. Karta bez meczów (lista ich nie pobiera) dostaje to, co da się
  // powiedzieć z samej kolumny; szczegół dokłada strona turnieju.
  const stan = stanTurnieju(t, []);

  // TILE LAYOUT 2026-12-13 (owner: "registration must not hide the date and
  // time", "place blends with the fraction"). The overline used to be
  // `status · date` in one truncated line, so a long status cut the date to
  // "19 GR…". Now the date owns the top line and never truncates, the status
  // is a pill next to the team count, and the place has its own line.
  const naZywo = stan.label === 'Trwa' || stan.label.toLowerCase().includes('żywo');
  const tonPigulki = stan.ton.includes('red')
    ? 'bg-red-900/40 text-red-300'
    : stan.ton.includes('primary')
      ? 'bg-primary-700/30 text-primary-300'
      : 'bg-white/10 text-white/80';
  const termin = t.dataKonca && t.dataKonca > t.dataStartu
    // League or multi-day tournament: the season's range, not its first evening.
    ? etykietaTerminuTurnieju(t)
    : etykietaTerminuKrotka(t.dataStartu, t.godzinaStartu);
  const miejsce = miejsceTurnieju(t);
  return (
    <Link prefetch={false}
      href={sciezkaTurnieju(t.id, t.format)}
      className="block w-full min-w-0 overflow-hidden rounded-[20px] border border-slate-700 bg-slate-800 p-[18px] transition-colors hover:border-[#2c6a49]"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 text-xs font-bold uppercase tracking-[0.06em] text-accent-500" data-termin-turnieju>
              {termin}
            </p>
            {rola && (
              <span className="shrink-0 rounded-full bg-primary-700 px-2.5 py-1 text-[11px] font-bold text-white">
                {rola === 'grasz' ? 'Twoja drużyna gra' : ETYKIETA_ROLI[rola]}
              </span>
            )}
          </div>
          {/* Two lines, not `truncate`: long names cut in half don't say which tournament it is. */}
          {/* Same size for every tile (owner 2026-12-08): one font size, and the
              name always takes the height of two lines, so a short name does
              not make a shorter tile. `overflow-wrap:anywhere` breaks long words. */}
          <h3 className="mt-2 min-h-[2.5em] font-display text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-white line-clamp-2 [overflow-wrap:anywhere]">{t.nazwa}</h3>
          {miejsce && (
            <p className="mt-1 truncate text-sm text-slate-400">{miejsce}</p>
          )}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {czyLiga(t.format) && <span className="rounded-full border border-slate-500 px-2.5 py-0.5 text-xs font-semibold text-slate-200">Liga</span>}
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${tonPigulki}`}>
              {naZywo && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary-400" />}
              {stan.label}
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-white/70 tabular-nums">
              <span aria-hidden>{sportEmoji(t.sport)}</span> {t.liczbaDruzyn ?? 0}/{t.maxDruzyn} drużyn
            </span>
          </div>
          {rola === 'grasz' && druzyna && (
            <p className="mt-1 text-xs font-semibold text-primary-400">Grasz w: {druzyna}</p>
          )}
        </div>
        {t.okladkaUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={t.okladkaUrl} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
        )}
      </div>
          {/* PRÓBA WPROST NA LIŚCIE (uwaga właściciela 2026-11-22): w „Wszystkie”
              pojawiał się turniej „Próba: …” i nie było wiadomo, skąd się wziął. */}
          {czyTurniejProbny(t) && (
            <p className="mt-2 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-300">
              {rola === 'grasz' ? (
                <><span className="font-semibold">Turniej próbny.</span> Wyniki tutaj nie liczą się do prawdziwego turnieju.</>
              ) : (
                <><span className="font-semibold">Kopia do ćwiczeń.</span> Powstała z przycisku „Przetestuj” w panelu
                prawdziwego turnieju. Nie ma jej na liście turniejów. Usuniesz ją w panelu: „Zakończ próbę”.</>
              )}
            </p>
          )}
    </Link>
  );
}

