import { describe, expect, it, beforeEach } from 'vitest';
import { kluczTurnieju as K, zPamieci, zapamietaj, wyczyscPamiecTurniejow } from '@/lib/turniejPamiec';
import { tenSamEkran } from '@/components/layout/BottomNav';

const UUID = '6704e1ab-db28-4f6c-9d6b-034eff7b25f6';
const UUID2 = '07d5dcd9-8995-4292-8ae2-241402141e72';

describe('pamięć danych turnieju między ekranami', () => {
  beforeEach(() => wyczyscPamiecTurniejow());

  it('oddaje ostatnio zapisany wynik, a `undefined` dla niepobranego', () => {
    expect(zPamieci(K.mecze(UUID))).toBeUndefined();
    const mecze = [{ id: 'm1' }];
    expect(zapamietaj(K.mecze(UUID), mecze)).toBe(mecze);
    expect(zPamieci(K.mecze(UUID))).toBe(mecze);
  });

  it('odróżnia zapamiętane „nie ma” (null) od „nie pytano” (undefined)', () => {
    zapamietaj(K.mojaOsoba(UUID, 'u1'), null);
    expect(zPamieci(K.mojaOsoba(UUID, 'u1'))).toBeNull();
    expect(zPamieci(K.mojaOsoba(UUID, 'u2'))).toBeUndefined();
  });

  it('wylogowanie czyści wszystko', () => {
    zapamietaj(K.druzynyZeSkladem(UUID), [{ id: 'd1' }]);
    wyczyscPamiecTurniejow();
    expect(zPamieci(K.druzynyZeSkladem(UUID))).toBeUndefined();
  });

  it('nie rośnie bez końca: najstarsze wpisy wypadają', () => {
    for (let i = 0; i < 500; i++) zapamietaj(`x:${i}`, i);
    expect(zPamieci('x:0')).toBeUndefined();
    expect(zPamieci('x:499')).toBe(499);
  });
});

describe('dolny pasek: podmiana uuid na nazwę to nie nowy ekran', () => {
  it('uuid → adres z nazwą i numer meczu to ten sam ekran', () => {
    expect(tenSamEkran(`/turnieje/${UUID}`, '/turnieje/liga-piatek-12-12-2026')).toBe(true);
    expect(tenSamEkran(`/turnieje/liga-piatek-12-12-2026/mecz/${UUID2}`, '/turnieje/liga-piatek-12-12-2026/mecz/5')).toBe(true);
  });

  it('dwa różne uuid, inna podstrona albo inna nazwa to inny ekran', () => {
    expect(tenSamEkran(`/wydarzenia/${UUID}`, `/wydarzenia/${UUID2}`)).toBe(false);
    expect(tenSamEkran(`/turnieje/${UUID}`, `/turnieje/${UUID}/panel`)).toBe(false);
    expect(tenSamEkran('/turnieje/liga-a', '/turnieje/liga-b')).toBe(false);
  });
});
