// „POBIERZ PDF” dla kartek do druku (plakat, instrukcja dla kapitanów).
// `html-to-image` robi zdjęcie arkusza w przeglądarce (z czcionkami strony),
// `pdfZJpeg()` składa z niego jednostronicowy PDF w formacie A4/A3.
//
// Po co, skoro jest „Drukuj”: na telefonie okno drukowania chowa „Zapisz jako
// PDF” albo go nie ma, a organizator chce wysłać plik do drukarni albo na
// WhatsAppa. Tylko w przeglądarce: importuje `html-to-image` dynamicznie,
// żeby paczka nie ważyła nic na stronach, które jej nie używają.
import { bajtyZDataUrl, pdfZJpeg, pdfZJpegow } from '@/lib/pdfZObrazu';
import { FORMATY_PLAKATU, type FormatPlakatu } from '@/lib/plakatTurnieju';

/** Szerokość obrazu w pikselach: ~200 dpi dla A4, tyle samo pikseli na mm dla A3.
 *  Więcej nie widać na wydruku, a plik rośnie (i telefon dłużej liczy). */
const PX_NA_MM = 8;

export function nazwaPlikuPdf(tytul: string, przyrostek: string): string {
  const rdzen = tytul
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/ł/g, 'l').replace(/Ł/g, 'L')
    .replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'bojo';
  return `${rdzen}-${przyrostek}.pdf`;
}

export async function pobierzJakoPdf(
  element: HTMLElement,
  format: FormatPlakatu,
  nazwaPliku: string,
): Promise<void> {
  const { toJpeg } = await import('html-to-image');
  const { szerMm, wysMm } = FORMATY_PLAKATU[format];
  const szerokosc = element.offsetWidth || 1;
  const dataUrl = await toJpeg(element, {
    quality: 0.92,
    pixelRatio: (szerMm * PX_NA_MM) / szerokosc,
    backgroundColor: '#ffffff',
    cacheBust: true,
  });
  const pdf = pdfZJpeg(bajtyZDataUrl(dataUrl), szerMm, wysMm);
  zapiszPlik(new Blob([pdf as BlobPart], { type: 'application/pdf' }), nazwaPliku);
}

/** Kilka arkuszy A4 (raport turnieju) jako jeden wielostronicowy PDF. */
export async function pdfZArkuszy(elementy: HTMLElement[]): Promise<Blob> {
  const { toJpeg } = await import('html-to-image');
  const { szerMm, wysMm } = FORMATY_PLAKATU.A4;
  const strony: Uint8Array[] = [];
  // Po kolei, nie naraz: telefon liczy każdą stronę w pamięci.
  for (const el of elementy) {
    const dataUrl = await toJpeg(el, {
      quality: 0.9,
      pixelRatio: (szerMm * PX_NA_MM) / (el.offsetWidth || 1),
      backgroundColor: '#ffffff',
      cacheBust: true,
    });
    strony.push(bajtyZDataUrl(dataUrl));
  }
  return new Blob([pdfZJpegow(strony, szerMm, wysMm) as BlobPart], { type: 'application/pdf' });
}

/** Arkusz systemowy z plikiem (WhatsApp, Messenger, poczta). `false`, gdy
 *  przeglądarka nie umie udostępniać plików albo człowiek zamknął arkusz. */
export async function udostepnijPlik(plik: Blob, nazwaPliku: string, tytul: string): Promise<boolean> {
  const file = new File([plik], nazwaPliku, { type: plik.type });
  if (typeof navigator === 'undefined' || !navigator.canShare?.({ files: [file] })) return false;
  try {
    await navigator.share({ files: [file], title: tytul });
    return true;
  } catch {
    return false;
  }
}

export function zapiszPlik(plik: Blob, nazwaPliku: string): void {
  const url = URL.createObjectURL(plik);
  const a = document.createElement('a');
  a.href = url;
  a.download = nazwaPliku;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
