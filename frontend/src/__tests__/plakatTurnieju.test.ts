import { describe, expect, it } from 'vitest';
import {
  FORMATY_PLAKATU, PLAKAT, adresPlakatu, czyFormatPlakatu, linkDoPodpisu, miejsceNaPlakacie, terminNaPlakacie,
} from '@/lib/plakatTurnieju';

describe('plakat turnieju', () => {
  it('A4 i A3 mają te same proporcje, więc układ jest jeden', () => {
    const p = (f: keyof typeof FORMATY_PLAKATU) => FORMATY_PLAKATU[f].wysMm / FORMATY_PLAKATU[f].szerMm;
    expect(Math.abs(p('A4') - p('A3'))).toBeLessThan(0.01);
  });

  it('adres: A4 bez parametru, A3 z parametrem', () => {
    expect(adresPlakatu('gks-cup-bezledy-06-01-2027')).toBe('/turnieje/gks-cup-bezledy-06-01-2027/plakat');
    expect(adresPlakatu('x', 'A3')).toBe('/turnieje/x/plakat?format=A3');
    expect(czyFormatPlakatu('A3')).toBe(true);
    expect(czyFormatPlakatu('A5')).toBe(false);
    expect(czyFormatPlakatu(null)).toBe(false);
  });

  it('termin po polsku z godziną bez zera wiodącego', () => {
    expect(terminNaPlakacie({ dataStartu: '2027-01-06', godzinaStartu: '09:00:00' })).toBe('środa, 6 stycznia 2027, godz. 9:00');
  });

  it('miasto nie powtarza się, gdy siedzi już w nazwie obiektu (także odmienione)', () => {
    expect(miejsceNaPlakacie({ miejsceNazwa: 'Hala sportowa w Bezledach', miasto: 'Bezledy' })).toBe('Hala sportowa w Bezledach');
    expect(miejsceNaPlakacie({ miejsceNazwa: 'Hala LOSiR', miasto: 'Luboń' })).toBe('Hala LOSiR, Luboń');
    expect(miejsceNaPlakacie({ miasto: 'Poznań' })).toBe('Poznań');
  });

  it('podpis linku bez schematu', () => {
    expect(linkDoPodpisu('https://bojo.pl/turnieje/gks-cup/')).toBe('bojo.pl/turnieje/gks-cup');
  });

  it('treść plakatu bez długiego myślnika', () => {
    expect(JSON.stringify(PLAKAT)).not.toContain('—');
  });
});
