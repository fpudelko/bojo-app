import { describe, it, expect } from 'vitest';
import { opisNadajeSie, opisTurnieju, DLUGOSC_OPISU } from '@/lib/turniejOpis';

const bazowy = {
  sport: 'piłka nożna',
  max_druzyn: 16,
  wpisowe_grosz: 5000,
  data_startu: '2026-09-16',
  godzina_startu: '10:00:00',
  miejsce_nazwa: 'Boisko Orlik Rataje',
  miasto: 'Poznań',
  opis: null as string | null,
};

describe('opisNadajeSie', () => {
  // POWÓD: na produkcji podgląd linku na WhatsAppie pokazywał
  // „[TUR] SPRAWDŹ: plakietka „Na żywo"…", czyli wewnętrzną notatkę z seedu,
  // jako pierwszą rzecz, jaką dwudziestu kapitanów czytało o turnieju.
  it('odrzuca notatki seedowe po znaczniku w nawiasie', () => {
    expect(opisNadajeSie('[TUR] SPRAWDŹ: drabinka po półfinałach')).toBe(false);
    expect(opisNadajeSie('[REG] cokolwiek')).toBe(false);
  });

  it('odrzuca notatkę zaczynającą się od SPRAWDŹ bez znacznika', () => {
    expect(opisNadajeSie('SPRAWDŹ: czy tabela liczy walkower')).toBe(false);
  });

  it('przepuszcza opis pisany przez człowieka', () => {
    expect(opisNadajeSie('Gramy na sztucznej, buty korkotrampki.')).toBe(true);
  });

  it('pusty i biały znak to brak opisu', () => {
    expect(opisNadajeSie('   ')).toBe(false);
    expect(opisNadajeSie(null)).toBe(false);
  });
});

describe('opisTurnieju', () => {
  it('buduje opis z danych, nie z pola tekstowego', () => {
    const o = opisTurnieju(bazowy);
    // Wielką literą i „do 16 drużyn", nie „16 drużyn": sama liczba czytała
    // się jak liczba JUŻ ZAPISANYCH i przeczyła obrazkowi obok, który mówi
    // „4 drużyny z 16" (audyt 4).
    expect(o).toContain('Do 16 drużyn, wpisowe 50 zł od drużyny.');
    expect(o).toContain('Boisko Orlik Rataje');
    expect(o).toContain('10:00');
  });

  it('bez wpisowego mówi to wprost, nie milczy', () => {
    expect(opisTurnieju({ ...bazowy, wpisowe_grosz: 0 })).toContain('bez wpisowego');
  });

  it('odmienia drużyny po polsku, w dopełniaczu po „do"', () => {
    expect(opisTurnieju({ ...bazowy, max_druzyn: 1 })).toContain('Do 1 drużyny');
    expect(opisTurnieju({ ...bazowy, max_druzyn: 4 })).toContain('Do 4 drużyn');
    expect(opisTurnieju({ ...bazowy, max_druzyn: 16 })).toContain('Do 16 drużyn');
  });

  it('brak miejsca mówi o sobie, zamiast milczeć', () => {
    const o = opisTurnieju({ ...bazowy, miejsce_nazwa: null, miasto: null });
    expect(o).toContain('miejsce jeszcze nieustalone');
  });

  it('nie dokleja wolnego tekstu organizatora (przegląd 2026-12-18)', () => {
    // Opis z emoji, enterami i e-mailami dawał 800-1300 znaków w Google.
    const o = opisTurnieju({ ...bazowy, opis: 'Zapraszamy! 📅 Kontakt: jan@example.com\n\nGRAMY' } as typeof bazowy);
    expect(o).not.toContain('Zapraszamy');
    expect(o).not.toContain('@');
  });

  it('pełne zdania: każde zaczyna się wielką literą', () => {
    const o = opisTurnieju({ ...bazowy, wpisowe_grosz: 0 });
    for (const zdanie of o.split('. ')) expect(zdanie.charAt(0)).toBe(zdanie.charAt(0).toUpperCase());
    expect(o).toContain('Do 16 drużyn, bez wpisowego.');
  });

  it('dzień tygodnia, godzina bez zera z przodu, miasto i obiekt', () => {
    const o = opisTurnieju({ ...bazowy, data_startu: '2027-01-06', godzina_startu: '09:00:00', miasto: 'Bezledy', miejsce_nazwa: 'Hala sportowa w Bezledach' });
    expect(o.startsWith('Piłka nożna, środa 6 stycznia o 9:00, Bezledy, Hala sportowa w Bezledach.')).toBe(true);
  });

  it('nie powtarza miasta zawartego w nazwie obiektu', () => {
    const o = opisTurnieju({ ...bazowy, miasto: 'Poznań', miejsce_nazwa: 'Hala MOSiR Poznań' });
    expect(o).toContain(', Hala MOSiR Poznań.');
    expect(o).not.toContain('Poznań, Hala');
  });

  it('mieści się w długości wyniku Google, także przy długiej nazwie obiektu', () => {
    expect(opisTurnieju(bazowy).length).toBeLessThanOrEqual(DLUGOSC_OPISU);
    expect(opisTurnieju(bazowy)).toContain('w Bojo.');
    const dlugi = opisTurnieju({ ...bazowy, miejsce_nazwa: 'Hala sportowa Zespołu Szkół Technicznych imienia Bardzo Długiego Patrona przy ulicy Nowej 60' });
    expect(dlugi).not.toContain('w Bojo.');
    expect(dlugi.endsWith('.')).toBe(true);
  });

  it('nie zostawia wiszącej kropki', () => {
    const o = opisTurnieju({ ...bazowy, miejsce_nazwa: null, miasto: null });
    expect(o).not.toMatch(/\.\s*\.$/);
    expect(o.endsWith('.')).toBe(true);
  });
});

describe('opisTurnieju: liga na kilka tygodni (2026-12-10)', () => {
  it('mówi zakresem dat, bez godziny startu', () => {
    const o = opisTurnieju({
      sport: 'piłka nożna', max_druzyn: 8, wpisowe_grosz: 0, data_startu: '2026-11-16',
      data_konca: '2026-12-28', godzina_startu: '19:00', miejsce_nazwa: 'Hala', miasto: 'Poznań', opis: null,
    });
    expect(o).toContain('od 16 listopada do 28 grudnia');
    expect(o).not.toContain('19:00');
  });
});
