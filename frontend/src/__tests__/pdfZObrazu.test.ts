import { describe, expect, it } from 'vitest';
import { pdfZJpeg, pdfZJpegow, wymiaryJpeg, bajtyZDataUrl } from '@/lib/pdfZObrazu';

// Najmniejszy sensowny nagłówek JPEG: SOI, APP0 (długość 16), SOF0 z wymiarami 3×2, EOI.
function jpeg(szer: number, wys: number): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
    0xff, 0xc0, 0x00, 0x11, 0x08, wys >> 8, wys & 0xff, szer >> 8, szer & 0xff, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01,
    0xff, 0xd9,
  ]);
}

const tekst = (b: Uint8Array) => new TextDecoder('latin1').decode(b);

describe('wymiaryJpeg', () => {
  it('czyta szerokość i wysokość z SOF, przeskakując APP0', () => {
    expect(wymiaryJpeg(jpeg(1800, 2546))).toEqual({ szerPx: 1800, wysPx: 2546 });
  });
  it('odrzuca nie-JPEG', () => {
    expect(wymiaryJpeg(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
  });
});

describe('pdfZJpeg', () => {
  it('składa stronę A4 z obrazem na całą stronę', () => {
    const pdf = tekst(pdfZJpeg(jpeg(1800, 2546), 210, 297));
    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf).toContain('/MediaBox [0 0 595.28 841.89]');
    expect(pdf).toContain('/Width 1800 /Height 2546');
    expect(pdf).toContain('/Filter /DCTDecode');
    expect(pdf).toContain('q 595.28 0 0 841.89 0 0 cm /Im0 Do Q');
    expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true);
  });

  it('tablica xref wskazuje dokładnie początki obiektów', () => {
    const b = pdfZJpeg(jpeg(10, 14), 297, 420);
    const pdf = tekst(b);
    const xref = Number(pdf.match(/startxref\n(\d+)/)![1]);
    expect(pdf.slice(xref, xref + 4)).toBe('xref');
    const wpisy = pdf.slice(xref).split('\n').slice(3, 8).map((l) => Number(l.slice(0, 10)));
    wpisy.forEach((o, i) => expect(pdf.slice(o, o + 8)).toBe(`${i + 1} 0 obj\n`));
  });

  it('rzuca, gdy obraz nie jest JPEG-iem', () => {
    expect(() => pdfZJpeg(new Uint8Array([1, 2, 3]), 210, 297)).toThrow();
  });
});

describe('bajtyZDataUrl', () => {
  it('dekoduje base64 z adresu data:', () => {
    expect(Array.from(bajtyZDataUrl('data:image/jpeg;base64,/9g='))).toEqual([0xff, 0xd8]);
  });
});

describe('pdfZJpegow (raport turnieju)', () => {
  it('składa trzy strony A4, każdą ze swoim obrazem, z poprawną tablicą xref', () => {
    const b = pdfZJpegow([jpeg(10, 14), jpeg(20, 28), jpeg(30, 42)], 210, 297);
    const pdf = tekst(b);
    expect(pdf).toContain('/Kids [3 0 R 6 0 R 9 0 R] /Count 3');
    expect(pdf).toContain('/Width 20 /Height 28');
    expect(pdf).toContain('/Im0 10 0 R');
    const xref = Number(pdf.match(/startxref\n(\d+)/)![1]);
    const wpisy = pdf.slice(xref).split('\n').slice(3, 3 + 11);
    wpisy.forEach((w, i) => {
      const off = Number(w.slice(0, 10));
      expect(pdf.slice(off).startsWith(`${i + 1} 0 obj`)).toBe(true);
    });
    expect(pdf).toContain('trailer\n<< /Size 12 /Root 1 0 R >>');
  });

  it('pusta lista stron to błąd, nie pusty plik', () => {
    expect(() => pdfZJpegow([], 210, 297)).toThrow();
  });
});
