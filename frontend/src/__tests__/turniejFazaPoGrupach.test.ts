// Faza po grupach (migracja 175): grupa finałowa i drabinka z miejsc w grupach.
// Wzór: turniej „Gramy dla Marysi" (Luboń, 28.11.2026) — trzy grupy po pięć
// drużyn, zwycięzcy grup grają każdy z każdym w grupie finałowej F.
import { describe, expect, it } from 'vitest';
import {
  drabinkaZGrup, grupaFinalowaZGrup, meczeKazdyZKazdym, nazwaMiejscaWGrupie,
} from '@/lib/turniejFormat';
import { kolejkaDnia, znacznikFazy, etykietaFazyMeczu, czyMeczFazyKoncowej, naglowekFazyKoncowej, rodzajGrupyFinalowej, miejscaGrupy, nazwaGrupyPelna, tytulGrupy, porownajTermin, przerwaPrzedMeczem, terminarzZPrzerwami, meczPrzed, zawezDoMeczow } from '@/lib/turniejEtykiety';
import { opisAwansu } from '@/lib/turniejTabela';
import { tabelaPodiumGrupFinalowych } from '@/lib/turniejPodium';
import type { WierszTabeli } from '@/types';

const licznik = () => { let n = 0; return () => `m${++n}`; };
const GRUPY = [{ id: 'gA', nazwa: 'A' }, { id: 'gB', nazwa: 'B' }, { id: 'gC', nazwa: 'C' }];

describe('grupaFinalowaZGrup', () => {
  it('Luboń: 3 grupy po 5 + finałowa z trzech zwycięzców = 33 mecze', () => {
    const noweId = licznik();
    let numer = 1;
    const grupowe = GRUPY.flatMap((g) => {
      const druzyny = [1, 2, 3, 4, 5].map((i) => `${g.id}-d${i}`);
      const czesc = meczeKazdyZKazdym(druzyny, { startNumer: numer, grupaId: g.id, noweId });
      numer += czesc.length;
      return czesc;
    });
    expect(grupowe).toHaveLength(30);
    const finalowe = grupaFinalowaZGrup(GRUPY, 'gF', {
      startNumer: numer, startKolejka: 6, awansuje: 1, noweId,
    });
    expect(finalowe).toHaveLength(3);
    expect(grupowe.length + finalowe.length).toBe(33);
    for (const m of finalowe) {
      expect(m.grupaId).toBe('gF');
      expect(m.faza).toBe('grupa');
      expect(m.druzynaAId).toBeUndefined();
      expect(m.druzynaBId).toBeUndefined();
      expect(m.zrodloAMiejsce).toBe(1);
      expect(m.zrodloBMiejsce).toBe(1);
      expect(m.kolejka).toBeGreaterThanOrEqual(6);
    }
    // Każda para zwycięzców gra dokładnie raz.
    const pary = finalowe.map((m) => [m.zrodloAGrupaId, m.zrodloBGrupaId].sort().join('-')).sort();
    expect(pary).toEqual(['gA-gB', 'gA-gC', 'gB-gC']);
    expect(finalowe.map((m) => m.numer)).toEqual([31, 32, 33]);
  });
});

describe('drabinkaZGrup', () => {
  it('2 grupy × 2: półfinały na krzyż, bez rewanżu z grupy', () => {
    const mecze = drabinkaZGrup(GRUPY.slice(0, 2), {
      startNumer: 13, startKolejka: 4, awansuje: 2, noweId: licznik(),
    });
    expect(mecze).toHaveLength(3);
    const polfinaly = mecze.filter((m) => m.faza === 'polfinal');
    expect(polfinaly).toHaveLength(2);
    for (const m of polfinaly) {
      expect(m.zrodloAGrupaId).not.toBe(m.zrodloBGrupaId);
      expect(m.zrodloAMiejsce! + m.zrodloBMiejsce!).toBe(3);
      expect(m.kolejka).toBe(4);
    }
    const final = mecze.find((m) => m.faza === 'final')!;
    expect(final.zrodloAMeczId).toBe(polfinaly[0].id);
    expect(final.kolejka).toBe(5);
    expect(mecze.map((m) => m.numer)).toEqual([13, 14, 15]);
  });

  it('3 grupy × 2: wolne losy nie są meczami, miejsce z grupy wchodzi wprost do półfinału', () => {
    const mecze = drabinkaZGrup(GRUPY, { startNumer: 1, startKolejka: 1, awansuje: 2, noweId: licznik() });
    // 6 drużyn w drabince na 8: dwa ćwierćfinały do rozegrania, dwa wolne losy.
    expect(mecze.filter((m) => m.faza === 'cwierc')).toHaveLength(2);
    expect(mecze.some((m) => m.status === 'walkower')).toBe(false);
    const polfinaly = mecze.filter((m) => m.faza === 'polfinal');
    const zGrupyWprost = polfinaly.flatMap((m) => [m.zrodloAGrupaId, m.zrodloBGrupaId]).filter(Boolean);
    expect(zGrupyWprost).toHaveLength(2);
    // Żaden ćwierćfinał nie jest rewanżem z grupy.
    for (const m of mecze.filter((x) => x.faza === 'cwierc')) {
      expect(m.zrodloAGrupaId).not.toBe(m.zrodloBGrupaId);
    }
    // Nigdzie nie zostało odwołanie do usuniętego wolnego losu.
    const ids = new Set(mecze.map((m) => m.id));
    for (const m of mecze) {
      if (m.zrodloAMeczId) expect(ids.has(m.zrodloAMeczId)).toBe(true);
      if (m.zrodloBMeczId) expect(ids.has(m.zrodloBMeczId)).toBe(true);
      expect(m.druzynaAId).toBeUndefined();
      expect(m.druzynaBId).toBeUndefined();
    }
    expect(mecze.map((m) => m.numer)).toEqual(mecze.map((_, i) => i + 1));
  });
});

describe('nazwaMiejscaWGrupie', () => {
  it('pierwsze miejsce to zwycięzca, dalsze z numerem', () => {
    expect(nazwaMiejscaWGrupie('A', 1)).toBe('Zwycięzca A');
    expect(nazwaMiejscaWGrupie('B', 2)).toBe('2. miejsce B');
  });
});

describe('kolejność i przerwy w ręcznym harmonogramie', () => {
  // 12:26 → mecz do 12:38, przerwa (konkurs), następny o 13:00.
  const m = (numer: number, godzina?: string) => ({
    numer,
    zaplanowanyAt: godzina ? new Date(`2026-11-28T${godzina}:00+01:00`).toISOString() : undefined,
  });

  it('sortuje po godzinie, numer rozstrzyga remis, bez godziny na końcu', () => {
    const lista = [m(24, '14:10'), m(25), m(23, '13:56'), m(22, '13:56')].sort(porownajTermin);
    expect(lista.map((x) => x.numer)).toEqual([22, 23, 24, 25]);
  });

  it('pokazuje przerwę tylko przy wyraźnie dłuższym odstępie', () => {
    const opcje = { czasMeczuMin: 12, przerwaMin: 2 };
    expect(przerwaPrzedMeczem(m(1, '12:12'), m(2, '12:26'), opcje)).toBeNull();
    expect(przerwaPrzedMeczem(m(2, '12:26'), m(3, '13:00'), opcje)).toEqual({ od: '12:38', do: '13:00' });
    expect(przerwaPrzedMeczem(undefined, m(1, '08:30'), opcje)).toBeNull();
    // Pięciominutowy odpoczynek przed ostatnim meczem Lubonia (F1 z audytu).
    expect(przerwaPrzedMeczem(m(32, '16:10'), m(33, '16:27'), opcje)).toEqual({ od: '16:22', do: '16:27' });
  });

  it('liczy koniec poprzedniego meczu z jego własnego czasu gry, nie z domyślnego', () => {
    // Suchy Las 9.01.2027: grupy po 10 min, puchar po 12 min co 15 min.
    // Z domyślnymi 10 min między ćwierćfinałami wychodziła fałszywa
    // „Przerwa 19:40–19:45”.
    const opcje = { czasMeczuMin: 10, przerwaMin: 2 };
    const puchar = (numer: number, godzina: string) => ({ ...m(numer, godzina), czasGryMin: 12 });
    expect(przerwaPrzedMeczem(puchar(61, '19:30'), puchar(62, '19:45'), opcje)).toBeNull();
    expect(przerwaPrzedMeczem(m(60, '19:18'), puchar(61, '19:30'), opcje)).toBeNull();
    // Wyraźna luka po meczu pucharowym zaczyna się po jego 12 minutach.
    expect(przerwaPrzedMeczem(puchar(67, '21:00'), puchar(68, '21:30'), opcje)).toEqual({ od: '21:12', do: '21:30' });
  });
});

// Tarnowo Podgórne 13.12.2026: grupy A-C, potem DWIE grupy półfinałowe D i E
// (`finalowa = true`), a po nich mecz o 3. miejsce i finał.
describe('dwie grupy półfinałowe i finał (Tarnowo Podgórne, 2026-12-13)', () => {
  const grupy = new Map([
    ['gA', { nazwa: 'A', finalowa: false }],
    ['gD', { nazwa: 'D', finalowa: true }],
    ['gE', { nazwa: 'E', finalowa: true }],
  ]);
  it('grupy finałowe w liczbie mnogiej to grupy półfinałowe', () => {
    expect(rodzajGrupyFinalowej(grupy.values())).toBe('półfinałowa');
    expect(etykietaFazyMeczu({ faza: 'grupa', grupaId: 'gE' }, grupy)).toBe('Grupa półfinałowa E');
    expect(naglowekFazyKoncowej(grupy.values())).toBe('Faza finałowa');
  });
  it('faza końcowa obejmuje OBIE grupy półfinałowe i finał, bez zwykłych grup', () => {
    expect(czyMeczFazyKoncowej({ faza: 'grupa', grupaId: 'gD' }, grupy)).toBe(true);
    expect(czyMeczFazyKoncowej({ faza: 'grupa', grupaId: 'gE' }, grupy)).toBe(true);
    expect(czyMeczFazyKoncowej({ faza: 'final' }, grupy)).toBe(true);
    expect(czyMeczFazyKoncowej({ faza: 'grupa', grupaId: 'gA' }, grupy)).toBe(false);
  });
  it('jedna grupa finałowa i sama drabinka mają dawne nagłówki', () => {
    expect(naglowekFazyKoncowej([{ finalowa: false }, { finalowa: true }])).toBe('Grupa finałowa');
    expect(naglowekFazyKoncowej([{ finalowa: false }])).toBe('Faza pucharowa');
  });
});

// Świąteczny Turniej Funinio, Ruda Śląska 19.12.2026: grupy A i B, potem
// 1. i 2. miejsca grają w grupie „1-4”, a 3. i 4. w grupie „5-8”.
describe('grupy o miejsca 1-4 i 5-8 (Ruda Śląska, 2026-12-19)', () => {
  const grupy = new Map([
    ['gA', { nazwa: 'A', finalowa: false }],
    ['gB', { nazwa: 'B', finalowa: false }],
    ['g14', { nazwa: '1-4', finalowa: true }],
    ['g58', { nazwa: '5-8', finalowa: true }],
  ]);
  it('nazwa z zakresem miejsc to grupa o miejsca, nie półfinałowa', () => {
    expect(miejscaGrupy('5-8')).toEqual({ od: 5, do: 8 });
    expect(miejscaGrupy('A')).toBeNull();
    expect(miejscaGrupy('8-5')).toBeNull();
    expect(nazwaGrupyPelna('1-4')).toBe('Grupa o miejsca 1-4');
    expect(rodzajGrupyFinalowej(grupy.values())).toBe('finałowa');
    expect(etykietaFazyMeczu({ faza: 'grupa', grupaId: 'g58' }, grupy)).toBe('Grupa o miejsca 5-8');
    expect(tytulGrupy({ nazwa: '1-4', finalowa: true }, grupy.values())).toBe('Grupa o miejsca 1-4');
    expect(tytulGrupy({ nazwa: 'A', finalowa: false }, grupy.values())).toBe('Grupa A');
  });
  it('obie grupy o miejsca są fazą finałową', () => {
    expect(naglowekFazyKoncowej(grupy.values())).toBe('Faza finałowa');
    expect(czyMeczFazyKoncowej({ faza: 'grupa', grupaId: 'g58' }, grupy)).toBe(true);
    expect(czyMeczFazyKoncowej({ faza: 'grupa', grupaId: 'gB' }, grupy)).toBe(false);
  });
  it('podium bierze grupę o miejsca 1-4, choćby strona stawiała 5-8 na górze', () => {
    const w = (id: string) => ({ druzynaId: id }) as WierszTabeli;
    const tabele = [
      { grupa: { nazwa: '5-8', finalowa: true }, wiersze: [w('piąty')] },
      { grupa: { nazwa: 'A', finalowa: false }, wiersze: [w('a1')] },
      { grupa: { nazwa: '1-4', finalowa: true }, wiersze: [w('mistrz')] },
    ];
    expect(tabelaPodiumGrupFinalowych(tabele)?.[0].druzynaId).toBe('mistrz');
    expect(tabelaPodiumGrupFinalowych([{ grupa: { nazwa: 'F', finalowa: true }, wiersze: [w('f')] }])?.[0].druzynaId).toBe('f');
    expect(tabelaPodiumGrupFinalowych([{ grupa: { nazwa: 'A', finalowa: false }, wiersze: [w('a')] }])).toBeUndefined();
  });
});

describe('podpisy formatu z grupą finałową (audyt 2026-11-18)', () => {
  const grupy = new Map([
    ['gA', { nazwa: 'A', finalowa: false }],
    ['gF', { nazwa: 'F', finalowa: true }],
  ]);
  it('mecz grupy finałowej nie udaje fazy grupowej', () => {
    expect(etykietaFazyMeczu({ faza: 'grupa', grupaId: 'gF' }, grupy)).toBe('Grupa finałowa F');
    expect(etykietaFazyMeczu({ faza: 'grupa', grupaId: 'gA' }, grupy)).toBe('Grupa A');
    expect(etykietaFazyMeczu({ faza: 'final' }, grupy)).toBe('Finał');
  });
  it('legenda awansu mówi o grupie finałowej, nie o pucharze', () => {
    expect(opisAwansu([5, 5, 5], 1, 'grupa_finalowa')).toBe('Pierwsze miejsce w grupie awansuje do grupy finałowej');
  });
});

describe('terminarzZPrzerwami (migracja 176)', () => {
  const iso = (g: string) => new Date(`2026-11-28T${g}:00+01:00`).toISOString();
  const mecz = (numer: number, g: string) => ({ numer, zaplanowanyAt: iso(g) });
  const mecze = [mecz(18, '12:28'), mecz(19, '13:00'), mecz(32, '16:10'), mecz(33, '16:27')];
  const opcje = { czasMeczuMin: 12, przerwaMin: 2 };
  const konkurs = {
    id: 'p1', turniejId: 't', odAt: iso('12:40'), doAt: iso('13:00'),
    nazwa: 'Konkurs obijania poprzeczki', opis: 'Grupa C do 12:25',
  };
  const dekoracja = { id: 'p2', turniejId: 't', odAt: iso('16:39'), doAt: iso('17:00'), nazwa: 'Dekoracja' };
  const podpis = (w: ReturnType<typeof terminarzZPrzerwami>[number]) =>
    w.typ === 'mecz' ? `M${w.mecz.numer}` : w.typ === 'dzien' ? `Dzień ${w.data}` : `${w.nazwa ?? 'Przerwa'} ${w.od}-${w.do}`;

  it('przerwa z nazwą zastępuje wyliczoną, a ta po ostatnim meczu ląduje na końcu', () => {
    expect(terminarzZPrzerwami(mecze, [dekoracja, konkurs], opcje).map(podpis)).toEqual([
      'M18', 'Konkurs obijania poprzeczki 12:40-13:00', 'M19',
      'Przerwa 13:12-16:10', 'M32', 'Przerwa 16:22-16:27', 'M33', 'Dekoracja 16:39-17:00',
    ]);
  });

  it('bez przerw z nazwą zostają wyliczone, a bez wyliczonych tylko nazwane', () => {
    expect(terminarzZPrzerwami(mecze, [], opcje).map(podpis)).toContain('Przerwa 12:40-13:00');
    expect(terminarzZPrzerwami(mecze, [konkurs], { ...opcje, zPrzerwamiWyliczonymi: false }).map(podpis))
      .toEqual(['M18', 'Konkurs obijania poprzeczki 12:40-13:00', 'M19', 'M32', 'M33']);
  });

  // Zgłoszenie właściciela 2026-11-22: na „Najbliższych” (lista bez meczu
  // w toku) i przy „Nasze mecze” znikały przerwy wyliczone z harmonogramu.
  it('lista od środka dnia liczy przerwę od meczu przed pierwszym (poprzedni)', () => {
    const najblizsze = mecze.slice(1); // M18 trwa, lista zaczyna się od M19
    expect(terminarzZPrzerwami(najblizsze, [], opcje).map(podpis)[0]).toBe('M19');
    expect(terminarzZPrzerwami(najblizsze, [], { ...opcje, poprzedni: meczPrzed(mecze.map((m) => ({ ...m, id: `m${m.numer}` })), { id: 'm19' }) })
      .map(podpis)).toEqual(['Przerwa 12:40-13:00', 'M19', 'Przerwa 13:12-16:10', 'M32', 'Przerwa 16:22-16:27', 'M33']);
  });

  it('„Nasze mecze” dostają przerwy turnieju przed swoim meczem, a po ostatnim tylko te z nazwą', () => {
    const wszystkie = terminarzZPrzerwami(mecze, [dekoracja], opcje);
    expect(zawezDoMeczow(wszystkie, (m) => m.numer === 18 || m.numer === 32).map(podpis))
      .toEqual(['M18', 'Przerwa 12:40-13:00', 'Przerwa 13:12-16:10', 'M32', 'Dekoracja 16:39-17:00']);
  });
});

describe('terminarzZPrzerwami: terminarz na kilka dni (liga, 2026-12-10)', () => {
  const m = (numer: number, dzien: string, g: string) => ({ numer, zaplanowanyAt: new Date(`${dzien}T${g}:00+01:00`).toISOString() });
  const opcje = { czasMeczuMin: 40, przerwaMin: 5 };
  const podpis = (w: ReturnType<typeof terminarzZPrzerwami>[number]) =>
    w.typ === 'mecz' ? `M${w.mecz.numer}` : w.typ === 'dzien' ? `Dzień ${w.data}` : `Przerwa ${w.od}-${w.do}`;
  const liga = [m(1, '2026-12-14', '19:00'), m(2, '2026-12-14', '19:45'), m(3, '2026-12-21', '19:00'), m(4, '2026-12-21', '21:00')];

  it('między dniami nagłówek dnia zamiast przerwy przez cały tydzień', () => {
    expect(terminarzZPrzerwami(liga, [], opcje).map(podpis)).toEqual([
      'Dzień 2026-12-14', 'M1', 'M2', 'Dzień 2026-12-21', 'M3', 'Przerwa 19:40-21:00', 'M4',
    ]);
  });

  it('jeden dzień: bez nagłówków, jak dotąd', () => {
    expect(terminarzZPrzerwami(liga.slice(0, 2), [], opcje).map(podpis)).toEqual(['M1', 'M2']);
  });

  it('poprzedni mecz z innego dnia nie robi przerwy przed pierwszym', () => {
    expect(terminarzZPrzerwami(liga.slice(2), [], { ...opcje, poprzedni: liga[1] }).map(podpis)[0]).toBe('M3');
  });

  it('„Nasze mecze” zostawiają tylko dni z naszym meczem', () => {
    expect(zawezDoMeczow(terminarzZPrzerwami(liga, [], opcje), (x) => x.numer === 3).map(podpis))
      .toEqual(['Dzień 2026-12-21', 'M3']);
  });

  it('od najnowszych (Rozegrane) też dzieli na dni', () => {
    expect(terminarzZPrzerwami([...liga].reverse(), [], { ...opcje, zPrzerwamiWyliczonymi: false }).map(podpis))
      .toEqual(['Dzień 2026-12-21', 'M4', 'M3', 'Dzień 2026-12-14', 'M2', 'M1']);
  });
});

describe('kolejkaDnia i znacznik ligi (2026-12-10)', () => {
  const m = (kolejka: number, dzien: string) => ({ faza: 'liga' as const, kolejka, zaplanowanyAt: new Date(`${dzien}T19:00:00+01:00`).toISOString() });
  it('dzień jednej kolejki dostaje jej numer, dzień dwóch kolejek żadnego', () => {
    expect(kolejkaDnia([m(5, '2026-12-14'), m(5, '2026-12-14'), m(6, '2026-12-21')], '2026-12-14')).toBe(5);
    expect(kolejkaDnia([m(5, '2026-12-14'), m(3, '2026-12-14')], '2026-12-14')).toBeUndefined();
  });
  it('mecz ligi nie ma znacznika fazy', () => {
    expect(znacznikFazy({ faza: 'liga' })).toBe('');
  });
});
