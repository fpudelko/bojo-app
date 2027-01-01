// Browser features a web view lacks, filled in with native ones under the same
// names. Thanks to this the screens need no "are we in the app?" branches.
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Clipboard } from '@capacitor/clipboard';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Geolocation } from '@capacitor/geolocation';
import { Share } from '@capacitor/share';
import { ADRESY_API, POWROT_Z_LOGOWANIA } from './stale';
import { adresWewnetrzny, idz } from './historia';
import { otworzNaZewnatrz } from './zewnetrzne';

const podstaw = (gdzie: object, co: string, wartosc: unknown) =>
  Object.defineProperty(gdzie, co, { value: wartosc, configurable: true, writable: true });

/** `/api/...` exists only on the website's server. Needed in any build. */
export function kierujApiNaStrone(): void {
  const pobierz = window.fetch.bind(window);
  window.fetch = async (co, opcje) => {
    if (typeof co !== 'string' || !co.startsWith('/api/')) return pobierz(co, opcje);
    try {
      return await pobierz(ADRESY_API[0] + co, opcje);
    } catch (e) {
      // TypeError with a network present: the host redirects or refuses CORS.
      if (!(e instanceof TypeError) || !navigator.onLine) throw e;
      return pobierz(ADRESY_API[1] + co, opcje);
    }
  };
  // A beacon cannot fall back, so it goes through the same `fetch`.
  podstaw(navigator, 'sendBeacon', (a: string | URL, body?: BodyInit | null) => {
    void window.fetch(String(a), { method: 'POST', body, keepalive: true }).catch(() => {});
    return true;
  });
}

async function zapiszDoUdostepnienia(plik: Blob, nazwa: string): Promise<string> {
  const data = await new Promise<string>((ok, nie) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1]);
    r.onerror = () => nie(r.error);
    r.readAsDataURL(plik);
  });
  return (await Filesystem.writeFile({ path: nazwa.replace(/[\\/]/g, '-'), data, directory: Directory.Cache })).uri;
}

/** The web API reports a closed sheet as AbortError and the screens rely on it. */
async function udostepnij(d: ShareData): Promise<void> {
  const files = d.files?.length
    ? await Promise.all(d.files.map((f) => zapiszDoUdostepnienia(f, f.name))) : undefined;
  try {
    await Share.share({ title: d.title, text: d.text, url: d.url, files });
  } catch (e) {
    throw /cancel/i.test(String((e as Error)?.message)) ? new DOMException('Anulowano', 'AbortError') : e;
  }
}

function udostepnianie(): void {
  podstaw(navigator, 'share', udostepnij);
  podstaw(navigator, 'canShare', () => true);
  podstaw(navigator, 'clipboard', {
    writeText: (string: string) => Clipboard.write({ string }),
    readText: async () => (await Clipboard.read()).value,
  });
}

/** `<a download>` does nothing in a web view: calendar, CSV and PDF files go to
 *  the system sheet, where they can be saved or opened. */
function pobieraniePlikow(): void {
  const klik = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function click() {
    if (!this.download || !/^(blob|data):/.test(this.href)) { klik.call(this); return; }
    const nazwa = this.download;
    // Read right away: callers revoke the blob address a moment later.
    void fetch(this.href).then((r) => r.blob())
      .then((b) => udostepnij({ files: [new File([b], nazwa, { type: b.type })] }))
      .catch((e) => { if ((e as Error).name !== 'AbortError') console.error('[plik]', e); });
  };
}

function polozenie(): void {
  const blad = (code: number, message: string) =>
    ({ code, message, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }) as GeolocationPositionError;
  podstaw(navigator, 'geolocation', {
    getCurrentPosition: async (ok: PositionCallback, nie?: PositionErrorCallback | null, o?: PositionOptions) => {
      try {
        const { location } = await Geolocation.requestPermissions({ permissions: ['location'] });
        if (location === 'denied') { nie?.(blad(1, 'denied')); return; }
        ok(await Geolocation.getCurrentPosition(o) as unknown as GeolocationPosition);
      } catch (e) {
        nie?.(blad(2, String((e as Error)?.message)));
      }
    },
    watchPosition: () => 0,
    clearWatch: () => {},
  });
  // Screens ask whether they may locate without a prompt.
  const zapytaj = navigator.permissions?.query?.bind(navigator.permissions);
  podstaw(navigator, 'permissions', {
    query: async (co: PermissionDescriptor) => {
      if (co.name !== 'geolocation') {
        if (!zapytaj) throw new TypeError('unsupported');
        return zapytaj(co);
      }
      const { location } = await Geolocation.checkPermissions();
      return { state: location === 'granted' || location === 'denied' ? location : 'prompt' };
    },
  });
}

/** `window.open` with a Bojo address stays inside; the rest goes to the browser. */
function noweOkna(): void {
  window.open = ((adres?: string | URL) => {
    if (!adres) return null;
    const a = String(adres);
    const wewn = adresWewnetrzny(a);
    if (wewn !== null) idz(wewn); else void otworzNaZewnatrz(a);
    return window;
  }) as typeof window.open;
}

function przyciskWstecz(): void {
  void App.addListener('backButton', ({ canGoBack }) => {
    // Open dialogs close on Escape; the screens already handle it.
    if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
      (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return;
    }
    if (canGoBack && window.location.pathname !== '/moje-gry') window.history.back();
    else void App.exitApp();
  });
}

/** A bojo.pl link opened in the app instead of the browser. */
function linkiZZewnatrz(): void {
  void App.addListener('appUrlOpen', ({ url }) => {
    if (url.startsWith(POWROT_Z_LOGOWANIA)) return; // handled by podmiany/supabase.ts
    const adres = adresWewnetrzny(url.replace(/^https:\/\/www\./, 'https://'));
    if (adres === null) return;
    // Sign-in links carry the session in the address and the client reads it
    // only at start-up, so these need a real load.
    if (adres.startsWith('/auth/')) window.location.href = adres;
    else idz(adres);
  });
}

export function uruchomNatywne(): void {
  kierujApiNaStrone();
  if (!Capacitor.isNativePlatform()) return;
  udostepnianie();
  pobieraniePlikow();
  polozenie();
  noweOkna();
  przyciskWstecz();
  linkiZZewnatrz();
}
