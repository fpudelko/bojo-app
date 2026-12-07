import { describe, expect, it } from 'vitest';
import {
  FORMATY_PLAKATU, PLAKAT, adresPlakatu, trescPlakatu, czyFormatPlakatu, linkDoPodpisu, miejsceNaPlakacie, terminNaPlakacie,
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

  // Decyzja właściciela 2026-12-07: ZAWSZE miasto, potem obiekt, także gdy
  // nazwa obiektu już zawiera miasto (wcześniej miasto się wtedy chowało).
  it('najpierw miasto, potem nazwa obiektu, zawsze', () => {
    expect(miejsceNaPlakacie({ miejsceNazwa: 'Hala sportowa w Bezledach', miasto: 'Bezledy' })).toBe('Bezledy, Hala sportowa w Bezledach');
    expect(miejsceNaPlakacie({ miejsceNazwa: 'Hala LOSiR', miasto: 'Luboń' })).toBe('Luboń, Hala LOSiR');
    expect(miejsceNaPlakacie({ miasto: 'Poznań' })).toBe('Poznań');
    expect(miejsceNaPlakacie({ miejsceNazwa: 'Orlik', miasto: '  ' })).toBe('Orlik');
  });

  it('podpis linku bez schematu', () => {
    expect(linkDoPodpisu('https://bojo.pl/turnieje/gks-cup/')).toBe('bojo.pl/turnieje/gks-cup');
  });

  it('treść plakatu bez długiego myślnika', () => {
    expect(JSON.stringify(PLAKAT)).not.toContain('—');
  });
});

describe('plakat turnieju bez wyników', () => {
  it('nie obiecuje wyników, goli, tabel ani strzelców', () => {
    const t = trescPlakatu({ bezWynikow: true });
    expect(JSON.stringify(t)).not.toMatch(/wynik|gol|tabel|strzel/i);
    expect(t.naglowek).toBe('Terminarz na żywo');
    expect(JSON.stringify(t)).not.toContain('—');
  });
  it('zwykły turniej zostaje przy wynikach na żywo', () => {
    expect(trescPlakatu({ bezWynikow: false })).toBe(PLAKAT);
  });
});

describe('plakat turnieju a sport', () => {
  it('siatkówka: punkty zamiast goli, bez strzelców (III Mikołajkowy Turniej Siatkówki)', () => {
    for (const sport of ['siatkówka', 'siatkówka plażowa']) {
      const t = trescPlakatu({ bezWynikow: false, sport });
      expect(t.haslo).toBe('Każdy punkt od razu w Twoim telefonie');
      expect(JSON.stringify(t)).not.toMatch(/gol|strzel|bramk/i);
      expect(JSON.stringify(t)).not.toContain('—');
    }
  });
  it('koszykówka: punkty, bez goli', () => {
    const t = trescPlakatu({ bezWynikow: false, sport: 'koszykówka' });
    expect(JSON.stringify(t)).not.toMatch(/gol|strzel/i);
  });
  it('piłka zostaje przy golach', () => {
    expect(trescPlakatu({ bezWynikow: false, sport: 'piłka nożna' })).toBe(PLAKAT);
  });
});
