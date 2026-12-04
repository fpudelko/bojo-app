// PDF Z JEDNEGO OBRAZU (2026-12-04, plakat turnieju): jedna strona w zadanym
// formacie, wypełniona w całości obrazem JPEG. Bez biblioteki PDF: JPEG wchodzi
// do pliku bez przekodowania (filtr DCTDecode), więc cały „silnik” to kilka
// obiektów i tablica przesunięć. Obraz robi `html-to-image` w przeglądarce.
//
// Czysta funkcja na bajtach, żeby test sprawdził strukturę pliku bez
// przeglądarki.

const MM_NA_PUNKTY = 72 / 25.4;

export type ObrazJpeg = { bajty: Uint8Array; szerPx: number; wysPx: number };

/** Wymiary JPEG-a z nagłówka SOF (nie ufamy wymiarom z płótna, bo liczą się
 *  te zapisane w pliku). `null`, gdy to nie JPEG. */
export function wymiaryJpeg(b: Uint8Array): { szerPx: number; wysPx: number } | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) { i++; continue; }
    const znacznik = b[i + 1];
    // SOF0..SOF15 poza DHT (C4), JPG (C8) i DAC (CC).
    if (znacznik >= 0xc0 && znacznik <= 0xcf && znacznik !== 0xc4 && znacznik !== 0xc8 && znacznik !== 0xcc) {
      return { wysPx: (b[i + 5] << 8) | b[i + 6], szerPx: (b[i + 7] << 8) | b[i + 8] };
    }
    const dlugosc = (b[i + 2] << 8) | b[i + 3];
    i += 2 + dlugosc;
  }
  return null;
}

/** Bajty z adresu `data:image/jpeg;base64,…`. */
export function bajtyZDataUrl(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const tekst = atob(base64);
  const wynik = new Uint8Array(tekst.length);
  for (let i = 0; i < tekst.length; i++) wynik[i] = tekst.charCodeAt(i);
  return wynik;
}

/** Jednostronicowy PDF `szerMm × wysMm`, obraz rozciągnięty na całą stronę. */
export function pdfZJpeg(jpeg: Uint8Array, szerMm: number, wysMm: number): Uint8Array {
  const wym = wymiaryJpeg(jpeg);
  if (!wym) throw new Error('To nie jest obraz JPEG.');
  const w = +(szerMm * MM_NA_PUNKTY).toFixed(2);
  const h = +(wysMm * MM_NA_PUNKTY).toFixed(2);
  const tresc = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`;

  const enc = new TextEncoder();
  const czesci: Uint8Array[] = [];
  let dlugosc = 0;
  const dopisz = (x: string | Uint8Array) => {
    const b = typeof x === 'string' ? enc.encode(x) : x;
    czesci.push(b);
    dlugosc += b.length;
  };
  const przesuniecia: number[] = [];
  const obiekt = (nr: number, ...kawalki: (string | Uint8Array)[]) => {
    przesuniecia[nr] = dlugosc;
    dopisz(`${nr} 0 obj\n`);
    kawalki.forEach(dopisz);
    dopisz('\nendobj\n');
  };

  // Nagłówek + linia z bajtami > 127: znak dla programów, że plik jest binarny.
  dopisz('%PDF-1.4\n');
  dopisz(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  obiekt(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obiekt(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obiekt(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  obiekt(
    4,
    `<< /Type /XObject /Subtype /Image /Width ${wym.szerPx} /Height ${wym.wysPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
    jpeg,
    '\nendstream',
  );
  obiekt(5, `<< /Length ${tresc.length} >>\nstream\n${tresc}\nendstream`);

  const xref = dlugosc;
  dopisz('xref\n0 6\n0000000000 65535 f \n');
  for (let nr = 1; nr <= 5; nr++) dopisz(`${String(przesuniecia[nr]).padStart(10, '0')} 00000 n \n`);
  dopisz(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const wynik = new Uint8Array(dlugosc);
  let o = 0;
  for (const c of czesci) { wynik.set(c, o); o += c.length; }
  return wynik;
}
