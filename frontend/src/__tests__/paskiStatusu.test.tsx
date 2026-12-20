import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// `EventDetailClient.tsx` jest monolitem (auth, supabase, router, dziesiątki
// stanów) — jego pełne wyrenderowanie w teście wymagałoby atrapy większości
// aplikacji, więc pilnujemy KLUCZOWYCH GAŁĘZI JSX-a w tekście źródła, tak jak
// `listaRezerwowa.test.ts` już robi dla tego samego pliku. Zachowanie samych
// funkcji czystych (`ofertyWToku`, `wolneMiejscaWgRol`) ma osobny test
// (`ofertyWToku.test.ts`), który faktycznie je wywołuje.
const stronaMeczu = readFileSync(
  resolve(__dirname, '../app/wydarzenia/[id]/EventDetailClient.tsx'), 'utf8');

// Od 2026-12-04 nie ma przyklejonego paska stanu (decyzja właściciela, jak
// na makiecie): wyjście ze składu to przycisk na dole zakładki Skład, a ofertę
// z rezerwy niesie karta w treści. Sedno X-3 zostaje: rezerwowy z aktywną
// ofertą widzi DECYZJĘ („Wchodzę”), a nie opis zwykłej rezerwy.
describe('oferta miejsca z rezerwy (X-3)', () => {
  it('karta zwykłej rezerwy NIE renderuje się przy aktywnej ofercie', () => {
    expect(stronaMeczu).toContain("{tab === 'sklad' && amIReserve && !myClaimOffer && !eventStarted && (");
  });

  it('karta oferty ma „Wchodzę” wołające handleAcceptClaim, a nie okno wypisania', () => {
    expect(stronaMeczu).toContain('if (terminOfertyTeraz || ofertaKontaAktywna) {');
    expect(stronaMeczu).toMatch(/onClick=\{handleAcceptClaim\}[\s\S]{0,400}Wchodzę/);
  });

  it('karta oferty pokazuje termin, nie „Wejdziesz, gdy ktoś się wypisze”', () => {
    expect(stronaMeczu).toMatch(/terminOfertyTeraz\s*\n?\s*\?\s*<>Masz czas <span[^>]*>\{krotkiTermin\(terminOfertyTeraz\)\}/);
  });

  it('przyklejonego paska stanu nie ma', () => {
    expect(stronaMeczu).not.toContain('statusBarVisible');
  });
});

describe('oferta z rezerwy u góry strony (audyt Lovable A2)', () => {
  it('gość z ofertą dostaje tę samą kartę „Wchodzę / Odpuszczam” co konto', () => {
    expect(stronaMeczu).toContain('data-oferta-miejsca');
    expect(stronaMeczu).toMatch(/przyjmijOferteGoscia\(mojTokenGoscia\)/);
    expect(stronaMeczu).toMatch(/odpuscOferteGoscia\(mojTokenGoscia\)/);
  });

  it('wygasła oferta nie jest ofertą („Masz czas czas minął”)', () => {
    expect(stronaMeczu).toMatch(/ofertaGosciaDo\.getTime\(\) > Date\.now\(\)/);
    expect(stronaMeczu).toMatch(/claimDeadline\.getTime\(\) > Date\.now\(\)/);
  });

  it('obcy bez konta nie dostaje oferty gościa (undefined === undefined)', () => {
    expect(stronaMeczu).toMatch(/reserves\.find\(\(p\) => p\.userId && p\.userId === user\?\.id && p\.claimOfferedAt\)/);
  });

  it('pasek gościa chowa się, gdy oferta stoi u góry', () => {
    expect(stronaMeczu).toMatch(/mojTokenGoscia && !eventStarted && !ofertaGosciaAktywna && \(/);
  });
});

describe('wpis gościa, którego już nie ma na liście (X-9)', () => {
  it('brak wiersza pod tokenem zapomina token i wraca do „Dołącz”', () => {
    // `joinBarVisible` (warunek paska „Dołącz") zależy od `!mojTokenGoscia` —
    // to jest KLUCZOWA linia: bez `setMojTokenGoscia(null)` po zniknięciu
    // wiersza pasek „Jesteś zapisany(a)” zostawałby na zawsze, a „Dołącz”
    // nigdy by nie wrócił.
    expect(stronaMeczu).toMatch(/if \(!wpis\) \{[\s\S]{0,300}setMojTokenGoscia\(null\)/);
  });

  it('stała karta mówi, że można zapisać się ponownie (audyt Lovable A3)', () => {
    expect(stronaMeczu).toMatch(/if \(!wpis\) \{[\s\S]{0,300}setZapisGosciaZniknal\(true\)/);
    expect(stronaMeczu).toContain('Nie ma Cię już na liście');
    expect(stronaMeczu).toContain('albo zapisz się jeszcze raz.');
  });
});

describe('zapis gościa zapamiętuje token od razu, nie po odświeżeniu (X-1)', () => {
  it('setMojTokenGoscia stoi tuż po zapamietajWpisGoscia w handleJoinAsGuest', () => {
    expect(stronaMeczu).toMatch(
      /zapamietajWpisGoscia\(event\.id, result\.claimToken\);\s*\n\s*setMojTokenGoscia\(result\.claimToken\);/,
    );
  });
});

describe('komunikat po wypisaniu opisuje to, co zrobił gracz (X-5)', () => {
  it('wypisanie z paska/okna: „Wypisano Cię z meczu”', () => {
    expect(stronaMeczu).toContain("handleRemove(myEntry.id, 'Wypisano Cię z meczu')");
  });

  it('rezygnacja z rezerwy z kosza na liście: „Zrezygnowano z rezerwy”', () => {
    expect(stronaMeczu).toContain("handleRemove(p.id, 'Zrezygnowano z rezerwy')");
  });

  it('organizator wciąż widzi domyślne „Uczestnik usunięty” (bez podanego komunikatu)', () => {
    expect(stronaMeczu).toMatch(/handleRemove\(p\.id\);/);
    expect(stronaMeczu).toMatch(/komunikat = 'Uczestnik usunięty'/);
  });
});
