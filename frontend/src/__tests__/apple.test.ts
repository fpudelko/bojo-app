// @vitest-environment node
import { createVerify, generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { sekretKlienta } from '@/app/api/apple-uniewaznij/_klucz';
import { nazwaZEmaila } from '@/lib/profileName';

describe('Zaloguj się z Apple', () => {
  it('sekret klienta: podpis, ważność i pola, których żąda Apple; klucz także w jednej linii', () => {
    const para = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const klucz = (para.privateKey.export({ type: 'pkcs8', format: 'pem' }) as string).replace(/\n/g, '\\n');
    const [n, t, podpis] = sekretKlienta({ clientId: 'pl.bojo.web', teamId: 'T1', keyId: 'K1', klucz }, 1_800_000_000_000).split('.');
    expect(createVerify('SHA256').update(`${n}.${t}`)
      .verify({ key: para.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(podpis, 'base64url'))).toBe(true);
    const json = (s: string) => JSON.parse(Buffer.from(s, 'base64url').toString());
    expect(json(n)).toEqual({ alg: 'ES256', kid: 'K1' });
    expect(json(t)).toEqual({ iss: 'T1', sub: 'pl.bojo.web', aud: 'https://appleid.apple.com', iat: 1_800_000_000, exp: 1_800_000_300 });
  });

  it('ukryty adres z Apple nie staje się nazwą gracza', () => {
    expect(nazwaZEmaila('x7k2m9@privaterelay.appleid.com')).toBe('');
    expect(nazwaZEmaila('jan.kowalski@example.com')).toBe('jan.kowalski');
  });
});
