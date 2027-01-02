import { afterEach, describe, expect, it, vi } from 'vitest';
import plik from '../../frontend/public/aplikacja.json';
import { adresAktualizacji, zaStara } from './wersja';

afterEach(() => vi.unstubAllGlobals());
const odda = (o: unknown) => vi.stubGlobal('fetch', async () => Response.json(o));

describe('wymuszona aktualizacja', () => {
  it('porównuje liczby, nie napisy', () => {
    expect(zaStara('1.9.0', '1.10.0')).toBe(true);
    expect(zaStara('1.10', '1.9.9')).toBe(false);
    expect(zaStara('1.0', '1.0.0')).toBe(false);
  });

  it('prowadzi do sklepu tylko przy za starej wersji i znanym adresie', async () => {
    odda({ ios: { minimum: '1.2.0', sklep: 'https://apps.apple.com/x' }, android: { minimum: '9.0.0', sklep: '' } });
    expect(await adresAktualizacji('ios', '1.1.0')).toBe('https://apps.apple.com/x');
    expect(await adresAktualizacji('ios', '1.2.0')).toBeNull();
    expect(await adresAktualizacji('android', '1.0.0')).toBeNull();
  });

  it('bez sieci i przy zepsutym pliku wpuszcza', async () => {
    vi.stubGlobal('fetch', async () => { throw new TypeError('offline'); });
    expect(await adresAktualizacji('ios', '0.1')).toBeNull();
    odda([]);
    expect(await adresAktualizacji('ios', '0.1')).toBeNull();
  });

  it('opublikowany plik ma oba systemy', () => {
    for (const s of ['ios', 'android'] as const) expect(plik[s].minimum).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
