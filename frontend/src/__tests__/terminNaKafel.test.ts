import { describe, expect, it } from 'vitest';
import { podzielTermin, terminNaKafel } from '@/lib/turniejEtykiety';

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

describe('podzielTermin (siatka zamiast myślnika na plaży)', () => {
  const podziel = (od: string, koniec?: string, liga = false) => podzielTermin(terminNaKafel(t(od, koniec), liga, dzis));
  it('rozcina zakres dni i miesięcy na początek i koniec', () => {
    expect(podziel('2027-02-20', '2027-02-28')).toEqual({ od: '20', do: '28', dopisek: 'lut' });
    expect(podziel('2027-02-28', '2027-03-02')).toEqual({ od: '28 lut', do: '2 mar' });
    expect(podziel('2026-11-03', '2026-12-28', true)).toEqual({ od: 'lis', do: 'gru', dopisek: '2026' });
    expect(podziel('2026-08-03', '2027-05-28', true)).toEqual({ od: 'sie', do: 'maj', dopisek: '2026/27' });
  });
  it('jeden dzień i liga w jednym miesiącu to nie zakres', () => {
    expect(podziel('2027-01-09')).toBeUndefined();
    expect(podziel('2026-11-03', undefined, true)).toBeUndefined();
  });
});
