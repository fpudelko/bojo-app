import { describe, expect, it } from 'vitest';
import { metadataSparingu, stanPodgladuSparingu } from '@/app/sparingi/[id]/sparingMeta';
import type { Sparing, StronaSparingu } from '@/lib/sparingi';

const strona = (s: Partial<Sparing> = {}, x: Partial<StronaSparingu> = {}): StronaSparingu => ({
  sparing: {
    id: 's1', organizatorId: 'o', druzyna: 'FC Winogrady', sport: 'piłka nożna', naStrone: 7, data: '2099-01-10', godzina: '19:00', czasMin: 90,
    kiedy: null, fieldId: null, miejsce: 'Orlik Rataje', adres: null, miasto: 'Poznań', promienKm: null, lat: 52, lng: 17, kosztGrosze: 8000,
    poziom: 'regularnie', opis: null, publiczny: true, wymagaTelefonu: true, zamkniety: false, status: 'otwarty', ...s,
  },
  minal: false, rywal: null, organizator: null, moje: null, zgloszenia: [], ...x,
});

describe('podgląd linku do sparingu', () => {
  it('mówi kto, kiedy, gdzie i za ile', () => {
    const m = metadataSparingu(strona(), null);
    expect(m.title).toBe('FC Winogrady szuka rywala');
    expect(m.description).toBe('Sobota 10 stycznia, 19:00 · Poznań · Orlik Rataje · Piłka nożna 7 na 7 · 80 zł / drużyna');
  });
  it('link dla swoich zaprasza do składu, a nie do zgłaszania drużyny', () => {
    const m = metadataSparingu(strona(), 'FC Winogrady');
    expect(m.title).toBe('Dołącz do składu FC Winogrady na sparing');
    expect(m.description).toContain('zapis bez konta');
  });
  it('odwołany i miniony nie zapraszają', () => {
    expect(metadataSparingu(strona({ status: 'odwolany' }), 'FC Winogrady').title).toBe('Sparing odwołany: FC Winogrady');
    expect(stanPodgladuSparingu(strona({}, { minal: true }))).toEqual({ tekst: 'Termin minął', szuka: false });
    expect(stanPodgladuSparingu(strona({ status: 'dogadany' })).szuka).toBe(false);
  });
  it('bez terminu nie udaje daty', () => {
    expect(metadataSparingu(strona({ data: null, godzina: null, kiedy: 'weekendy' }), null).description).toMatch(/^Weekendy, do ustalenia · .*koszt na pół$/);
  });
  it('nigdy nie trafia do wyszukiwarki, także gdy ogłoszenia nie ma', () => {
    for (const s of [strona(), null]) expect(metadataSparingu(s, null).robots).toEqual({ index: false, follow: false });
  });
});
