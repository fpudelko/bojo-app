import { describe, expect, it } from 'vitest';
import { terminNaKafel } from '@/lib/turniejEtykiety';

const dzis = new Date(2026, 11, 28, 12);
const t = (dataStartu: string, dataKonca?: string, godzinaStartu?: string) => ({ dataStartu, dataKonca, godzinaStartu });

describe('terminNaKafel', () => {
  it('jeden dzień: dzień, miesiąc i godzina', () => {
    expect(terminNaKafel(t('2027-01-09', undefined, '08:30:00'), false, dzis)).toEqual({ duze: '9', male: 'sty', godzina: '08:30' });
    expect(terminNaKafel(t('2026-12-29', '2026-12-29', '10:00'), false, dzis)).toEqual({ duze: 'Jutro', male: '', godzina: '10:00' });
  });
  it('kilka dni: zakres, także przez dwa miesiące', () => {
    expect(terminNaKafel(t('2027-02-20', '2027-02-28'), false, dzis)).toEqual({ duze: '20-28', male: 'lut' });
    expect(terminNaKafel(t('2027-02-28', '2027-03-02'), false, dzis)).toEqual({ duze: '28 lut', male: '- 2 mar' });
  });
  it('liga: miesiące sezonu', () => {
    expect(terminNaKafel(t('2026-11-03', '2026-12-28'), true, dzis)).toEqual({ duze: 'lis - gru', male: '2026' });
    expect(terminNaKafel(t('2026-08-03', '2027-05-28'), true, dzis)).toEqual({ duze: 'sie - maj', male: '2026/27' });
    expect(terminNaKafel(t('2026-11-03'), true, dzis)).toEqual({ duze: 'lis', male: '2026' });
  });
});
