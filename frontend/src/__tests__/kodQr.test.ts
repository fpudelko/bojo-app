import { describe, it, expect } from 'vitest';
import { czyLinkBojo, kodQrZLogo, macierzQr, sciezkaQr } from '@/lib/kodQr';

// Kod QR na ekranie turnieju (2026-11-21). Nie dekodujemy kodu w teście,
// sprawdzamy to, co psuje skanowanie: kwadratową macierz i trzy wzorce
// pozycjonujące w rogach (bez nich telefon w ogóle nie rozpozna kodu).
describe('macierzQr', () => {
  const m = macierzQr('https://bojo.pl/turnieje/gramy-dla-marysi-28-11-2026');

  it('jest kwadratowa i ma rozmiar wersji QR (21 + 4k)', () => {
    expect(m.every((w) => w.length === m.length)).toBe(true);
    expect((m.length - 21) % 4).toBe(0);
  });

  it('ma wzorce pozycjonujące w trzech rogach', () => {
    const n = m.length;
    for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
      // Ramka 7x7: pełny górny wiersz, środek 3x3 ciemny, pierścień jasny.
      expect(m[r].slice(c, c + 7).every(Boolean)).toBe(true);
      expect(m[r + 3][c + 3]).toBe(true);
      expect(m[r + 1][c + 1]).toBe(false);
    }
  });

  it('dłuższy adres daje większy kod, a ścieżka rysuje każdy ciemny moduł', () => {
    expect(macierzQr('https://bojo.pl/turnieje/' + 'x'.repeat(120)).length).toBeGreaterThan(m.length);
    const ciemne = m.flat().filter(Boolean).length;
    expect(sciezkaQr(m).match(/M/g)).toHaveLength(ciemne);
  });
});

// Logo Bojo w środku kodu (2026-12-07). Odczyt z logo sprawdzony dekoderem
// (jsQR) przy rozmyciu i obrocie, w teście pilnujemy warunków, na których
// ten odczyt stoi: poziom H, okno małe i dokładnie na środku, wzorce
// pozycjonujące nietknięte.
describe('kodQrZLogo', () => {
  const adres = 'https://bojo.pl/turnieje/dzieci-graja-dla-dzieci-gramy-dla-amelii-lubon-05-12-2026';
  const { macierz, logo } = kodQrZLogo(adres);
  const n = macierz.length;

  it('idzie na poziomie H, czyli jest większy niż ten sam adres na M', () => {
    expect(n).toBeGreaterThan(macierzQr(adres).length);
  });

  it('okno logo stoi na środku, ma nieparzysty bok i zabiera mniej niż 8% kodu', () => {
    expect(logo.rozmiar % 2).toBe(1);
    expect(logo.od * 2 + logo.rozmiar).toBe(n);
    expect((logo.rozmiar * logo.rozmiar) / (n * n)).toBeLessThan(0.08);
  });

  it('moduły pod logo są wyczyszczone, a wzorce w rogach zostają', () => {
    for (let r = logo.od; r < logo.od + logo.rozmiar; r++) {
      for (let c = logo.od; c < logo.od + logo.rozmiar; c++) expect(macierz[r][c]).toBe(false);
    }
    for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
      expect(macierz[r].slice(c, c + 7).every(Boolean)).toBe(true);
      expect(macierz[r + 3][c + 3]).toBe(true);
    }
  });
});

describe('czyLinkBojo: logo tylko na naszych linkach', () => {
  it('bojo.pl, www, podgląd Vercela i lokalny serwer to Bojo', () => {
    for (const l of ['https://bojo.pl/turnieje/x', 'https://www.bojo.pl/k/AB12', 'https://bojo.pl',
      'https://bojo-app-git-x.vercel.app/t/KOD', 'http://localhost:3000/turnieje/x', 'http://127.0.0.1:3100/x']) {
      expect(czyLinkBojo(l), l).toBe(true);
    }
  });
  it('zbiórka, fundacja i podszywające się adresy to NIE Bojo', () => {
    for (const l of ['https://zrzutka.pl/abc', 'https://pomagam.pl/amelia', 'https://bojo.pl.oszust.com/x',
      'https://notbojo.pl/x', 'https://zrzutka.pl/?r=https://bojo.pl']) {
      expect(czyLinkBojo(l), l).toBe(false);
    }
  });
});
