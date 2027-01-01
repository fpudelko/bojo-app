// `next/navigation` for the app: the same names, backed by `historia.ts`.
import { createContext, useContext, useMemo, useSyncExternalStore } from 'react';
import { idz, nasluchuj } from '../historia';
import type { Parametry } from '../trasy';

export const KontekstParametrow = createContext<Parametry>({});
export const ODSWIEZ = 'bojo:odswiez-ekran';

export class Przekierowanie extends Error { constructor(public cel: string) { super('REDIRECT'); } }
export class NieZnaleziono extends Error { constructor() { super('NOT_FOUND'); } }

const router = {
  push: (href: string, o?: { scroll?: boolean }) => idz(href, o),
  replace: (href: string, o?: { scroll?: boolean }) => idz(href, { ...o, zastap: true }),
  back: () => window.history.back(),
  forward: () => window.history.forward(),
  refresh: () => { window.dispatchEvent(new Event(ODSWIEZ)); },
  prefetch: () => {},
};

export const useRouter = () => router;
export const usePathname = () => useSyncExternalStore(nasluchuj, () => window.location.pathname);
export function useSearchParams(): URLSearchParams {
  const s = useSyncExternalStore(nasluchuj, () => window.location.search);
  return useMemo(() => new URLSearchParams(s), [s]);
}
export const useParams = <T = Parametry>() => useContext(KontekstParametrow) as T;
export function redirect(cel: string): never { throw new Przekierowanie(cel); }
export const permanentRedirect = redirect;
export function notFound(): never { throw new NieZnaleziono(); }
