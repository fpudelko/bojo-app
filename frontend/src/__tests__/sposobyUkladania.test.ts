import { describe, it, expect } from 'vitest';
import { ulozTerminarz, zmiescDo, paryKlubowe, niespelnioneZyczenia, type OpcjeUkladania, type SposobUkladania } from '@/lib/sposobyUkladania';
import { meczeKazdyZKazdym, drabinkaZGrup, type NowyMecz } from '@/lib/turniejFormat';
import { problemyUkladu, odpoczynekDruzyn, koniecUkladu } from '@/lib/ukladMeczow';
import { chwilaWPolsce, instantZCzasuPolskiego } from '@/lib/czasPolski';

const DZIEN = '2027-02-21';
const opcje = (o: Partial<OpcjeUkladania> = {}): OpcjeUkladania => ({
  sposob: 'rowno', arenyId: ['x'], startAt: instantZCzasuPolskiego(DZIEN, '13:15'), czasMeczuMin: 11, przerwaMin: 1, ...o,
});
const druzyny = (p: string, n: number) => Array.from({ length: n }, (_, i) => `${p}${i + 1}`);
const liga = (n: number) => meczeKazdyZKazdym(druzyny('d', n), { startNumer: 1 });
const grupy = (rozmiary: number[]) => {
  let numer = 1;
  return rozmiary.flatMap((n, g) => {
    const m = meczeKazdyZKazdym(druzyny('ABCDEF'[g], n), { startNumer: numer, grupaId: 'ABCDEF'[g] });
    numer += m.length;
    return m;
  });
};
const blokady = (m: NowyMecz[], o: OpcjeUkladania) => problemyUkladu(m, o, (x) => x).filter((p) => p.typ === 'blokada');
const podRzad = (m: NowyMecz[], o: OpcjeUkladania) => problemyUkladu(m, o, (x) => x).filter((p) => p.klucz.startsWith('podrzad'));

describe('ulozTerminarz', () => {
  it('KEJBI: 7 drużyn, jedno boisko: nikt pod rząd, przerwy wyrównane, koniec 17:26', () => {
    const o = opcje();
    const m = ulozTerminarz(liga(7), o);
    expect(m).toHaveLength(21);
    expect(chwilaWPolsce(koniecUkladu(m, o)!).godzina).toBe('17:26');
    expect(podRzad(m, o)).toEqual([]);
    // Najwyżej cztery mecze przerwy (11 min gry i minuta odstępu na mecz).
    const najdluzsza = Math.max(...odpoczynekDruzyn(m, o).map((d) => d.najdluzsza!));
    expect(najdluzsza).toBeLessThanOrEqual(49);
    expect(m.map((x) => x.numer)).toEqual(m.map((_, i) => i + 1));
  });

  it.each(['rowno', 'grupami', 'na_zmiane', 'zwarcie'] as SposobUkladania[])('%s: bez kolizji i bez dziur na 1-3 boiskach', (sposob) => {
    for (const arenyId of [['x'], ['x', 'y'], ['x', 'y', 'z']]) {
      const o = opcje({ sposob, arenyId });
      const wej = grupy([4, 4, 3]);
      const m = ulozTerminarz(wej, o);
      expect(blokady(m, o)).toEqual([]);
      expect(new Set(m.map((x) => x.id))).toEqual(new Set(wej.map((x) => x.id)));
      expect(new Set(m.map((x) => `${x.arenaId}|${x.zaplanowanyAt}`)).size).toBe(m.length);
    }
  });

  it('grupa po grupie: cała A przed B, a B może zacząć', () => {
    const kolejnosc = (o: OpcjeUkladania) => ulozTerminarz(grupy([4, 4]), o).map((m) => m.grupaId).join('');
    expect(kolejnosc(opcje({ sposob: 'grupami' }))).toBe('AAAAAABBBBBB');
    expect(kolejnosc(opcje({ sposob: 'grupami', pierwszaGrupa: 'B' }))).toBe('BBBBBBAAAAAA');
  });

  it('na zmianę trzyma kolejki', () => {
    const k = ulozTerminarz(grupy([4, 4]), opcje({ sposob: 'na_zmiane' })).map((m) => m.kolejka!);
    expect(k).toEqual([...k].sort());
  });

  it('życzenia, otwarcie i mecz drużyn jednego klubu', () => {
    const zyczenia = [{ druzynaId: 'd3', od: '14:30' }, { druzynaId: 'd5', do: '16:45' }];
    const o = opcje({ zyczenia, otwarcie: { a: 'd1', b: 'd4' }, derby: [['d2', 'd6']] });
    const m = ulozTerminarz(liga(7), o);
    expect([m[0].druzynaAId, m[0].druzynaBId].sort()).toEqual(['d1', 'd4']);
    expect(niespelnioneZyczenia(m, zyczenia, o)).toEqual([]);
    const pierwszy = m.find((x) => [x.druzynaAId, x.druzynaBId].includes('d2'))!;
    expect([pierwszy.druzynaAId, pierwszy.druzynaBId].sort()).toEqual(['d2', 'd6']);
    expect(niespelnioneZyczenia(m, [{ druzynaId: 'd1', od: '17:00' }], o)).toHaveLength(1);
  });

  it('omija przerwę i stawia drabinkę po grupach', () => {
    const przerwa = { id: 'p', turniejId: 't', nazwa: 'Obiad', odAt: instantZCzasuPolskiego(DZIEN, '14:00'), doAt: instantZCzasuPolskiego(DZIEN, '14:30') };
    const druga = { ...przerwa, id: 'q', odAt: instantZCzasuPolskiego(DZIEN, '16:20'), doAt: instantZCzasuPolskiego(DZIEN, '16:40') };
    const g = grupy([4, 4]);
    const dalej = drabinkaZGrup([{ id: 'A', nazwa: 'A' }, { id: 'B', nazwa: 'B' }], { startNumer: 13, startKolejka: 4, awansuje: 2, meczO3Miejsce: true });
    const o = opcje({ przerwy: [przerwa, druga] });
    const m = ulozTerminarz([...g, ...dalej], o);
    expect(problemyUkladu(m, o, (x) => x, [przerwa, druga]).filter((p) => p.typ === 'blokada' || p.klucz.startsWith('przerwa'))).toEqual([]);
    expect(m[m.length - 1].faza).toBe('final');
  });

  it('ten sam wariant daje ten sam układ, inny inny', () => {
    const wej = liga(7);
    const u = (wariant: number) => ulozTerminarz(wej, opcje({ wariant })).map((m) => m.id).join();
    expect(u(1)).toBe(u(1));
    expect(u(1)).not.toBe(u(2));
  });

  it('mały turniej na dwóch boiskach też ma inne układy', () => {
    const wej = grupy([4, 4]);
    const u = (wariant: number) => ulozTerminarz(wej, opcje({ arenyId: ['x', 'y'], wariant })).map((m) => `${m.id}${m.arenaId}`).join();
    expect(new Set([0, 1, 2, 3].map(u)).size).toBeGreaterThan(2);
  });

  it('duża liga układa się szybko', () => {
    const t = performance.now();
    ulozTerminarz(liga(40), opcje({ arenyId: ['x', 'y', 'z'] }));
    expect(performance.now() - t).toBeLessThan(3000);
  });
});

it('zmieść do: proponuje dłuższy mecz kosztem przerwy', () => {
  const o = opcje({ czasMeczuMin: 12, przerwaMin: 2 });
  const w = zmiescDo(liga(7), o, instantZCzasuPolskiego(DZIEN, '17:30'));
  expect(w.miesciSie).toBe(false);
  expect(w.propozycje.map((p) => [p.czasMeczuMin, p.przerwaMin])).toEqual([[10, 2], [11, 1]]);
  expect(zmiescDo(liga(7), o, instantZCzasuPolskiego(DZIEN, '19:00')).miesciSie).toBe(true);
  expect(zmiescDo(liga(7), o, instantZCzasuPolskiego(DZIEN, '13:40')).mozliwe).toBe(false);
});

it('drużyny jednego klubu', () => {
  const n = (...nazwy: string[]) => paryKlubowe(nazwy.map((nazwa) => ({ id: nazwa, nazwa })));
  expect(n('KEJBI Pawłowice 1', 'KEJBI 2', 'GKS Jastrzębie', 'GKS Katowice', 'Polonia Niewiadom')).toEqual([['KEJBI Pawłowice 1', 'KEJBI 2']]);
  expect(n('Burza Borowa Wieś I', 'Burza Borowa Wieś II')).toHaveLength(1);
});
