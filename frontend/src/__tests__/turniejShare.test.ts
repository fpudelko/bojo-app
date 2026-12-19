import { describe, it, expect } from 'vitest';
import { doUdostepnieniaTurnieju, linkDoTurnieju } from '@/lib/turniejShare';

describe('linkDoTurnieju', () => {
  it('strips www. from the origin (kanonicznyOrigin)', () => {
    const link = linkDoTurnieju('abc-123', 'https://www.bojo.pl');
    expect(link).toBe('https://bojo.pl/turnieje/abc-123');
  });
});

describe('doUdostepnieniaTurnieju', () => {
  const link = 'https://bojo.pl/turnieje/abc-123';

  it('sends the link alone, with the source marker', () => {
    const dane = doUdostepnieniaTurnieju({ nazwa: 'Turniej Osiedlowy' }, link);
    expect(dane.url).toBe('https://bojo.pl/turnieje/abc-123?z=link');
    // Bez tekstu: nazwę, termin, miejsce i wpisowe pokazuje karta linku
    // (2026-12-19), a tekst powtarzał je trzeci raz w tej samej wiadomości.
    expect(Object.keys(dane).sort()).toEqual(['title', 'url']);
  });

  it('names the tournament in the title', () => {
    expect(doUdostepnieniaTurnieju({ nazwa: 'Turniej Osiedlowy' }, link).title).toBe('Turniej Osiedlowy: turniej w Bojo');
  });
});
