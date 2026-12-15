import { describe, expect, it } from 'vitest';
import { doCsv, komorkaCsv, nazwaPlikuCsv } from '@/lib/csv';

describe('eksport CSV analityki', () => {
  it('średnik, BOM i polskie przecinki dziesiętne (Excel po polsku)', () => {
    const csv = doCsv(
      [{ naglowek: 'Nazwa', wartosc: (w: { n: string; x: number }) => w.n },
       { naglowek: 'Średnio', wartosc: (w) => w.x }],
      [{ n: 'Puchar', x: 2.5 }],
    );
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toBe('﻿Nazwa;Średnio\r\nPuchar;2,5\r\n');
  });

  it('cudzysłowy przy średniku, cudzysłowie i nowej linii', () => {
    expect(komorkaCsv('A;B')).toBe('"A;B"');
    expect(komorkaCsv('Klub "Orły"')).toBe('"Klub ""Orły"""');
    expect(komorkaCsv('a\nb')).toBe('"a\nb"');
  });

  it('tekst wyglądający jak formuła nie wykona się w arkuszu', () => {
    expect(komorkaCsv('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(komorkaCsv('-Drużyna')).toBe("'-Drużyna");
    expect(komorkaCsv(-3)).toBe('-3');
  });

  it('puste, prawda/fałsz', () => {
    expect(komorkaCsv(null)).toBe('');
    expect(komorkaCsv(undefined)).toBe('');
    expect(komorkaCsv(true)).toBe('tak');
  });

  it('nazwa pliku bez polskich znaków', () => {
    expect(nazwaPlikuCsv('Turnieje: porównanie łącznie', '2026-12-15')).toBe('turnieje-porownanie-lacznie-2026-12-15.csv');
  });
});
