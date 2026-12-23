// Shared look of the venue panel: one place for field and tile classes.
import type { RodzajKafla } from '@/lib/rezerwacjeObiektu';

/** Without a width: for rows where the field shares the line. */
export const POLE_BEZ_SZER = 'h-11 min-w-0 rounded-xl border border-[#2a5f43] bg-[#04150d] px-3 text-[15px] text-white '
  + 'placeholder:text-[#6f9381] focus:border-accent-500 focus:outline-none focus:ring-1 focus:ring-accent-500';
export const POLE = `${POLE_BEZ_SZER} w-full`;
export const ETYKIETA = 'mb-1.5 block text-[13px] font-medium text-[#9dbfab]';
export const FOKUS = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500';

/** Diagonal hatch = "not for sale": closed hours and blocks. */
export const KRESKI: React.CSSProperties = {
  backgroundImage: 'repeating-linear-gradient(135deg, rgba(157,191,171,0.10) 0 6px, transparent 6px 12px)',
};

// Blue = needs a decision, green = a match, like everywhere else in Bojo
// (AGENTS.md, colours). Amber is only the slot being picked and the main action.
export const KAFEL: Record<RodzajKafla, string> = {
  prosba: 'bg-blue-600 text-white hover:bg-blue-500',
  mecz: 'bg-[#1a7a4b] text-white hover:bg-[#1f8a55]',
  stala: 'bg-[#1d4a32] text-white hover:bg-[#245a3e]',
  pojedyncza: 'bg-[#cfe3d7] text-[#061d12] hover:bg-[#e2eee7]',
  blokada: 'bg-[#1b2a22] text-[#b3cfbf] hover:bg-[#22342b]',
};
export const LEGENDA: [RodzajKafla, string][] = [
  ['mecz', 'Mecz z Bojo'], ['stala', 'Stali najemcy'], ['pojedyncza', 'Pojedyncza rezerwacja'], ['prosba', 'Prośba do decyzji'], ['blokada', 'Blokada'],
];
