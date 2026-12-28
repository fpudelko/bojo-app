import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { czyBaraz, etykietaFazyMeczu, KTO_WIDZI_TURNIEJ, nazwaGrupyPelna, opisFormatu, rodzajGrupyFinalowej, tytulGrupy } from '@/lib/turniejEtykiety';
import { nazwaMiejscaWGrupie } from '@/lib/turniejFormat';
import { opisAwansu } from '@/lib/turniejTabela';

describe('baraże: grupy z drugich miejsc', () => {
  const grupy = [
    { nazwa: 'A', finalowa: false },
    { nazwa: 'Baraż 1', finalowa: true },
    { nazwa: 'Baraż 2', finalowa: true },
  ];

  it('mają własną nazwę, nie „Grupa Baraż 1 (półfinałowa)”', () => {
    expect(tytulGrupy(grupy[1], grupy)).toBe('Baraż 1');
    expect(nazwaGrupyPelna('Baraż 1')).toBe('Baraż 1');
    const poId = new Map(grupy.map((g, i) => [String(i), g]));
    expect(etykietaFazyMeczu({ faza: 'grupa', grupaId: '1' }, poId)).toBe('Baraż 1');
    expect(tytulGrupy(grupy[0], grupy)).toBe('Grupa A');
  });

  it('nie robią z prawdziwej grupy finałowej półfinałowej', () => {
    expect(rodzajGrupyFinalowej([...grupy, { nazwa: 'F', finalowa: true }])).toBe('finałowa');
  });

  it('w drabince stoi „Zwycięzca barażu 1”', () => {
    expect(nazwaMiejscaWGrupie('Baraż 1', 1)).toBe('Zwycięzca barażu 1');
    expect(nazwaMiejscaWGrupie('A', 1)).toBe('Zwycięzca A');
    expect(nazwaMiejscaWGrupie('A', 2)).toBe('2. miejsce A');
  });

  it('rozpoznaje tylko nazwę zaczynającą się od słowa „baraż”', () => {
    expect(czyBaraz('baraż')).toBe(true);
    expect(czyBaraz('B')).toBe(false);
    expect(czyBaraz(undefined)).toBe(false);
  });

  it('legenda tabeli mówi, co z drugim miejscem', () => {
    expect(opisAwansu([3, 3], 1, 'puchar', true)).toMatch(/do fazy pucharowej, drugie gra w barażach$/);
    expect(opisAwansu([3, 3], 1)).not.toMatch(/baraż/);
  });
});

it('opis formatu nie obiecuje awansu dwóm drużynom, gdy wychodzi jedna', () => {
  expect(opisFormatu({ format: 'grupy_puchar', awansujeZGrupy: 1 }, 36)).toMatch(/zwycięzca każdej awansuje/);
  expect(opisFormatu({ format: 'grupy_puchar', awansujeZGrupy: 2 }, 16)).toMatch(/dwie najlepsze/);
});

describe('ukryty turniej (235)', () => {
  const sql = readFileSync(join(process.cwd(), '..', 'supabase', 'migrations', '235_turniej_ukryty.sql'), 'utf8');

  it('ma podpis w panelu', () => expect(KTO_WIDZI_TURNIEJ.ukryty).toBe('Tylko admini Bojo'));

  it.each(['druzyny', 'zawodnicy', 'grupy', 'mecze', 'zdarzenia', 'ogloszenia', 'zdjecia'])(
    'tabela turniej_%s oddaje wiersz tylko z widocznego turnieju',
    (t) => expect(sql).toContain(`ON turniej_${t} AS RESTRICTIVE FOR SELECT`),
  );
});
