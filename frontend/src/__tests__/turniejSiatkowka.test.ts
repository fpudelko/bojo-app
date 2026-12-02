// Siatkówka w turnieju (migracja 200): zasady setów, małe punkty w tabeli
// i terminarz bez meczów pod rząd. Scenariusz z życia: III Mikołajkowy Turniej
// MIX w Lipnicy Wielkiej (19.12.2026), 10 drużyn, każdy z każdym, „2 sety do 15”,
// grane zawsze oba, jedno boisko.
import { describe, expect, it } from 'vitest';
import { malePunkty, miejscaWTabeli, obliczTabele, posortujTabele } from '@/lib/turniejTabela';
import { meczRozstrzygnietySetami, opisZasadSetow, rozdzielSety, wynikZSetow } from '@/lib/turniejWynik';
import { meczeKazdyZKazdym, ulozHarmonogram } from '@/lib/turniejFormat';
import type { TurniejMecz } from '@/types';

const OPCJE = { punktyZaWygrana: 2, punktyZaRemis: 1 };
const LIPNICA = { liczbaSetow: 2, wszystkieSety: true, setDoPunktow: 15 };

type MeczTabeli = Pick<TurniejMecz, 'status' | 'druzynaAId' | 'druzynaBId' | 'wynikA' | 'wynikB' | 'zwyciezcaId' | 'sety'>;
const mecz = (a: string, b: string, sety: { a: number; b: number }[]): MeczTabeli => {
  const { wynikA, wynikB } = wynikZSetow(sety);
  return {
    status: 'zakonczony', druzynaAId: a, druzynaBId: b, wynikA, wynikB, sety,
    zwyciezcaId: wynikA > wynikB ? a : wynikB > wynikA ? b : undefined,
  };
};

describe('małe punkty w tabeli', () => {
  it('sumuje punkty w setach', () => {
    expect(malePunkty([{ a: 15, b: 12 }, { a: 14, b: 16 }])).toEqual({ a: 29, b: 28 });
    expect(malePunkty(undefined)).toEqual({ a: 0, b: 0 });
  });

  it('przy równych punktach i setach rozstrzygają małe punkty, nie alfabet', () => {
    // Alfa i Beta: po jednym remisie 1:1, sety 1:1. Beta ma lepsze małe punkty.
    const druzyny = [{ id: 'a', nazwa: 'Alfa' }, { id: 'b', nazwa: 'Beta' }, { id: 'c', nazwa: 'Gamma' }, { id: 'd', nazwa: 'Delta' }];
    const tabela = posortujTabele(obliczTabele([
      mecz('a', 'c', [{ a: 15, b: 13 }, { a: 13, b: 15 }]),
      mecz('b', 'd', [{ a: 15, b: 5 }, { a: 10, b: 15 }]),
    ], druzyny, OPCJE));
    expect(tabela.slice(0, 2).map((w) => w.druzynaId)).toEqual(['b', 'a']);
    const beta = tabela.find((w) => w.druzynaId === 'b')!;
    expect(beta).toMatchObject({ punkty: 1, bramkiZdobyte: 1, bramkiStracone: 1, malePunktyZdobyte: 25, malePunktyStracone: 20 });
    // Różne małe punkty: różne miejsca, nie ex aequo.
    expect(miejscaWTabeli(tabela).slice(0, 2)).toEqual([1, 2]);
  });

  it('w sportach bez setów kolejność bez zmian (małe punkty zero)', () => {
    const druzyny = [{ id: 'a', nazwa: 'Alfa' }, { id: 'b', nazwa: 'Beta' }];
    const tabela = posortujTabele(obliczTabele([
      { status: 'zakonczony', druzynaAId: 'a', druzynaBId: 'b', wynikA: 1, wynikB: 1, zwyciezcaId: undefined },
    ], druzyny, OPCJE));
    expect(tabela.map((w) => w.druzynaId)).toEqual(['a', 'b']);
    expect(miejscaWTabeli(tabela)).toEqual([1, 1]);
  });
});

describe('zasady setów', () => {
  it('„zawsze 2 sety”: po jednym secie mecz trwa, po dwóch koniec (także 1:1)', () => {
    expect(meczRozstrzygnietySetami([{ a: 15, b: 10 }], LIPNICA)).toBe(false);
    expect(meczRozstrzygnietySetami([{ a: 15, b: 10 }, { a: 10, b: 15 }], LIPNICA)).toBe(true);
  });

  it('do 2 wygranych z 3: koniec po 2:0, przy 1:1 gra się trzeci', () => {
    const z = { liczbaSetow: 3, wszystkieSety: false };
    expect(meczRozstrzygnietySetami([{ a: 25, b: 20 }, { a: 25, b: 18 }], z)).toBe(true);
    expect(meczRozstrzygnietySetami([{ a: 25, b: 20 }, { a: 18, b: 25 }], z)).toBe(false);
    expect(meczRozstrzygnietySetami([{ a: 25, b: 20 }, { a: 18, b: 25 }, { a: 15, b: 13 }], z)).toBe(true);
  });

  it('opis zasad bez długiego myślnika', () => {
    expect(opisZasadSetow(LIPNICA)).toBe('2 sety do 15, grane oba');
    expect(opisZasadSetow({ liczbaSetow: 3, wszystkieSety: false, setDoPunktow: 25 })).toBe('do 2 wygranych setów, set do 25');
    expect(opisZasadSetow({ liczbaSetow: 1, wszystkieSety: false, setDoPunktow: 21 })).toBe('1 set do 21');
  });

  it('szybki wpis: wynik meczu z setów, puste sety odpadają, remis w secie to błąd', () => {
    expect(wynikZSetow([{ a: 15, b: 12 }, { a: 14, b: 16 }])).toMatchObject({ wynikA: 1, wynikB: 1, blad: undefined });
    expect(wynikZSetow([{ a: 15, b: 12 }, { a: 0, b: 0 }]).sety).toHaveLength(1);
    expect(wynikZSetow([{ a: 0, b: 0 }]).blad).toBeDefined();
    expect(wynikZSetow([{ a: 15, b: 15 }]).blad).toBeDefined();
  });
});

describe('set w toku', () => {
  it('oddziela set w toku od zakończonych (odświeżenie nie zamyka seta)', () => {
    const { zakonczone, biezacy } = rozdzielSety([{ a: 15, b: 12 }, { a: 7, b: 3, trwa: true }]);
    expect(zakonczone).toEqual([{ a: 15, b: 12 }]);
    expect(biezacy).toEqual({ a: 7, b: 3 });
    expect(rozdzielSety(undefined)).toEqual({ zakonczone: [], biezacy: null });
  });

  it('set w toku nie wchodzi do małych punktów', () => {
    expect(malePunkty([{ a: 15, b: 12 }, { a: 7, b: 3, trwa: true }])).toEqual({ a: 15, b: 12 });
  });
});

describe('terminarz bez meczów pod rząd', () => {
  const druzyny = Array.from({ length: 10 }, (_, i) => `d${i + 1}`);
  let n = 0;
  const mecze = meczeKazdyZKazdym(druzyny, { startNumer: 1, noweId: () => `m${n++}` });

  const podRzad = (lista: ReturnType<typeof ulozHarmonogram>) => {
    const poGodzinie = [...lista].sort((a, b) => (a.zaplanowanyAt! < b.zaplanowanyAt! ? -1 : 1));
    const fale = new Map<string, Set<string>>();
    for (const m of poGodzinie) {
      const s = fale.get(m.zaplanowanyAt!) ?? new Set<string>();
      s.add(m.druzynaAId!); s.add(m.druzynaBId!);
      fale.set(m.zaplanowanyAt!, s);
    }
    const kolejne = Array.from(fale.values());
    let ile = 0;
    for (let i = 1; i < kolejne.length; i++) {
      kolejne[i].forEach((d) => { if (kolejne[i - 1].has(d)) ile++; });
    }
    return ile;
  };

  it('10 drużyn, jedno boisko: 45 meczów, nikt nie gra dwóch pod rząd', () => {
    const plan = ulozHarmonogram(mecze, { arenyId: ['B1'], startAt: '2026-12-19T08:00:00.000Z', czasMeczuMin: 10, przerwaMin: 2 });
    expect(plan).toHaveLength(45);
    expect(podRzad(plan)).toBe(0);
  });

  it('numery meczów idą po kolei z godzinami', () => {
    const plan = ulozHarmonogram(mecze, { arenyId: ['B1'], startAt: '2026-12-19T08:00:00.000Z', czasMeczuMin: 10, przerwaMin: 2 });
    const poNumerze = [...plan].sort((a, b) => a.numer - b.numer).map((m) => m.zaplanowanyAt);
    expect(poNumerze).toEqual([...poNumerze].sort());
    expect(new Set(plan.map((m) => m.numer)).size).toBe(45);
  });

  it('dwa boiska: nikt nie gra w dwóch falach z rzędu', () => {
    const plan = ulozHarmonogram(mecze, { arenyId: ['B1', 'B2'], startAt: '2026-12-19T08:00:00.000Z', czasMeczuMin: 15, przerwaMin: 3 });
    expect(podRzad(plan)).toBe(0);
  });
});
