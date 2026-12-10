import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { TURNIEJ_ANIMACJA, ROZDZIALY_TURNIEJU } from '@/content/turniejAnimacja';
import { TURNIEJ_WIECEJ } from '@/content/turniejWiecej';
import { ORGANIZUJ_TURNIEJ } from '@/content/organizujTurniej';
import { ZAKAZANE_WSZEDZIE } from '@/content/zakazaneFrazy';

// Animacja turnieju (components/turnieje/animacja/): wszystko, co widać POZA
// telefonem, żyje w content/turniejAnimacja.ts, żeby dało się to sprawdzić
// bez przeglądarki. Ekrany w telefonie to obrazek aplikacji.
const { perspektywy, podpisy } = TURNIEJ_ANIMACJA;

function napisy(): string[] {
  return [
    TURNIEJ_ANIMACJA.naglowek, TURNIEJ_ANIMACJA.opis, TURNIEJ_ANIMACJA.wiecej, TURNIEJ_ANIMACJA.przelacznikGrupa,
    TURNIEJ_ANIMACJA.paskiGrupa, TURNIEJ_ANIMACJA.paskiPrzycisk,
    ...perspektywy.flatMap((p) => [p.nazwa, ...p.rozdzialy.map((r) => r.nazwa)]),
    ...Object.values(podpisy),
    TURNIEJ_WIECEJ.naglowek, TURNIEJ_WIECEJ.opis, TURNIEJ_WIECEJ.zorganizuj.label, TURNIEJ_WIECEJ.mecz.label,
    ORGANIZUJ_TURNIEJ.tytulStrony, ORGANIZUJ_TURNIEJ.opisStrony, ORGANIZUJ_TURNIEJ.nadtytul,
    ORGANIZUJ_TURNIEJ.h1, ORGANIZUJ_TURNIEJ.lead, ORGANIZUJ_TURNIEJ.cta.label, ORGANIZUJ_TURNIEJ.ctaDrugi.label,
    ORGANIZUJ_TURNIEJ.coRobiNaglowek, ...ORGANIZUJ_TURNIEJ.coRobi.flatMap((p) => [p.tytul, p.tresc]),
  ];
}

describe('animacja turnieju: napisy poza telefonem', () => {
  it('strona /organizuj-turniej istnieje pod adresem z treści', () => {
    const plik = join(__dirname, '../app', ORGANIZUJ_TURNIEJ.sciezka, 'page.tsx');
    expect(readFileSync(plik, 'utf8')).toContain('TurniejTelefon');
  });

  it('trzy perspektywy po trzy rozdziały (tyle pasków pod telefonem)', () => {
    expect(perspektywy.map((p) => p.klucz)).toEqual(['organizator', 'kapitan', 'zawodnik']);
    for (const p of perspektywy) expect(p.rozdzialy, p.nazwa).toHaveLength(3);
    expect(ROZDZIALY_TURNIEJU).toHaveLength(9);
  });

  it('podpis mieści się w jednej linii (najwyżej 40 znaków)', () => {
    for (const t of Object.values(podpisy)) expect(t.length, t).toBeLessThanOrEqual(40);
  });

  it('rozdział trwa 6-12 s', () => {
    for (const r of ROZDZIALY_TURNIEJU) {
      expect(r.czasMs, r.nazwa).toBeGreaterThanOrEqual(6000);
      expect(r.czasMs, r.nazwa).toBeLessThanOrEqual(12000);
    }
  });

  it('bez długiego myślnika i bez zakazanych fraz', () => {
    for (const t of napisy()) {
      expect(t, t).not.toContain('—');
      for (const f of ZAKAZANE_WSZEDZIE) expect(t.toLowerCase(), `${t} / ${f}`).not.toContain(f.toLowerCase());
    }
  });

  it('każdy podpis jest użyty w silniku (martwy podpis = rozjazd z animacją)', () => {
    const silnik = readFileSync(join(__dirname, '../components/turnieje/animacja/turniejSilnik.ts'), 'utf8');
    for (const k of Object.keys(podpisy)) expect(silnik, k).toContain(`P.${k}`);
  });
});
