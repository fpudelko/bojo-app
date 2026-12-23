import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import ZasadyGry, { DOMYSLNE_ZASADY } from '@/components/turnieje/ZasadyGry';
import { czasGryMeczu, czyFazaPucharowa } from '@/lib/zegarMeczu';
import { ulozHarmonogram, szacunekCzasu, type NowyMecz } from '@/lib/turniejFormat';
import { opisCzasuMeczu, opisGenerowaniaTerminarza, przerwaPrzedMeczem, meczeNachodzaceNaPrzerwe } from '@/lib/turniejEtykiety';
import { szacunekZParametrow } from '@/lib/turniejKreator';

// Osobny czas meczu w fazie pucharowej (migracja 221). Suchy Las 9.01.2027:
// grupy po 11 min, puchar po 12 min. Do tej pory dało się to zapisać tylko
// na meczu, skryptem; panel miał jedno pole i generator dawał wszystkim ten
// sam slot.

afterEach(cleanup);

const turniej = { czasMeczuMin: 11, czasMeczuPucharMin: 12 };

describe('czasGryMeczu z czasem pucharu', () => {
  it('mecz grupowy gra czasem grup', () => {
    expect(czasGryMeczu({ faza: 'grupa' }, turniej)).toBe(11);
  });
  it('mecz drabinki gra czasem pucharu', () => {
    for (const faza of ['cwierc', 'polfinal', 'o_3_miejsce', 'final'] as const) {
      expect(czasGryMeczu({ faza }, turniej)).toBe(12);
    }
  });
  it('własny czas meczu (201) wygrywa z czasem pucharu', () => {
    expect(czasGryMeczu({ faza: 'final', czasGryMin: 20 }, turniej)).toBe(20);
  });
  it('bez ustawienia puchar gra jak grupy', () => {
    expect(czasGryMeczu({ faza: 'final' }, { czasMeczuMin: 11 })).toBe(11);
  });
  it('liga i grupa (także finałowa) to nie puchar', () => {
    expect(czyFazaPucharowa('liga')).toBe(false);
    expect(czyFazaPucharowa('grupa')).toBe(false);
    expect(czyFazaPucharowa(undefined)).toBe(false);
  });
});

const grupowy = (numer: number, kolejka: number): NowyMecz =>
  ({ id: `g${numer}`, numer, faza: 'grupa', kolejka, druzynaAId: `a${numer}`, druzynaBId: `b${numer}` });
const pucharowy = (numer: number, kolejka: number, faza: NowyMecz['faza'] = 'cwierc'): NowyMecz =>
  ({ id: `p${numer}`, numer, faza, kolejka });

describe('ulozHarmonogram z czasem pucharu', () => {
  const start = '2027-01-09T06:30:00.000Z';
  const mecze = [grupowy(1, 1), grupowy(2, 2), pucharowy(3, 3), pucharowy(4, 3), pucharowy(5, 4, 'final')];

  it('grupy idą co (11 + 1) min, drabinka co (12 + 1) min', () => {
    const wynik = ulozHarmonogram(mecze, { arenyId: ['A'], startAt: start, czasMeczuMin: 11, czasMeczuPucharMin: 12, przerwaMin: 1 });
    expect(wynik.map((m) => m.zaplanowanyAt)).toEqual([
      '2027-01-09T06:30:00.000Z',
      '2027-01-09T06:42:00.000Z',
      '2027-01-09T06:54:00.000Z', // pierwszy ćwierćfinał zaraz po ostatnim meczu grupy
      '2027-01-09T07:07:00.000Z',
      '2027-01-09T07:20:00.000Z',
    ]);
  });

  it('bez czasu pucharu wszystko co (11 + 1) min, jak dotąd', () => {
    const wynik = ulozHarmonogram(mecze, { arenyId: ['A'], startAt: start, czasMeczuMin: 11, przerwaMin: 1 });
    expect(wynik[4].zaplanowanyAt).toBe('2027-01-09T07:18:00.000Z');
  });

  it('szacunek czasu liczy dłuższy slot drabinki', () => {
    const s = szacunekCzasu(mecze, { liczbaAren: 1, czasMeczuMin: 11, czasMeczuPucharMin: 12, przerwaMin: 1 });
    expect(s.czasCalkowityMin).toBe(2 * 12 + 3 * 13);
  });

  it('szacunek nie miesza grupy i drabinki o tym samym numerze kolejki (kreator)', () => {
    const s = szacunekCzasu([grupowy(1, 1), pucharowy(2, 1, 'final')], { liczbaAren: 2, czasMeczuMin: 10, czasMeczuPucharMin: 20, przerwaMin: 0 });
    expect(s.czasCalkowityMin).toBe(30);
  });

  it('kreator: dłuższy puchar przesuwa szacowany koniec', () => {
    const p = { format: 'grupy_puchar' as const, liczbaDruzyn: 8, liczbaAren: 1, czasMeczuMin: 10, przerwaMin: 0, liczbaGrup: 2, awansujeZGrupy: 2 };
    const bez = szacunekZParametrow(p).czasCalkowityMin;
    const z = szacunekZParametrow({ ...p, czasMeczuPucharMin: 15 }).czasCalkowityMin;
    // Półfinały i finał dostają po 5 min więcej.
    expect(z).toBeGreaterThan(bez);
  });
});

describe('terminarz i przerwy z czasem pucharu', () => {
  it('po ćwierćfinale 12 min co 15 min nie ma wyliczonej przerwy', () => {
    const poprzedni = { zaplanowanyAt: '2027-01-09T18:30:00Z', faza: 'cwierc' as const };
    const mecz = { zaplanowanyAt: '2027-01-09T18:45:00Z' };
    expect(przerwaPrzedMeczem(poprzedni, mecz, { czasMeczuMin: 11, czasMeczuPucharMin: 12, przerwaMin: 1 })).toBeNull();
  });

  it('przerwa nachodzi na finał według czasu pucharu, nie grup', () => {
    const finał = { id: 'f', status: 'zaplanowany' as const, zaplanowanyAt: '2027-01-09T20:00:00Z', faza: 'final' as const };
    // Przerwa 20:11–20:20: finał 11-minutowy by się skończył, 12-minutowy nie.
    expect(meczeNachodzaceNaPrzerwe([finał], '2027-01-09T20:11:00Z', '2027-01-09T20:20:00Z', turniej)).toHaveLength(1);
    expect(meczeNachodzaceNaPrzerwe([finał], '2027-01-09T20:11:00Z', '2027-01-09T20:20:00Z', 11)).toHaveLength(0);
  });
});

describe('opis czasu meczu', () => {
  it('jedno zdanie, gdy puchar gra jak grupy', () => {
    expect(opisCzasuMeczu({ czasMeczuMin: 11, format: 'grupy_puchar' })).toBe('mecz 11 min');
    expect(opisCzasuMeczu({ czasMeczuMin: 11, czasMeczuPucharMin: 11, format: 'grupy_puchar' })).toBe('mecz 11 min');
  });
  it('obie fazy, gdy się różnią', () => {
    expect(opisCzasuMeczu({ ...turniej, format: 'grupy_puchar' })).toBe('mecz w grupach 11 min, w pucharze 12 min');
  });
  it('w samym pucharze i lidze ustawienie nie ma znaczenia', () => {
    expect(opisCzasuMeczu({ ...turniej, format: 'puchar' })).toBe('mecz 11 min');
  });
  it('opis generowania terminarza mówi o obu czasach', () => {
    const zdania = opisGenerowaniaTerminarza(
      { format: 'grupy_puchar', godzinaStartu: '07:30', przerwaMin: 1, ...turniej },
      { liczbaDruzyn: 24, liczbaGrup: 4, liczbaAren: 1 },
    );
    expect(zdania.join(' ')).toContain('mecz w grupach 11 min, w pucharze 12 min, przerwa 1 min');
  });
});

describe('ZasadyGry: czas pucharu w ustawieniach', () => {
  it('„grupy + puchar” ma osobne pola dla grup i pucharu', () => {
    render(<ZasadyGry liczbaDruzyn={8} format="grupy_puchar" wartosci={DOMYSLNE_ZASADY} onChange={() => {}} />);
    expect(screen.getByLabelText('Czas meczu w grupach')).toBeTruthy();
    const puchar = screen.getByLabelText('Czas meczu w pucharze') as HTMLInputElement;
    // Bez własnej wartości pole pokazuje czas grup.
    expect(puchar.value).toBe(String(DOMYSLNE_ZASADY.czasMeczuMin));
  });

  it('inne formaty mają jedno pole „Czas meczu”', () => {
    for (const format of ['liga', 'puchar', 'grupy_finalowa'] as const) {
      render(<ZasadyGry liczbaDruzyn={8} format={format} wartosci={DOMYSLNE_ZASADY} onChange={() => {}} />);
      expect(screen.getByLabelText('Czas meczu')).toBeTruthy();
      expect(screen.queryByLabelText('Czas meczu w pucharze')).toBeNull();
      cleanup();
    }
  });

  it('wpisany czas pucharu idzie do zapisu, przycięty do granic', () => {
    const onChange = vi.fn();
    const onZatwierdz = vi.fn();
    const { rerender } = render(
      <ZasadyGry liczbaDruzyn={8} format="grupy_puchar" wartosci={DOMYSLNE_ZASADY} onChange={onChange} onZatwierdz={onZatwierdz} />,
    );
    fireEvent.change(screen.getByLabelText('Czas meczu w pucharze'), { target: { value: '200' } });
    expect(onChange).toHaveBeenLastCalledWith({ czasMeczuPucharMin: 200 });
    rerender(
      <ZasadyGry liczbaDruzyn={8} format="grupy_puchar" wartosci={{ ...DOMYSLNE_ZASADY, czasMeczuPucharMin: 200 }} onChange={onChange} onZatwierdz={onZatwierdz} />,
    );
    fireEvent.blur(screen.getByLabelText('Czas meczu w pucharze'));
    expect(onZatwierdz).toHaveBeenLastCalledWith({ czasMeczuPucharMin: 120 });
  });
});
