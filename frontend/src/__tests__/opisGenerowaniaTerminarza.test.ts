import { describe, it, expect } from 'vitest';
import { opisGenerowaniaTerminarza } from '@/lib/turniejEtykiety';

const t = { godzinaStartu: '10:00:00', czasMeczuMin: 12, przerwaMin: 3 };

describe('opisGenerowaniaTerminarza', () => {
  it('liga: liczy mecze każdy z każdym', () => {
    const z = opisGenerowaniaTerminarza({ ...t, format: 'liga' }, { liczbaDruzyn: 6, liczbaGrup: 0, liczbaAren: 1 });
    expect(z[0]).toBe('Bojo ułoży mecze każdy z każdym: 15 meczów dla 6 drużyn.');
    expect(z[1]).toBe('Godziny: od 10:00 na 1 arenie, mecz 12 min, przerwa 3 min. Zmienisz to w Ustawieniach → Ogólne.');
  });

  it('grupy bez podziału: każe najpierw podzielić', () => {
    const z = opisGenerowaniaTerminarza({ ...t, format: 'grupy_puchar' }, { liczbaDruzyn: 10, liczbaGrup: 0, liczbaAren: 2 });
    expect(z[0]).toMatch(/Najpierw podziel drużyny na grupy/);
    expect(z[1]).toMatch(/na 2 arenach/);
  });

  it('grupy → puchar: mówi o drabince po grupach', () => {
    const z = opisGenerowaniaTerminarza({ ...t, format: 'grupy_puchar' }, { liczbaDruzyn: 10, liczbaGrup: 2, liczbaAren: 2 });
    expect(z[0]).toMatch(/w każdej z 2 grup, a po nich drabinkę pucharową/);
  });

  it('zawsze uprzedza, że najpierw jest podgląd, i nie używa długiego myślnika', () => {
    const z = opisGenerowaniaTerminarza({ ...t, format: 'puchar' }, { liczbaDruzyn: 8, liczbaGrup: 0, liczbaAren: 0 });
    expect(z.at(-1)).toMatch(/Najpierw zobaczysz podgląd/);
    expect(z.join(' ')).not.toContain('—');
    expect(z.join(' ')).not.toMatch(/Godziny/);
  });
});
