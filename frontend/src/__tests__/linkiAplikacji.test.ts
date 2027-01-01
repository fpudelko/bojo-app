import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ID_APLIKACJI, SCIEZKI_APLIKACJI, plikAndroid, plikApple } from '@/lib/linkiAplikacji';

const mobile = (p: string) => readFileSync(resolve(__dirname, '../../../mobile', p), 'utf8');

describe('linki otwierane w aplikacji', () => {
  it('Android i iPhone mają tę samą listę adresów', () => {
    const zManifestu = Array.from(mobile('android/app/src/main/AndroidManifest.xml').matchAll(/pathPrefix="([^"]+)"/g), (m) => m[1]);
    expect(zManifestu).toEqual([...SCIEZKI_APLIKACJI]);
  });

  it('identyfikator jest wszędzie ten sam', () => {
    expect(mobile('src/stale.ts')).toContain(`'${ID_APLIKACJI}'`);
    expect(mobile('android/app/build.gradle')).toContain(`applicationId "${ID_APLIKACJI}"`);
    expect(mobile('ios/App/App.xcodeproj/project.pbxproj')).toContain(`PRODUCT_BUNDLE_IDENTIFIER = ${ID_APLIKACJI};`);
  });

  it('bez kont w sklepach nie wystawia nic', () => {
    expect(plikApple(undefined)).toBeNull();
    expect(plikAndroid(' ')).toBeNull();
  });

  it('po podaniu danych składa oba pliki', () => {
    expect(plikApple('ABC123')?.applinks.details[0].appIDs).toEqual(['ABC123.pl.bojo.app']);
    expect(plikAndroid('AA:BB, CC:DD')?.[0].target.sha256_cert_fingerprints).toEqual(['AA:BB', 'CC:DD']);
  });
});
