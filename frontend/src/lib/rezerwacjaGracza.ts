// Booking a venue from the player's side (migration 228): types and pure
// logic. What is taken arrives as bare time ranges, never as people.
import {
  cenaTerminu, dodajDni, dzienTygodnia, koliduje, naMinuty, zMinut,
  type BoiskoObiektu, type PozycjaCennika, type UstawieniaObiektu,
} from './rezerwacjeObiektu';
import type { ChwilaWPolsce } from './czasPolski';

export interface ZajetyTermin { boiskoId: string; data: string; od: string; do: string; czesc: number | null }

export interface OfertaObiektu {
  nazwa: string;
  adres: string;
  telefon: string | null;
  ustawienia: UstawieniaObiektu;
  boiska: BoiskoObiektu[];
  cennik: PozycjaCennika[];
  zajete: ZajetyTermin[];
}

export interface WybranyTermin extends ZajetyTermin { cenaGrosze: number }

export interface ProsbaOTermin extends ZajetyTermin { nazwa: string; telefon: string; email: string; notatka: string }

export interface ZrodloRezerwacji {
  wczytaj(): Promise<OfertaObiektu | null>;
  popros(p: ProsbaOTermin): Promise<{ status: 'prosba' | 'potwierdzona' }>;
}

/** Same limits as `popros_o_termin()` in the database. */
export const DNI_NAPRZOD = 60;
export const DLUGOSCI = [60, 90, 120, 180] as const;
export const DLUGOSC_NAPIS: Record<number, string> = { 60: '1 godz.', 90: '1,5 godz.', 120: '2 godz.', 180: '3 godz.' };

/**
 * Free starts of one court on one day. `polowa` asks for a single part of a
 * divisible court and takes the first one free. Past hours are left out.
 */
export function wolneTerminy(
  o: OfertaObiektu, boisko: BoiskoObiektu, data: string, minuty: number, polowa: boolean, teraz: ChwilaWPolsce,
): WybranyTermin[] {
  if (data < teraz.data || data > dodajDni(teraz.data, DNI_NAPRZOD)) return [];
  const dzien = o.cennik.filter((p) => p.boiskoId === boisko.id && p.dzien === dzienTygodnia(data));
  if (dzien.length === 0) return [];
  const start = Math.ceil(Math.min(...dzien.map((p) => naMinuty(p.od))) / 30) * 30;
  const koniec = Math.max(...dzien.map((p) => naMinuty(p.do)));
  const czesci: (number | null)[] = polowa && boisko.czesci > 1 ? Array.from({ length: boisko.czesci }, (_, i) => i + 1) : [null];
  const wynik: WybranyTermin[] = [];
  for (let m = start; m + minuty <= koniec; m += 30) {
    const od = zMinut(m), d = zMinut(m + minuty);
    if (data === teraz.data && od <= teraz.godzina) continue;
    const cena = cenaTerminu(o.cennik, boisko.id, data, od, d, czesci[0] === null ? 1 : boisko.czesci);
    if (cena === null) continue;
    const czesc = czesci.find((c) => !o.zajete.some((z) => koliduje(z, { boiskoId: boisko.id, data, od, do: d, czesc: c })));
    if (czesc !== undefined) wynik.push({ boiskoId: boisko.id, data, od, do: d, czesc, cenaGrosze: cena });
  }
  return wynik;
}

/** First day from `od` on with anything free, for the "nothing left today" hint. */
export function najblizszyWolnyDzien(o: OfertaObiektu, od: string, minuty: number, teraz: ChwilaWPolsce): string | null {
  for (let d = od, i = 0; i <= DNI_NAPRZOD; i++, d = dodajDni(d, 1)) {
    if (o.boiska.some((b) => wolneTerminy(o, b, d, minuty, b.czesci > 1, teraz).length > 0)) return d;
  }
  return null;
}
