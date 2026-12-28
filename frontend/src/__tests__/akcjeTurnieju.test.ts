import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AKCJE_TURNIEJU, SKROTY_CZYNNOSCI } from '@/content/akcjeTurnieju';
import { SEKCJE_USTAWIEN } from '@/lib/sekcjeUstawien';
import { szukajCzynnosci } from '@/lib/coChceszZrobic';

const pierwsza = (f: string) => szukajCzynnosci(f, AKCJE_TURNIEJU)[0]?.id;

describe('„Co chcesz zrobić?”', () => {
  it.each([
    ['wyslac linki kapitanom', 'linki-kapitanow'],
    ['kapitan', 'linki-kapitanow'],
    ['zmienić godzinę startu', 'termin'],
    ['przełożyć turniej', 'termin'],
    ['dodać sędziego', 'ludzie'],
    ['jak zamknąć zapisy', 'zamknij-zapisy'],
    ['BLIK', 'wpisowe'],
    ['ile trwa mecz czas', 'zasady'],
    ['wylosuj grupy', 'grupy'],
    ['wpisać gola', 'wynik'],
    ['druga hala', 'boiska'],
    ['telewizor', 'ekran'],
    ['plakat', 'plakat'],
    ['ukryj turniej', 'widocznosc'],
    ['ukryj składy', 'ukryj-sklady'],
    ['schować nazwiska dzieci', 'ukryj-sklady'],
    ['odwołać', 'odwolaj'],
    ['regulamin', 'wyglad'],
    ['wklej drużyny', 'dodaj-druzyny'],
    ['kto zapłacił', 'wpisowe-oplacone'],
  ])('„%s” prowadzi do %s', (fraza, id) => {
    expect(pierwsza(fraza)).toBe(id);
  });

  it('bzdura nie zwraca niczego: wtedy jest „Napisz do nas”', () => {
    expect(szukajCzynnosci('xyzqwe', AKCJE_TURNIEJU)).toEqual([]);
    expect(szukajCzynnosci('   ', AKCJE_TURNIEJU)).toEqual([]);
  });

  it('każda sekcja Ustawień da się znaleźć, a żadna czynność nie prowadzi donikąd', () => {
    const cele = AKCJE_TURNIEJU.flatMap((a) => (a.cel.typ === 'panel' && a.cel.sekcja ? [a.cel.sekcja] : []));
    expect(new Set(cele)).toEqual(new Set(SEKCJE_USTAWIEN));
    const panel = readFileSync('src/app/turnieje/[id]/panel/PanelClient.tsx', 'utf8');
    for (const a of AKCJE_TURNIEJU) {
      if (a.cel.typ === 'panel' && a.cel.kotwica) expect(panel.includes(`id="${a.cel.kotwica}"`), a.id).toBe(true);
    }
  });

  it('telewizor jest w swojej zakładce, a stary link do „Dnia turnieju” dalej działa', () => {
    expect(AKCJE_TURNIEJU.find((a) => a.id === 'ekran')?.cel).toMatchObject({ tab: 'ekran' });
    const panel = readFileSync('src/app/turnieje/[id]/panel/PanelClient.tsx', 'utf8');
    expect(panel).toContain("searchParams.get('sekcja') === 'dzien') ? 'ekran'");
  });

  it('identyfikatory są różne, a skróty istnieją', () => {
    const id = AKCJE_TURNIEJU.map((a) => a.id);
    expect(new Set(id).size).toBe(id.length);
    for (const s of SKROTY_CZYNNOSCI) expect(id).toContain(s);
  });
});
