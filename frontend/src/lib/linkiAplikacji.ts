/**
 * Które adresy bojo.pl telefon otwiera w aplikacji Bojo (`mobile/`), a nie
 * w przeglądarce. Tylko prawdziwe ekrany: landing, strony miast i admin zostają
 * w przeglądarce. Ta sama lista siedzi w `AndroidManifest.xml`, bo Android
 * czyta ją z aplikacji, a iPhone ze strony; zgodności pilnuje `linkiAplikacji.test.ts`.
 */
export const ID_APLIKACJI = 'pl.bojo.app';

export const SCIEZKI_APLIKACJI = [
  '/wydarzenia/', '/grupy/', '/g/', '/d/', '/k/', '/t/', '/o/', '/sparingi/', '/turnieje/', '/ligi/',
  '/cykl/', '/boisko/', '/rozmowy/', '/gracz/', '/auth/',
] as const;

/** `apple-app-site-association`. `null`, dopóki nie ma konta Apple (Team ID). */
export function plikApple(teamId: string | undefined) {
  if (!teamId) return null;
  return {
    applinks: {
      details: [{ appIDs: [`${teamId}.${ID_APLIKACJI}`], components: SCIEZKI_APLIKACJI.map((s) => ({ '/': `${s}*` })) }],
    },
  };
}

/** `assetlinks.json`. Odciski certyfikatów po przecinku: Google Play podpisuje
 *  aplikację własnym kluczem, więc w praktyce są dwa. */
export function plikAndroid(odciski: string | undefined) {
  const lista = (odciski ?? '').split(',').map((o) => o.trim()).filter(Boolean);
  if (lista.length === 0) return null;
  return [{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: ID_APLIKACJI, sha256_cert_fingerprints: lista },
  }];
}
