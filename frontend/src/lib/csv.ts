/**
 * Eksport tabel analityki do CSV (otwiera się w Excelu i Arkuszach Google).
 *
 * Średnik zamiast przecinka i BOM na początku: polski Excel bez nich wrzuca cały
 * wiersz do jednej kolumny i psuje „ł”, „ż”. Komórki zaczynające się od `=`, `+`,
 * `-`, `@` dostają apostrof: nazwa drużyny czy turnieju pochodzi od ludzi, a arkusz
 * potraktowałby ją jak formułę.
 */

export interface KolumnaCsv<T> {
  naglowek: string;
  wartosc: (wiersz: T) => unknown;
}

const SEPARATOR = ';';

export function komorkaCsv(v: unknown): string {
  if (v === null || v === undefined) return '';
  let tekst = typeof v === 'number'
    ? (Number.isFinite(v) ? String(v).replace('.', ',') : '')
    : typeof v === 'boolean' ? (v ? 'tak' : 'nie') : String(v);
  if (/^[=+\-@\t\r]/.test(tekst) && typeof v !== 'number') tekst = `'${tekst}`;
  return /[";\r\n]/.test(tekst) ? `"${tekst.replace(/"/g, '""')}"` : tekst;
}

export function doCsv<T>(kolumny: readonly KolumnaCsv<T>[], wiersze: readonly T[]): string {
  const linie = [kolumny.map((k) => komorkaCsv(k.naglowek)).join(SEPARATOR)];
  for (const w of wiersze) linie.push(kolumny.map((k) => komorkaCsv(k.wartosc(w))).join(SEPARATOR));
  return `﻿${linie.join('\r\n')}\r\n`;
}

/** Bezpieczna nazwa pliku: „turnieje-2026-12-15.csv”. */
export function nazwaPlikuCsv(nazwa: string, dzien: string): string {
  const baza = nazwa.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'eksport';
  return `${baza}-${dzien}.csv`;
}

/** Pobranie pliku w przeglądarce. */
export function pobierzCsv(tekst: string, nazwaPliku: string): void {
  const url = URL.createObjectURL(new Blob([tekst], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nazwaPliku;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
