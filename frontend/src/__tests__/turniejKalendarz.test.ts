import { describe, it, expect } from 'vitest';
import { turniejDoKalendarza } from '@/lib/turniejKalendarz';
import { zbudujIcs } from '@/lib/kalendarz';

const T = {
  id: 't1', nazwa: 'Turniej Mikołajkowy', dataStartu: '2026-12-13', godzinaStartu: '10:00',
  czasMeczuMin: 12, miejsceNazwa: 'Orlik Rataje', miejsceAdres: 'Poznań',
};
const URL_T = 'https://bojo.pl/turnieje/t1';
const linie = (ics: string) => ics.replace(/\r\n /g, '').split('\r\n');

describe('turniejDoKalendarza', () => {
  it('kończy wpis z końcem ostatniego meczu (start + czas gry), w czasie polskim', () => {
    const k = turniejDoKalendarza(T, [
      { zaplanowanyAt: '2026-12-13T09:00:00+00:00' },
      // 14:30 in Warsaw (UTC+1), 20 minutes of its own playing time.
      { zaplanowanyAt: '2026-12-13T13:30:00+00:00', czasGryMin: 20 },
      { zaplanowanyAt: undefined },
    ], [], URL_T);
    expect(k).toMatchObject({ godzina: '10:00', godzinaKonca: '14:50', dataKonca: '2026-12-13' });
    expect(k.calyDzien).toBeFalsy();
  });

  it('przerwa po ostatnim meczu przesuwa koniec', () => {
    const k = turniejDoKalendarza(T, [{ zaplanowanyAt: '2026-12-13T12:00:00+00:00' }],
      [{ doAt: '2026-12-13T15:00:00+00:00' }], URL_T);
    expect(k.godzinaKonca).toBe('16:00');
  });

  it('turniej dwudniowy kończy się drugiego dnia', () => {
    const k = turniejDoKalendarza(T, [{ zaplanowanyAt: '2026-12-14T15:00:00+00:00' }], [], URL_T);
    expect(k).toMatchObject({ dataKonca: '2026-12-14', godzinaKonca: '16:12' });
    const l = linie(zbudujIcs(k, new Date('2026-12-01T00:00:00Z')));
    expect(l).toContain('DTSTART;TZID=Europe/Warsaw:20261213T100000');
    expect(l).toContain('DTEND;TZID=Europe/Warsaw:20261214T161200');
  });

  it('bez terminarza: wpis całodniowy, bez wymyślonej godziny końca', () => {
    const k = turniejDoKalendarza(T, [], [], URL_T);
    expect(k.calyDzien).toBe(true);
    const l = linie(zbudujIcs(k, new Date('2026-12-01T00:00:00Z')));
    expect(l).toContain('DTSTART;VALUE=DATE:20261213');
    // DTEND is exclusive: the day after.
    expect(l).toContain('DTEND;VALUE=DATE:20261214');
    expect(l.some((x) => x.startsWith('DTSTART;TZID'))).toBe(false);
  });

  it('bez godziny startu też całodniowy, przez wszystkie dni turnieju', () => {
    const k = turniejDoKalendarza({ ...T, godzinaStartu: '', dataKonca: '2026-12-14' },
      [{ zaplanowanyAt: '2026-12-13T12:00:00+00:00' }], [], URL_T);
    const l = linie(zbudujIcs(k, new Date('2026-12-01T00:00:00Z')));
    expect(l).toContain('DTEND;VALUE=DATE:20261215');
  });

  it('UID stały dla turnieju: drugie pobranie aktualizuje wpis zamiast go dublować', () => {
    const l = linie(zbudujIcs(turniejDoKalendarza(T, [], [], URL_T)));
    expect(l).toContain('UID:bojo-turniej-t1@bojo.pl');
    expect(l).toContain('LOCATION:Orlik Rataje\\, Poznań');
  });
});
