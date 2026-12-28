// Multi-week tournament where teams pick their own slots: pure rules only.
// Draft tool of a single admin (migration 232), nothing here is public.
//
// The bracket is DERIVED from results on every read instead of being stored:
// a corrected group score can then never leave a stale team in the next round.
// The price is one guard, `blokadaZmiany()`: a result that a decided match
// depends on cannot be changed until that later match is cleared.
import { meczeKazdyZKazdym } from './turniejFormat';
import { miejscaWTabeli, obliczTabele, posortujTabele, zastosujKolejnoscReczna } from './turniejTabela';
import { withCount } from './plural';
import type { WierszTabeli } from '@/types';

export type StatusDruzyny = 'rozmowa' | 'zgloszona' | 'potwierdzona' | 'rezerwowa' | 'wycofana';
export type StatusObiektu = 'do_kontaktu' | 'rozmowa' | 'tak' | 'nie';
export type Runda = 'G1' | 'G2' | 'G3' | 'R16' | 'QF' | 'SF' | 'M3' | 'F';
export type Strona = 'a' | 'b';

export interface Druzyna { id: string; nazwa: string; kapitan: string; kontakt: string; osoby: number; status: StatusDruzyny; grupa?: string; uwagi: string }
export interface WolnyStrzelec { id: string; imie: string; kontakt: string; uwagi: string; druzynaId?: string }
export interface Obiekt { id: string; nazwa: string; kontakt: string; status: StatusObiektu; cenaZl: number; uwagi: string }
export interface Godzina { id: string; obiektId: string; data: string; od: string }
export type Zrodlo = { typ: 'grupa'; grupa: string; miejsce: 1 | 2 } | { typ: 'mecz'; mecz: string; przegrany?: boolean };
export interface Mecz {
  id: string; runda: Runda; grupa?: string;
  a?: string; b?: string; zrodloA?: Zrodlo; zrodloB?: Zrodlo;
  /** Slot from the pool, or a time the captains arranged elsewhere. */
  godzinaId?: string; wlasnyTermin?: { data: string; od: string; miejsce: string };
  wynik?: { a: number; b: number; karneA?: number; karneB?: number };
  walkowerDla?: Strona;
  /** Neither team turned up: nobody gets points. Group matches only. */
  nieodbyty?: boolean;
}
export interface Zadanie { id: string; tekst: string; termin: string; zrobione: boolean }
export interface Koszt { id: string; nazwa: string; kwotaZl: number; kto: 'organizator' | 'zrzutka' }
export interface Ustawienia { start: string; liczbaDruzyn: 16 | 32; dniNaWybor: number; minOsob: number; zasady: string }
export interface Rozgrywki {
  ustawienia: Ustawienia; druzyny: Druzyna[]; strzelcy: WolnyStrzelec[]; obiekty: Obiekt[]; godziny: Godzina[];
  mecze: Mecz[]; kolejnoscGrup: Record<string, string[]>; zadania: Zadanie[]; koszty: Koszt[];
}

export const NAZWA_RUNDY: Record<Runda, string> = {
  G1: 'Grupy, kolejka 1', G2: 'Grupy, kolejka 2', G3: 'Grupy, kolejka 3', R16: '1/8 finału', QF: 'Ćwierćfinały',
  SF: 'Półfinały', M3: 'Mecz o 3. miejsce', F: 'Finał',
};
export const noweId = () => crypto.randomUUID();

// ── Dates ('YYYY-MM-DD', no time zone involved) ─────────────────────────────
export function dodajDni(data: string, dni: number): string {
  const d = new Date(`${data}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dni);
  return d.toISOString().slice(0, 10);
}
/** 1 = Monday … 7 = Sunday. */
export const dzienTygodnia = (data: string) => new Date(`${data}T00:00:00Z`).getUTCDay() || 7;
export const najblizszyPoniedzialek = (data: string) => dodajDni(data, (8 - dzienTygodnia(data)) % 7);
const DNI = ['pon.', 'wt.', 'śr.', 'czw.', 'pt.', 'sob.', 'niedz.'];
/** "pt. 9.04" */
export const krotkaData = (data: string) => `${DNI[dzienTygodnia(data) - 1]} ${Number(data.slice(8))}.${data.slice(5, 7)}`;

// ── Calendar ────────────────────────────────────────────────────────────────
export interface OknoRundy { rundy: Runda[]; nazwa: string; od: string; do: string; wyborDo: string }

/** Two weeks per round, everything from the semi-finals on in one Saturday. */
export function kalendarz(u: Ustawienia): OknoRundy[] {
  const kolejne: Runda[] = u.liczbaDruzyn === 32 ? ['G1', 'G2', 'G3', 'R16', 'QF'] : ['G1', 'G2', 'G3', 'QF'];
  const okna = kolejne.map((r, i): OknoRundy => {
    const od = dodajDni(u.start, i * 14);
    return { rundy: [r], nazwa: NAZWA_RUNDY[r], od, do: dodajDni(od, 13), wyborDo: dodajDni(od, u.dniNaWybor - 1) };
  });
  const final = dodajDni(u.start, kolejne.length * 14 + 5);
  return [...okna, { rundy: ['SF', 'M3', 'F'], nazwa: 'Dzień finałowy', od: final, do: final, wyborDo: final }];
}
export const oknoRundy = (u: Ustawienia, r: Runda) => kalendarz(u).find((o) => o.rundy.includes(r))!;
/** The round to work on: the first one that has not ended yet. */
export const biezaceOkno = (u: Ustawienia, dzis: string) => kalendarz(u).find((o) => dzis <= o.do) ?? null;

// ── Draw ────────────────────────────────────────────────────────────────────
export const literyGrup = (u: Ustawienia) => 'ABCDEFGH'.slice(0, u.liczbaDruzyn / 4).split('');
export const potwierdzone = (r: Rozgrywki) => r.druzyny.filter((d) => d.status === 'potwierdzona');
const rozstrzygnietyRecznie = (m: Mecz) => !!(m.wynik || m.walkowerDla || m.nieodbyty);
export const cosRozegrano = (r: Rozgrywki) => r.mecze.some(rozstrzygnietyRecznie);
export const maTermin = (m: Mecz) => !!(m.godzinaId || m.wlasnyTermin);

export function losuj(r: Rozgrywki, los: () => number = Math.random): Rozgrywki {
  const n = r.ustawienia.liczbaDruzyn;
  const gotowe = potwierdzone(r);
  if (gotowe.length !== n) throw new Error(`Do losowania potrzeba dokładnie ${n} potwierdzonych drużyn, jest ${gotowe.length}.`);
  if (r.mecze.some((m) => rozstrzygnietyRecznie(m) || maTermin(m))) throw new Error('Mecze mają już terminy albo wyniki, więc nie można losować od nowa.');
  const kolejnosc = gotowe.map((d) => d.id);
  for (let i = kolejnosc.length - 1; i > 0; i--) {
    const j = Math.floor(los() * (i + 1));
    [kolejnosc[i], kolejnosc[j]] = [kolejnosc[j], kolejnosc[i]];
  }
  const grupy = literyGrup(r.ustawienia);
  const grupaDruzyny = new Map(kolejnosc.map((id, i) => [id, grupy[i % grupy.length]]));
  const mecze: Mecz[] = grupy.flatMap((g) => {
    let nr = 0;
    return meczeKazdyZKazdym(kolejnosc.filter((id) => grupaDruzyny.get(id) === g), { startNumer: 1, grupaId: g, noweId: () => `${g}${++nr}` })
      .map((m): Mecz => ({ id: m.id, runda: `G${m.kolejka}` as Runda, grupa: g, a: m.druzynaAId, b: m.druzynaBId }));
  });
  return {
    ...r, kolejnoscGrup: {}, mecze: [...mecze, ...drabinka(grupy)],
    druzyny: r.druzyny.map((d) => ({ ...d, grupa: grupaDruzyny.get(d.id) })),
  };
}

/** 1A-2B, 1C-2D … in one half, 1B-2A, 1D-2C … in the other: two teams from
 *  one group can meet again only in the final (or the third-place match). */
function drabinka(grupy: string[]): Mecz[] {
  const pary: [string, string][] = [];
  for (let i = 0; i < grupy.length; i += 2) pary.push([grupy[i], grupy[i + 1]]);
  const pierwsza = [...pary, ...pary.map(([x, y]): [string, string] => [y, x])];
  const start: Runda = pierwsza.length === 8 ? 'R16' : 'QF';
  const mecze: Mecz[] = pierwsza.map(([x, y], i) => ({
    id: `${start}-${i + 1}`, runda: start,
    zrodloA: { typ: 'grupa', grupa: x, miejsce: 1 }, zrodloB: { typ: 'grupa', grupa: y, miejsce: 2 },
  }));
  const nastepna = (z: Runda, na: Runda, ile: number) => {
    for (let i = 1; i <= ile; i++) mecze.push({ id: `${na}-${i}`, runda: na, zrodloA: { typ: 'mecz', mecz: `${z}-${2 * i - 1}` }, zrodloB: { typ: 'mecz', mecz: `${z}-${2 * i}` } });
  };
  if (start === 'R16') nastepna('R16', 'QF', 4);
  nastepna('QF', 'SF', 2);
  mecze.push({ id: 'M3-1', runda: 'M3', zrodloA: { typ: 'mecz', mecz: 'SF-1', przegrany: true }, zrodloB: { typ: 'mecz', mecz: 'SF-2', przegrany: true } });
  nastepna('SF', 'F', 1);
  return mecze;
}

// ── State derived from results ──────────────────────────────────────────────
export interface MeczPoliczony extends Mecz {
  druzynaA?: Druzyna; druzynaB?: Druzyna; opisA: string; opisB: string;
  rozstrzygniety: boolean; zwyciezca?: string; przegrany?: string;
  /** Awarded because the other team withdrew, not typed in by hand. */
  walkowerZWycofania?: boolean;
  bramki?: { a: number; b: number };
  termin?: { data: string; od: string; miejsce: string };
}
export interface TabelaGrupy { grupa: string; wiersze: WierszTabeli[]; komplet: boolean; remisOAwans: boolean }
export interface Policzone { mecze: MeczPoliczony[]; poId: Map<string, MeczPoliczony>; tabele: TabelaGrupy[] }

export function opisZrodla(z?: Zrodlo): string {
  if (!z) return 'Do ustalenia';
  if (z.typ === 'grupa') return `${z.miejsce}. miejsce, grupa ${z.grupa}`;
  const [runda, nr] = z.mecz.split('-');
  const nazwa = { R16: '1/8 finału', QF: 'ćwierćfinał', SF: 'półfinał' }[runda] ?? runda;
  return `${z.przegrany ? 'Przegrany' : 'Zwycięzca'}: ${nazwa} ${nr}`;
}

export function policz(r: Rozgrywki): Policzone {
  const druzyny = new Map(r.druzyny.map((d) => [d.id, d]));
  const godziny = new Map(r.godziny.map((g) => [g.id, g]));
  const obiekty = new Map(r.obiekty.map((o) => [o.id, o]));
  const poId = new Map<string, MeczPoliczony>();

  const dolicz = (m: Mecz, idA?: string, idB?: string): MeczPoliczony => {
    const A = idA ? druzyny.get(idA) : undefined;
    const B = idB ? druzyny.get(idB) : undefined;
    const w: MeczPoliczony = { ...m, druzynaA: A, druzynaB: B, opisA: A?.nazwa ?? opisZrodla(m.zrodloA), opisB: B?.nazwa ?? opisZrodla(m.zrodloB), rozstrzygniety: false };
    const g = m.godzinaId ? godziny.get(m.godzinaId) : undefined;
    w.termin = g ? { data: g.data, od: g.od, miejsce: obiekty.get(g.obiektId)?.nazwa ?? '' } : m.wlasnyTermin;
    if (!A || !B) return w;
    let dla = m.walkowerDla;
    if (!rozstrzygnietyRecznie(m)) {
      const [wa, wb] = [A.status === 'wycofana', B.status === 'wycofana'];
      if (wa && wb && m.grupa) return { ...w, rozstrzygniety: true, nieodbyty: true };
      if (wa !== wb) { dla = wa ? 'b' : 'a'; w.walkowerZWycofania = true; }
    }
    if (m.nieodbyty) return { ...w, rozstrzygniety: true };
    let strona: Strona | undefined;
    if (dla) { strona = dla; w.bramki = dla === 'a' ? { a: 3, b: 0 } : { a: 0, b: 3 }; }
    else if (m.wynik) {
      const { a, b, karneA = 0, karneB = 0 } = m.wynik;
      w.bramki = { a, b };
      strona = a !== b ? (a > b ? 'a' : 'b') : !m.grupa && karneA !== karneB ? (karneA > karneB ? 'a' : 'b') : undefined;
      if (!strona && !m.grupa) return w; // a knockout draw still needs penalties
    } else return w;
    w.rozstrzygniety = true;
    if (strona) { w.zwyciezca = strona === 'a' ? A.id : B.id; w.przegrany = strona === 'a' ? B.id : A.id; }
    return w;
  };

  for (const m of r.mecze) if (m.grupa) poId.set(m.id, dolicz(m, m.a, m.b));
  const tabele = r.mecze.length === 0 ? [] : literyGrup(r.ustawienia).map((g): TabelaGrupy => {
    const mecze = Array.from(poId.values()).filter((m) => m.grupa === g);
    const komplet = mecze.length > 0 && mecze.every((m) => m.rozstrzygniety);
    const wiersze = zastosujKolejnoscReczna(posortujTabele(obliczTabele(
      mecze.filter((m) => m.bramki && m.rozstrzygniety).map((m) => ({
        status: 'zakonczony' as const, druzynaAId: m.a, druzynaBId: m.b,
        wynikA: m.bramki!.a, wynikB: m.bramki!.b, zwyciezcaId: m.zwyciezca,
      })),
      r.druzyny.filter((d) => d.grupa === g), { punktyZaWygrana: 3, punktyZaRemis: 1 },
    )), r.kolejnoscGrup[g]);
    const miejsca = miejscaWTabeli(wiersze);
    // Shared 1st, 2nd or 2nd/3rd place decides who goes where, so a tie there
    // waits for the organiser instead of being settled by the alphabet.
    return { grupa: g, wiersze, komplet, remisOAwans: komplet && [1, 2].some((i) => miejsca[i] === miejsca[i - 1]) };
  });
  const zeZrodla = (z?: Zrodlo): string | undefined => {
    if (!z) return undefined;
    if (z.typ === 'mecz') { const m = poId.get(z.mecz); return z.przegrany ? m?.przegrany : m?.zwyciezca; }
    const t = tabele.find((x) => x.grupa === z.grupa);
    return t?.komplet && !t.remisOAwans ? t.wiersze[z.miejsce - 1]?.druzynaId : undefined;
  };
  // Stored in round order, so every source is already resolved here.
  for (const m of r.mecze) if (!m.grupa) poId.set(m.id, dolicz(m, zeZrodla(m.zrodloA), zeZrodla(m.zrodloB)));
  return { mecze: r.mecze.map((m) => poId.get(m.id)!), poId, tabele };
}

/** Why this result (or group order) cannot change now; null when it can. */
export function blokadaZmiany(r: Rozgrywki, cel: { mecz?: Mecz; grupa?: string }): string | null {
  const grupa = cel.grupa ?? cel.mecz?.grupa;
  const zalezne = r.mecze.filter((m) => [m.zrodloA, m.zrodloB].some((z) => z && (z.typ === 'grupa' ? z.grupa === grupa : z.mecz === cel.mecz?.id)));
  const zajety = zalezne.find(rozstrzygnietyRecznie);
  return zajety ? `Najpierw wyczyść wynik późniejszego meczu (${NAZWA_RUNDY[zajety.runda]}), bo zależy od tego.` : null;
}

export function zmienMecz(r: Rozgrywki, id: string, zmiana: Partial<Mecz>): Rozgrywki {
  const m = r.mecze.find((x) => x.id === id);
  if (!m) throw new Error('Nie ma takiego meczu.');
  if ('wynik' in zmiana || 'walkowerDla' in zmiana || 'nieodbyty' in zmiana) {
    const p = policz(r).poId.get(id)!;
    if (!p.druzynaA || !p.druzynaB) throw new Error('Nie wiadomo jeszcze, kto gra w tym meczu.');
    const blokada = blokadaZmiany(r, { mecz: m });
    if (blokada) throw new Error(blokada);
    const w = zmiana.wynik;
    if (w && !m.grupa && w.a === w.b && (w.karneA ?? 0) === (w.karneB ?? 0)) throw new Error('W fazie pucharowej remis rozstrzygają karne. Wpisz ich wynik.');
    if (zmiana.nieodbyty && !m.grupa) throw new Error('W fazie pucharowej ktoś musi awansować. Przyznaj walkower.');
  }
  if (zmiana.godzinaId) {
    const g = r.godziny.find((x) => x.id === zmiana.godzinaId);
    const okno = oknoRundy(r.ustawienia, m.runda);
    if (!g) throw new Error('Nie ma takiej godziny.');
    if (r.mecze.some((x) => x.id !== id && x.godzinaId === g.id)) throw new Error('Ta godzina jest już zajęta.');
    if (g.data < okno.od || g.data > okno.do) throw new Error('Ta godzina jest poza terminem tej rundy.');
  }
  return { ...r, mecze: r.mecze.map((x) => (x.id === id ? { ...x, ...zmiana } : x)) };
}

/** Swaps a team for a reserve one. Only before its first decided match: later
 *  the newcomer would inherit points it never won. */
export function zastapDruzyne(r: Rozgrywki, stara: string, nowa: string): Rozgrywki {
  const s = r.druzyny.find((d) => d.id === stara);
  if (!s?.grupa) throw new Error('Tej drużyny nie ma w grupach.');
  if (r.druzyny.find((d) => d.id === nowa)?.status !== 'rezerwowa') throw new Error('Zastąpić może tylko drużyna rezerwowa.');
  if (r.mecze.some((m) => (m.a === stara || m.b === stara) && rozstrzygnietyRecznie(m))) throw new Error('Drużyna ma już wynik. Wycofaj ją: pozostałe mecze przegra walkowerem.');
  return {
    ...r, kolejnoscGrup: { ...r.kolejnoscGrup, [s.grupa]: [] },
    druzyny: r.druzyny.map((d) => (d.id === stara ? { ...d, status: 'wycofana', grupa: undefined } : d.id === nowa ? { ...d, status: 'potwierdzona', grupa: s.grupa } : d)),
    mecze: r.mecze.map((m) => ({ ...m, a: m.a === stara ? nowa : m.a, b: m.b === stara ? nowa : m.b })),
  };
}

// ── Slot pool ───────────────────────────────────────────────────────────────
export const zajeteGodziny = (r: Rozgrywki) => new Set(r.mecze.flatMap((m) => (m.godzinaId ? [m.godzinaId] : [])));
export function wolneGodziny(r: Rozgrywki, od: string, doDnia: string): Godzina[] {
  const zajete = zajeteGodziny(r);
  const tak = new Set(r.obiekty.filter((o) => o.status === 'tak').map((o) => o.id));
  return r.godziny.filter((g) => g.data >= od && g.data <= doDnia && !zajete.has(g.id) && tak.has(g.obiektId))
    .sort((x, y) => `${x.data}${x.od}`.localeCompare(`${y.data}${y.od}`));
}
/** Weekly hours of a venue between two days; ones already there are skipped. */
export function dodajGodziny(r: Rozgrywki, p: { obiektId: string; dzien: number; od: string; ile: number; odDnia: string; doDnia: string }): Rozgrywki {
  const [h, min] = p.od.split(':').map(Number);
  if (h + p.ile > 24) throw new Error('Godziny wychodzą poza północ.');
  const juz = new Set(r.godziny.map((g) => `${g.obiektId}|${g.data}|${g.od}`));
  const nowe: Godzina[] = [];
  for (let d = p.odDnia; d <= p.doDnia; d = dodajDni(d, 1)) {
    if (dzienTygodnia(d) !== p.dzien) continue;
    for (let i = 0; i < p.ile; i++) {
      const od = `${String(h + i).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
      if (!juz.has(`${p.obiektId}|${d}|${od}`)) nowe.push({ id: noweId(), obiektId: p.obiektId, data: d, od });
    }
  }
  return { ...r, godziny: [...r.godziny, ...nowe] };
}

export interface ZapasGodzin { okno: OknoRundy; mecze: number; wolne: number; brakuje: number }
/** Free hours against matches still without a slot. Captains need a choice,
 *  so the target is one and a half free hour per match. */
export function zapasGodzin(r: Rozgrywki, dzis: string): ZapasGodzin[] {
  const pol = r.mecze.length ? policz(r).mecze : null;
  const ile: Record<Runda, number> = { G1: r.ustawienia.liczbaDruzyn / 2, G2: r.ustawienia.liczbaDruzyn / 2, G3: r.ustawienia.liczbaDruzyn / 2, R16: 8, QF: 4, SF: 2, M3: 1, F: 1 };
  return kalendarz(r.ustawienia).filter((o) => o.do >= dzis).map((okno) => {
    const mecze = pol
      ? pol.filter((m) => okno.rundy.includes(m.runda) && !m.rozstrzygniety && !m.termin).length
      : okno.rundy.reduce((s, x) => s + ile[x], 0);
    const wolne = wolneGodziny(r, okno.od > dzis ? okno.od : dzis, okno.do).length;
    // The final day is one booking, so it needs exactly as many hours as matches.
    const cel = okno.rundy.includes('F') ? mecze : Math.ceil(mecze * 1.5);
    return { okno, mecze, wolne, brakuje: Math.max(0, cel - wolne) };
  });
}

// ── What to do today ────────────────────────────────────────────────────────
export interface Sprawa { klucz: string; pilne: boolean; tekst: string; gdzie: 'druzyny' | 'obiekty' | 'mecze' | 'tabele' | 'plan'; meczId?: string }

export function sprawyNaDzis(r: Rozgrywki, teraz: { data: string; godzina: string }): Sprawa[] {
  const { ustawienia: u } = r;
  const dzis = teraz.data;
  const s: Sprawa[] = [];
  const p = policz(r);
  for (const m of p.mecze) {
    if (m.rozstrzygniety || !m.druzynaA || !m.druzynaB) continue;
    const okno = oknoRundy(u, m.runda);
    const para = `${m.opisA} – ${m.opisB}`;
    if (m.termin && (m.termin.data < dzis || (m.termin.data === dzis && m.termin.od < teraz.godzina))) s.push({ klucz: `w-${m.id}`, pilne: true, gdzie: 'mecze', meczId: m.id, tekst: `Wpisz wynik: ${para}` });
    else if (dzis > okno.do) s.push({ klucz: `o-${m.id}`, pilne: true, gdzie: 'mecze', meczId: m.id, tekst: `Runda minęła bez meczu: ${para}` });
    else if (!m.termin && dzis > okno.wyborDo) s.push({ klucz: `t-${m.id}`, pilne: true, gdzie: 'mecze', meczId: m.id, tekst: `Wyznacz termin, kapitanowie nie wybrali: ${para}` });
    else if (!m.termin && dzis >= okno.od) s.push({ klucz: `c-${m.id}`, pilne: false, gdzie: 'mecze', meczId: m.id, tekst: `Czeka na termin do ${krotkaData(okno.wyborDo)}: ${para}` });
    else if (m.termin?.data === dodajDni(dzis, 1)) s.push({ klucz: `j-${m.id}`, pilne: false, gdzie: 'mecze', meczId: m.id, tekst: `Jutro o ${m.termin.od}, potwierdź u kapitanów: ${para}` });
  }
  for (const t of p.tabele) if (t.remisOAwans) s.push({ klucz: `r-${t.grupa}`, pilne: true, gdzie: 'tabele', tekst: `Grupa ${t.grupa}: remis o miejsce, ustal kolejność` });
  for (const z of zapasGodzin(r, dzis)) {
    if (z.brakuje > 0 && z.okno.od <= dodajDni(dzis, 21)) s.push({ klucz: `g-${z.okno.od}`, pilne: z.wolne < z.mecze, gdzie: 'obiekty', tekst: `${z.okno.nazwa}: ${z.wolne} wolnych godzin na ${withCount(z.mecze, 'mecz', 'mecze', 'meczów')} bez terminu, dołóż ${z.brakuje}` });
  }
  for (const z of r.zadania) if (!z.zrobione && z.termin && z.termin <= dodajDni(dzis, 7)) s.push({ klucz: `z-${z.id}`, pilne: z.termin < dzis, gdzie: 'plan', tekst: `${z.tekst} (do ${krotkaData(z.termin)})` });
  const male = potwierdzone(r).filter((d) => d.osoby < u.minOsob);
  if (male.length) s.push({ klucz: 'skladymale', pilne: false, gdzie: 'druzyny', tekst: `${withCount(male.length, 'potwierdzona drużyna ma', 'potwierdzone drużyny mają', 'potwierdzonych drużyn ma')} mniej niż ${u.minOsob} osób` });
  return s.sort((x, y) => Number(y.pilne) - Number(x.pilne));
}

/** Text for the captains of one match, to paste into their chat. */
export function wiadomoscDoKapitanow(r: Rozgrywki, id: string, dzis: string): string {
  const m = policz(r).poId.get(id)!;
  const okno = oknoRundy(r.ustawienia, m.runda);
  const naglowek = `${NAZWA_RUNDY[m.runda]}${m.grupa ? `, grupa ${m.grupa}` : ''}: ${m.opisA} – ${m.opisB}`;
  if (m.termin) return `${naglowek}\nGracie ${krotkaData(m.termin.data)} o ${m.termin.od}, ${m.termin.miejsce}.\nPotwierdźcie obaj, że będziecie. Po meczu wyślijcie wynik.`;
  const miejsca = new Map(r.obiekty.map((o) => [o.id, o.nazwa]));
  const wolne = wolneGodziny(r, okno.od > dzis ? okno.od : dzis, okno.do);
  return [naglowek, `Mecz do rozegrania do ${krotkaData(okno.do)}. Termin wybierzcie wspólnie do ${krotkaData(okno.wyborDo)}, potem wyznacza go organizator.`,
    wolne.length ? 'Wolne godziny:' : 'Napiszcie, kiedy możecie. Wolne godziny podam osobno.',
    ...wolne.map((g) => `• ${krotkaData(g.data)} ${g.od}, ${miejsca.get(g.obiektId) ?? ''}`)].join('\n');
}

// ── New document ────────────────────────────────────────────────────────────
const ZADANIA: [number, string][] = [
  [-84, 'Regulamin i osoba odpowiedzialna za rozgrywki'],
  [-77, 'Pierwsze dwa obiekty na „tak”'],
  [-70, 'Ośmiu kapitanów na „tak”'],
  [-63, 'Start zapisów'],
  [-35, 'Obiekt na dzień finałowy zarezerwowany'],
  [-21, 'Decyzja: pełna albo mniejsza liczba drużyn'],
  [-14, 'Składy kompletne, lista rezerwowa ustalona'],
  [-10, 'Losowanie grup'],
  [-7, 'Terminy pierwszej kolejki, potwierdzenie od kapitanów'],
  [42, 'Sędziowie i pomoc medyczna na dzień finałowy'],
];
export function noweRozgrywki(start: string): Rozgrywki {
  return {
    ustawienia: { start, liczbaDruzyn: 32, dniNaWybor: 5, minOsob: 8, zasady: '' },
    druzyny: [], strzelcy: [], obiekty: [], godziny: [], mecze: [], kolejnoscGrup: {},
    zadania: ZADANIA.map(([dni, tekst]) => ({ id: noweId(), tekst, termin: dodajDni(start, dni), zrobione: false })),
    koszty: [
      ...['Puchary i medale', 'Piłki i znaczniki', 'Ubezpieczenie OC', 'Sędziowie na finały', 'Pomoc medyczna na finały', 'Plakaty i reklama']
        .map((nazwa) => ({ id: noweId(), nazwa, kwotaZl: 0, kto: 'organizator' as const })),
      { id: noweId(), nazwa: 'Obiekt na dzień finałowy', kwotaZl: 0, kto: 'zrzutka' },
    ],
  };
}
/** Fills in whatever an older saved document lacks. */
export function wczytajDokument(dane: unknown, dzis: string): Rozgrywki {
  const d = (dane ?? {}) as Partial<Rozgrywki>;
  const wzor = noweRozgrywki(d.ustawienia?.start ?? najblizszyPoniedzialek(dzis));
  return { ...wzor, ...d, ustawienia: { ...wzor.ustawienia, ...d.ustawienia } };
}

/** Moves the whole calendar; undone tasks move along. */
export function zmienStart(r: Rozgrywki, start: string): Rozgrywki {
  if (dzienTygodnia(start) !== 1) throw new Error('Rozgrywki zaczynają się w poniedziałek.');
  if (r.mecze.some((m) => maTermin(m) || rozstrzygnietyRecznie(m))) throw new Error('Mecze mają już terminy, więc startu nie da się przesunąć.');
  const dni = Math.round((Date.parse(start) - Date.parse(r.ustawienia.start)) / 86400000);
  return { ...r, ustawienia: { ...r.ustawienia, start }, zadania: r.zadania.map((z) => (z.zrobione || !z.termin ? z : { ...z, termin: dodajDni(z.termin, dni) })) };
}
