// Push to phones with the app: Apple (APNs) for iPhones, Google (FCM) for Android.
// Only web APIs, so it runs in Deno and is tested in Node
// (`mobile/src/pushNatywny.test.ts`).

export interface Wiadomosc {
  tytul: string; tresc: string; adres: string; tag: string; id: string | null; nieprzeczytane: number | null;
}
export interface Urzadzenie { id: string; token: string; system: 'ios' | 'android' }
export interface Klucze {
  apns?: { klucz: string; keyId: string; teamId: string; temat: string; piaskownica?: boolean };
  /** Firebase service account, the JSON file as is. */
  fcm?: { client_email: string; private_key: string; project_id: string };
}
/** `martwe`: uninstalled, to be removed. Anything else is worth another try. */
export type Wynik = 'ok' | 'martwe' | 'blad';

const b64url = (d: ArrayBuffer | string) => {
  const b = typeof d === 'string' ? new TextEncoder().encode(d) : new Uint8Array(d);
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export async function jwt(
  alg: 'ES256' | 'RS256', pem: string, naglowek: Record<string, string>, tresc: Record<string, unknown>,
): Promise<string> {
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
  const algorytm = alg === 'ES256'
    ? { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' } : { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const klucz = await crypto.subtle.importKey('pkcs8', der, algorytm, false, ['sign']);
  const doPodpisu = `${b64url(JSON.stringify({ alg, typ: 'JWT', ...naglowek }))}.${b64url(JSON.stringify(tresc))}`;
  return `${doPodpisu}.${b64url(await crypto.subtle.sign(algorytm, klucz, new TextEncoder().encode(doPodpisu)))}`;
}

// Apple refuses tokens renewed more often than every 20 minutes and older than
// an hour; Google's last an hour.
const WAZNOSC_S = 45 * 60;
const pamiec = new Map<string, { do: number; token: Promise<string> }>();
function zPamieci(k: string, nowy: () => Promise<string>): Promise<string> {
  const teraz = Date.now() / 1000;
  const jest = pamiec.get(k);
  if (jest && jest.do > teraz) return jest.token;
  const token = nowy();
  pamiec.set(k, { do: teraz + WAZNOSC_S, token });
  token.catch(() => pamiec.delete(k));
  return token;
}

async function apns(u: Urzadzenie, w: Wiadomosc, k: NonNullable<Klucze['apns']>): Promise<Wynik> {
  const token = await zPamieci(`apns:${k.keyId}`, () =>
    jwt('ES256', k.klucz, { kid: k.keyId }, { iss: k.teamId, iat: Math.floor(Date.now() / 1000) }));
  const odp = await fetch(`https://api.${k.piaskownica ? 'sandbox.' : ''}push.apple.com/3/device/${u.token}`, {
    method: 'POST',
    headers: {
      authorization: `bearer ${token}`, 'apns-topic': k.temat, 'apns-push-type': 'alert', 'apns-priority': '10',
      // At most 64 bytes. The newer message about a match replaces the older one.
      'apns-collapse-id': w.tag.slice(0, 64),
    },
    body: JSON.stringify({
      aps: {
        alert: { title: w.tytul, body: w.tresc }, sound: 'default', 'thread-id': w.tag,
        ...(w.nieprzeczytane === null ? {} : { badge: w.nieprzeczytane }),
      },
      adres: w.adres, ...(w.id ? { id: w.id } : {}),
    }),
  });
  if (odp.ok) return 'ok';
  const { reason } = await odp.json().catch(() => ({})) as { reason?: string };
  if (odp.status === 410 || reason === 'BadDeviceToken' || reason === 'Unregistered') return 'martwe';
  console.error('[push] APNs', odp.status, reason);
  return 'blad';
}

async function fcm(u: Urzadzenie, w: Wiadomosc, k: NonNullable<Klucze['fcm']>): Promise<Wynik> {
  const token = await zPamieci(`fcm:${k.client_email}`, async () => {
    const teraz = Math.floor(Date.now() / 1000);
    const assertion = await jwt('RS256', k.private_key, {}, {
      iss: k.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token', iat: teraz, exp: teraz + 3600,
    });
    const odp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    });
    const { access_token } = await odp.json() as { access_token?: string };
    if (!access_token) throw new Error(`Google nie wydał tokenu (${odp.status})`);
    return access_token;
  });
  const odp = await fetch(`https://fcm.googleapis.com/v1/projects/${k.project_id}/messages:send`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      message: {
        token: u.token,
        notification: { title: w.tytul, body: w.tresc },
        data: { adres: w.adres, ...(w.id ? { id: w.id } : {}) },
        android: { priority: 'HIGH', notification: { tag: w.tag } },
      },
    }),
  });
  if (odp.ok) return 'ok';
  const { error } = await odp.json().catch(() => ({})) as { error?: { details?: { errorCode?: string }[] } };
  if (error?.details?.some((d) => d.errorCode === 'UNREGISTERED')) return 'martwe';
  console.error('[push] FCM', odp.status, JSON.stringify(error)?.slice(0, 300));
  return 'blad';
}

/** Missing or unreadable secret: that system is simply not served. */
export function kluczeZSekretow(env: (n: string) => string | undefined): Klucze {
  const k: Klucze = {};
  const [klucz, keyId, teamId] = ['APNS_KLUCZ', 'APNS_KEY_ID', 'APNS_TEAM_ID'].map(env);
  if (klucz && keyId && teamId) {
    k.apns = { klucz, keyId, teamId, temat: 'pl.bojo.app', piaskownica: env('APNS_PIASKOWNICA') === '1' };
  }
  const konto = env('FCM_KONTO_JSON');
  if (konto) {
    try { k.fcm = JSON.parse(konto); } catch { console.error('[push] FCM_KONTO_JSON nie jest poprawnym JSON-em'); }
  }
  return k;
}

/** One failing phone must not stop the rest. Without keys: `blad`, row kept. */
export async function wyslijNaTelefony(urzadzenia: Urzadzenie[], w: Wiadomosc, k: Klucze): Promise<Map<string, Wynik>> {
  const wyniki = await Promise.all(urzadzenia.map(async (u): Promise<[string, Wynik]> => {
    try {
      if (u.system === 'ios') return [u.id, k.apns ? await apns(u, w, k.apns) : 'blad'];
      return [u.id, k.fcm ? await fcm(u, w, k.fcm) : 'blad'];
    } catch (e) {
      console.error('[push]', u.system, (e as Error)?.message);
      return [u.id, 'blad'];
    }
  }));
  return new Map(wyniki);
}

/** Someone with both the app and the PWA on a phone would get everything twice.
 *  The computer's subscription stays. */
export const czyPominacWeb = (przegladarka: string | null, maAplikacje: boolean) =>
  maAplikacje && /Android|iPhone|iPad|Mobile/i.test(przegladarka ?? '');
