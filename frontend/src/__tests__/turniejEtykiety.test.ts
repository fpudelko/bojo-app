import { describe, it, expect } from 'vitest';
import {
  terminMinal,
  STATUS_TURNIEJU, STATUS_DRUZYNY, FORMAT_LABEL, FORMAT_OPIS, FAZA_LABEL,
  opisFormatu, odmienDruzyny, odmienZawodnikow, stanZapisowTurnieju, liczDruzynyWTurnieju, stanTurnieju,
  etykietaZdobyczy, liczCzekajaceZgloszenia,
} from '@/lib/turniejEtykiety';
import { przyjmujeZgloszenia } from '@/lib/turnieje';
import type { DruzynaStatus, MeczFaza, TurniejFormat, TurniejStatus } from '@/types';

// Sanity: mapy etykiet mają wpis dla KAŻDEJ wartości typu — literówka w kluczu
// (np. `zamnkiete_zapisy`) dałaby `undefined` w UI zamiast błędu kompilacji,
// bo `Record<T, X>` sprawdza tylko, że nie ma BRAKUJĄCYCH kluczy w drugą stronę
// TypeScript i tak by to złapał, ale test dokumentuje intencję i łapie rozjazd,
// gdyby ktoś kiedyś osłabił typ do `Partial<Record<...>>`.
describe('kompletność map etykiet', () => {
  it('STATUS_TURNIEJU pokrywa wszystkie stany', () => {
    const stany: TurniejStatus[] = ['szkic', 'zapisy', 'zamkniete_zapisy', 'trwa', 'zakonczony', 'odwolany'];
    stany.forEach((s) => expect(STATUS_TURNIEJU[s]).toBeDefined());
  });

  it('STATUS_DRUZYNY pokrywa wszystkie stany', () => {
    const stany: DruzynaStatus[] = ['zgloszona', 'przyjeta', 'rezerwa', 'odrzucona', 'wycofana'];
    stany.forEach((s) => expect(STATUS_DRUZYNY[s]).toBeDefined());
  });

  it('FORMAT_LABEL i FORMAT_OPIS pokrywają wszystkie formaty', () => {
    const formaty: TurniejFormat[] = ['grupy_puchar', 'puchar', 'liga'];
    formaty.forEach((f) => {
      expect(FORMAT_LABEL[f]).toBeTruthy();
      expect(FORMAT_OPIS[f]).toBeTruthy();
    });
  });

  it('FAZA_LABEL pokrywa wszystkie fazy meczu', () => {
    const fazy: MeczFaza[] = ['grupa', 'liga', '1/32', '1/16', '1/8', 'cwierc', 'polfinal', 'o_3_miejsce', 'final'];
    fazy.forEach((f) => expect(FAZA_LABEL[f]).toBeTruthy());
  });
});

describe('kolory statusów — zgodność z konwencją AGENTS.md', () => {
  it('„Czeka na przyjęcie" jest niebieskie (wymaga akceptacji uczestnictwa)', () => {
    expect(STATUS_DRUZYNY.zgloszona.ton).toContain('blue');
  });

  it('„Zapisy zamknięte" jest szare, tak jak przy meczu (lib/stanZapisow.ts)', () => {
    expect(STATUS_TURNIEJU.zamkniete_zapisy.ton).toContain('slate');
  });

  it('odwołanie jest czerwone', () => {
    expect(STATUS_TURNIEJU.odwolany.ton).toContain('red');
  });
});

describe('opisFormatu', () => {
  it('liga dokłada liczbę drużyn do opisu', () => {
    const opis = opisFormatu({ format: 'liga' }, 6);
    expect(opis).toContain('6 drużyn');
  });

  it('czasownik idzie za liczbą: „4 drużyny grają”, „6 drużyn gra”', () => {
    expect(opisFormatu({ format: 'liga' }, 4)).toContain('4 drużyny grają między sobą');
    expect(opisFormatu({ format: 'liga' }, 6)).toContain('6 drużyn gra między sobą');
  });

  it('pusta liga nie pisze „0 drużyn gra”', () => {
    const opis = opisFormatu({ format: 'liga' }, 0);
    expect(opis).not.toMatch(/0 drużyn/);
    expect(opis).toBe(FORMAT_OPIS.liga);
  });

  it('grupy_puchar i puchar nie wspominają liczby drużyn (opis stały)', () => {
    expect(opisFormatu({ format: 'grupy_puchar' }, 8)).toBe(FORMAT_OPIS.grupy_puchar);
    expect(opisFormatu({ format: 'puchar' }, 8)).toBe(FORMAT_OPIS.puchar);
  });
});

describe('odmiana — rzeczowniki męskoosobowe liczą się jak "gracz", nie jak n<5', () => {
  it('odmienDruzyny: 1/2-4/5+ i pułapka 12-14', () => {
    expect(odmienDruzyny(1)).toBe('1 drużyna');
    expect(odmienDruzyny(3)).toBe('3 drużyny');
    expect(odmienDruzyny(5)).toBe('5 drużyn');
    expect(odmienDruzyny(13)).toBe('13 drużyn'); // n<5 dałoby błędnie "drużyny"
  });

  it('odmienZawodnikow: 1/2-4/5+ i pułapka 12-14 — ta sama reguła co "gracz"/"członek" w reszcie repo', () => {
    expect(odmienZawodnikow(1)).toBe('1 zawodnik');
    expect(odmienZawodnikow(3)).toBe('3 zawodnicy');
    expect(odmienZawodnikow(5)).toBe('5 zawodników');
    expect(odmienZawodnikow(13)).toBe('13 zawodników'); // n<5 dałoby błędnie "zawodnicy"
  });
});

describe('stanZapisowTurnieju — plakat zapisów', () => {
  const teraz = new Date('2026-10-10T12:00:00Z');

  it('liczy wolne miejsca i zapełnienie', () => {
    const s = stanZapisowTurnieju({ maxDruzyn: 8, zapisyDo: undefined }, 6, teraz);
    expect(s.wolne).toBe(2);
    expect(s.procent).toBe(75);
    expect(s.miejscaLabel).toBe('Zostały 2 miejsca');
  });

  it('odmienia czasownik razem z rzeczownikiem', () => {
    expect(stanZapisowTurnieju({ maxDruzyn: 8, zapisyDo: undefined }, 7, teraz).miejscaLabel)
      .toBe('Zostało 1 miejsce');
    expect(stanZapisowTurnieju({ maxDruzyn: 8, zapisyDo: undefined }, 3, teraz).miejscaLabel)
      .toBe('Zostało 5 miejsc');
    // Pułapka 12-14: reguła `n < 5` dałaby tu błędnie „Zostały 13 miejsca".
    expect(stanZapisowTurnieju({ maxDruzyn: 16, zapisyDo: undefined }, 3, teraz).miejscaLabel)
      .toBe('Zostało 13 miejsc');
  });

  it('komplet mówi „komplet", nie „Zostało 0 miejsc"', () => {
    const s = stanZapisowTurnieju({ maxDruzyn: 8, zapisyDo: undefined }, 8, teraz);
    expect(s.wolne).toBe(0);
    expect(s.procent).toBe(100);
    expect(s.miejscaLabel).toBe('Komplet drużyn');
  });

  it('nie przekracza 100% przy nadkomplecie (drużyny dodane ręcznie ponad limit)', () => {
    expect(stanZapisowTurnieju({ maxDruzyn: 8, zapisyDo: undefined }, 10, teraz).procent).toBe(100);
    expect(stanZapisowTurnieju({ maxDruzyn: 8, zapisyDo: undefined }, 10, teraz).wolne).toBe(0);
  });

  it('pokazuje termin graniczny, a po nim mówi wprost, że zapisy są zamknięte', () => {
    const przed = stanZapisowTurnieju({ maxDruzyn: 8, zapisyDo: '2026-10-12T23:59:59' }, 3, teraz);
    expect(przed.poTerminie).toBe(false);
    expect(przed.terminLabel).toContain('Zapisy do');

    const po = stanZapisowTurnieju({ maxDruzyn: 8, zapisyDo: '2026-10-09T23:59:59' }, 3, teraz);
    expect(po.poTerminie).toBe(true);
    expect(po.terminLabel).toBe('Zapisy zamknięte');
  });

  it('bez terminu nie wymyśla etykiety', () => {
    expect(stanZapisowTurnieju({ maxDruzyn: 8, zapisyDo: undefined }, 3, teraz).terminLabel).toBeUndefined();
  });
});

describe('liczDruzynyWTurnieju — jedna definicja dla trzech ekranów', () => {
  it('liczy WYŁĄCZNIE przyjęte: czekające, odrzucone i wycofane nie zajmują miejsca', () => {
    // Do 2026-09-22 liczyły się także czekające na decyzję. Zmienione po
    // audycie UX: „6 z 8" nie odróżniało turnieju prawie pełnego od takiego,
    // w którym przyjęta jest jedna drużyna, a pięć czeka — w skrajnym
    // przypadku turniej wyglądał na zamknięty, choć organizator nie przyjął
    // jeszcze nikogo.
    expect(liczDruzynyWTurnieju([
      { status: 'przyjeta' }, { status: 'zgloszona' },
      { status: 'odrzucona' }, { status: 'wycofana' },
    ])).toBe(1);
  });

  it('czekające zgłoszenia liczy osobna funkcja, żeby informacja nie zniknęła', () => {
    expect(liczCzekajaceZgloszenia([
      { status: 'zgloszona' }, { status: 'zgloszona' },
      { status: 'przyjeta' }, { status: 'odrzucona' },
    ])).toBe(2);
  });

  it('max_druzyn to limit PRZYJĘTYCH, więc bramka zgłoszeń liczy tak samo', () => {
    // Licznik mówiący „jest miejsce" przy formularzu, który odmawia, byłby
    // gorszy niż jedno i drugie osobno. Ta asercja pilnuje, żeby obie liczby
    // nigdy się nie rozjechały.
    const druzyny = [
      { status: 'przyjeta' as const }, { status: 'zgloszona' as const },
      { status: 'zgloszona' as const },
    ];
    expect(przyjmujeZgloszenia(
      { status: 'zapisy', maxDruzyn: 2, zapisyDo: undefined },
      liczDruzynyWTurnieju(druzyny),
    )).toBe(true);
  });

  it('rezerwa nie zajmuje miejsca w turnieju', () => {
    expect(liczDruzynyWTurnieju([{ status: 'przyjeta' }, { status: 'rezerwa' }])).toBe(1);
  });

  it('pusty turniej to zero, nie błąd', () => {
    expect(liczDruzynyWTurnieju([])).toBe(0);
  });
});

describe('stanTurnieju — zapisy z terminem granicznym', () => {
  const dzisiaj = new Date('2026-10-10T12:00:00Z');

  it('z terminem mówi konkretną datę zamiast samego czasownika', () => {
    const s = stanTurnieju(
      { format: 'grupy_puchar' as const, status: 'zapisy', dataStartu: '2026-10-18', zapisyDo: '2026-10-16T23:59:59' }, [], dzisiaj,
    );
    expect(s.label).toContain('Zapisy do');
    expect(s.label).not.toBe('Trwają zapisy');
  });

  it('bez terminu zostaje przy dotychczasowym zdaniu', () => {
    const s = stanTurnieju({ format: 'grupy_puchar' as const, status: 'zapisy', dataStartu: '2026-10-18', zapisyDo: undefined }, [], dzisiaj);
    expect(s.label).toBe('Trwają zapisy');
  });

  it('pełna lista to „Komplet”, nie „Trwają zapisy” obok „10/10” (właściciel, 2026-12-25)', () => {
    const t = { format: 'grupy_puchar' as const, status: 'zapisy' as const, dataStartu: '2026-10-18', maxDruzyn: 10 };
    expect(stanTurnieju({ ...t, liczbaDruzyn: 10 }, [], dzisiaj).label).toBe('Komplet');
    expect(stanTurnieju({ ...t, liczbaDruzyn: 10, zapisyDo: '2026-10-16T23:59:59' }, [], dzisiaj).label).toBe('Komplet');
    expect(stanTurnieju({ ...t, liczbaDruzyn: 9 }, [], dzisiaj).label).toBe('Trwają zapisy');
    expect(stanTurnieju({ ...t, status: 'trwa', liczbaDruzyn: 10 }, [], dzisiaj).label).not.toBe('Komplet');
    expect(stanZapisowTurnieju({ maxDruzyn: 10, zapisyDo: '2026-10-16T23:59:59' }, 10, dzisiaj).terminLabel).toBeUndefined();
  });

  it('komplet wygrywa z zamkniętymi zapisami, zamknięte z wolnymi miejscami zostają zamknięte (2026-12-25)', () => {
    const t = { format: 'grupy_puchar' as const, status: 'zamkniete_zapisy' as const, dataStartu: '2026-10-18', maxDruzyn: 24 };
    const pelny = stanTurnieju({ ...t, liczbaDruzyn: 24 }, [], dzisiaj);
    expect(pelny.label).toBe('Komplet');
    expect(pelny.ton).toContain('blue');
    expect(stanTurnieju({ ...t, liczbaDruzyn: 23 }, [], dzisiaj).label).toBe('Zapisy zamknięte');
    expect(stanTurnieju(t, [], dzisiaj).label).toBe('Zapisy zamknięte');
    // Closed by the deadline, not by hand: the same.
    const poTerminie = { ...t, status: 'zapisy' as const, zapisyDo: '2026-10-09T23:59:59' };
    expect(stanTurnieju({ ...poTerminie, liczbaDruzyn: 24 }, [], dzisiaj).label).toBe('Komplet');
    const z = stanZapisowTurnieju(poTerminie, 24, dzisiaj);
    expect([z.miejscaLabel, z.terminLabel]).toEqual(['Komplet drużyn', undefined]);
  });

  it('termin, który już minął, nie udaje otwartych zapisów (ani z datą, ani bez)', () => {
    const s = stanTurnieju(
      { format: 'grupy_puchar' as const, status: 'zapisy', dataStartu: '2026-10-18', zapisyDo: '2026-10-09T23:59:59' }, [], dzisiaj,
    );
    // Do 2026-11-11 oczekiwaniem było „Trwają zapisy"; audyty 6 i 7 pokazały,
    // że obok „Zapisy zamknięte" na plakacie to sprzeczność. Formularz i tak
    // odmawia zgłoszenia po terminie (`przyjmujeZgloszenia()`).
    expect(s.label).toBe('Zapisy zamknięte');
  });
});

// W koszykówce nie ma goli. Nagłówek „Najwięcej goli" nad tabelą koszykarskiej
// ligi jest tym rodzajem szczegółu, po którym ludzie zakładają, że aplikacja
// jest do piłki i tylko udaje inne sporty (audyt UX).
describe('etykietaZdobyczy', () => {
  it('piłka nożna liczy gole', () => {
    const e = etykietaZdobyczy('piłka nożna');
    expect(e.naglowek).toBe('Najwięcej goli');
    expect(e.kolumna).toBe('Gole');
  });

  it('koszykówka liczy punkty, nie gole', () => {
    const e = etykietaZdobyczy('koszykówka');
    expect(e.naglowek).toBe('Najwięcej punktów');
    expect(e.kolumna).toBe('Punkty');
    expect(e.puste).not.toContain('strzelił');
  });

  it('obie siatkówki liczą punkty — plażowa łapie się przez prefiks', () => {
    for (const sport of ['siatkówka', 'siatkówka plażowa']) {
      expect(etykietaZdobyczy(sport).kolumna).toBe('Punkty');
    }
  });

  it('nieznany sport nie wywraca się, tylko zostaje przy golach', () => {
    expect(etykietaZdobyczy('').naglowek).toBe('Najwięcej goli');
  });
});

// Audyt 6 i 7 (2026-11-11, turniej w Luboniu): po terminie zapisów strona
// mówiła naraz „Trwają zapisy", „Zostało 1 miejsce" i „Zapisy zamknięte".
describe('zapisy po terminie granicznym', () => {
  const teraz = new Date('2026-11-11T18:00:00Z');
  const t = {
    status: 'zapisy' as const, dataStartu: '2026-11-28', zapisyDo: '2026-11-10T23:59:59',
    format: 'puchar' as const, maxDruzyn: 15,
  };

  it('status turnieju to „Zapisy zamknięte" w szarym, nie „Trwają zapisy"', () => {
    const s = stanTurnieju(t, [], teraz);
    expect(s.label).toBe('Zapisy zamknięte');
    expect(s.ton).toContain('slate');
  });

  it('plakat nie zachęca do zgłoszenia wolnym miejscem', () => {
    const z = stanZapisowTurnieju(t, 14, teraz);
    expect(z.miejscaLabel).toBe('14 drużyn z 15');
    expect(z.terminLabel).toBe('Zapisy zamknięte');
  });

  it('przed terminem bez zmian', () => {
    const przed = new Date('2026-11-09T12:00:00Z');
    expect(stanTurnieju(t, [], przed).label).toMatch(/^Zapisy do /);
    expect(stanZapisowTurnieju(t, 14, przed).miejscaLabel).toBe('Zostało 1 miejsce');
  });
});

describe('termin minął (przegląd właściciela 2026-12-05)', () => {
  const t = { status: 'zapisy' as const, dataStartu: '2026-09-27', zapisyDo: undefined, format: 'liga' as const, maxDruzyn: 8 };
  const dzis = new Date('2026-12-05T12:00:00Z');

  it('turniej w zapisach po dniu startu: „Termin minął”, nie „Trwają zapisy”', () => {
    expect(terminMinal(t, dzis)).toBe(true);
    expect(stanTurnieju(t, [], dzis).label).toBe('Termin minął');
  });

  it('nie przyjmuje zgłoszeń, choć kolumna mówi „zapisy”', () => {
    expect(przyjmujeZgloszenia(t, 2, dzis)).toBe(false);
  });

  it('w dniu startu zapisy dalej trwają (dzień liczony w Polsce)', () => {
    const tegoDnia = { ...t, dataStartu: '2026-12-05' };
    expect(terminMinal(tegoDnia, new Date('2026-12-05T22:30:00Z'))).toBe(false);
    expect(stanTurnieju(tegoDnia, [], dzis).label).not.toBe('Termin minął');
  });

  it('po północy w Polsce, a jeszcze przed północą UTC: już po terminie', () => {
    expect(terminMinal({ ...t, dataStartu: '2026-12-05' }, new Date('2026-12-05T23:30:00Z'))).toBe(true);
  });

  it('rozegrany mecz znaczy, że turniej się odbył: stan z terminarza, nie „Termin minął”', () => {
    const mecze = [{ status: 'zakonczony', faza: 'grupa' as const }];
    expect(stanTurnieju(t, mecze, dzis).label).not.toBe('Termin minął');
  });
});
