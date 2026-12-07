// Kod QR jako macierz modułów (true = ciemny). Rysowanie zostaje po stronie
// komponentu (`components/ui/KodQr.tsx`), który składa z niej jeden <path>
// SVG: bez `dangerouslySetInnerHTML` i bez obrazka z zewnętrznego serwisu,
// więc ekran na halę działa też przy słabym internecie w hali.
import qrcode from 'qrcode-generator';

export type PoziomKorekty = 'M' | 'H';

export function macierzQr(tekst: string, poziom: PoziomKorekty = 'M'): boolean[][] {
  // Typ 0 = najmniejszy, który pomieści tekst. Poziom M (15% korekty) bez
  // logo: kod na rzutniku bywa częściowo prześwietlony albo zasłonięty
  // głową kibica. Z logo H (30%), patrz `kodQrZLogo`.
  const qr = qrcode(0, poziom);
  qr.addData(tekst);
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}

/**
 * Czy link prowadzi do Bojo (2026-12-07, decyzja właściciela: „nie dawaj
 * ikony Bojo w QR ze zbiórką, tylko nasze linki”). Logo w kodzie mówi „to
 * otworzy Bojo”; na kodzie do zbiórki czy fundacji byłoby obietnicą, której
 * link nie dotrzymuje. Poza bojo.pl liczą się podglądy Vercela i lokalny
 * serwer, żeby podgląd PR-a pokazywał to samo co produkcja.
 */
export function czyLinkBojo(tekst: string): boolean {
  return /^https?:\/\/(?:[^/?#]+\.)?(?:bojo\.pl|vercel\.app|localhost|127\.0\.0\.1)(?::\d+)?(?:[/?#]|$)/i.test(tekst.trim());
}

/** Kwadrat na logo w środku kodu: od którego modułu i ile modułów boku. */
export interface OknoLogo { od: number; rozmiar: number }

/**
 * LOGO BOJO W ŚRODKU KODU (2026-12-07, prośba właściciela). Logo zasłania
 * część modułów, więc kod idzie na poziomie H: odczyt przeżywa utratę ok. 30%
 * słów kodowych, a okno logo zabiera ok. 5% powierzchni (bok ~22% kodu),
 * czyli z dużym zapasem na odblask i krzywe zdjęcie. Bok jest nieparzysty
 * jak sam kod, żeby okno stało dokładnie na środku. Moduły pod oknem są
 * czyszczone, nie przykrywane: tło pod logo jest wtedy jednolicie białe.
 */
export function kodQrZLogo(tekst: string): { macierz: boolean[][]; logo: OknoLogo } {
  const macierz = macierzQr(tekst, 'H');
  const n = macierz.length;
  let rozmiar = Math.round(n * 0.22);
  if (rozmiar % 2 === 0) rozmiar -= 1;
  const od = (n - rozmiar) / 2;
  for (let r = od; r < od + rozmiar; r++) for (let c = od; c < od + rozmiar; c++) macierz[r][c] = false;
  return { macierz, logo: { od, rozmiar } };
}

/** Ścieżka SVG (jednostka = jeden moduł) dla ciemnych modułów. */
export function sciezkaQr(macierz: readonly (readonly boolean[])[]): string {
  let d = '';
  macierz.forEach((wiersz, r) => wiersz.forEach((ciemny, c) => { if (ciemny) d += `M${c} ${r}h1v1h-1z`; }));
  return d;
}
