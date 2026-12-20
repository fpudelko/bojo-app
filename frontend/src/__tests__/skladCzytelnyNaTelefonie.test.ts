import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// PR-J (runda 9): X-2, X-10, X-11. `EventDetailClient.tsx` jest monolitem —
// ten sam wzorzec asercji na tekście źródła co `listaRezerwowa.test.ts` dla
// tego samego pliku, bo pełne wyrenderowanie wymagałoby atrapy większości
// aplikacji (auth, supabase, router).
const stronaMeczu = readFileSync(
  resolve(__dirname, '../app/wydarzenia/[id]/EventDetailClient.tsx'), 'utf8');
const bottomNav = readFileSync(resolve(__dirname, '../components/layout/BottomNav.tsx'), 'utf8');
const toast = readFileSync(resolve(__dirname, '../lib/toast.tsx'), 'utf8');
const grupa = readFileSync(resolve(__dirname, '../app/grupy/[id]/GroupDetailClient.tsx'), 'utf8');

describe('X-2: imiona w składzie organizatora nie są ucinane do zera', () => {
  it('brak max-w-[140px] na imieniu — ograniczeniem jest wyłącznie szerokość wiersza', () => {
    expect(stronaMeczu).not.toMatch(/max-w-\[140px\] sm:max-w-\[220px\]/);
  });

  it('akcje przy graczu chowają się pod czerwonym krzyżykiem (właściciel 2026-12-08, zastępuje D-6)', () => {
    expect(stronaMeczu).toContain('title="Usuń albo przenieś na rezerwę"');
    expect(stronaMeczu).toContain('<Trash2 className="h-3.5 w-3.5" /> Usuń z meczu');
    expect(stronaMeczu).toContain('<Clock className="h-3.5 w-3.5" /> Na rezerwę');
  });
});

describe('X-10: toast na telefonie stoi u góry, nie zasłania dolnego arkusza (decyzja D-8)', () => {
  it('kontener na bazie u góry (safe-area), od `md:` wraca na dół', () => {
    expect(toast).toMatch(/top-\[calc\(env\(safe-area-inset-top\)\+0\.75rem\)\].*md:top-auto md:bottom-5/);
  });

  it('animacja wjazdu z góry na bazie, z dołu od `md:`', () => {
    expect(toast).toContain('animate-[slide-down_0.2s_ease-out] md:animate-[slide-up_0.2s_ease-out]');
  });
});

describe('X-11: drobne zdania mówią dokładnie to, co się dzieje', () => {
  it('dolna nawigacja: bez dymków nad ikonami (zasłaniały menu, decyzja 2026-12-05), zakładka nazywa się „Ekipy"', () => {
    expect(bottomNav).not.toContain('Przytrzymaj');
    expect(bottomNav).toContain("label: 'Ekipy'");
  });

  // B3 (audyt Lovable 2026-12): ramka liczy już tylko gości BEZ e-maila
  // (z adresem dostają link i wiadomość o odwołaniu sami), więc zdanie
  // „w składzie / na rezerwie” zniknęło razem z nią. Pilnujemy warunku.
  it('goście bez konta: ramka tylko przy gościach bez e-maila', () => {
    expect(stronaMeczu).toContain('if (gosciBezeMaila.length === 0) return null;');
    expect(stronaMeczu).toMatch(/nie \{n === 1 \? 'dowie' : 'dowiedzą'\} się o odwołaniu/);
  });

  it('odwołany mecz: bez „wolne miejsca"/„Komplet" i bez „Wypisz się z meczu" pod banerem', () => {
    // Closed sign-ups have their own line since 2026-12-20, so the counter also
    // waits for `!event.zapisyZamkniete`.
    expect(stronaMeczu).toMatch(/\{!isCancelled && !event\.zapisyZamkniete && !tylkoBramkarze && \(isFull \|\| freeSpots <= 2 \|\| reserves\.length > 0\) && \(\s*<p className=\{`mt-3 text-sm font-bold/);
    expect(stronaMeczu).toContain('{user && myParticipation && !eventStarted && !isCancelled && (');
  });

  // Review 2026-12-20 (C): closed sign-ups win over "Komplet: dołącz do rezerwy".
  it('zamknięte zapisy: licznik mówi „Zapisy zamknięte”, nie zaprasza do rezerwy', () => {
    expect(stronaMeczu).toMatch(/\{!isCancelled && event\.zapisyZamkniete && \(\s*<p[^>]*data-licznik-zamkniete/);
  });

  it('okno gościa: „Ten zapis już jest na liście" — bez rodzaju, w obu miejscach', () => {
    expect(stronaMeczu).not.toContain('Wcześniej dołączyłeś do tej gry.');
    const wystapienia = stronaMeczu.match(/Ten zapis już jest na liście\./g) ?? [];
    expect(wystapienia.length).toBe(2);
  });

  it('pusty stan ekipy: drugie zdanie „Brak meczów" nie powtarza karty wyżej', () => {
    // Od 2026-12-20 (I1) osoba spoza ekipy nie widzi ani karty, ani tego
    // zdania: ma własną kartę „Nie jesteś w tej ekipie".
    expect(grupa).toMatch(/member && events\.length === 0 && !\(!nextMatch && !ostatniMecz\)/);
    expect(grupa).toContain('Nie jesteś w tej ekipie');
  });
});
