import { describe, expect, it } from 'vitest';
import { biezacyKrok, czySamoOtworzycLinki, druzynyBezLinku, krokiOrganizatora, type DaneKrokow } from '@/lib/nastepnyKrok';

type D = DaneKrokow['druzyny'][number];
const druzyna = (id: string, o: Partial<D> = {}): D => ({ id, status: 'przyjeta', liczbaZawodnikow: 0, ...o });
const osiem = (o: Partial<D> = {}) => Array.from({ length: 8 }, (_, i) => druzyna(`d${i}`, o));
const dane = (o: Partial<Omit<DaneKrokow, 'turniej'>> & { turniej?: Partial<DaneKrokow['turniej']> } = {}): DaneKrokow => ({
  druzyny: [], liczbaMeczow: 0, wyslane: new Set(), skladySamodzielnie: false, dzienGotowy: false, dzis: '2026-12-23',
  ...o,
  turniej: { status: 'zapisy', format: 'grupy_puchar', maxDruzyn: 8, dataStartu: '2027-02-21', ...o.turniej },
});
const teraz = (d: DaneKrokow) => biezacyKrok(krokiOrganizatora(d));

describe('następny krok organizatora', () => {
  it('pusty turniej zaczyna od drużyn', () => {
    expect(teraz(dane()).tytul).toBe('Zbierz drużyny');
  });

  it('8 drużyn i gotowy terminarz to NIE koniec: brakuje kapitanów (błąd z przeglądu)', () => {
    const k = teraz(dane({ druzyny: osiem(), liczbaMeczow: 15 }));
    expect(k.klucz).toBe('kapitanowie');
    expect(k.opis).toMatch(/^8 drużyn nie dostało jeszcze linku/);
    expect(k.przycisk).toEqual({ etykieta: 'Wyślij linki (8)', cel: { typ: 'linki' } });
  });

  it('zgłoszenie do decyzji wyprzedza linki', () => {
    const k = teraz(dane({ druzyny: [...osiem().slice(0, 5), druzyna('z', { status: 'zgloszona' })] }));
    expect(k.tytul).toBe('1 drużyna czeka na Twoją decyzję');
    expect(k.decyzja).toBe(true);
    expect(k.przycisk).toEqual({ etykieta: 'Zobacz zgłoszenia (1)', cel: { typ: 'panel', tab: 'druzyny', kotwica: 'zgloszenia' } });
  });

  it('kilka zgłoszeń: liczba w tytule i na przycisku', () => {
    const k = teraz(dane({ druzyny: [1, 2, 3].map((i) => druzyna(`z${i}`, { status: 'zgloszona' })) }));
    expect(k.tytul).toBe('3 drużyny czekają na Twoją decyzję');
    expect(k.przycisk?.etykieta).toBe('Zobacz zgłoszenia (3)');
  });

  it('wolne miejsca nie wyprzedzają linków, ale stają zaraz po nich', () => {
    const trzy = osiem().slice(0, 3);
    expect(teraz(dane({ druzyny: trzy })).klucz).toBe('kapitanowie');
    const k = teraz(dane({ druzyny: trzy, wyslane: new Set(['d0', 'd1', 'd2']) }));
    expect(k.tytul).toBe('Masz 3 drużyny, wolnych miejsc: 5');
    expect(k.drugi?.cel.typ).toBe('zamknij_zapisy');
  });

  it('linki wysłane: droga idzie dalej, a kapitanowie są w stanie „czeka”', () => {
    const d = dane({ druzyny: osiem(), wyslane: new Set(osiem().map((x) => x.id)) });
    expect(krokiOrganizatora(d).find((k) => k.klucz === 'kapitanowie')?.stan).toBe('czeka');
    expect(teraz(d).klucz).toBe('terminarz');
  });

  it('kapitan sam w składzie to jeszcze pusty skład', () => {
    const k = teraz(dane({ druzyny: osiem({ kapitanId: 'x', liczbaZawodnikow: 1 }), liczbaMeczow: 15 }));
    expect(k.klucz).toBe('sklady');
    expect(k.opis).toMatch(/^8 drużyn z kapitanem ma pusty skład/);
  });

  it('„składy wpiszę samodzielnie” zdejmuje kapitanów, ale pilnuje składów', () => {
    const d = dane({ druzyny: osiem(), liczbaMeczow: 15, skladySamodzielnie: true });
    expect(krokiOrganizatora(d).find((k) => k.klucz === 'kapitanowie')?.stan).toBe('gotowe');
    expect(teraz(d).klucz).toBe('sklady');
  });

  const komplet = { druzyny: osiem({ kapitanId: 'x', liczbaZawodnikow: 7 }), liczbaMeczow: 15 };

  it('dzień turnieju, potem spokój bez przycisku startu 60 dni wcześniej', () => {
    expect(teraz(dane(komplet)).klucz).toBe('dzien');
    const k = teraz(dane({ ...komplet, dzienGotowy: true }));
    expect(k).toMatchObject({ klucz: 'start', tytul: 'Wszystko gotowe', stan: 'pozniej' });
    expect(k.opis).toContain('za 60 dni');
    expect(k.przycisk).toBeUndefined();
  });

  it('w dniu turnieju liczy się tylko start, nawet bez kapitanów', () => {
    const k = teraz(dane({ druzyny: osiem(), liczbaMeczow: 15, dzis: '2027-02-21' }));
    expect(k).toMatchObject({ klucz: 'start', tytul: 'Dziś gracie' });
    expect(k.przycisk?.cel.typ).toBe('start');
  });

  it('w dniu turnieju bez terminarza prowadzi do terminarza, nie do startu', () => {
    expect(teraz(dane({ druzyny: osiem({ kapitanId: 'x', liczbaZawodnikow: 7 }), dzis: '2027-02-21' })).klucz).toBe('terminarz');
  });

  it('liga nie ma kroku „dzień turnieju” i mówi „ligę”', () => {
    const d = dane({ ...komplet, turniej: { dataKonca: '2027-05-30' }, dzis: '2027-02-21' });
    expect(krokiOrganizatora(d).some((k) => k.klucz === 'dzien')).toBe(false);
    expect(teraz(d).przycisk?.etykieta).toBe('Rozpocznij ligę');
  });
});

describe('okno z linkami otwiera się samo', () => {
  const o = {
    wejscia: 2, odlozoneDo: null, skladySamodzielnie: false, bezLinku: 8,
    status: 'zapisy' as const, dataStartu: '2027-02-21', dzis: '2026-12-23',
  };
  it('przy drugim i trzecim wejściu, potem już nie', () => {
    expect([1, 2, 3, 4].map((wejscia) => czySamoOtworzycLinki({ ...o, wejscia }))).toEqual([false, true, true, false]);
  });
  it('odłożone wraca dopiero wskazanego dnia, także po trzecim wejściu', () => {
    expect(czySamoOtworzycLinki({ ...o, odlozoneDo: '2026-12-24' })).toBe(false);
    expect(czySamoOtworzycLinki({ ...o, wejscia: 9, odlozoneDo: '2026-12-23' })).toBe(true);
  });
  it('nigdy w dniu turnieju, w trakcie, po wyłączeniu ani przy jednej drużynie', () => {
    expect(czySamoOtworzycLinki({ ...o, dzis: '2027-02-21' })).toBe(false);
    expect(czySamoOtworzycLinki({ ...o, status: 'trwa' })).toBe(false);
    expect(czySamoOtworzycLinki({ ...o, skladySamodzielnie: true })).toBe(false);
    expect(czySamoOtworzycLinki({ ...o, bezLinku: 1 })).toBe(false);
  });
  it('liczą się tylko przyjęte drużyny bez kapitana i bez wysyłki', () => {
    expect(druzynyBezLinku({
      druzyny: [druzyna('a'), druzyna('b'), druzyna('c', { kapitanId: 'x' }), druzyna('d', { status: 'odrzucona' })],
      wyslane: new Set(['b']),
    })).toBe(1);
  });
});
