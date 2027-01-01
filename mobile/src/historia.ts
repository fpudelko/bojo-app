// The address bar as a store. Next's router reacts to `history.pushState`
// and `replaceState` called directly, and the screens rely on that (tabs).
import { ADRES_STRONY } from './stale';
import { jestWAplikacji } from './trasy';
import { otworzNaZewnatrz } from './zewnetrzne';

type StanWpisu = { __k?: string } | null;
const sluchacze = new Set<() => void>();
const przewiniecia = new Map<string, number>();
let licznik = 0;
let biezacy = '';
/** What to do with the scroll once the next screen is drawn. */
let zamiar: { y: number } | { hash: string } | null = null;

const nowyKlucz = () => `${Date.now().toString(36)}-${(licznik += 1)}`;
const powiadom = () => sluchacze.forEach((f) => f());
const zapiszPrzewiniecie = () => { if (biezacy) przewiniecia.set(biezacy, window.scrollY); };

export function uruchomHistorie(): void {
  const push = window.history.pushState.bind(window.history);
  const replace = window.history.replaceState.bind(window.history);
  window.history.scrollRestoration = 'manual';
  biezacy = (window.history.state as StanWpisu)?.__k ?? nowyKlucz();
  replace({ ...window.history.state, __k: biezacy }, '');

  window.history.pushState = (stan, tytul, adres) => {
    zapiszPrzewiniecie();
    biezacy = nowyKlucz();
    push({ ...stan, __k: biezacy }, tytul, adres);
    powiadom();
  };
  window.history.replaceState = (stan, tytul, adres) => {
    replace({ ...stan, __k: biezacy }, tytul, adres);
    powiadom();
  };
  window.addEventListener('popstate', (e) => {
    zapiszPrzewiniecie();
    biezacy = (e.state as StanWpisu)?.__k ?? nowyKlucz();
    zamiar = { y: przewiniecia.get(biezacy) ?? 0 };
    powiadom();
  });
}

export const nasluchuj = (f: () => void) => { sluchacze.add(f); return () => { sluchacze.delete(f); }; };
export const adresTeraz = () => window.location.pathname + window.location.search + window.location.hash;

/** Site-relative address, or `null` for a foreign one. */
export function adresWewnetrzny(href: string): string | null {
  const u = new URL(href, `${ADRES_STRONY}${window.location.pathname}${window.location.search}`);
  return u.origin === ADRES_STRONY ? u.pathname + u.search + u.hash : null;
}

export function idz(href: string, opcje: { zastap?: boolean; scroll?: boolean } = {}): void {
  const cel = adresWewnetrzny(href);
  if (cel === null || !jestWAplikacji(cel.split(/[?#]/)[0])) {
    void otworzNaZewnatrz(cel === null ? href : ADRES_STRONY + cel);
    return;
  }
  const hash = cel.split('#')[1];
  if (opcje.scroll !== false) zamiar = hash ? { hash } : { y: 0 };
  window.history[opcje.zastap ? 'replaceState' : 'pushState'](null, '', cel);
}

/** Called by the route view once the screen for the address is drawn. Lists load later, so a restored position is
 *  retried for a second, until the page is tall enough. */
export function przywrocPrzewiniecie(): void {
  const z = zamiar;
  if (!z) return;
  zamiar = null;
  if ('hash' in z) {
    const el = document.getElementById(decodeURIComponent(z.hash));
    if (el) el.scrollIntoView(); else window.scrollTo(0, 0);
    return;
  }
  const koniec = Date.now() + 1000;
  const dla = biezacy;
  const probuj = () => {
    if (biezacy !== dla) return;
    window.scrollTo(0, z.y);
    if (Math.abs(window.scrollY - z.y) > 2 && Date.now() < koniec) requestAnimationFrame(probuj);
  };
  probuj();
}
