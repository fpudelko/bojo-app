import type { Turniej, TurniejMecz, TurniejPrzerwa } from '@/types';
import type { MeczDoKalendarza } from '@/lib/kalendarz';
import { chwilaWPolsce } from '@/lib/czasPolski';
import { czasGryMeczu } from '@/lib/zegarMeczu';

/**
 * A tournament as a calendar entry ("Dodaj do kalendarza" after a team signs up).
 *
 * The END is the end of the last thing in the schedule: the last match
 * (its start plus its playing time) or the last break, whichever is later.
 * The tournament itself has no end time, and a made-up length (90 minutes like
 * a match, or "half a day") would be a lie in someone's calendar.
 *
 * No schedule yet (the usual state while teams are still signing up), or no
 * start time: an all-day entry over the tournament's days. Honest, and the
 * captain can download the file again once the schedule is out: the UID is
 * the same, so the calendar updates the entry instead of adding a second one.
 */
export function turniejDoKalendarza(
  t: Pick<Turniej, 'id' | 'nazwa' | 'dataStartu' | 'dataKonca' | 'godzinaStartu' | 'czasMeczuMin' | 'miejsceNazwa' | 'miejsceAdres'> & Partial<Pick<Turniej, 'czasMeczuPucharMin'>>,
  mecze: (Pick<TurniejMecz, 'zaplanowanyAt' | 'czasGryMin'> & Partial<Pick<TurniejMecz, 'faza'>>)[],
  przerwy: Pick<TurniejPrzerwa, 'doAt'>[],
  url: string,
): MeczDoKalendarza {
  let koniecMs = 0;
  for (const m of mecze) {
    if (!m.zaplanowanyAt) continue;
    const k = new Date(m.zaplanowanyAt).getTime() + czasGryMeczu(m, t) * 60_000;
    if (k > koniecMs) koniecMs = k;
  }
  for (const p of przerwy) {
    const k = new Date(p.doAt).getTime();
    if (k > koniecMs) koniecMs = k;
  }

  const miejsce = [t.miejsceNazwa, t.miejsceAdres].filter(Boolean).join(', ') || null;
  const wspolne = { id: `turniej-${t.id}`, tytul: t.nazwa, data: t.dataStartu, miejsce, url };

  const start = t.godzinaStartu?.slice(0, 5);
  if (start && koniecMs > 0) {
    const koniec = chwilaWPolsce(new Date(koniecMs).toISOString());
    const poStarcie = koniec.data > t.dataStartu || (koniec.data === t.dataStartu && koniec.godzina > start);
    if (poStarcie) {
      return { ...wspolne, godzina: start, godzinaKonca: koniec.godzina, dataKonca: koniec.data };
    }
  }
  return { ...wspolne, godzina: '00:00', calyDzien: true, dataKonca: t.dataKonca || t.dataStartu };
}
