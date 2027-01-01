import {
  Component, useEffect, useLayoutEffect, useState, useSyncExternalStore, type ComponentType, type ReactNode,
} from 'react';
import { middleware } from '@/middleware';
import NieZnalezionoStrony from '@/app/not-found';
import BladEkranu from '@/app/error';
import { adresTeraz, idz, nasluchuj, przywrocPrzewiniecie } from './historia';
import { KontekstParametrow, NieZnaleziono, ODSWIEZ, Przekierowanie } from './next/navigation';
import type { Odpowiedz } from './next/server';
import { znajdzTrase, type Parametry } from './trasy';
import Start from './Start';
import { Ladowanie, PozaAplikacja } from './stany';

interface Widok { klucz: string; params: Parametry; tresc: ReactNode }

/** Address with a name → with a uuid, by the website's own middleware. */
async function sciezkaTrasy(pathname: string): Promise<string> {
  if (!/^\/(turnieje|ligi|wydarzenia)\/./.test(pathname)) return pathname.replace(/^\/ligi$/, '/turnieje');
  const url = { pathname, clone: () => ({ pathname }) };
  const odp = await middleware({ nextUrl: url } as never) as unknown as Odpowiedz;
  return odp.sciezka ?? pathname;
}

async function przygotuj(pathname: string, search: string): Promise<Widok> {
  if (pathname === '/') return { klucz: '/', params: {}, tresc: <Start /> };
  const sciezka = await sciezkaTrasy(pathname);
  const t = znajdzTrase(sciezka);
  if (!t) return { klucz: 'poza', params: {}, tresc: <PozaAplikacja sciezka={pathname + search} /> };
  const Strona = (await t.trasa.wczytaj()).default;
  const props = { params: t.params, searchParams: Object.fromEntries(new URLSearchParams(search)) };
  const klucz = JSON.stringify([t.trasa.wzor, t.params]);
  // Server pages are async functions without hooks: call them for their JSX.
  if (Object.prototype.toString.call(Strona) === '[object AsyncFunction]') {
    const tresc = await (Strona as unknown as (p: typeof props) => Promise<ReactNode>)(props);
    return { klucz, params: t.params, tresc };
  }
  const Klient = Strona as ComponentType<typeof props>;
  return { klucz, params: t.params, tresc: <Klient {...props} /> };
}

const WGRANA = { klucz: 'blad', params: {} };
function zBledu(e: unknown): Widok | null {
  if (e instanceof Przekierowanie) { idz(e.cel, { zastap: true }); return null; }
  if (e instanceof NieZnaleziono) return { ...WGRANA, tresc: <NieZnalezionoStrony /> };
  return { ...WGRANA, tresc: <BladEkranu error={e as Error} reset={() => window.location.reload()} /> };
}

class Granica extends Component<{ children: ReactNode }, { widok: Widok | null; padl: boolean }> {
  state = { widok: null, padl: false };
  static getDerivedStateFromError() { return { padl: true }; }
  componentDidCatch(e: unknown) { this.setState({ widok: zBledu(e) }); }
  render() {
    const { widok, padl } = this.state as { widok: Widok | null; padl: boolean };
    return padl ? widok?.tresc ?? null : this.props.children;
  }
}

export default function Ekran() {
  const adres = useSyncExternalStore(nasluchuj, adresTeraz);
  const [widok, setWidok] = useState<Widok | null>(null);
  const [odswiezenie, setOdswiezenie] = useState(0);

  useEffect(() => {
    const f = () => setOdswiezenie((n) => n + 1);
    window.addEventListener(ODSWIEZ, f);
    return () => window.removeEventListener(ODSWIEZ, f);
  }, []);

  // A query-only change does not rebuild the screen: it reads the query itself.
  const pathname = adres.split(/[?#]/)[0];
  useEffect(() => {
    let aktualne = true;
    // The previous screen stays until the next one is ready, as in Next.
    przygotuj(pathname, window.location.search).catch(zBledu).then((w) => {
      if (aktualne && w) setWidok((stary) => (stary?.klucz === w.klucz && w.klucz !== 'blad' && w.klucz !== 'poza' && !odswiezenie ? stary : w));
    });
    return () => { aktualne = false; };
  }, [pathname, odswiezenie]);

  useLayoutEffect(() => { przywrocPrzewiniecie(); }, [widok?.klucz, adres]);

  if (!widok) return <Ladowanie />;
  return (
    <KontekstParametrow.Provider value={widok.params}>
      <Granica key={widok.klucz}>{widok.tresc}</Granica>
    </KontekstParametrow.Provider>
  );
}
