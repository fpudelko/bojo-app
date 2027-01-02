import { createPrivateKey, sign } from 'node:crypto';

const b64url = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');

/** Apple's "client secret" is a short-lived JWT signed with the team's key. */
export function sekretKlienta(o: { clientId: string; teamId: string; keyId: string; klucz: string }, teraz = Date.now()): string {
  const iat = Math.floor(teraz / 1000);
  const tresc = `${b64url({ alg: 'ES256', kid: o.keyId })}.${b64url({
    iss: o.teamId, iat, exp: iat + 300, aud: 'https://appleid.apple.com', sub: o.clientId,
  })}`;
  // Vercel keeps a multi-line value as typed; `\\n` covers a one-line paste.
  const klucz = createPrivateKey(o.klucz.replace(/\\n/g, '\n'));
  return `${tresc}.${sign('SHA256', Buffer.from(tresc), { key: klucz, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}
