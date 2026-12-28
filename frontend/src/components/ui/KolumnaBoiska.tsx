// Lewa kolumna kafla meczu, turnieju, ligi i cyklu: termin na tle boiska
// danego sportu (decyzja właściciela 2026-12-28). Rysunek zastępuje napis ze
// sportem, więc nazwę sportu dostaje czytnik ekranu, a sport bez rysunku
// (gokarty, „inne”) zachowuje napis.
import type { CSSProperties, ReactNode } from 'react';
import { sportLabel } from '@/lib/sports';

const RAMKA = 'M8 8H96V152H8Z';
const PILKA = `${RAMKA}M8 80H96M30 8V30H74V8M30 152V130H74V152M30 80a22 22 0 1 0 44 0a22 22 0 1 0-44 0`;
// Other halls get a brick floor, not blue: blue means "full" and "needs approval".
// Both ramps are dark enough for the amber hour on top.
const MURAWA = 'linear-gradient(155deg, #125434, #0c3d25)';
const HALA = 'linear-gradient(155deg, #6f371e, #4a2212)';

// Indoor volleyball in the colours of a real competition floor: orange court,
// blue free zone (owner's pick, 2026-12-28; decoration, not the "full" status). 9 x 18 m in scale, attack lines 3 m from the net. Amber text
// drowns on orange, so this court brings its own accent (`--akcent-boiska`).
const SIATKOWKA = 'M16 8H88V152H16Z';

interface Boisko {
  tlo: string;
  linie: string;
  siatka?: boolean;
  /** Drawn fainter than the outline: they run right behind the date. */
  linieAtaku?: string;
  /** Court filled with its own colour, distinct from the free zone (`tlo`). */
  pole?: { ksztalt: string; kolor: string };
  /** Replaces amber where amber would be unreadable on the court. */
  akcent?: string;
  /** Line opacity; the default is tuned for a single-colour floor. */
  kryjeLinie?: number;
}

const BOISKA: Record<string, Boisko | undefined> = {
  'piłka nożna': { tlo: MURAWA, linie: PILKA },
  futsal: { tlo: MURAWA, linie: PILKA },
  'siatkówka': {
    tlo: 'linear-gradient(155deg, #1f5fa8, #174a86)',
    linie: SIATKOWKA,
    linieAtaku: 'M16 56H88M16 104H88',
    siatka: true,
    pole: { ksztalt: SIATKOWKA, kolor: '#a84513' },
    akcent: '#fef3c7',
    kryjeLinie: 0.5,
  },
  'siatkówka plażowa': { tlo: HALA, linie: RAMKA, siatka: true },
  'koszykówka': { tlo: HALA, linie: `${RAMKA}M8 80H96M38 8V46H66V8M38 152V114H66V152M16 8V24a36 36 0 0 0 72 0V8M16 152V136a36 36 0 0 1 72 0V152M40 80a12 12 0 1 0 24 0a12 12 0 1 0-24 0` },
  'piłka ręczna': { tlo: HALA, linie: `${RAMKA}M8 80H96M22 8a30 34 0 0 0 60 0M22 152a30 34 0 0 1 60 0` },
};

export default function KolumnaBoiska({ sport, className = '', children }: { sport: string; className?: string; children: ReactNode }) {
  const boisko = BOISKA[sport];
  return (
    <div
      className={`relative flex w-[84px] shrink-0 flex-col items-center justify-center overflow-hidden px-1 py-3 text-center ${className}`}
      style={{ backgroundImage: boisko?.tlo ?? MURAWA, '--akcent-boiska': boisko?.akcent ?? '#F5A623' } as CSSProperties}
      data-kolumna-boiska
    >
      {boisko && (
        <svg viewBox="0 0 104 160" preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 h-full w-full" fill="none" stroke="#fff" aria-hidden>
          {boisko.pole && <path d={boisko.pole.ksztalt} fill={boisko.pole.kolor} stroke="none" />}
          <path d={boisko.linie} strokeOpacity={boisko.kryjeLinie ?? 0.18} strokeWidth={1.5} />
          {boisko.linieAtaku && <path d={boisko.linieAtaku} strokeOpacity={0.22} strokeWidth={1.5} />}
          {boisko.siatka && <path d="M8 80H96" strokeOpacity={0.3} strokeWidth={3} strokeDasharray="4 3" />}
        </svg>
      )}
      <div className="relative flex max-w-full flex-col items-center">
        {children}
        <span className={boisko ? 'sr-only' : 'mt-0.5 text-[11px] text-slate-300'}>{sportLabel(sport)}</span>
      </div>
    </div>
  );
}

/** Termin turnieju w kolumnie: duży dzień (albo zakres), miesiąc, godzina. */
export function TerminNaBoisku({ termin }: { termin: { duze: string; male: string; godzina?: string } }) {
  const n = termin.duze.length;
  return (
    <span data-termin-turnieju className="flex flex-col items-center">
      <span className={`whitespace-nowrap font-display font-extrabold leading-none tracking-[-0.03em] text-white tabular-nums ${n <= 2 ? 'text-[34px]' : n <= 5 ? 'text-[23px]' : 'text-[17px]'}`}>{termin.duze}</span>{' '}
      {termin.male && <span className="mt-1 whitespace-nowrap text-[13px] font-bold leading-tight text-white">{termin.male}</span>}{' '}
      {termin.godzina && <span className="mt-1.5 text-[13px] font-bold leading-none text-[color:var(--akcent-boiska)] tabular-nums">{termin.godzina}</span>}
    </span>
  );
}
