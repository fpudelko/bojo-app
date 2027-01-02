// @vitest-environment node
import { createVerify, generateKeyPairSync } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { czyPominacWeb, jwt, kluczeZSekretow, wyslijNaTelefony, type Klucze, type Wiadomosc } from '../../supabase/functions/send-push/pushNatywny';

const pem = { type: 'pkcs8', format: 'pem' } as const;
const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
const KLUCZE: Klucze = {
  apns: { klucz: ec.privateKey.export(pem) as string, keyId: 'K1', teamId: 'T1', temat: 'pl.bojo.app' },
  fcm: { client_email: 'a@b', private_key: rsa.privateKey.export(pem) as string, project_id: 'bojo' },
};
const W: Wiadomosc = { tytul: 'Mecz', tresc: 'Jutro 18:00', adres: '/wydarzenia/1', tag: 'mecz-1', id: 'n1', nieprzeczytane: 3 };
const IOS = { id: 'i', token: 'ios-token', system: 'ios' } as const;
const AND = { id: 'a', token: 'and-token', system: 'android' } as const;

let odpowiedz: (url: string) => Response;
const zadania: { url: string; naglowki: Record<string, string>; tresc: string }[] = [];
beforeEach(() => {
  zadania.length = 0;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async (url: string, o: RequestInit) => {
    zadania.push({ url, naglowki: (o.headers ?? {}) as Record<string, string>, tresc: String(o.body) });
    return url.includes('oauth2') ? Response.json({ access_token: 'goog' }) : odpowiedz(url);
  });
});
afterEach(() => vi.restoreAllMocks());

describe('push natywny', () => {
  it.each([['ES256', ec], ['RS256', rsa]] as const)('podpis %s zgadza się z kluczem publicznym', async (alg, para) => {
    const t = await jwt(alg, para.privateKey.export(pem) as string, {}, { iss: 'x' });
    const [n, c, podpis] = t.split('.');
    const ok = createVerify('SHA256').update(`${n}.${c}`)
      .verify({ key: para.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(podpis, 'base64url'));
    expect(ok).toBe(true);
  });

  it('wysyła iPhone przez Apple, Androida przez Google, z adresem i licznikiem', async () => {
    odpowiedz = () => Response.json({});
    const w = await wyslijNaTelefony([IOS, AND], W, KLUCZE);
    expect([...w]).toEqual([['i', 'ok'], ['a', 'ok']]);
    const a = zadania.find((z) => z.url.includes('push.apple.com'))!;
    expect(a.url).toContain('/3/device/ios-token');
    expect(a.naglowki['apns-topic']).toBe('pl.bojo.app');
    expect(JSON.parse(a.tresc)).toMatchObject({ aps: { badge: 3 }, adres: '/wydarzenia/1', id: 'n1' });
    const g = zadania.find((z) => z.url.includes('fcm.googleapis'))!;
    expect(JSON.parse(g.tresc).message).toMatchObject({ token: 'and-token', data: { adres: '/wydarzenia/1', id: 'n1' } });
  });

  it('odinstalowane do skasowania, awaria dostawcy nie', async () => {
    odpowiedz = (u) => (u.includes('apple') ? Response.json({ reason: 'Unregistered' }, { status: 410 })
      : Response.json({ error: { details: [{ errorCode: 'UNREGISTERED' }] } }, { status: 404 }));
    expect([...(await wyslijNaTelefony([IOS, AND], W, KLUCZE)).values()]).toEqual(['martwe', 'martwe']);
    odpowiedz = () => Response.json({}, { status: 503 });
    expect([...(await wyslijNaTelefony([IOS, AND], W, KLUCZE)).values()]).toEqual(['blad', 'blad']);
  });

  it('bez kluczy nic nie wysyła i nic nie kasuje', async () => {
    expect([...(await wyslijNaTelefony([IOS, AND], W, {})).values()]).toEqual(['blad', 'blad']);
    expect(zadania).toHaveLength(0);
  });

  it('klucze z sekretów: komplet albo nic', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(kluczeZSekretow((n) => ({ APNS_KLUCZ: 'k' })[n as 'APNS_KLUCZ'])).toEqual({});
    expect(kluczeZSekretow((n) => ({ FCM_KONTO_JSON: '{zepsute' })[n as 'FCM_KONTO_JSON'])).toEqual({});
    expect(kluczeZSekretow((n) => (n === 'FCM_KONTO_JSON' ? '{"project_id":"bojo"}' : n === 'APNS_PIASKOWNICA' ? undefined : 'x')))
      .toMatchObject({ apns: { temat: 'pl.bojo.app', piaskownica: false }, fcm: { project_id: 'bojo' } });
  });

  it('nie dubluje PWA na telefonie, zostawia komputer', () => {
    expect(czyPominacWeb('Mozilla/5.0 (iPhone; ...) Safari', true)).toBe(true);
    expect(czyPominacWeb('Mozilla/5.0 (Windows NT 10.0) Chrome', true)).toBe(false);
    expect(czyPominacWeb('Mozilla/5.0 (iPhone; ...) Safari', false)).toBe(false);
  });
});
