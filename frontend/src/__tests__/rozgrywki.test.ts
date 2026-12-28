import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import {
  blokadaZmiany, dodajGodziny, kalendarz, losuj, noweRozgrywki, policz, sprawyNaDzis, wiadomoscDoKapitanow, wczytajDokument,
  wolneGodziny, zapasGodzin, zastapDruzyne, zmienMecz, zmienStart, type Rozgrywki,
} from '@/lib/rozgrywki';
import { przykladoweRozgrywki } from '@/lib/rozgrywkiPokaz';

const START = '2027-04-05';
function zDruzynami(n: 16 | 32 = 32): Rozgrywki {
  const r = noweRozgrywki(START);
  r.ustawienia.liczbaDruzyn = n;
  r.druzyny = Array.from({ length: n + 1 }, (_, i) => ({ id: `d${i}`, nazwa: `D${String(i).padStart(2, '0')}`, kapitan: '', kontakt: '', osoby: 9, uwagi: '', status: i < n ? 'potwierdzona' : 'rezerwowa' }));
  r.obiekty = [{ id: 'o', nazwa: 'Orlik', kontakt: '', status: 'tak', cenaZl: 0, uwagi: '' }];
  return r;
}
/** Lower id always wins, so the final standings are known up front. */
function rozegraj(r: Rozgrywki, rundy: string[]): Rozgrywki {
  for (const m of r.mecze.filter((x) => rundy.includes(x.runda))) {
    const p = policz(r).poId.get(m.id)!;
    const a = Number(p.druzynaA!.id.slice(1)) < Number(p.druzynaB!.id.slice(1));
    r = zmienMecz(r, m.id, { wynik: a ? { a: 2, b: 0 } : { a: 0, b: 2 } });
  }
  return r;
}
const GRUPY = ['G1', 'G2', 'G3'];

describe('rozgrywki wielotygodniowe', () => {
  it('kalendarz: dwa tygodnie na rundę, finały w sobotę', () => {
    const k = kalendarz(noweRozgrywki(START).ustawienia);
    expect(k.map((o) => o.od)).toEqual(['2027-04-05', '2027-04-19', '2027-05-03', '2027-05-17', '2027-05-31', '2027-06-19']);
    expect(k[0]).toMatchObject({ do: '2027-04-18', wyborDo: '2027-04-09' });
  });

  it.each([[32, 64], [16, 32]] as const)('%i drużyn to %i mecze, każda gra raz w kolejce', (n, ile) => {
    const r = losuj(zDruzynami(n));
    expect(r.mecze).toHaveLength(ile);
    for (const g of GRUPY) {
      const graja = r.mecze.filter((m) => m.runda === g).flatMap((m) => [m.a, m.b]);
      expect(new Set(graja).size).toBe(n);
    }
    expect(new Set(r.mecze.map((m) => m.id)).size).toBe(ile);
  });

  it('losuje tylko przy komplecie i nie rusza ustalonych terminów', () => {
    const r = zDruzynami();
    expect(() => losuj({ ...r, druzyny: r.druzyny.slice(1) })).toThrow('jest 31');
    const l = losuj(r);
    expect(() => losuj(zmienMecz(l, 'A1', { wlasnyTermin: { data: START, od: '19:00', miejsce: 'x' } }))).toThrow('terminy');
  });

  it.each([16, 32] as const)('%i drużyn: od grup do finału, rywale z grupy nie trafiają na siebie przed finałem', (n) => {
    let r = rozegraj(losuj(zDruzynami(n)), GRUPY);
    for (const runda of n === 32 ? ['R16', 'QF', 'SF'] : ['QF', 'SF']) {
      for (const m of policz(r).mecze.filter((x) => x.runda === runda)) {
        expect(m.druzynaA && m.druzynaB).toBeTruthy();
        expect(m.druzynaA!.grupa).not.toBe(m.druzynaB!.grupa);
      }
      r = rozegraj(r, [runda]);
    }
    r = rozegraj(r, ['M3', 'F']);
    expect(policz(r).poId.get('F-1')!.zwyciezca).toBe('d0');
    expect(policz(r).mecze.every((m) => m.rozstrzygniety)).toBe(true);
  });

  it('puchar czeka na komplet grupy i na rozstrzygnięcie remisu', () => {
    let r = losuj(zDruzynami());
    expect(policz(r).poId.get('R16-1')!.opisA).toBe('1. miejsce, grupa A');
    for (const m of r.mecze.filter((x) => x.grupa === 'A')) r = zmienMecz(r, m.id, { wynik: { a: 1, b: 1 } });
    expect(policz(r).tabele[0]).toMatchObject({ komplet: true, remisOAwans: true });
    expect(policz(r).poId.get('R16-1')!.druzynaA).toBeUndefined();
    const kolejnosc = policz(r).tabele[0].wiersze.map((w) => w.druzynaId).reverse();
    r = { ...r, kolejnoscGrup: { A: kolejnosc } };
    expect(policz(r).poId.get('R16-1')!.druzynaA!.id).toBe(kolejnosc[0]);
  });

  it('wyniku grupy nie da się zmienić po meczu pucharowym, który od niego zależy', () => {
    const r = rozegraj(rozegraj(losuj(zDruzynami()), GRUPY), ['R16']);
    expect(() => zmienMecz(r, 'A1', { wynik: { a: 9, b: 9 } })).toThrow('późniejszego');
    expect(blokadaZmiany(r, { grupa: 'A' })).toContain('1/8');
    expect(() => zmienMecz(r, 'QF-1', { wynik: { a: 1, b: 1 } })).toThrow('karne');
    expect(policz(zmienMecz(r, 'QF-1', { wynik: { a: 1, b: 1, karneA: 3, karneB: 4 } })).poId.get('QF-1')!.zwyciezca).toBeTruthy();
  });

  it('wycofana drużyna przegrywa resztę walkowerem, a mecz dwóch wycofanych się nie liczy', () => {
    let r = losuj(zDruzynami());
    const [x, y] = [r.mecze[0].a!, r.mecze[0].b!];
    r = { ...r, druzyny: r.druzyny.map((d) => (d.id === x ? { ...d, status: 'wycofana' } : d)) };
    expect(policz(r).mecze.filter((m) => m.przegrany === x && m.walkowerZWycofania)).toHaveLength(3);
    r = { ...r, druzyny: r.druzyny.map((d) => (d.id === y ? { ...d, status: 'wycofana' } : d)) };
    expect(policz(r).poId.get(r.mecze[0].id)).toMatchObject({ rozstrzygniety: true, nieodbyty: true });
  });

  it('rezerwowa wchodzi tylko za drużynę bez wyniku', () => {
    const r = losuj(zDruzynami());
    const stara = r.mecze[0].a!;
    const po = zastapDruzyne(r, stara, 'd32');
    expect(po.mecze.filter((m) => m.a === 'd32' || m.b === 'd32')).toHaveLength(3);
    expect(po.mecze.some((m) => m.a === stara || m.b === stara)).toBe(false);
    expect(() => zastapDruzyne(zmienMecz(r, r.mecze[0].id, { wynik: { a: 1, b: 0 } }), stara, 'd32')).toThrow('Wycofaj');
  });

  it('pula godzin: seria bez powtórek, jedna godzina na mecz, tylko w oknie rundy', () => {
    const p = { obiektId: 'o', dzien: 2, od: '19:00', ile: 2, odDnia: START, doDnia: '2027-05-02' };
    let r = dodajGodziny(dodajGodziny(losuj(zDruzynami()), p), p);
    expect(r.godziny).toHaveLength(8);
    const [g] = wolneGodziny(r, START, '2027-04-18');
    r = zmienMecz(r, 'A1', { godzinaId: g.id });
    expect(wolneGodziny(r, START, '2027-04-18')).toHaveLength(3);
    expect(() => zmienMecz(r, 'B1', { godzinaId: g.id })).toThrow('zajęta');
    expect(() => zmienMecz(r, 'B1', { godzinaId: r.godziny.at(-1)!.id })).toThrow('poza terminem');
    expect(zapasGodzin(r, START)[0]).toMatchObject({ mecze: 15, wolne: 3, brakuje: 20 });
  });

  it('na dziś: termin po czasie i brak wyniku są pilne', () => {
    let r = losuj(zDruzynami());
    r = zmienMecz(r, 'A1', { wlasnyTermin: { data: '2027-04-10', od: '18:00', miejsce: 'x' } });
    const s = sprawyNaDzis(r, { data: '2027-04-10', godzina: '19:30' });
    expect(s.find((x) => x.klucz === 'w-A1')?.pilne).toBe(true);
    expect(s.filter((x) => x.klucz.startsWith('t-'))).toHaveLength(15);
    expect(sprawyNaDzis(r, { data: '2027-04-09', godzina: '10:00' }).some((x) => x.klucz.startsWith('t-'))).toBe(false);
  });

  it('wiadomość podaje wolne godziny, a przesunięcie startu przesuwa zadania', () => {
    const r = dodajGodziny(losuj(zDruzynami()), { obiektId: 'o', dzien: 2, od: '19:00', ile: 1, odDnia: START, doDnia: '2027-04-18' });
    expect(wiadomoscDoKapitanow(r, 'A1', START)).toContain('• wt. 6.04 19:00, Orlik');
    const z = zmienStart(noweRozgrywki(START), '2027-04-12');
    expect(z.zadania[0].termin).toBe('2027-01-18');
    expect(() => zmienStart(z, '2027-04-13')).toThrow('poniedziałek');
    expect(wczytajDokument({ ustawienia: { start: START } }, START).ustawienia.minOsob).toBe(8);
  });

  it.each(['2027-01-04', '2027-01-07', '2027-01-10'])('przykład buduje się każdego dnia tygodnia (%s)', (dzis) => {
    const r = przykladoweRozgrywki(dzis);
    expect(r.mecze.filter((m) => m.runda === 'G1').every((m) => m.wynik || m.walkowerDla)).toBe(true);
    expect(sprawyNaDzis(r, { data: dzis, godzina: '12:00' }).length).toBeGreaterThan(0);
  });
});

describe('rozgrywki robocze są ukryte', () => {
  const SRC = join(__dirname, '..');
  it('trasa stoi za bramką, a do niej nie prowadzi żaden link spoza modułu', () => {
    expect(readFileSync(join(SRC, 'app/admin/rozgrywki/layout.tsx'), 'utf8')).toContain('<TylkoAdmin>{children}</TylkoAdmin>');
    const obce = (readdirSync(SRC, { recursive: true }) as string[])
      .filter((p) => /\.tsx?$/.test(p) && !/^(__tests__|app\/admin\/rozgrywki|components\/rozgrywki)/.test(p))
      .filter((p) => readFileSync(join(SRC, p), 'utf8').includes('admin/rozgrywki'));
    expect(obce).toEqual([]);
  });
});
