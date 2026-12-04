// PRZESUNIĘCIE TERMINARZA W TRAKCIE TURNIEJU (2026-12-04, próba Lubonia).
// Turniej z harmonogramem na kartce i tak się spóźnia: mecz przeciąga się
// o pięć minut, dekoracja trwa dłużej. Do tej pory terminarz przesuwał się
// tylko przy dodawaniu przerwy (`przesuniecieZaPrzerwe`), a każde inne
// opóźnienie znaczyło przepisanie godzin mecz po meczu.
//
// Reguła: wszystkie ZAPLANOWANE mecze od wskazanego (po godzinie, nie po
// numerze) i wszystkie przerwy, które zaczynają się nie wcześniej niż on,
// przesuwają się o tyle samo minut. Kolejność i odstępy zostają. Mecze
// w toku i rozegrane stoją w miejscu: ich godzina to już historia.
//
// Cofnięcie przesuwa z powrotem TE SAME mecze i przerwy o tyle samo, ale
// tylko te, które dalej czekają: mecz rozpoczęty po przesunięciu zachowuje
// godzinę, o której naprawdę się zaczął.
import type { TurniejMecz, TurniejPrzerwa } from '@/types';

type MeczDoPrzesuniecia = Pick<TurniejMecz, 'id' | 'numer' | 'zaplanowanyAt' | 'status'>;

export interface PrzesuniecieTerminarza {
  minuty: number;
  mecze: { id: string; zaplanowanyAt: string }[];
  przerwy: (TurniejPrzerwa & { odAt: string; doAt: string })[];
}

/** Zapis ostatniego przesunięcia, żeby dało się je cofnąć (także po odświeżeniu). */
export interface ZapisPrzesuniecia {
  minuty: number;
  odNumeru: number;
  meczIds: string[];
  przerwyIds: string[];
  /** ISO, kiedy przesunięto. */
  kiedy: string;
}

const plusMinuty = (iso: string, minuty: number) =>
  new Date(new Date(iso).getTime() + minuty * 60_000).toISOString();

/** Mecze, od których można przesuwać: zaplanowane, z godziną, po godzinie. */
export function meczeDoPrzesuniecia<M extends MeczDoPrzesuniecia>(mecze: readonly M[]): M[] {
  return mecze
    .filter((m) => m.status === 'zaplanowany' && !!m.zaplanowanyAt)
    .sort((a, b) => (a.zaplanowanyAt! < b.zaplanowanyAt! ? -1 : a.zaplanowanyAt! > b.zaplanowanyAt! ? 1 : a.numer - b.numer));
}

export function przesuniecieTerminarza(
  mecze: readonly MeczDoPrzesuniecia[],
  przerwy: readonly TurniejPrzerwa[],
  odMeczuId: string,
  minuty: number,
): PrzesuniecieTerminarza {
  const kolejka = meczeDoPrzesuniecia(mecze);
  const od = kolejka.find((m) => m.id === odMeczuId);
  if (!od || !Number.isFinite(minuty) || minuty === 0) return { minuty: 0, mecze: [], przerwy: [] };
  const prog = new Date(od.zaplanowanyAt!).getTime();
  return {
    minuty,
    mecze: kolejka
      .filter((m) => new Date(m.zaplanowanyAt!).getTime() >= prog)
      .map((m) => ({ id: m.id, zaplanowanyAt: plusMinuty(m.zaplanowanyAt!, minuty) })),
    przerwy: przerwy
      .filter((p) => new Date(p.odAt).getTime() >= prog)
      .map((p) => ({ ...p, odAt: plusMinuty(p.odAt, minuty), doAt: plusMinuty(p.doAt, minuty) })),
  };
}

/** Odwrotność zapisanego przesunięcia, policzona na OBECNYM stanie terminarza. */
export function cofniecieTerminarza(
  zapis: ZapisPrzesuniecia,
  mecze: readonly MeczDoPrzesuniecia[],
  przerwy: readonly TurniejPrzerwa[],
): PrzesuniecieTerminarza {
  const meczIds = new Set(zapis.meczIds);
  const przerwyIds = new Set(zapis.przerwyIds);
  const minuty = -zapis.minuty;
  return {
    minuty,
    mecze: mecze
      .filter((m) => meczIds.has(m.id) && m.status === 'zaplanowany' && !!m.zaplanowanyAt)
      .map((m) => ({ id: m.id, zaplanowanyAt: plusMinuty(m.zaplanowanyAt!, minuty) })),
    przerwy: przerwy
      .filter((p) => przerwyIds.has(p.id))
      .map((p) => ({ ...p, odAt: plusMinuty(p.odAt, minuty), doAt: plusMinuty(p.doAt, minuty) })),
  };
}

/** „+10 min” / „−5 min”: znak minus to prawdziwy minus, nie dywiz. */
export function opisMinut(minuty: number): string {
  return `${minuty > 0 ? '+' : '−'}${Math.abs(minuty)} min`;
}

export const kluczPrzesuniecia = (turniejId: string) => `bojo-przesuniecie-terminarza-${turniejId}`;
