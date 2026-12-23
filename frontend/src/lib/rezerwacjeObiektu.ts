// Venue bookings (migration 226): types and pure logic of the owner's
// schedule. No Supabase here, so everything below is unit-tested and shared by
// the real data source and the demo one (`rezerwacjeObiektuPokaz.ts`).
//
// Times are Polish wall-clock strings "HH:MM", dates "YYYY-MM-DD"; the end of
// the day is "24:00" (Postgres accepts it in a `time` column).

export interface UstawieniaObiektu {
  wymagaTelefonu: boolean;
  wymagaEmail: boolean;
  wymagaKonta: boolean;
  autoPotwierdzanie: boolean;
}

export interface BoiskoObiektu { id: string; nazwa: string; czesci: number }

export interface PozycjaCennika {
  boiskoId: string;
  /** 1 = Monday … 7 = Sunday */
  dzien: number;
  od: string;
  do: string;
  /** Price per hour. */
  cenaGrosze: number;
}

export type StatusRezerwacji = 'prosba' | 'potwierdzona' | 'odmowiona' | 'odwolana';

export interface RezerwacjaObiektu {
  id: string;
  boiskoId: string;
  data: string;
  od: string;
  do: string;
  /** Part of a divisible court; `null` = the whole court. */
  czesc: number | null;
  rodzaj: 'rezerwacja' | 'blokada';
  status: StatusRezerwacji;
  seriaId: string | null;
  nazwa: string;
  telefon: string | null;
  email: string | null;
  notatka: string | null;
  eventId: string | null;
  cenaGrosze: number;
  oplacona: boolean;
  /** A player's request: after this moment it expires on its own. */
  waznaDo: string | null;
}

export interface PanelObiektuDane {
  id: string;
  nazwa: string;
  adres: string;
  ustawienia: UstawieniaObiektu;
  boiska: BoiskoObiektu[];
  cennik: PozycjaCennika[];
}

export interface NowaRezerwacja {
  boiskoId: string;
  data: string;
  od: string;
  do: string;
  czesc: number | null;
  rodzaj: 'rezerwacja' | 'blokada';
  nazwa: string;
  telefon: string;
  email: string;
  notatka: string;
  /** `null` = let the price list decide. */
  cenaGrosze: number | null;
  coIleDni: 1 | 7 | null;
  doDnia: string | null;
}

export type ZmianaRezerwacji = Partial<Pick<RezerwacjaObiektu,
  'boiskoId' | 'data' | 'od' | 'do' | 'czesc' | 'nazwa' | 'telefon' | 'email' | 'notatka' | 'cenaGrosze' | 'oplacona' | 'status'>>;

export interface WynikDodania { dodane: number; zajete: string[] }

/** Everything the owner's panel does with data. Two implementations: Supabase
 *  and an in-memory demo, so the screen cannot tell them apart. */
export interface ZrodloGrafiku {
  wczytaj(): Promise<PanelObiektuDane | null>;
  rezerwacje(od: string, doDnia: string): Promise<RezerwacjaObiektu[]>;
  dodaj(n: NowaRezerwacja, pominZajete: boolean): Promise<WynikDodania>;
  zmien(id: string, zmiana: ZmianaRezerwacji): Promise<void>;
  /** Cancels this booking and every later one of the same series. */
  odwolajNastepne(r: RezerwacjaObiektu): Promise<void>;
  zapiszCennik(boiska: string[], pozycje: Omit<PozycjaCennika, 'boiskoId'>[]): Promise<void>;
  zapiszUstawienia(u: UstawieniaObiektu): Promise<void>;
  dodajBoisko(nazwa: string, czesci: number, kolejnosc: number): Promise<void>;
  zmienBoisko(id: string, zmiana: { nazwa: string; czesci: number }): Promise<void>;
  usunBoisko(id: string): Promise<void>;
}

export const KOMUNIKAT_ZAJETE = 'Ten termin jest już zajęty.';

// ---------------------------------------------------------------- time & dates

export const naMinuty = (g: string): number => Number(g.slice(0, 2)) * 60 + Number(g.slice(3, 5));
export const zMinut = (m: number): string =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

const utc = (data: string) => new Date(`${data}T00:00:00Z`);
export function dodajDni(data: string, ile: number): string {
  const d = utc(data);
  d.setUTCDate(d.getUTCDate() + ile);
  return d.toISOString().slice(0, 10);
}
/** 1 = Monday … 7 = Sunday, like `isodow` in the database. */
export const dzienTygodnia = (data: string): number => utc(data).getUTCDay() || 7;
export const poczatekTygodnia = (data: string): string => dodajDni(data, 1 - dzienTygodnia(data));

export function formatDnia(data: string, opcje: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('pl-PL', { ...opcje, timeZone: 'UTC' }).format(utc(data));
}

export const DNI = ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'] as const;

/** Whole zlotys without decimals: the schedule has no room for ",00". */
export const zlKrotko = (grosze: number): string =>
  `${grosze % 100 === 0 ? (grosze / 100).toLocaleString('pl-PL') : (grosze / 100).toFixed(2).replace('.', ',')} zł`;

// --------------------------------------------------------------------- prices

/** Same rule as `cena_terminu_obiektu()` in the database: `null` when any
 *  minute falls outside opening hours. `czesci` > 1 prices one part of a
 *  divisible court proportionally. */
export function cenaTerminu(cennik: PozycjaCennika[], boiskoId: string, data: string, od: string, doGodz: string, czesci = 1): number | null {
  const a = naMinuty(od), b = naMinuty(doGodz), dzien = dzienTygodnia(data);
  let minuty = 0, suma = 0;
  for (const p of cennik) {
    if (p.boiskoId !== boiskoId || p.dzien !== dzien) continue;
    const m = Math.min(b, naMinuty(p.do)) - Math.max(a, naMinuty(p.od));
    if (m > 0) { minuty += m; suma += m * p.cenaGrosze; }
  }
  return minuty === b - a && b > a ? Math.round(Math.round(suma / 60) / czesci) : null;
}

/** Hours of a week as a grid `[day 0-6][hour 0-23] = price | null`. */
export type SiatkaCennika = (number | null)[][];

export function cennikNaSiatke(pozycje: Omit<PozycjaCennika, 'boiskoId'>[]): SiatkaCennika {
  const s: SiatkaCennika = Array.from({ length: 7 }, () => Array<number | null>(24).fill(null));
  for (const p of pozycje) {
    for (let h = Math.floor(naMinuty(p.od) / 60); h < naMinuty(p.do) / 60; h++) s[p.dzien - 1][h] = p.cenaGrosze;
  }
  return s;
}

export function siatkaNaCennik(siatka: SiatkaCennika): Omit<PozycjaCennika, 'boiskoId'>[] {
  const wynik: Omit<PozycjaCennika, 'boiskoId'>[] = [];
  siatka.forEach((godziny, d) => {
    for (let h = 0; h < 24;) {
      const cena = godziny[h];
      let k = h + 1;
      while (k < 24 && godziny[k] === cena) k++;
      if (cena !== null) wynik.push({ dzien: d + 1, od: zMinut(h * 60), do: zMinut(k * 60), cenaGrosze: cena });
      h = k;
    }
  });
  return wynik;
}

// ------------------------------------------------------------------ occupancy

export const zajmujeTermin = (r: RezerwacjaObiektu): boolean => r.status === 'prosba' || r.status === 'potwierdzona';

/** Do two bookings fight for the same piece of the same court? Mirrors the
 *  EXCLUDE constraint; the database has the last word. */
export function koliduje(
  a: Pick<RezerwacjaObiektu, 'boiskoId' | 'data' | 'od' | 'do' | 'czesc'>,
  b: Pick<RezerwacjaObiektu, 'boiskoId' | 'data' | 'od' | 'do' | 'czesc'>,
): boolean {
  return a.boiskoId === b.boiskoId && a.data === b.data && a.od < b.do && a.do > b.od
    && (a.czesc === null || b.czesc === null || a.czesc === b.czesc);
}

export type RodzajKafla = 'prosba' | 'mecz' | 'stala' | 'pojedyncza' | 'blokada';

export function rodzajKafla(r: RezerwacjaObiektu): RodzajKafla {
  if (r.rodzaj === 'blokada') return 'blokada';
  if (r.status === 'prosba') return 'prosba';
  if (r.eventId) return 'mecz';
  return r.seriaId ? 'stala' : 'pojedyncza';
}

export const OPIS_KAFLA: Record<RodzajKafla, string> = {
  prosba: 'Prośba o termin',
  mecz: 'Mecz z Bojo',
  stala: 'Stała rezerwacja',
  pojedyncza: 'Rezerwacja',
  blokada: 'Blokada',
};

export interface Podsumowanie {
  otwarteMin: number;
  zajeteMin: number;
  przychodGrosze: number;
  doZaplatyGrosze: number;
}

/** Totals for the given courts and days. A half-court booking counts as half
 *  of the time; a blocked hour is not on sale, so it leaves the opening hours. */
export function podsumuj(dane: PanelObiektuDane, boiska: string[], dni: string[], rezerwacje: RezerwacjaObiektu[]): Podsumowanie {
  const wynik: Podsumowanie = { otwarteMin: 0, zajeteMin: 0, przychodGrosze: 0, doZaplatyGrosze: 0 };
  const czesci = new Map(dane.boiska.map((b) => [b.id, b.czesci]));
  for (const dzien of dni) {
    const dt = dzienTygodnia(dzien);
    for (const p of dane.cennik) {
      if (p.dzien === dt && boiska.includes(p.boiskoId)) wynik.otwarteMin += naMinuty(p.do) - naMinuty(p.od);
    }
  }
  for (const r of rezerwacje) {
    if (r.status !== 'potwierdzona' || !boiska.includes(r.boiskoId) || !dni.includes(r.data)) continue;
    const udzial = r.czesc === null ? 1 : 1 / (czesci.get(r.boiskoId) ?? 1);
    if (r.rodzaj === 'blokada') {
      for (const p of dane.cennik) {
        if (p.boiskoId !== r.boiskoId || p.dzien !== dzienTygodnia(r.data)) continue;
        const m = Math.min(naMinuty(r.do), naMinuty(p.do)) - Math.max(naMinuty(r.od), naMinuty(p.od));
        if (m > 0) wynik.otwarteMin -= m * udzial;
      }
      continue;
    }
    wynik.zajeteMin += (naMinuty(r.do) - naMinuty(r.od)) * udzial;
    wynik.przychodGrosze += r.cenaGrosze;
    if (!r.oplacona) wynik.doZaplatyGrosze += r.cenaGrosze;
  }
  return wynik;
}

export const oblozenie = (p: Podsumowanie): number =>
  p.otwarteMin > 0 ? Math.min(100, Math.round((p.zajeteMin / p.otwarteMin) * 100)) : 0;

/** Visible hour range: opening hours of the shown days stretched by anything
 *  booked outside them, so no booking is ever off the grid. */
export function zakresGodzin(cennik: PozycjaCennika[], boiska: string[], dni: string[], rezerwacje: RezerwacjaObiektu[]): [number, number] {
  const dt = dni.map(dzienTygodnia);
  const odcinki = [
    ...cennik.filter((p) => boiska.includes(p.boiskoId) && dt.includes(p.dzien)),
    ...rezerwacje.filter((r) => boiska.includes(r.boiskoId) && dni.includes(r.data) && zajmujeTermin(r)),
  ];
  if (odcinki.length === 0) return [8, 22];
  const od = Math.floor(Math.min(...odcinki.map((o) => naMinuty(o.od))) / 60);
  const doG = Math.ceil(Math.max(...odcinki.map((o) => naMinuty(o.do))) / 60);
  return doG - od < 6 ? [Math.max(0, Math.min(od, 18)), Math.max(doG, Math.min(od, 18) + 6)] : [od, doG];
}
