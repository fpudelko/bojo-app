import { describe, expect, it } from 'vitest';
import { etykietaWpisowego, kwotaWpisowego, maWpisowe } from '@/lib/turniejWpisowe';
import { opisTurnieju } from '@/lib/turniejOpis';
import { tekstUdostepnieniaTurnieju } from '@/lib/turniejShare';
import { pulpitPrzedTurniejem } from '@/lib/turniejPulpit';

describe('wpisowe bez podawania kwoty (204)', () => {
  it('kwota widoczna, gdy organizator jej nie ukrywa', () => {
    const t = { wpisoweGrosze: 5000, wpisoweBezKwoty: false };
    expect(maWpisowe(t)).toBe(true);
    expect(kwotaWpisowego(t)).toBe('50 zł');
    expect(etykietaWpisowego(t)).toBe('Wpisowe 50 zł od drużyny');
  });

  it('ukryta kwota: wpisowe jest, liczby nie ma nigdzie', () => {
    for (const g of [0, 5000]) {
      const t = { wpisoweGrosze: g, wpisoweBezKwoty: true };
      expect(maWpisowe(t)).toBe(true);
      expect(kwotaWpisowego(t)).toBeNull();
      expect(etykietaWpisowego(t)).toBe('Wpisowe od drużyny');
    }
  });

  it('bez wpisowego', () => {
    expect(maWpisowe({ wpisoweGrosze: 0 })).toBe(false);
    expect(etykietaWpisowego({ wpisoweGrosze: 0 })).toBe('Bez wpisowego');
  });

  it('podgląd linku i tekst udostępnienia nie zdradzają kwoty', () => {
    const opis = opisTurnieju({
      sport: 'siatkówka', max_druzyn: 10, wpisowe_grosz: 5000, wpisowe_bez_kwoty: true,
      data_startu: '2026-12-19', godzina_startu: '08:30', miejsce_nazwa: 'SP 2', miasto: 'Lipnica Wielka', opis: null,
    });
    expect(opis).toContain('wpisowe od drużyny');
    expect(opis).not.toContain('zł');

    const tekst = tekstUdostepnieniaTurnieju({
      nazwa: 'Mikołajkowy', dataStartu: '2026-12-19', godzinaStartu: '08:30', miejsceNazwa: 'SP 2',
      wpisoweGrosze: 5000, wpisoweBezKwoty: true,
    }, 'https://bojo.pl/turnieje/x');
    expect(tekst).toContain('Wpisowe od drużyny');
    expect(tekst).not.toContain('zł');
  });

  it('pulpit organizatora pilnuje wpisowego i BLIK-a także bez kwoty', () => {
    const p = pulpitPrzedTurniejem({ maxDruzyn: 10, wpisoweGrosze: 0, wpisoweBezKwoty: true }, [], [], false);
    expect(p.map((x) => x.klucz)).toContain('wpisowe');
  });
});
