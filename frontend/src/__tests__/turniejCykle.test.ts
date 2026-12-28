import { describe, it, expect } from 'vitest';
import { toTurniej } from '@/lib/turnieje';
import { bladDanychCyklu, dniCyklu, stanCyklu, stanKategorii, zakresCyklu, zwinCykle } from '@/lib/turniejCykle';
import type { TurniejCykl } from '@/types';

const TERAZ = new Date('2027-01-10T12:00:00Z');
const t = (id: string, zmiany: Record<string, unknown> = {}) => toTurniej({
  id, nazwa: id, sport: 'piłka nożna', format: 'grupy_puchar', status: 'zapisy', max_druzyn: 2,
  data_startu: '2027-02-20', godzina_startu: '08:00:00', turniej_druzyny: [], ...zmiany,
});
const cykl: TurniejCykl = { id: 'c', slug: 'cup', organizatorId: 'o', nazwa: 'Cup' };

describe('zwinCykle', () => {
  it('kategorie jednej imprezy to jedna pozycja w miejscu pierwszej z nich', () => {
    const lista = [t('x'), t('a', { cykl_id: 'c' }), t('y'), t('b', { cykl_id: 'c' })];
    const w = zwinCykle(lista, [cykl]);
    expect(w.map((p) => (p.typ === 'cykl' ? `cykl:${p.turnieje.map((z) => z.id)}` : p.turniej.id))).toEqual(['x', 'cykl:a,b', 'y']);
  });
  it('nieznany cykl i jedyna kategoria zostają zwykłymi kartami', () => {
    const lista = [t('a', { cykl_id: 'c' }), t('b', { cykl_id: 'inny' }), t('d', { cykl_id: 'inny' })];
    expect(zwinCykle(lista, [cykl]).every((p) => p.typ === 'turniej')).toBe(true);
  });
});

describe('strona cyklu', () => {
  it('dni i godziny rosnąco', () => {
    const w = dniCyklu([t('c', { data_startu: '2027-02-21' }), t('b', { godzina_startu: '14:00:00' }), t('a')]);
    expect(w.map((d) => [d.data, d.turnieje.map((x) => x.id)])).toEqual([['2027-02-20', ['a', 'b']], ['2027-02-21', ['c']]]);
  });
  it('komplet w jednej kategorii zamyka tylko ją, a czekające zgłoszenia nie zajmują miejsc', () => {
    const pelna = t('a', { turniej_druzyny: [{ status: 'przyjeta' }, { status: 'przyjeta' }] });
    const czeka = t('b', { turniej_druzyny: [{ status: 'zgloszona' }, { status: 'zgloszona' }] });
    expect(stanKategorii(pelna, TERAZ)).toEqual({ opis: 'Komplet drużyn', przyjmuje: false });
    expect(stanKategorii(czeka, TERAZ)).toEqual({ opis: 'Zostały 2 miejsca', przyjmuje: true });
    expect(stanKategorii(t('d', { status: 'odwolany' }), TERAZ).przyjmuje).toBe(false);
  });
  it('stan imprezy: gra wygrywa z zapisami, koniec dopiero gdy skończą się wszystkie', () => {
    const koniec = t('k', { status: 'zakonczony' });
    expect(stanCyklu([t('a'), t('b', { status: 'trwa' })], TERAZ)).toBe('Trwa');
    expect(stanCyklu([koniec, t('a')], TERAZ)).toBe('Trwają zapisy');
    expect(stanCyklu([koniec, t('a', { status: 'zamkniete_zapisy' })], TERAZ)).toBe('Zapisy zamknięte');
    const pelna = { turniej_druzyny: [{ status: 'przyjeta' }, { status: 'przyjeta' }] };
    expect(stanCyklu([koniec, t('a', { ...pelna, status: 'zamkniete_zapisy' }), t('b', pelna)], TERAZ)).toBe('Komplet');
    expect(stanCyklu([t('a', pelna), t('b', { status: 'zamkniete_zapisy' })], TERAZ)).toBe('Zapisy zamknięte');
    expect(stanCyklu([koniec, t('o', { status: 'odwolany' })], TERAZ)).toBe('Zakończony');
  });
  it('zakres dat', () => {
    expect(zakresCyklu([t('a'), t('b', { data_startu: '2027-02-28' })])).toBe('20-28 lutego');
    expect(zakresCyklu([t('a'), t('b', { data_startu: '2027-03-01' })])).toBe('20 lutego - 1 marca');
    expect(zakresCyklu([t('a')])).toBe('20 lutego');
  });
});

describe('edycja danych cyklu', () => {
  const dane = { nazwa: 'Tur Cup', opis: '', miejsceNazwa: '', miejsceAdres: '', miasto: '', telefonZgloszen: '' };
  it('puste pola poza nazwą są w porządku', () => {
    expect(bladDanychCyklu(dane)).toBeNull();
    expect(bladDanychCyklu({ ...dane, nazwa: '  ab ' })).toMatch(/Nazwa/);
    expect(bladDanychCyklu({ ...dane, nazwa: 'a'.repeat(81) })).toMatch(/Nazwa/);
  });
  it('telefon: pełny numer w dowolnym zapisie', () => {
    for (const ok of ['600 100 200', '+48 600-100-200', '(22) 600 10 20']) expect(bladDanychCyklu({ ...dane, telefonZgloszen: ok })).toBeNull();
    for (const zly of ['600 100', 'zadzwoń 600100200']) expect(bladDanychCyklu({ ...dane, telefonZgloszen: zly })).toMatch(/telefon/);
  });
});
