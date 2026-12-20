// Name suggestion for a new match: "Sobotnia piłka · Orlik Rataje".
//
// Lovable audit C5: the title sat at the bottom of the last step, marked
// optional and with nothing to start from, so nearly every match ended up as
// "Piłka nożna 7v7" and a crew with two games a week could not tell them
// apart on the list. The suggestion is built from what the organiser has
// already chosen (day and place) and is never saved on its own: it fills the
// field only after a tap, so the placeholder still tells the truth about the
// name used when the field stays empty.

/** Sport → noun used in the name, with its grammatical gender. */
const RZECZOWNIK: Record<string, { slowo: string; rodzaj: 'm' | 'z' }> = {
  'piłka nożna': { slowo: 'piłka', rodzaj: 'z' },
  futsal: { slowo: 'futsal', rodzaj: 'm' },
  siatkówka: { slowo: 'siatkówka', rodzaj: 'z' },
  'siatkówka plażowa': { slowo: 'siatkówka plażowa', rodzaj: 'z' },
  koszykówka: { slowo: 'koszykówka', rodzaj: 'z' },
  'piłka ręczna': { slowo: 'piłka ręczna', rodzaj: 'z' },
};

// Index = Date.getDay() (0 = Sunday).
const DNI_Z = ['Niedzielna', 'Poniedziałkowa', 'Wtorkowa', 'Środowa', 'Czwartkowa', 'Piątkowa', 'Sobotnia'];
const DNI_M = ['Niedzielny', 'Poniedziałkowy', 'Wtorkowy', 'Środowy', 'Czwartkowy', 'Piątkowy', 'Sobotni'];

/**
 * @param sport  `events.sport`
 * @param data   `YYYY-MM-DD`, as `events.date`; empty → no suggestion
 * @param miejsce short place name (venue or own name); optional
 */
export function podpowiedzNazwyMeczu(sport: string, data: string, miejsce?: string | null): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data ?? '');
  if (!m) return null;
  // Noon, so no time zone can move the date to the neighbouring day.
  const dzien = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12).getDay();
  const r = RZECZOWNIK[sport] ?? { slowo: 'gra', rodzaj: 'z' as const };
  const przymiotnik = (r.rodzaj === 'z' ? DNI_Z : DNI_M)[dzien];
  const nazwa = `${przymiotnik} ${r.slowo}`;
  const gdzie = (miejsce ?? '').split(',')[0].trim();
  const wynik = gdzie ? `${nazwa} · ${gdzie}` : nazwa;
  // Same limit as the title field (`LIMIT_TYTULU`).
  return wynik.length > 80 ? nazwa : wynik;
}
